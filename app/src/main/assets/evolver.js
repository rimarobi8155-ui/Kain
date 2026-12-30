(function() {
  const REPO_API = ['https:/', 'api.github' + '.com', 'repos/rimarobi8155-ui/Kain'].join('/');
  const GH_API = REPO_API + '/contents';
  const GEM_MODELS = ['gemini-2.5-flash-lite', 'gemini-2.5-flash'];
  const MOD_BASE = 'app/src/main/assets/modules';
  const INDEX_PATH = 'app/src/main/assets/index.html';

  function getWorkBranch() {
    return localStorage.getItem('kain_work_branch') || 'main';
  }

  async function callGemini(apiKey, parts, isJson = false) {
    let lastErr = 'Gemini szerver hiba';
    for (const model of GEM_MODELS) {
      try {
        const url = ['https:/', 'generativelanguage' + '.googleapis.com', `v1beta/models/${model}:generateContent?key=`].join('/') + encodeURIComponent(apiKey);
        const genCfg = { maxOutputTokens: 32768 };
        if (isJson) genCfg.responseMimeType = 'application/json';
        if (model === 'gemini-2.5-flash') genCfg.thinkingConfig = { thinkingBudget: 0 };
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts }], generationConfig: genCfg }) });
        const d = await r.json();
        const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (r.ok && txt) return txt;
        lastErr = d?.error?.message || ('HTTP ' + r.status);
      } catch (e) { lastErr = e.message; }
    }
    throw new Error(lastErr);
  }

  async function ghGet(path, token, branch = getWorkBranch()) {
    const r = await fetch(`${GH_API}/${path}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
    if (!r.ok) return null;
    const d = await r.json();
    return { sha: d.sha, text: decodeURIComponent(escape(atob(d.content.replace(/\s/g, '')))) };
  }

  async function ghPut(path, content, message, token, sha = null, branch = getWorkBranch()) {
    const body = { message, content: btoa(unescape(encodeURIComponent(content))), branch };
    if (sha) body.sha = sha;
    const r = await fetch(`${GH_API}/${path}`, { method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('GitHub mentési hiba: ' + path);
    return await r.json();
  }

  async function bootModules() {
    const ghToken = localStorage.getItem('kain_gh_token');
    if (!ghToken) return;
    const regFile = await ghGet(MOD_BASE + '/registry.json', ghToken, getWorkBranch());
    if (!regFile) return;
    let registry = [];
    try { registry = JSON.parse(regFile.text); } catch (e) { return; }
    window.KainModules = {};
    for (const mod of registry) {
      if (!mod.active) continue;
      try {
        const modFile = await ghGet(mod.path, ghToken, getWorkBranch());
        if (!modFile) continue;
        const memKey = 'kain_mem_' + mod.id;
        const modMemory = {
          get: () => { try { return JSON.parse(localStorage.getItem(memKey) || '{}'); } catch (e) { return {}; } },
          set: (val) => localStorage.setItem(memKey, JSON.stringify(val))
        };
        new Function('KainMemory', modFile.text)(modMemory);
        window.KainModules[mod.id] = { status: 'OK', name: mod.name };
      } catch (err) { window.KainModules[mod.id] = { status: 'ERROR', error: err.message }; }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootModules);
  else bootModules();
  window.KainEvolver = {
    pendingGoal: null,

    async createCleanClone() {
      const ghToken = localStorage.getItem('kain_gh_token');
      if (!ghToken) return addMsg('Add meg a GitHub tokent!', 'kain');
      addMsg('Tiszta műhely-másolat (clean-base) létrehozása...', 'kain');
      try {
        const refRes = await fetch(`${REPO_API}/git/ref/heads/main?t=${Date.now()}`, { headers: { Authorization: 'Bearer ' + ghToken } });
        if (!refRes.ok) throw new Error('Nem sikerült elérni a main ágat.');
        const refData = await refRes.json();
        const mainSha = refData.object.sha;

        const createRes = await fetch(`${REPO_API}/git/refs`, {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + ghToken, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ref: 'refs/heads/clean-base', sha: mainSha })
        });
        if (!createRes.ok) {
          const patchRes = await fetch(`${REPO_API}/git/refs/heads/clean-base`, {
            method: 'PATCH',
            headers: { Authorization: 'Bearer ' + ghToken, 'Content-Type': 'application/json' },
            body: JSON.stringify({ sha: mainSha, force: true })
          });
          if (!patchRes.ok) throw new Error('Nem sikerült létrehozni a clean-base másolatot.');
        }
        localStorage.setItem('kain_work_branch', 'clean-base');
        addMsg('Kész! Elkészítettem a külön „clean-base” másolatot. Mostantól minden tisztítás és építés ezen a másolaton fut, az éles rendszer biztonságban van!', 'kain');
      } catch (e) { addMsg('Másolat hiba: ' + e.message, 'kain'); }
    },

    async promoteCloneToMain() {
      const ghToken = localStorage.getItem('kain_gh_token');
      if (!ghToken) return addMsg('Add meg a GitHub tokent!', 'kain');
      addMsg('Tiszta másolat átklónozása élesre (main)...', 'kain');
      try {
        const refRes = await fetch(`${REPO_API}/git/ref/heads/clean-base?t=${Date.now()}`, { headers: { Authorization: 'Bearer ' + ghToken } });
        if (!refRes.ok) throw new Error('Nincs még clean-base másolat!');
        const refData = await refRes.json();
        const cleanSha = refData.object.sha;

        const patchRes = await fetch(`${REPO_API}/git/refs/heads/main`, {
          method: 'PATCH',
          headers: { Authorization: 'Bearer ' + ghToken, 'Content-Type': 'application/json' },
          body: JSON.stringify({ sha: cleanSha, force: true })
        });
        if (!patchRes.ok) throw new Error('Nem sikerült frissíteni a main ágat.');
        localStorage.setItem('kain_work_branch', 'main');
        addMsg('Kész! A tiszta, rendezett rendszer sikeresen átklónozva élesre (main), és elindult az új APK építése!', 'kain');
      } catch (e) { addMsg('Klónozási hiba: ' + e.message, 'kain'); }
    },

    async cleanIndexHtml(goal) {
      const gKey = localStorage.getItem('kain_gemini_key');
      const ghToken = localStorage.getItem('kain_gh_token');
      if (!gKey || !ghToken) return addMsg('Hiányzik a Gemini kulcs vagy GitHub token!', 'kain');
      const branch = getWorkBranch();
      addMsg(`Alapfelület (index.html) maradéktalan tisztítása (${branch}): ${goal}`, 'kain');
      if (typeof setFaceState === 'function') setFaceState('thinking', 'Alapváz tisztítása...');
      try {
        const idxFile = await ghGet(INDEX_PATH, ghToken, branch);
        if (!idxFile) throw new Error('Nem található az index.html');
        const prompt = `Módosítsd ezt az index.html fájlt úgy, hogy maradéktalanul teljesítse ezt a célt: "${goal}".
SZIGORÚ SZABÁLYOK:
1. SOHA ne használj display:none elrejtést — amit el kell távolítani (pl. óra, régi beégetett hangrögzítő/beszéd/AI logika), azt MARADÉKTALANUL TÖRÖLD KI a HTML, CSS és JS részből is!
2. Tartsd meg a tiszta vizuális keretet (fejléc, #chat, #digitalFace, #faceStatusText, .actions-row, #cmdInput, képfeltöltés), a setFaceState, addMsg, refreshBridge, openAccSettings, setApiKey, setGhToken függvényeket, valamint a végén a <script src="evolver.js"></script> betöltést!
3. Csak a tiszta, teljes HTML kódot add vissza markdown jelölők nélkül.`;
        let newHtml = await callGemini(gKey, [{ text: `${prompt}\n\n${idxFile.text}` }], false);
        newHtml = newHtml.replace(/^```(html)?\s*/i, '').replace(/\s*```$/i, '').trim();
        if (!newHtml.includes('</html>')) throw new Error('Érvénytelen HTML válasz.');
        await ghPut(INDEX_PATH, newHtml, 'KAIN alapváz tisztítás: ' + goal, ghToken, idxFile.sha, branch);
        addMsg(`Kész! Az index.html maradéktalanul megtisztítva a(z) ${branch} másolaton!`, 'kain');
      } catch (e) { addMsg('Tisztítási hiba: ' + e.message, 'kain'); }
      finally { if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez'); }
    askConfirmation(goal) {
      const g = (goal || '').trim();
      if (!g) return addMsg('Nem adtál meg feladatot.', 'kain');
      this.pendingGoal = g;
      addMsg(`Fejlesztési terv (${getWorkBranch()}): „${g}”. Elindítsam? (Igen / Mégse)`, 'kain');
    },

    async execute(goal, isConfirmed = false) {
      if (!isConfirmed) return this.askConfirmation(goal);
      this.pendingGoal = null;
      const low = goal.toLowerCase();
      if (low.includes('index.html') || low.includes('alapváz') || low.includes('távolítsd el') || low.includes('töröld ki')) {
        return this.cleanIndexHtml(goal);
      }

      const gKey = localStorage.getItem('kain_gemini_key');
      const ghToken = localStorage.getItem('kain_gh_token');
      if (!gKey || !ghToken) return addMsg('Hiányzik a Gemini kulcs vagy GitHub token!', 'kain');
      const branch = getWorkBranch();
      addMsg(`Építőkocka készítése (${branch}): ${goal}`, 'kain');
      if (typeof setFaceState === 'function') setFaceState('thinking', 'Építőkocka építése...');
      try {
        const regFile = await ghGet(MOD_BASE + '/registry.json', ghToken, branch);
        let registry = [];
        if (regFile) { try { registry = JSON.parse(regFile.text); } catch (e) { registry = []; } }
        const existingList = registry.map(m => `${m.id}: ${m.description}`).join('\n') || 'még nincs';
        const archPrompt = `Te KAIN moduláris építésze vagy. Cél: "${goal}". Meglévő építőkockák:\n${existingList}\nSZABÁLYOK: Ha a cél meglévő modul témája, használd annak ID-ját! Tiszta, önálló, hibamentes JS kódot írj! NE használj DOMContentLoaded eseményt! Válaszolj KIZÁRÓLAG JSON objektummal: {"id":"modul_id","name":"Magyar név","desc":"Rövid leírás","code":"tiszta JS kód"}`;
        const rawJson = await callGemini(gKey, [{ text: archPrompt }], true);
        const parsed = JSON.parse(rawJson.replace(/^```(json)?\s*/i, '').replace(/```\s*$/i, '').trim());
        const modId = (parsed.id || '').replace(/[^a-z0-9_]/gi, '_').toLowerCase();
        const modName = parsed.name || 'Építőkocka';
        const modDesc = parsed.desc || goal;
        const modCode = (parsed.code || '').trim();
        if (!modId || !modCode) throw new Error('Hiányos modulválasz.');

        new Function('KainMemory', modCode);
        const modPath = `${MOD_BASE}/${modId}/index.js`;
        const prevMod = await ghGet(modPath, ghToken, branch);
        await ghPut(modPath, modCode, `KAIN építőkocka (${modId}): ${modName}`, ghToken, prevMod ? prevMod.sha : null, branch);

        const idx = registry.findIndex(m => m.id === modId);
        const entry = { id: modId, name: modName, description: modDesc, path: modPath, active: true, updated: new Date().toLocaleString('hu-HU') };
        if (idx >= 0) registry[idx] = entry; else registry.push(entry);
        await ghPut(MOD_BASE + '/registry.json', JSON.stringify(registry, null, 2), `KAIN jegyzék: ${modId}`, ghToken, regFile ? regFile.sha : null, branch);
        addMsg(`Kész! A(z) „${modName}” építőkocka a helyére került (${branch}). Indítsd újra az appot!`, 'kain');
      } catch (e) { addMsg('Fejlesztés leállítva: ' + e.message, 'kain'); }
      finally { if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez'); }
    }
  };

  window.selfImprove = async function(goal) {
    const g = (goal || '').toLowerCase().trim();
    if (g.includes('másolat') || g.includes('klón készít')) return window.KainEvolver.createCleanClone();
    if (g.includes('élesre') || g.includes('klónozd át')) return window.KainEvolver.promoteCloneToMain();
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
        if (/^(önállóan\s+)?fejleszd\s+magad:/i.test(raw)) {
          if (document.getElementById('cmdInput')) document.getElementById('cmdInput').value = '';
          if (typeof addMsg === 'function') addMsg(raw, 'user');
          return window.selfImprove(raw.replace(/^(önállóan\s+)?fejleszd\s+magad:/i, '').trim() || raw);
        }
        return _origSendCmd(overrideText);
      };
      wrappedCmd._kainProtected = true;
      window.sendCmd = wrappedCmd;
    }
  }

  protectHooks();
  window.addEventListener('load', protectHooks);
  setInterval(protectHooks, 1500);
})();
    },
