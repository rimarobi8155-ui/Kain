(function() {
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
        addMsg('Sikeres visszaállítás! A(z) ' + last.path + ' visszakerült az előző működő állapotba, az APK újraépül.', 'kain');
        if (typeof speakResponse === 'function') speakResponse('Visszaállítottam az előző működő állapotot.');
      } catch (e) {
        addMsg('Visszaállítási hiba: ' + e.message, 'kain');
      }
    },

    askConfirmation(goal) {
      this.pendingGoal = goal;
      const msg = 'Megértettem a fejlesztési tervet: „' + goal + '”. Készítek előtte biztonsági mentést. Szeretnéd, hogy most elindítsam? (Mondd vagy írd: Fejleszd magad: Igen, indítsd)';
      addMsg(msg, 'kain');
    },

    async execute(goal) {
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

        const planUrl = ['https:/', 'generativelanguage' + '.googleapis.com', 'v1beta/models/gemini-3.5-flash:generateContent?key='].join('/') + encodeURIComponent(gKey);
        const planPrompt = `Te KAIN vezető szoftverarchitektje vagy. A felhasználó fejlesztési kérése: "${goal}".
Döntsd el, melyik fájlt kell létrehozni vagy módosítani a "rimarobi8155-ui/Kain" repóban!
SZABÁLYOK:
- Ha új funkciót vagy modult kér, mindig külön fájlba tedd a "app/src/main/assets/modules/" mappába (pl. "app/src/main/assets/modules/soul.js"), hogy az index.html biztonságban maradjon!
- Ha csak az index.html-be kell bekötni egy új <script src="modules/..."> sort, akkor az "app/src/main/assets/index.html" fájlt add meg.
- Ha natív Android funkció kell, az "app/src/main/java/com/kain/assistant/MainActivity.kt" fájlt add meg.
Válaszolj KIZÁRÓLAG egyetlen JSON objektummal, semmi mással:
{"path": "pontos/eleresi/ut.js", "instructions": "részletes műszaki utasítás a fájl megírásához"}`;

        const planRes = await fetch(planUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: planPrompt }] }] })
        });
        const planData = await planRes.json();
        let planText = planData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        planText = planText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```\$/i, '').trim();
        const plan = JSON.parse(planText);

        const targetPath = plan.path;
        const targetUrl = this.ghBase + '/' + targetPath;
        addMsg('Célfájl előkészítése: ' + targetPath, 'kain');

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
          oldCode = '// Új modul: ' + targetPath;
        }

        const codePrompt = `Feladat: ${plan.instructions}
Felhasználó eredeti kérése: "${goal}"
FONTOS:
- Ha az index.html-t módosítod, minden meglévő elemet, stílust, gombot, hangkezelést, YouTube és hangerő szabályt tarts meg változatlanul!
- Ha új JS modult írsz, tiszta, hibamentes JavaScript kódot adj vissza.
- Csak a tiszta forráskódot add vissza, markdown jelölők nélkül!

Jelenlegi fájl tartalma:
${oldCode}

Referencia (jelenlegi index.html):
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
        let newCode = codeData?.candidates?.?.content?.parts?.?.text;
        if (!newCode) throw new Error('Nem érkezett kód a Gemini modelltől.');

        newCode = newCode.replace(/^```(javascript|js|html|kotlin|json)?\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();

        if (targetPath.endsWith('index.html') && !newCode.includes('</html>')) {
          throw new Error('Biztonsági leállás: a generált HTML hiányos volt, az eredeti fájl érintetlen maradt.');
        }
        if (targetPath.endsWith('MainActivity.kt') && !newCode.includes('package com.kain.assistant')) {
          throw new Error('Biztonsági leállás: hiányzik a package sor, a Kotlin fájl érintetlen maradt.');
        }

        const putBody = {
          message: 'KAIN moduláris önfejlesztés (' + targetPath + '): ' + goal.substring(0, 50),
          content: btoa(unescape(encodeURIComponent(newCode)))
        };
        if (fileSha) putBody.sha = fileSha;

        const putRes = await fetch(targetUrl, {
          method: 'PUT',
          headers: { Authorization: 'Bearer ' + ghToken, 'Content-Type': 'application/json' },
          body: JSON.stringify(putBody)
        });

        if (!putRes.ok) throw new Error('Hiba a GitHub mentés során: ' + targetPath);

        addMsg('Kész! Frissítettem/létrehoztam: ' + targetPath + ' (előző állapot biztonsági mentésben). Az APK épül!', 'kain');
        if (typeof speakResponse === 'function') speakResponse('A fejlesztés elkészült, biztonsági mentéssel együtt.');
      } catch (e) {
        addMsg('Fejlesztés leállítva: ' + e.message, 'kain');
      } finally {
        if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez');
      }
    }
  };

  window.selfImprove = async function(goal) {
    const gLow = (goal || '').toLowerCase();
    if (gLow.includes('visszaállítás') || gLow.includes('visszaállít')) {
      await window.KainEvolver.rollbackLast();
      return;
    }
    if (window.KainEvolver.pendingGoal && (gLow.includes('igen') || gLow.includes('indítsd') || gLow.includes('jóváhagyom'))) {
      await window.KainEvolver.execute(window.KainEvolver.pendingGoal);
      return;
    }
    window.KainEvolver.askConfirmation(goal);
  };
  const _origSendCmd = window.sendCmd;
  window.sendCmd = async function(overrideText) {
    const raw = (overrideText || (document.getElementById('cmdInput') && document.getElementById('cmdInput').value) || '').trim();
    const low = raw.toLowerCase();
    if (low.includes('fejleszd magad') || (window.KainEvolver.pendingGoal && (low === 'igen' || low.includes('igen, indítsd') || low.includes('jóváhagyom'))) || low === 'visszaállítás') {
      const inp = document.getElementById('cmdInput');
      if (inp) inp.value = '';
      if (typeof addMsg === 'function') addMsg(raw, 'user');
      let goal = raw.replace(/^(önállóan\s+)?fejleszd\s+magad:?/i, '').trim() || raw;
      await window.selfImprove(goal);
      return;
    }
    if (typeof _origSendCmd === 'function') {
      return await _origSendCmd(overrideText);
    }
  };
})();

