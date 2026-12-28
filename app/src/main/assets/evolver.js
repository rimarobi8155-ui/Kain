(function() {
  const GH_API = ['https:/', 'api.github' + '.com', 'repos/rimarobi8155-ui/Kain/contents'].join('/');
  const GEM_API = ['https:/', 'generativelanguage' + '.googleapis.com', 'v1beta/models/gemini-3.5-flash-lite:generateContent?key='].join('/');

  function loadCustomModule() {
    const ghToken = localStorage.getItem('kain_gh_token');
    if (!ghToken) return;
    fetch(GH_API + '/app/src/main/assets/modules/custom.js?t=' + Date.now(), {
      headers: { Authorization: 'Bearer ' + ghToken },
      cache: 'no-store'
    })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d && d.content) {
          const s = document.createElement('script');
          s.textContent = decodeURIComponent(escape(atob(d.content.replace(/\s/g, ''))));
          document.body.appendChild(s);
        }
      }).catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadCustomModule);
  else loadCustomModule();

  window.KainEvolver = {
    ghBase: GH_API,
    pendingGoal: null,

    getBackupHistory() {
      try { return JSON.parse(localStorage.getItem('kain_backup_history') || '[]'); } catch (e) { return []; }
    },

    saveBackup(path, content, sha) {
      try {
        const h = this.getBackupHistory();
        h.unshift({ time: new Date().toLocaleString('hu-HU'), path, content, sha });
        if (h.length > 10) h.pop();
        localStorage.setItem('kain_backup_history', JSON.stringify(h));
      } catch (e) {}
    },

    async rollbackLast() {
      const ghToken = localStorage.getItem('kain_gh_token');
      const h = this.getBackupHistory();
      if (!ghToken || !h.length) return addMsg('Nincs biztonsági mentés.', 'kain');
      const last = h.shift();
      localStorage.setItem('kain_backup_history', JSON.stringify(h));
      addMsg('Visszaállítás: ' + last.path, 'kain');
      try {
        const g = await fetch(this.ghBase + '/' + last.path, { headers: { Authorization: 'Bearer ' + ghToken }, cache: 'no-store' });
        const cur = g.ok ? await g.json() : null;
        const body = { message: 'KAIN visszaállítás: ' + last.path, content: btoa(unescape(encodeURIComponent(last.content))) };
        if (cur && cur.sha) body.sha = cur.sha;
        const p = await fetch(this.ghBase + '/' + last.path, { method: 'PUT', headers: { Authorization: 'Bearer ' + ghToken, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!p.ok) throw new Error('GitHub hiba.');
        addMsg('Sikeres visszaállítás!', 'kain');
      } catch (e) { addMsg('Hiba: ' + e.message, 'kain'); }
    },

    askConfirmation(goal) {
      const g = (goal || '').trim();
      if (!g) return addMsg('Nem adtál meg feladatot.', 'kain');
      this.pendingGoal = g;
      addMsg('Fejlesztési terv: „' + g + '”. Készítek biztonsági mentést. Elindítsam? (Mondd/írd: Igen — vagy Mégse)', 'kain');
    },

    async execute(goal, isConfirmed = false) {
      if (!isConfirmed) return this.askConfirmation(goal);
      const gKey = localStorage.getItem('kain_gemini_key');
      const ghToken = localStorage.getItem('kain_gh_token');
      if (!gKey || !ghToken) return addMsg('Hiányzik a Gemini API kulcs vagy a GitHub token!', 'kain');

      this.pendingGoal = null;
      addMsg('Mentés és fejlesztés indítása: ' + goal, 'kain');
      if (typeof setFaceState === 'function') setFaceState('thinking', 'KAIN fejleszt...');

      try {
        const idxRes = await fetch(this.ghBase + '/app/src/main/assets/index.html', { headers: { Authorization: 'Bearer ' + ghToken }, cache: 'no-store' });
        if (!idxRes.ok) throw new Error('Nem olvasható az index.html');
        const idxCode = decodeURIComponent(escape(atob((await idxRes.json()).content.replace(/\s/g, ''))));
        const bodyPart = idxCode.includes('<body') ? idxCode.substring(idxCode.indexOf('<body')) : idxCode;

        const targetPath = 'app/src/main/assets/modules/custom.js';
        const targetUrl = this.ghBase + '/' + targetPath;
        const fRes = await fetch(targetUrl, { headers: { Authorization: 'Bearer ' + ghToken }, cache: 'no-store' });
        let oldCode = '// KAIN egyedi modulok\n', fileSha = null;

        if (fRes.ok) {
          const fData = await fRes.json();
          fileSha = fData.sha;
          oldCode = decodeURIComponent(escape(atob(fData.content.replace(/\s/g, ''))));
          this.saveBackup(targetPath, oldCode, fileSha);
        }

        const prompt = `Te KAIN fejlesztője vagy. Kérés: "${goal}". SZABÁLYOK: KIZÁRÓLAG hibamentes JS kódot adj vissza az "app/src/main/assets/modules/custom.js" fájlba, markdown nélkül! NE használj DOMContentLoaded eseményt, mert a szkript dinamikusan töltődik be — a kódod azonnal fusson le! Használd az alábbi index.html valódi elemazonosítóit (id/class). Tartsd meg a meglévő custom.js funkcióit:\n${oldCode}\nValódi index.html törzs:\n${bodyPart.substring(0, 18000)}`;

        const cRes = await fetch(GEM_API + encodeURIComponent(gKey), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 65536 } }) });
        const cData = await cRes.json();
        if (cData.error) throw new Error('Gemini hiba: ' + cData.error.message);
        let newCode = cData?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!newCode) throw new Error('Nem érkezett kód a modelltől.');

        newCode = newCode.replace(/^```(javascript|js)?\s*/i, '').replace(/```\s*$/i, '').trim();
        const body = { message: 'KAIN modul: ' + goal.substring(0, 40), content: btoa(unescape(encodeURIComponent(newCode))) };
        if (fileSha) body.sha = fileSha;

        const pRes = await fetch(targetUrl, { method: 'PUT', headers: { Authorization: 'Bearer ' + ghToken, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!pRes.ok) throw new Error('GitHub mentési hiba.');

        addMsg('Kész! Frissült a modules/custom.js (az index.html érintetlen). Indítsd újra az appot!', 'kain');
      } catch (e) { addMsg('Fejlesztés leállítva: ' + e.message, 'kain'); }
      finally { if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez'); }
    }
  };

  window.selfImprove = async function(goal) {
    const g = (goal || '').toLowerCase().trim();
    if (g === 'visszaállítás' || g === 'visszaállít') return window.KainEvolver.rollbackLast();
    if (window.KainEvolver.pendingGoal) {
      if (/\b(igen|indítsd|indítsa|jóváhagy|mehet)\b/.test(g)) return window.KainEvolver.execute(window.KainEvolver.pendingGoal, true);
      if (/\b(nem|mégse|töröld|állj)\b/.test(g)) { window.KainEvolver.pendingGoal = null; return addMsg('Elvetve.', 'kain'); }
    }
    window.KainEvolver.askConfirmation(goal);
  };

  const _origSendCmd = window.sendCmd;
  window.sendCmd = async function(overrideText) {
    const raw = (overrideText || (document.getElementById('cmdInput') && document.getElementById('cmdInput').value) || '').trim();
    const low = raw.toLowerCase();
    if (window.KainEvolver.pendingGoal) {
      const r = low.replace(/^(önállóan\s+)?fejleszd\s+magad:?\s*/i, '').replace(/[.!?]+$/, '').trim();
      if (/\b(igen|indítsd|indítsa|jóváhagy|mehet|nem|mégse|töröld|állj)\b/.test(r)) {
        if (document.getElementById('cmdInput')) document.getElementById('cmdInput').value = '';
        if (typeof addMsg === 'function') addMsg(raw, 'user');
        return window.selfImprove(r);
      }
    }
    if (/^(önállóan\s+)?fejleszd\s+magad:/i.test(raw) || low === 'visszaállítás') {
      if (document.getElementById('cmdInput')) document.getElementById('cmdInput').value = '';
      if (typeof addMsg === 'function') addMsg(raw, 'user');
      return window.selfImprove(raw.replace(/^(önállóan\s+)?fejleszd\s+magad:/i, '').trim() || raw);
    }
    if (typeof _origSendCmd === 'function') return _origSendCmd(overrideText);
  };

  const _origSendAudio = window.sendAudioToGemini;
  window.sendAudioToGemini = async function(audioBlob) {
    if (window.KainEvolver.pendingGoal) {
      const apiKey = localStorage.getItem('kain_gemini_key');
      if (apiKey) {
        addMsg('[Hangválasz ellenőrzése...]', 'user');
        setFaceState('thinking', 'Jóváhagyás ellenőrzése...');
        try {
          const b64 = await new Promise((res, rej) => {
            const r = new FileReader();
            r.onloadend = () => res(r.result.split(',')[1]);
            r.onerror = rej;
            r.readAsDataURL(audioBlob);
          });
          const r = await fetch(GEM_API + encodeURIComponent(apiKey), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [
              { text: 'A felhasználó jóváhagyást ad egy fejlesztésre. Ha igent mond (pl. igen, mehet, indítsd, oké), válaszolj KIZÁRÓLAG egy szóval: IGEN. Ha nemet mond (pl. nem, mégse, állj), válaszolj KIZÁRÓLAG egy szóval: NEM. Minden más esetben írd le, mit mondott.' },
              { inline_data: { mime_type: audioBlob.type || 'audio/mp4', data: b64 } }
            ] }] })
          });
          const d = await r.json();
          const ans = (d?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim().toUpperCase();
          if (ans === 'IGEN') return window.selfImprove('igen');
          if (ans === 'NEM') return window.selfImprove('nem');
        } catch (e) {}
      }
    }
    if (typeof _origSendAudio === 'function') return _origSendAudio(audioBlob);
  };
})();
