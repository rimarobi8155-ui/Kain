(function() {
  const GH_API = ['https:/', 'api.github' + '.com', 'repos/rimarobi8155-ui/Kain/contents'].join('/');
  const GEM_API = ['https:/', 'generativelanguage' + '.googleapis.com', 'v1beta/models/gemini-3.5-flash-lite:generateContent?key='].join('/');
  const MOD_BASE = 'app/src/main/assets/modules';

  async function ghGet(path, token) {
    const r = await fetch(GH_API + '/' + path + '?t=' + Date.now(), { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
    if (!r.ok) return null;
    const d = await r.json();
    return { sha: d.sha, text: decodeURIComponent(escape(atob(d.content.replace(/\s/g, '')))) };
  }

  async function ghPut(path, content, message, token, sha = null) {
    const body = { message, content: btoa(unescape(encodeURIComponent(content))) };
    if (sha) body.sha = sha;
    const r = await fetch(GH_API + '/' + path, { method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('GitHub mentési hiba: ' + path);
    return await r.json();
  }

  async function bootModules() {
    const ghToken = localStorage.getItem('kain_gh_token');
    if (!ghToken) return;
    const legacy = await ghGet(MOD_BASE + '/custom.js', ghToken);
    if (legacy && legacy.text) { try { new Function(legacy.text)(); } catch (e) {} }
    const regFile = await ghGet(MOD_BASE + '/registry.json', ghToken);
    if (!regFile) return;
    let registry = [];
    try { registry = JSON.parse(regFile.text); } catch (e) { return; }
    window.KainModules = {};
    for (const mod of registry) {
      if (!mod.active) continue;
      try {
        const modFile = await ghGet(mod.path, ghToken);
        const testFile = mod.testPath ? await ghGet(mod.testPath, ghToken) : null;
        if (!modFile) continue;
        const memKey = 'kain_mem_' + mod.id;
        const modMemory = {
          get: () => { try { return JSON.parse(localStorage.getItem(memKey) || '{}'); } catch (e) { return {}; } },
          set: (val) => localStorage.setItem(memKey, JSON.stringify(val))
        };
        new Function('KainMemory', modFile.text)(modMemory);
        if (testFile && testFile.text) {
          const ok = await new Function('KainMemory', testFile.text)(modMemory);
          if (ok === false) throw new Error('Önteszt sikertelen');
        }
        window.KainModules[mod.id] = { status: 'OK', name: mod.name };
      } catch (err) { window.KainModules[mod.id] = { status: 'ERROR', error: err.message }; }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootModules);
  else bootModules();
    window.KainEvolver = {
    pendingGoal: null,
    getBackupHistory() { try { return JSON.parse(localStorage.getItem('kain_backup_history') || '[]'); } catch (e) { return []; } },
    saveBackup(path, content, sha) {
      try {
        const h = this.getBackupHistory();
        h.unshift({ time: new Date().toLocaleString('hu-HU'), path, content, sha });
        if (h.length > 15) h.pop();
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
        const cur = await ghGet(last.path, ghToken);
        await ghPut(last.path, last.content, 'KAIN visszaállítás: ' + last.path, ghToken, cur ? cur.sha : null);
        addMsg('Sikeres visszaállítás! Indítsd újra az appot.', 'kain');
      } catch (e) { addMsg('Hiba: ' + e.message, 'kain'); }
    },
    askConfirmation(goal) {
      const g = (goal || '').trim();
      if (!g) return addMsg('Nem adtál meg feladatot.', 'kain');
      this.pendingGoal = g;
      addMsg('Fejlesztési terv: „' + g + '”. Külön mappába, saját memóriával és teszttel készítem el. Elindítsam? (Mondd/írd: Igen — vagy Mégse)', 'kain');
    },
    async execute(goal, isConfirmed = false) {
      if (!isConfirmed) return this.askConfirmation(goal);
      const gKey = localStorage.getItem('kain_gemini_key');
      const ghToken = localStorage.getItem('kain_gh_token');
      if (!gKey || !ghToken) return addMsg('Hiányzik a Gemini API kulcs vagy a GitHub token!', 'kain');
      this.pendingGoal = null;
      addMsg('Modul tervezése, elkülönítése és tesztírás: ' + goal, 'kain');
      if (typeof setFaceState === 'function') setFaceState('thinking', 'KAIN architektúra...');
      try {
        const idxFile = await ghGet('app/src/main/assets/index.html', ghToken);
        if (!idxFile) throw new Error('Nem olvasható az index.html');
        const bodyPart = idxFile.text.includes('<body') ? idxFile.text.substring(idxFile.text.indexOf('<body')) : idxFile.text;
        const regFile = await ghGet(MOD_BASE + '/registry.json', ghToken);
        let registry = [];
        if (regFile) {
          this.saveBackup(MOD_BASE + '/registry.json', regFile.text, regFile.sha);
          try { registry = JSON.parse(regFile.text); } catch (e) { registry = []; }
        }
        const existingList = registry.map(m => `${m.id} (${m.name})`).join(', ') || 'még nincs';
        const archPrompt = `Te KAIN szoftverarchitektje vagy. Új feladat: "${goal}". Meglévő modulok: [${existingList}]. SZABÁLYOK: Készíts külön modult a "${MOD_BASE}/<modul_id>/" mappába! Az index.html-t NEM módosíthatod! A modul megkapja a "KainMemory" objektumot (KainMemory.get() és KainMemory.set(obj)), ezt használd adatok mentésére! NE használj DOMContentLoaded eseményt! Írj egy önellenőrző tesztet is, ami "return true;"-t ad vissza, ha hibátlan, különben "return false;". Válaszolj KIZÁRÓLAG ebben a pontos címkés formátumban, semmi más szöveggel:\n<ID>angol_kisbetus_azonosito</ID>\n<NAME>Rövid magyar név</NAME>\n<DESC>Rövid leírás</DESC>\n<CODE>\ntiszta JS kód\n</CODE>\n<TEST>\ntiszta JS teszt kód\n</TEST>`;
        const cRes = await fetch(GEM_API + encodeURIComponent(gKey), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: archPrompt + '\n\nIndex törzs:\n' + bodyPart.substring(0, 14000) }] }], generationConfig: { maxOutputTokens: 65536 } }) });
        const cData = await cRes.json();
        if (cData.error) throw new Error('Gemini hiba: ' + cData.error.message);
        const raw = cData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const getTag = (tag) => { const m = raw.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i')); return m ? m[1].trim() : ''; };
        const rawId = getTag('ID');
        const modName = getTag('NAME') || 'Új modul';
        const modDesc = getTag('DESC') || goal;
        const modCode = getTag('CODE').replace(/^```(javascript|js)?\s*/i, '').replace(/```\s*$/i, '').trim();
        const testCode = getTag('TEST').replace(/^```(javascript|js)?\s*/i, '').replace(/```\s*$/i, '').trim() || 'return true;';
        if (!rawId || !modCode) throw new Error('Hiányos modulválasz érkezett a modelltől.');
        const modId = rawId.replace(/[^a-z0-9_]/gi, '_').toLowerCase();
        const modPath = `${MOD_BASE}/${modId}/index.js`;
        const testPath = `${MOD_BASE}/${modId}/test.js`;
        new Function('KainMemory', modCode);
        new Function('KainMemory', testCode);
        const prevMod = await ghGet(modPath, ghToken);
        if (prevMod) this.saveBackup(modPath, prevMod.text, prevMod.sha);
        await ghPut(modPath, modCode, `KAIN modul (${modId}): ${modName}`, ghToken, prevMod ? prevMod.sha : null);
        const prevTest = await ghGet(testPath, ghToken);
        await ghPut(testPath, testCode, `KAIN teszt (${modId})`, ghToken, prevTest ? prevTest.sha : null);
        const idx = registry.findIndex(m => m.id === modId);
        const entry = { id: modId, name: modName, description: modDesc, path: modPath, testPath: testPath, active: true, updated: new Date().toLocaleString('hu-HU') };
        if (idx >= 0) registry[idx] = entry; else registry.push(entry);
        await ghPut(MOD_BASE + '/registry.json', JSON.stringify(registry, null, 2), `KAIN jegyzék: ${modId}`, ghToken, regFile ? regFile.sha : null);
        addMsg(`Kész! Létrehoztam a különálló „${modName}” modult (${modPath}), saját memóriával és önteszttel. Indítsd újra az appot!`, 'kain');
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

  function protectHooks() {
    if (typeof window.sendCmd === 'function' && !window.sendCmd._kainProtected) {
      const _origSendCmd = window.sendCmd;
      const wrappedCmd = async function(overrideText) {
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
        return _origSendCmd(overrideText);
      };
      wrappedCmd._kainProtected = true;
      window.sendCmd = wrappedCmd;
    }

    if (typeof window.sendAudioToGemini === 'function' && !window.sendAudioToGemini._kainProtected) {
      const _origSendAudio = window.sendAudioToGemini;
      const wrappedAudio = async function(audioBlob) {
        if (window.KainEvolver.pendingGoal) {
          const apiKey = localStorage.getItem('kain_gemini_key');
          if (apiKey) {
            addMsg('[Hangválasz ellenőrzése...]', 'user');
            setFaceState('thinking', 'Jóváhagyás ellenőrzése...');
            try {
              const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onloadend = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(audioBlob); });
              const r = await fetch(GEM_API + encodeURIComponent(apiKey), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: 'A felhasználó jóváhagyást ad. Ha igent mond (igen, mehet, indítsd, oké), válaszolj KIZÁRÓLAG: IGEN. Ha nemet mond (nem, mégse, állj), válaszolj KIZÁRÓLAG: NEM.' }, { inline_data: { mime_type: audioBlob.type || 'audio/mp4', data: b64 } }] }] }) });
              const d = await r.json();
              const ans = (d?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim().toUpperCase();
              if (ans === 'IGEN') return window.selfImprove('igen');
              if (ans === 'NEM') return window.selfImprove('nem');
            } catch (e) {}
          }
        }
        return _origSendAudio(audioBlob);
      };
      wrappedAudio._kainProtected = true;
      window.sendAudioToGemini = wrappedAudio;
    }
  }

  protectHooks();
  window.addEventListener('load', protectHooks);
  setInterval(protectHooks, 1500);
})();

