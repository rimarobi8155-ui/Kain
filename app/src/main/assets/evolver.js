(function() {
  const REPO_API = 'https://api.github.com/repos/rimarobi8155-ui/Kain';
  const GH_API = REPO_API + '/contents';
  const GEM_MODELS = ['gemini-3.5-flash-lite'];
  const MOD_BASE = 'app/src/main/assets/modules';
  const INDEX_PATH = 'app/src/main/assets/index.html';
  const PROTECTED = { core_brain: true, voice_io: true, guardian_shield: true };
  const SNAPSHOT_KEY = 'kain_last_module_snapshot_v1';

  function diagLog(tag, data) {
    try {
      if (window.KainDiag && typeof window.KainDiag.log === 'function') {
        window.KainDiag.log(tag, data || {});
      }
    } catch (e) {}
  }

  function say(msg) {
    if (typeof window.addMsg === 'function') window.addMsg(msg, 'kain');
  }

  function getWorkBranch() {
    const raw = (localStorage.getItem('kain_work_branch') || 'Clean-base').trim();
    return raw.toLowerCase() === 'clean-base' ? 'Clean-base' : raw;
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    const clean = String(b64 || '').replace(/\s+/g, '');
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  async function callGemini(apiKey, promptText, isJson) {
    let lastErr = 'Gemini szerver hiba';
    for (let i = 0; i < GEM_MODELS.length; i++) {
      const model = GEM_MODELS[i];
      // Interactions API first
      try {
        const iBody = { model: model, input: promptText, store: false };
        if (isJson) iBody.response_format = { type: 'text', mime_type: 'application/json' };
        const iRes = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/interactions?key=' + encodeURIComponent(apiKey),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(iBody)
          }
        );
        const iData = await iRes.json();
        let iText = iData && iData.output_text;
        if (!iText && iData && Array.isArray(iData.steps)) {
          for (let s = iData.steps.length - 1; s >= 0; s--) {
            const st = iData.steps[s];
            if (st && st.type === 'model_output' && Array.isArray(st.content)) {
              const joined = st.content
                .filter(function(c) { return c && c.type === 'text' && c.text; })
                .map(function(c) { return c.text; })
                .join('');
              if (joined) { iText = joined; break; }
            }
          }
        }
        if (iRes.ok && typeof iText === 'string' && iText.trim()) return iText.trim();
        lastErr = (iData && iData.error && iData.error.message) || ('Gemini HTTP ' + iRes.status);
      } catch (e) {
        lastErr = e.message;
      }

      // REST generateContent fallback
      try {
        const genCfg = { maxOutputTokens: 16384 };
        if (isJson) genCfg.responseMimeType = 'application/json';
        const r = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(apiKey),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }], generationConfig: genCfg })
          }
        );
        const d = await r.json();
        const txt = d && d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts && d.candidates[0].content.parts[0] && d.candidates[0].content.parts[0].text;
        if (r.ok && txt) return txt.trim();
        lastErr = (d && d.error && d.error.message) || ('Gemini HTTP ' + r.status);
      } catch (e) {
        lastErr = e.message;
      }
    }
    throw new Error(lastErr);
  }

  async function ghGet(path, token, branch) {
    const targetBranch = branch || getWorkBranch();
    const r = await fetch(GH_API + '/' + path + '?ref=' + encodeURIComponent(targetBranch) + '&t=' + Date.now(), {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.v3+json' },
      cache: 'no-store'
    });
    if (!r.ok) return null;
    const d = await r.json();
    return { sha: d.sha, text: base64ToUtf8(d.content) };
  }

  async function ghPut(path, content, message, token, sha, branch) {
    const targetBranch = branch || getWorkBranch();
    const body = { message: message, content: utf8ToBase64(content), branch: targetBranch };
    if (sha) body.sha = sha;
    const r = await fetch(GH_API + '/' + path, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        Accept: 'application/vnd.github.v3+json'
      },
      body: JSON.stringify(body)
    });
    if (!r.ok) {
      let msg = 'GitHub HTTP ' + r.status;
      try {
        const d = await r.json();
        if (d && d.message) msg = d.message;
      } catch (e) {}
      throw new Error('GitHub mentési hiba (' + path + '): ' + msg);
    }
    return await r.json();
  }

  async function bootModules() {
    const ghToken = (localStorage.getItem('kain_gh_token') || '').trim();
    if (!ghToken) return;
    const regFile = await ghGet(MOD_BASE + '/registry.json', ghToken, getWorkBranch());
    if (!regFile) return;
    let registry = [];
    try { registry = JSON.parse(regFile.text); } catch (e) { return; }
    if (!Array.isArray(registry) || !registry.length) return;
    window.KainModules = {};
    for (let i = 0; i < registry.length; i++) {
      const mod = registry[i];
      if (!mod || !mod.active || !mod.id || !mod.path) continue;
      try {
        const modFile = await ghGet(mod.path, ghToken, getWorkBranch());
        if (!modFile) continue;
        const memKey = 'kain_mem_' + mod.id;
        const modMemory = {
          get: function() { try { return JSON.parse(localStorage.getItem(memKey) || '{}'); } catch (e) { return {}; } },
          set: function(val) { try { localStorage.setItem(memKey, JSON.stringify(val)); } catch (e) {} }
        };
        new Function('KainMemory', modFile.text)(modMemory);
        window.KainModules[mod.id] = { status: 'OK', name: mod.name || mod.id };
      } catch (err) {
        window.KainModules[mod.id] = { status: 'ERROR', error: err.message };
        diagLog('module_boot_err', { id: mod.id, msg: err.message });
      }
    }
  }

  window.KainEvolver = {
    pendingGoal: null,

    async createCleanClone() {
      const ghToken = (localStorage.getItem('kain_gh_token') || '').trim();
      if (!ghToken) return say('Add meg a GitHub tokent a Modulok fülön!');
      say('Tiszta műhely-ág (Clean-base) szinkronizálása...');
      try {
        const refRes = await fetch(REPO_API + '/git/ref/heads/main?t=' + Date.now(), {
          headers: { Authorization: 'Bearer ' + ghToken, Accept: 'application/vnd.github.v3+json' }
        });
        if (!refRes.ok) throw new Error('Nem sikerült elérni a main ágat.');
        const refData = await refRes.json();
        const mainSha = refData.object.sha;

        const createRes = await fetch(REPO_API + '/git/refs', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + ghToken,
            'Content-Type': 'application/json',
            Accept: 'application/vnd.github.v3+json'
          },
          body: JSON.stringify({ ref: 'refs/heads/Clean-base', sha: mainSha })
        });
        if (!createRes.ok) {
          const patchRes = await fetch(REPO_API + '/git/refs/heads/Clean-base', {
            method: 'PATCH',
            headers: {
              Authorization: 'Bearer ' + ghToken,
              'Content-Type': 'application/json',
              Accept: 'application/vnd.github.v3+json'
            },
            body: JSON.stringify({ sha: mainSha, force: true })
          });
          if (!patchRes.ok) throw new Error('Nem sikerült frissíteni a Clean-base ágat.');
        }
        localStorage.setItem('kain_work_branch', 'Clean-base');
        diagLog('evolver_clone_ok', { branch: 'Clean-base' });
        say('Kész! A Clean-base munkaág szinkronizálva. A main ág érintetlen.');
      } catch (e) {
        diagLog('evolver_clone_err', { msg: e.message });
        say('Másolat hiba: ' + e.message);
      }
    },

    async promoteCloneToMain() {
      const ghToken = (localStorage.getItem('kain_gh_token') || '').trim();
      if (!ghToken) return say('Add meg a GitHub tokent a Modulok fülön!');
      say('Clean-base ág élesítése (main)...');
      try {
        const refRes = await fetch(REPO_API + '/git/ref/heads/Clean-base?t=' + Date.now(), {
          headers: { Authorization: 'Bearer ' + ghToken, Accept: 'application/vnd.github.v3+json' }
        });
        if (!refRes.ok) throw new Error('Nem található a Clean-base ág.');
        const refData = await refRes.json();
        const cleanSha = refData.object.sha;

        const patchRes = await fetch(REPO_API + '/git/refs/heads/main', {
          method: 'PATCH',
          headers: {
            Authorization: 'Bearer ' + ghToken,
            'Content-Type': 'application/json',
            Accept: 'application/vnd.github.v3+json'
          },
          body: JSON.stringify({ sha: cleanSha, force: true })
        });
        if (!patchRes.ok) throw new Error('Nem sikerült frissíteni a main ágat.');
        localStorage.setItem('kain_work_branch', 'Clean-base');
        diagLog('evolver_promote_ok', {});
        say('Kész! A Clean-base ág átkerült a main ágra, elindult az APK build.');
      } catch (e) {
        diagLog('evolver_promote_err', { msg: e.message });
        say('Élesítési hiba: ' + e.message);
      }
    },

    async rollbackLastModule() {
      const ghToken = (localStorage.getItem('kain_gh_token') || '').trim();
      if (!ghToken) return say('Add meg a GitHub tokent a visszaállításhoz!');
      let snap = null;
      try { snap = JSON.parse(localStorage.getItem(SNAPSHOT_KEY) || 'null'); } catch (e) {}
      if (!snap || !snap.id || !snap.path) {
        return say('Nincs mentett előző modulállapot — használd alább a korábbi index.html verziókat.');
      }
      if (PROTECTED[snap.id]) return say('Védett alapmodul nem állítható vissza innen.');
      const branch = snap.branch || getWorkBranch();
      try {
        if (snap.previousCode && !snap.wasNew) {
          const cur = await ghGet(snap.path, ghToken, branch);
          await ghPut(snap.path, snap.previousCode, 'KAIN modul visszaállítás: ' + snap.id, ghToken, cur ? cur.sha : null, branch);
        } else if (snap.wasNew) {
          const regFile = await ghGet(MOD_BASE + '/registry.json', ghToken, branch);
          if (regFile) {
            const parsed = JSON.parse(regFile.text);
            if (Array.isArray(parsed)) {
              const next = parsed.filter(function(m) { return m.id !== snap.id; });
              await ghPut(MOD_BASE + '/registry.json', JSON.stringify(next, null, 2), 'KAIN visszaállítás (eltávolítva): ' + snap.id, ghToken, regFile.sha, branch);
            }
          }
        }
        localStorage.removeItem(SNAPSHOT_KEY);
        diagLog('evolver_rollback_ok', { id: snap.id });
        say('Sikeresen visszaállítottam a(z) „' + snap.id + '” modult.');
      } catch (e) {
        diagLog('evolver_rollback_err', { msg: e.message });
        say('Modul visszaállítási hiba: ' + e.message);
      }
    },

    async cleanIndexHtml(goal) {
      const gKey = (localStorage.getItem('kain_gemini_key') || '').trim();
      const ghToken = (localStorage.getItem('kain_gh_token') || '').trim();
      if (!gKey || !ghToken) return say('Hiányzik a Gemini kulcs vagy GitHub token!');
      const branch = getWorkBranch();
      say('Alapfelület (index.html) tisztítása (' + branch + '): ' + goal);
      if (typeof window.setFaceState === 'function') window.setFaceState('thinking', 'Alapváz tisztítása...');
      try {
        const idxFile = await ghGet(INDEX_PATH, ghToken, branch);
        if (!idxFile) throw new Error('Nem található az index.html');
        const prompt = [
          'Módosítsd ezt az index.html fájlt úgy, hogy tisztán teljesítse ezt a célt: "' + goal + '".',
          'SZABÁLYOK:',
          '1. Tartsd meg az összes alapvető hidat (AndroidAudio, KainAndroidBridge, KainNotes, KainDiag, KainVoiceIO) és a végén a <script src="evolver.js"></script> betöltést.',
          '2. Ne használj display:none elrejtést törlés helyett.',
          '3. Csak a teljes, érvényes HTML kódot add vissza markdown jelölők nélkül.',
          '',
          idxFile.text
        ].join('\n');
        let newHtml = await callGemini(gKey, prompt, false);
        newHtml = newHtml.replace(/^```(?:html)?\s*/i, '').replace(/\s*```$/i, '').trim();
        if (newHtml.indexOf('</html>') === -1) throw new Error('Érvénytelen HTML válasz.');
        await ghPut(INDEX_PATH, newHtml, 'KAIN alapváz frissítés: ' + goal, ghToken, idxFile.sha, branch);
        say('Kész! Az index.html frissült a(z) ' + branch + ' ágon.');
      } catch (e) {
        say('Tisztítási hiba: ' + e.message);
      } finally {
        if (typeof window.setFaceState === 'function') window.setFaceState(null, 'Koppints a beszédhez');
      }
    },

    askConfirmation(goal) {
      const g = String(goal || '').trim();
      if (!g) return say('Nem adtál meg feladatot.');
      this.pendingGoal = g;
      say('Fejlesztési terv (' + getWorkBranch() + '): „' + g + '”. Elindítsam? (Igen / Mégse)');
    },

    async execute(goal, isConfirmed) {
      if (!isConfirmed) return this.askConfirmation(goal);
      this.pendingGoal = null;
      const g = String(goal || '').trim();
      const low = g.toLowerCase();
      if (low.indexOf('index.html') !== -1 || low.indexOf('alapváz') !== -1) {
        return this.cleanIndexHtml(g);
      }

      const gKey = (localStorage.getItem('kain_gemini_key') || '').trim();
      const ghToken = (localStorage.getItem('kain_gh_token') || '').trim();
      if (!gKey || !ghToken) return say('Hiányzik a Gemini kulcs vagy GitHub token!');
      const branch = getWorkBranch();
      say('Új modul készítése (' + branch + '): ' + g);
      if (typeof window.setFaceState === 'function') window.setFaceState('thinking', 'Modul építése...');
      try {
        const regFile = await ghGet(MOD_BASE + '/registry.json', ghToken, branch);
        let registry = [];
        if (regFile) {
          try { registry = JSON.parse(regFile.text); } catch (e) { registry = []; }
        }
        const existingList = registry.map(function(m) { return m.id + ': ' + m.description; }).join('\n') || 'még nincs';
        const archPrompt = [
          'Te KAIN moduláris építésze vagy. Cél: "' + g + '".',
          'Meglévő modulok:\n' + existingList,
          'SZABÁLYOK:',
          '1. Soha ne használd a core_brain, voice_io vagy guardian_shield azonosítókat.',
          '2. Tiszta, önálló, hibamentes JS kódot írj DOMContentLoaded nélkül.',
          '3. Válaszolj kizárólag JSON objektummal: {"id":"modul_id","name":"Magyar név","desc":"Rövid leírás","code":"tiszta JS kód"}'
        ].join('\n');
        const rawJson = await callGemini(gKey, archPrompt, true);
        const parsed = JSON.parse(rawJson.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim());
        const modId = String(parsed.id || '').replace(/[^a-z0-9_]/gi, '_').toLowerCase();
        const modName = String(parsed.name || 'Bővítő modul').trim();
        const modDesc = String(parsed.desc || g).trim();
        const modCode = String(parsed.code || '').trim();
        if (!modId || PROTECTED[modId] || modCode.length < 20) {
          throw new Error('Védett vagy hiányos modulválasz.');
        }

        // Syntax check before saving
        new Function('KainMemory', modCode);
        const modPath = MOD_BASE + '/' + modId + '/index.js';
        const prevMod = await ghGet(modPath, ghToken, branch);

        try {
          localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({
            id: modId,
            path: modPath,
            branch: branch,
            previousCode: prevMod ? prevMod.text : null,
            wasNew: !prevMod
          }));
        } catch (e) {}

        await ghPut(modPath, modCode, 'KAIN modul (' + modId + '): ' + modName, ghToken, prevMod ? prevMod.sha : null, branch);
        const idx = registry.findIndex(function(m) { return m.id === modId; });
        const entry = {
          id: modId,
          name: modName,
          description: modDesc,
          path: modPath,
          active: true,
          updated: new Date().toLocaleString('hu-HU')
        };
        if (idx >= 0) registry[idx] = entry;
        else registry.push(entry);
        await ghPut(MOD_BASE + '/registry.json', JSON.stringify(registry, null, 2), 'KAIN jegyzék: ' + modId, ghToken, regFile ? regFile.sha : null, branch);
        diagLog('evolver_module_ok', { id: modId });
        say('Kész! A(z) „' + modName + '” modul mentve (' + branch + '). Indítsd újra az appot!');
      } catch (e) {
        diagLog('evolver_module_err', { msg: e.message });
        say('Fejlesztés leállítva: ' + e.message);
      } finally {
        if (typeof window.setFaceState === 'function') window.setFaceState(null, 'Koppints a beszédhez');
      }
    }
  };

  window.selfImprove = function(goal) {
    const g = String(goal || '').toLowerCase().trim();
    if (g.indexOf('másolat') !== -1 || g.indexOf('klón készít') !== -1) return window.KainEvolver.createCleanClone();
    if (g.indexOf('élesre') !== -1 || g.indexOf('klónozd át') !== -1) return window.KainEvolver.promoteCloneToMain();
    if (window.KainEvolver.pendingGoal) {
      if (/\b(igen|indítsd|indítsa|jóváhagy|mehet)\b/.test(g)) return window.KainEvolver.execute(window.KainEvolver.pendingGoal, true);
      if (/\b(nem|mégse|töröld|állj)\b/.test(g)) { window.KainEvolver.pendingGoal = null; return say('Elvetve.'); }
    }
    window.KainEvolver.askConfirmation(goal);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootModules);
  else bootModules();
  diagLog('evolver_ready', { branch: getWorkBranch() });
})();
