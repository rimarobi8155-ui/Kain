(function() {
  const REPO_API = ['https:/', 'api.github' + '.com', 'repos/rimarobi8155-ui/Kain'].join('/');
  const GH_API = REPO_API + '/contents';
  const GEM_MODELS = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.5-flash-lite'];
  const MOD_BASE = 'app/src/main/assets/modules';

  async function callGemini(apiKey, parts, isJson = false) {
    let lastErr = 'Gemini szerver hiba';
    for (const model of GEM_MODELS) {
      try {
        const url = ['https:/', 'generativelanguage' + '.googleapis.com', `v1beta/models/${model}:generateContent?key=`].join('/') + encodeURIComponent(apiKey);
        const genCfg = { maxOutputTokens: 16384 };
        if (isJson) genCfg.responseMimeType = 'application/json';
        if (model.includes('2.5-flash') && !model.includes('lite')) genCfg.thinkingConfig = { thinkingBudget: 0 };
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts }], generationConfig: genCfg }) });
        const d = await r.json();
        const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (r.ok && txt) return txt;
        lastErr = d?.error?.message || ('HTTP ' + r.status);
      } catch (e) { lastErr = e.message; }
    }
    throw new Error(lastErr);
  }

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

  async function ghDelete(path, message, token) {
    const cur = await ghGet(path, token);
    if (!cur) return false;
    const r = await fetch(GH_API + '/' + path, { method: 'DELETE', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ message, sha: cur.sha }) });
    return r.ok;
  }

  async function bootModules() {
    const ghToken = localStorage.getItem('kain_gh_token');
    if (!ghToken) return;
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
    ghDelete,
    getBackupHistory() { try { return JSON.parse(localStorage.getItem('kain_backup_history') || '[]'); } catch (e) { return []; } },
    saveBackup(path, content, sha) {
      try {
        const h = this.getBackupHistory().filter(item => item.path !== path);
        h.unshift({ time: new Date().toLocaleString('hu-HU'), path, content, sha });
        if (h.length > 5) h.pop();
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
    async cleanupOldFiles() {
      const ghToken = localStorage.getItem('kain_gh_token');
      if (!ghToken) return addMsg('Add meg a GitHub tokent!', 'kain');
      addMsg('Nagytakarítás indítása: régi és kallódó modulok törlése...', 'kain');
      if (typeof setFaceState === 'function') setFaceState('thinking', 'KAIN takarítás...');
      try {
        const treeRes = await fetch(REPO_API + '/git/trees/main?recursive=1&t=' + Date.now(), { headers: { Authorization: 'Bearer ' + ghToken }, cache: 'no-store' });
        if (!treeRes.ok) throw new Error('Nem sikerült lekérni a fájlokat.');
        const treeData = await treeRes.json();
        const allFiles = (treeData.tree || []).filter(item => item.type === 'blob').map(item => item.path);

        const keepFolders = ['ui_hud', 'voice_engine', 'smart_notes', 'intent_brain'];
        const toDelete = allFiles.filter(p => {
          if (p === 'app/src/main/assets/kain-evolve.js') return true;
          if (!p.startsWith(MOD_BASE + '/')) return false;
          if (p === MOD_BASE + '/registry.json') return false;
          const rel = p.slice(MOD_BASE.length + 1);
          const folder = rel.split('/')[0];
          return !keepFolders.includes(folder);
        });

        let deletedCount = 0;
        for (const path of toDelete) {
          const ok = await ghDelete(path, 'KAIN nagytakarítás: felesleges fájl törlése (' + path + ')', ghToken);
          if (ok) deletedCount++;
        }

        const regFile = await ghGet(MOD_BASE + '/registry.json', ghToken);
        await ghPut(MOD_BASE + '/registry.json', '[]', 'KAIN jegyzék alaphelyzetbe állítása', ghToken, regFile ? regFile.sha : null);
        localStorage.removeItem('kain_backup_history');

        addMsg(`Nagytakarítás kész! ${deletedCount} db felesleges/kallódó fájlt töröltem a GitHubról, és alaphelyzetbe állítottam a jegyzéket.`, 'kain');
      } catch (e) {
        addMsg('Takarítási hiba: ' + e.message, 'kain');
      } finally {
        if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez');
      }
    },
    async runSystemAudit() {
      const gKey = localStorage.getItem('kain_gemini_key');
      const ghToken = localStorage.getItem('kain_gh_token');
      if (!gKey || !ghToken) return addMsg('Hiányzik a Gemini API kulcs vagy a GitHub token!', 'kain');
      addMsg('Teljes projekt-audit indítása...', 'kain');
      if (typeof setFaceState === 'function') setFaceState('thinking', 'KAIN rendszeraudit...');
      try {
        const treeRes = await fetch(REPO_API + '/git/trees/main?recursive=1&t=' + Date.now(), { headers: { Authorization: 'Bearer ' + ghToken }, cache: 'no-store' });
        const treeData = await treeRes.json();
        const allFiles = (treeData.tree || []).filter(item => item.type === 'blob').map(item => item.path);
        const regFile = await ghGet(MOD_BASE + '/registry.json', ghToken);
        const auditPrompt = `Készíts rövid SYSTEM_AUDIT.md dokumentumot magyarul a repó fájljairól:\n${allFiles.join('\n')}\nRegistry:\n${regFile ? regFile.text : '[]'}`;
        const auditMd = await callGemini(gKey, [{ text: auditPrompt }], false);
        const prevAudit = await ghGet('SYSTEM_AUDIT.md', ghToken);
        await ghPut('SYSTEM_AUDIT.md', auditMd, 'KAIN Rendszer Audit frissítése', ghToken, prevAudit ? prevAudit.sha : null);
        addMsg('Kész! Frissítettem a SYSTEM_AUDIT.md fájlt.', 'kain');
      } catch (e) { addMsg('Audit hiba: ' + e.message, 'kain'); }
      finally { if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez'); }
    },
    askConfirmation(goal) {
      const g = (goal || '').trim();
      if (!g) return addMsg('Nem adtál meg feladatot.', 'kain');
      this.pendingGoal = g;
      addMsg('Fejlesztési terv: „' + g + '”. Megvizsgálom a meglévő mappákat, és a megfelelő modulba rendezve készítem el. Elindítsam? (Mondd/írd: Igen — vagy Mégse)', 'kain');
    },
    async execute(goal, isConfirmed = false) {
      if (!isConfirmed) return this.askConfirmation(goal);
      const gKey = localStorage.getItem('kain_gemini_key');
      const ghToken = localStorage.getItem('kain_gh_token');
      if (!gKey || !ghToken) return addMsg('Hiányzik a Gemini API kulcs vagy a GitHub token!', 'kain');
      this.pendingGoal = null;
      addMsg('Architektúra ellenőrzése és modul építése: ' + goal, 'kain');
      if (typeof setFaceState === 'function') setFaceState('thinking', 'KAIN architektúra...');
      try {
        const regFile = await ghGet(MOD_BASE + '/registry.json', ghToken);
        let registry = [];
        if (regFile) {
          this.saveBackup(MOD_BASE + '/registry.json', regFile.text, regFile.sha);
          try { registry = JSON.parse(regFile.text); } catch (e) { registry = []; }
        }
        const existingList = registry.map(m => `${m.id}: ${m.description}`).join('\n') || 'még nincs';
        const archPrompt = `Te KAIN rendszerező szoftverarchitektje vagy. Cél: "${goal}". Meglévő modulok:\n${existingList}\nSZABÁLYOK: Ha a cél meglévő modul témája, használd annak ID-ját, NE hozz létre új mappát! Az index.html-t NE módosítsd! NE használj DOMContentLoaded eseményt! Válaszolj KIZÁRÓLAG JSON objektummal: {"id":"modul_id","name":"Magyar név","desc":"Rövid leírás","code":"tiszta JS kód","test":"return true;"}`;

        const rawJson = await callGemini(gKey, [{ text: archPrompt }], true);
        const parsed = JSON.parse(rawJson.replace(/^```(json)?\s*/i, '').replace(/```\s*$/i, '').trim());
        const modId = (parsed.id || '').replace(/[^a-z0-9_]/gi, '_').toLowerCase();
        const modName = parsed.name || 'Modul';
        const modDesc = parsed.desc || goal;
        const modCode = (parsed.code || '').trim();
        const testCode = (parsed.test || 'return true;').trim();
        if (!modId || !modCode) throw new Error('Hiányos modulválasz érkezett a modelltől.');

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
        addMsg(`Kész! A(z) „${modName}” modult a(z) ${modPath} helyre rendeztem. Indítsd újra az appot!`, 'kain');
      } catch (e) { addMsg('Fejlesztés leállítva: ' + e.message, 'kain'); }
      finally { if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez'); }
    }
  };

  window.selfImprove = async function(goal) {
    const g = (goal || '').toLowerCase().trim();
    if (g.includes('takarítás') || g.includes('takaritas')) return window.KainEvolver.cleanupOldFiles();
    if (g.includes('audit')) return window.KainEvolver.runSystemAudit();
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
              const ans = (await callGemini(apiKey, [{ text: 'Ha igent mond (igen, mehet, indítsd), válaszolj: IGEN. Ha nemet: NEM.' }, { inline_data: { mime_type: audioBlob.type || 'audio/mp4', data: b64 } }], false)).trim().toUpperCase();
              if (ans.includes('IGEN')) return window.selfImprove('igen');
              if (ans.includes('NEM')) return window.selfImprove('nem');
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
