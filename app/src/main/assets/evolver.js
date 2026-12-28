(function() {
  function loadCustomModule() {
    const ghToken = localStorage.getItem('kain_gh_token');
    if (!ghToken) return;
    const modUrl = ['https:/', 'api.github' + '.com', 'repos/rimarobi8155-ui/Kain/contents/app/src/main/assets/modules/custom.js'].join('/');
    fetch(modUrl, { headers: { Authorization: 'Bearer ' + ghToken } })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data && data.content) {
          const code = decodeURIComponent(escape(atob(data.content.replace(/\s/g, ''))));
          const s = document.createElement('script');
          s.textContent = code;
          document.body.appendChild(s);
        }
      })
      .catch(() => {});
  }
  window.addEventListener('load', loadCustomModule);

  window.KainEvolver = {
    ghBase: ['https:/', 'api.github' + '.com', 'repos/rimarobi8155-ui/Kain/contents'].join('/'),
    pendingGoal: null,

    getBackupHistory() {
      try {
        return JSON.parse(localStorage.getItem('kain_backup_history') || '[]');
      } catch (e) { return []; }
    },

    saveBackup(filePath, content, sha) {
      try {
        const history = this.getBackupHistory();
        history.unshift({
          time: new Date().toLocaleString('hu-HU'),
          path: filePath,
          content: content,
          sha: sha
        });
        if (history.length > 10) history.pop();
        localStorage.setItem('kain_backup_history', JSON.stringify(history));
      } catch (e) {}
    },

    async rollbackLast() {
      const ghToken = localStorage.getItem('kain_gh_token');
      const history = this.getBackupHistory();
      if (!ghToken || history.length === 0) {
        addMsg('Nincs elérhető biztonsági mentés a visszaállításhoz.', 'kain');
        return;
      }
      const last = history.shift();
      localStorage.setItem('kain_backup_history', JSON.stringify(history));
      addMsg('Visszaállítás indítása erre az állapotra: ' + last.path + ' (' + last.time + ')...', 'kain');

      try {
        const getRes = await fetch(this.ghBase + '/' + last.path, {
          headers: { Authorization: 'Bearer ' + ghToken }
        });
        const currentFile = getRes.ok ? await getRes.json() : null;

        const putBody = {
          message: 'KAIN biztonsági visszaállítás: ' + last.path,
          content: btoa(unescape(encodeURIComponent(last.content)))
        };
        if (currentFile && currentFile.sha) putBody.sha = currentFile.sha;

        const putRes = await fetch(this.ghBase + '/' + last.path, {
          method: 'PUT',
          headers: { Authorization: 'Bearer ' + ghToken, 'Content-Type': 'application/json' },
          body: JSON.stringify(putBody)
        });

        if (!putRes.ok) throw new Error('Sikertelen visszaállítás a GitHubon.');
        addMsg('Sikeres visszaállítás! A(z) ' + last.path + ' visszakerült az előző működő állapotba.', 'kain');
        if (typeof speakResponse === 'function') speakResponse('Visszaállítottam az előző működő állapotot.');
      } catch (e) {
        addMsg('Visszaállítási hiba: ' + e.message, 'kain');
      }
    },

    askConfirmation(goal) {
      const cleanGoal = (goal || '').trim();
      if (!cleanGoal) {
        addMsg('Nem adtál meg konkrét feladatot a „Fejleszd magad:” után.', 'kain');
        return;
      }
      this.pendingGoal = cleanGoal;
      const msg = 'Megértettem a fejlesztési tervet: „' + cleanGoal + '”. Készítek előtte biztonsági mentést. Elindítsam most? (Mondd vagy írd: Igen — vagy Mégse)';
      addMsg(msg, 'kain');
      if (typeof speakResponse === 'function') speakResponse('Elindítsam ezt a fejlesztést?');
    },

    async execute(goal, isConfirmed = false) {
      if (!isConfirmed) {
        this.askConfirmation(goal);
        return;
      }

      const gKey = localStorage.getItem('kain_gemini_key');
      const ghToken = localStorage.getItem('kain_gh_token');
      if (!gKey || !ghToken) {
        addMsg('Add meg a Gemini API kulcsot és a GitHub tokent is!', 'kain');
        return;
      }

      this.pendingGoal = null;
      addMsg('Biztonsági mentés és önfejlesztés indítása: ' + goal, 'kain');
      if (typeof setFaceState === 'function') setFaceState('thinking', 'KAIN fejleszt és ment...');

      try {
        const indexRes = await fetch(this.ghBase + '/app/src/main/assets/index.html', {
          headers: { Authorization: 'Bearer ' + ghToken }
        });
        if (!indexRes.ok) throw new Error('Nem sikerült beolvasni a jelenlegi rendszert.');
        const indexFile = await indexRes.json();
        const indexCode = decodeURIComponent(escape(atob(indexFile.content.replace(/\s/g, ''))));

        const targetPath = 'app/src/main/assets/modules/custom.js';
        const targetUrl = this.ghBase + '/' + targetPath;
        addMsg('Célmodul előkészítése: ' + targetPath, 'kain');

        const fileRes = await fetch(targetUrl, { headers: { Authorization: 'Bearer ' + ghToken } });
        let oldCode = '';
        let fileSha = null;

        if (fileRes.ok) {
          const fileData = await fileRes.json();
          fileSha = fileData.sha;
          oldCode = decodeURIComponent(escape(atob(fileData.content.replace(/\s/g, ''))));
          this.saveBackup(targetPath, oldCode, fileSha);
          addMsg('Biztonsági mentés elmentve erről: ' + targetPath, 'kain');
        } else {
          oldCode = '// KAIN egyedi modulok\n';
        }

        const planUrl = ['https:/', 'generativelanguage' + '.googleapis.com', 'v1beta/models/gemini-2.5-flash:generateContent?key='].join('/') + encodeURIComponent(gKey);
        const codePrompt = `Te KAIN vezető fejlesztője vagy. A felhasználó új fejlesztési kérése: "${goal}".
FONTOS SZABÁLYOK:
- KIZÁRÓLAG tiszta, hibamentes JavaScript kódot adj vissza, ami az "app/src/main/assets/modules/custom.js" fájlba kerül!
- Az index.html-t NEM módosíthatod, ezért minden új funkciót vagy felületi elemet ebből a JS fájlból hozz létre (pl. document.createElement segítségével)!
- Tartsd meg a meglévő funkciókat az alábbi jelenlegi custom.js kódból, és építsd hozzá az új kérést!
- Csak a tiszta forráskódot add vissza, markdown jelölők nélkül!

Jelenlegi custom.js tartalma:
${oldCode}

Referencia (csak olvasásra, jelenlegi index.html):
${indexCode.substring(0, 12000)}`;

        const codeRes = await fetch(planUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: codePrompt }] }],
            generationConfig: { maxOutputTokens: 65536 }
          })
        });
        const codeData = await codeRes.json();
        let newCode = codeData?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!newCode) throw new Error('Nem érkezett kód a Gemini modelltől.');

        newCode = newCode.replace(/^```(javascript|js)?\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();

        const putBody = {
          message: 'KAIN moduláris önfejlesztés (modules/custom.js): ' + goal.substring(0, 50),
          content: btoa(unescape(encodeURIComponent(newCode)))
        };
        if (fileSha) putBody.sha = fileSha;

        const putRes = await fetch(targetUrl, {
          method: 'PUT',
          headers: { Authorization: 'Bearer ' + ghToken, 'Content-Type': 'application/json' },
          body: JSON.stringify(putBody)
        });

        if (!putRes.ok) throw new Error('Hiba a GitHub mentés során: ' + targetPath);

        addMsg('Kész! Frissítettem a modules/custom.js modult (az index.html érintetlen maradt). Indítsd újra az appot az új funkcióhoz!', 'kain');
        if (typeof speakResponse === 'function') speakResponse('A modul elkészült, az index fájl érintetlen maradt.');
      } catch (e) {
        addMsg('Fejlesztés leállítva: ' + e.message, 'kain');
      } finally {
        if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez');
      }
    }
  };

  window.selfImprove = async function(goal) {
    const gLow = (goal || '').toLowerCase().trim();
    if (gLow === 'visszaállítás' || gLow === 'visszaállít') {
      await window.KainEvolver.rollbackLast();
      return;
    }
    if (window.KainEvolver.pendingGoal) {
      if (['igen', 'igen, indítsd', 'indítsd', 'jóváhagyom'].includes(gLow)) {
        await window.KainEvolver.execute(window.KainEvolver.pendingGoal, true);
        return;
      }
      if (['nem', 'mégse', 'töröld'].includes(gLow)) {
        window.KainEvolver.pendingGoal = null;
        addMsg('Fejlesztési terv elvetve.', 'kain');
        return;
      }
    }
    window.KainEvolver.askConfirmation(goal);
  };

  const _origSendCmd = window.sendCmd;
  window.sendCmd = async function(overrideText) {
    const raw = (overrideText || (document.getElementById('cmdInput') && document.getElementById('cmdInput').value) || '').trim();
    const low = raw.toLowerCase();

    if (window.KainEvolver.pendingGoal) {
      const cleanReply = low.replace(/^(önállóan\s+)?fejleszd\s+magad:?\s*/i, '').replace(/[.!?]+$/, '').trim();
      if (['igen', 'igen, indítsd', 'indítsd', 'jóváhagyom', 'nem', 'mégse', 'töröld'].includes(cleanReply)) {
        const inp = document.getElementById('cmdInput');
        if (inp) inp.value = '';
        if (typeof addMsg === 'function') addMsg(raw, 'user');
        await window.selfImprove(cleanReply);
        return;
      }
    }

    if (/^(önállóan\s+)?fejleszd\s+magad:/i.test(raw) || low === 'visszaállítás') {
      const inp = document.getElementById('cmdInput');
      if (inp) inp.value = '';
      if (typeof addMsg === 'function') addMsg(raw, 'user');
      let goal = raw.replace(/^(önállóan\s+)?fejleszd\s+magad:/i, '').trim() || raw;
      await window.selfImprove(goal);
      return;
    }

    if (typeof _origSendCmd === 'function') {
      return await _origSendCmd(overrideText);
    }
  };
})();
