(function() {
  var REPO_API = 'https://api.github.com/repos/rimarobi8155-ui/Kain';
  var GH_API = REPO_API + '/contents';
  var GEM_MODELS = ['gemini-3.5-flash-lite'];
  var MOD_BASE = 'app/src/main/assets/modules';
  var INDEX_PATH = 'app/src/main/assets/index.html';
  var SAFE_WRITE_BRANCH = 'Clean-base';
  var PROTECTED = {
    core_brain: true,
    voice_io: true,
    guardian_shield: true,
    evolver: true,
    index_html: true
  };
  var SNAPSHOT_KEY = 'kain_last_module_snapshot_v1';
  var SNAPSHOT_RING_KEY = 'kain_module_snapshots_v1';
  var MAX_SNAPSHOTS = 8;
  var QUARANTINE_KEY = 'kain_module_quarantine_v1';
  var BOOTING_KEY = 'kain_module_booting_v1';
  var MAX_MOD_CODE_LEN = 65000;
  var REQUIRED_INDEX_MARKERS = [
    '</html>',
    'AndroidAudio',
    'KainAndroidBridge',
    'KainVoiceIO',
    'KainNotes',
    'KainDiag',
    'KainPlayer',
    'evolver.js'
  ];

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

  function loadJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  // Strict safety lock: automated evolution writes only to Clean-base, never main.
  function getSafeWriteBranch() {
    return SAFE_WRITE_BRANCH;
  }

  function getQuarantine() {
    var map = loadJson(QUARANTINE_KEY, {});
    return map && typeof map === 'object' ? map : {};
  }

  function setQuarantineEntry(modId, reason) {
    var map = getQuarantine();
    map[modId] = {
      reason: String(reason || 'Futási hiba').slice(0, 180),
      ts: new Date().toISOString()
    };
    saveJson(QUARANTINE_KEY, map);
  }

  function removeQuarantineEntry(modId) {
    var map = getQuarantine();
    if (!modId) {
      saveJson(QUARANTINE_KEY, {});
      return;
    }
    if (map[modId]) {
      delete map[modId];
      saveJson(QUARANTINE_KEY, map);
    }
  }

  function getSnapshots() {
    var list = loadJson(SNAPSHOT_RING_KEY, []);
    if (Array.isArray(list) && list.length) return list;
    var single = loadJson(SNAPSHOT_KEY, null);
    return single && single.path ? [single] : [];
  }

  function pushSnapshot(entry) {
    var list = getSnapshots();
    list.push(entry);
    if (list.length > MAX_SNAPSHOTS) list = list.slice(-MAX_SNAPSHOTS);
    saveJson(SNAPSHOT_RING_KEY, list);
    saveJson(SNAPSHOT_KEY, entry);
  }

  function popSnapshot() {
    var list = getSnapshots();
    if (!list.length) return null;
    var last = list.pop();
    saveJson(SNAPSHOT_RING_KEY, list);
    if (list.length) saveJson(SNAPSHOT_KEY, list[list.length - 1]);
    else {
      try { localStorage.removeItem(SNAPSHOT_KEY); } catch (e) {}
    }
    return last;
  }

  function validateModuleCode(modId, modCode) {
    var id = String(modId || '').trim().toLowerCase();
    var code = String(modCode || '');
    if (!id || !/^[a-z][a-z0-9_]{2,40}$/.test(id)) {
      return { ok: false, reason: 'Érvénytelen modul azonosító: ' + id };
    }
    if (PROTECTED[id]) {
      return { ok: false, reason: 'Védett alapmodul nem írható felül: ' + id };
    }
    if (code.length < 20) {
      return { ok: false, reason: 'Túl rövid vagy üres modulválasz.' };
    }
    if (code.length > MAX_MOD_CODE_LEN) {
      return { ok: false, reason: 'Túl nagy modul (' + code.length + ' karakter).' };
    }
    var blockedPatterns = [
      { re: /(?:window|self|globalThis)\s*\.\s*(?:AndroidAudio|KainAndroidBridge|KainVoiceIO|KainCoreBrain|KainEvolver|KainDiag|KainNotes|KainPlayer|KainMemory)\s*=/i, msg: 'Tiltott alapobjektum-felülírás.' },
      { re: /(?:kain_gh_token|kain_gemini_key|kain_groq_key|kain_yt_key)/i, msg: 'Tiltott API-kulcs / token hozzáférés.' },
      { re: /document\s*\.\s*cookie/i, msg: 'Tiltott cookie-hozzáférés.' },
      { re: /\beval\s*\(|\bnew\s+Function\s*\(/i, msg: 'Tiltott dinamikus kódvégrehajtás (eval / Function).' }
    ];
    for (var i = 0; i < blockedPatterns.length; i++) {
      if (blockedPatterns[i].re.test(code)) {
        return { ok: false, reason: blockedPatterns[i].msg };
      }
    }
    try {
      new Function('KainMemory', 'KainModuleApi', '"use strict";\n' + code);
    } catch (synErr) {
      return { ok: false, reason: 'Szintaxishiba: ' + synErr.message };
    }
    return { ok: true };
  }

  function validateIndexHtml(nextHtml, prevHtml) {
    var html = String(nextHtml || '');
    if (prevHtml && html.length < Math.floor(String(prevHtml).length * 0.6)) {
      return { ok: false, reason: 'A generált index.html gyanúsan rövid lett (védelmi leállás).' };
    }
    for (var i = 0; i < REQUIRED_INDEX_MARKERS.length; i++) {
      if (html.indexOf(REQUIRED_INDEX_MARKERS[i]) === -1) {
        return { ok: false, reason: 'Hiányzik egy kötelező alapkomponens: ' + REQUIRED_INDEX_MARKERS[i] };
      }
    }
    return { ok: true };
  }

  function utf8ToBase64(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    var clean = String(b64 || '').replace(/\s+/g, '');
    var bin = atob(clean);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  async function callGemini(apiKey, promptText, isJson) {
    var lastErr = 'Gemini szerver hiba';
    for (var i = 0; i < GEM_MODELS.length; i++) {
      var model = GEM_MODELS[i];
      try {
        var iBody = { model: model, input: promptText, store: false };
        if (isJson) iBody.response_format = { type: 'text', mime_type: 'application/json' };
        var iRes = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/interactions?key=' + encodeURIComponent(apiKey),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(iBody)
          }
        );
        var iData = await iRes.json();
        var iText = iData && iData.output_text;
        if (!iText && iData && Array.isArray(iData.steps)) {
          for (var s = iData.steps.length - 1; s >= 0; s--) {
            var st = iData.steps[s];
            if (st && st.type === 'model_output' && Array.isArray(st.content)) {
              var joined = st.content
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

      try {
        var genCfg = { maxOutputTokens: 16384 };
        if (isJson) genCfg.responseMimeType = 'application/json';
        var r = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(apiKey),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }], generationConfig: genCfg })
          }
        );
        var d = await r.json();
        var txt = d && d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts && d.candidates[0].content.parts[0] && d.candidates[0].content.parts[0].text;
        if (r.ok && txt) return txt.trim();
        lastErr = (d && d.error && d.error.message) || ('Gemini HTTP ' + r.status);
      } catch (e) {
        lastErr = e.message;
      }
    }
    throw new Error(lastErr);
  }

  async function ghGet(path, token, branch) {
    var targetBranch = branch || getSafeWriteBranch();
    var r = await fetch(GH_API + '/' + path + '?ref=' + encodeURIComponent(targetBranch) + '&t=' + Date.now(), {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.v3+json' },
      cache: 'no-store'
    });
    if (!r.ok) return null;
    var d = await r.json();
    return { sha: d.sha, text: base64ToUtf8(d.content) };
  }

  async function ghPut(path, content, message, token, sha, branch) {
    var targetBranch = branch || getSafeWriteBranch();
    if (String(targetBranch).toLowerCase() === 'main' || String(targetBranch).toLowerCase() === 'master') {
      throw new Error('Védelmi Pajzs: közvetlen írás a main ágra letiltva.');
    }
    var body = { message: message, content: utf8ToBase64(content), branch: targetBranch };
    if (sha) body.sha = sha;
    var r = await fetch(GH_API + '/' + path, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        Accept: 'application/vnd.github.v3+json'
      },
      body: JSON.stringify(body)
    });
    if (!r.ok) {
      var msg = 'GitHub HTTP ' + r.status;
      try {
        var d = await r.json();
        if (d && d.message) msg = d.message;
      } catch (e) {}
      throw new Error('GitHub mentési hiba (' + path + '): ' + msg);
    }
    return await r.json();
  }

  async function bootModules() {
    window.KainModules = {};
    // Crash-marker check: if previous launch died inside a module, auto-quarantine it.
    var crashedMod = '';
    try {
      crashedMod = (localStorage.getItem(BOOTING_KEY) || '').trim();
      localStorage.removeItem(BOOTING_KEY);
    } catch (e) {}
    if (crashedMod) {
      setQuarantineEntry(crashedMod, 'Az előző indítás közben lefagyott vagy összeomlott.');
      diagLog('module_auto_quarantine', { id: crashedMod });
    }

    var ghToken = (localStorage.getItem('kain_gh_token') || '').trim();
    if (!ghToken) return;
    var branch = getSafeWriteBranch();
    var regFile = await ghGet(MOD_BASE + '/registry.json', ghToken, branch);
    if (!regFile) return;
    var registry = [];
    try { registry = JSON.parse(regFile.text); } catch (e) { return; }
    if (!Array.isArray(registry) || !registry.length) return;

    var quarantine = getQuarantine();
    for (var i = 0; i < registry.length; i++) {
      var mod = registry[i];
      if (!mod || !mod.active || !mod.id || !mod.path) continue;
      if (PROTECTED[mod.id]) continue;
      if (quarantine[mod.id]) {
        window.KainModules[mod.id] = {
          status: 'QUARANTINED',
          name: mod.name || mod.id,
          error: quarantine[mod.id].reason
        };
        continue;
      }
      try {
        var modFile = await ghGet(mod.path, ghToken, branch);
        if (!modFile) continue;
        var check = validateModuleCode(mod.id, modFile.text);
        if (!check.ok) {
          setQuarantineEntry(mod.id, check.reason);
          window.KainModules[mod.id] = {
            status: 'QUARANTINED',
            name: mod.name || mod.id,
            error: check.reason
          };
          diagLog('module_blocked', { id: mod.id, msg: check.reason });
          continue;
        }
        var memKey = 'kain_mem_' + mod.id;
        var modMemory = {
          get: function() { try { return JSON.parse(localStorage.getItem(memKey) || '{}'); } catch (e) { return {}; } },
          set: function(val) { try { localStorage.setItem(memKey, JSON.stringify(val)); } catch (e) {} }
        };
        var modApi = {
          say: say,
          log: function(tag, data) { diagLog('mod_' + mod.id + '_' + String(tag || 'ev'), data || {}); },
          version: (window.KainDiag && window.KainDiag.version) || '2.0.16'
        };
        try { localStorage.setItem(BOOTING_KEY, mod.id); } catch (e) {}
        new Function('KainMemory', 'KainModuleApi', '"use strict";\n' + modFile.text)(modMemory, modApi);
        try { localStorage.removeItem(BOOTING_KEY); } catch (e) {}
        window.KainModules[mod.id] = { status: 'OK', name: mod.name || mod.id };
      } catch (err) {
        try { localStorage.removeItem(BOOTING_KEY); } catch (e) {}
        setQuarantineEntry(mod.id, err.message);
        window.KainModules[mod.id] = { status: 'QUARANTINED', name: mod.name || mod.id, error: err.message };
        diagLog('module_boot_err', { id: mod.id, msg: err.message });
      }
    }
  }

  window.KainEvolver = {
    pendingGoal: null,

    listSnapshots: function() {
      return getSnapshots().map(function(s) {
        return { id: s.id, path: s.path, wasNew: Boolean(s.wasNew), savedAt: s.savedAt || '' };
      });
    },

    listQuarantine: function() {
      return getQuarantine();
    },

    clearQuarantine: function(modId) {
      removeQuarantineEntry(modId);
      diagLog('module_quarantine_cleared', { id: modId || 'all' });
      say(modId ? ('Karantén feloldva: „' + modId + '”. Következő indításkor újra betöltődik.') : 'Minden modul karanténja feloldva.');
    },

    async createCleanClone() {
      var ghToken = (localStorage.getItem('kain_gh_token') || '').trim();
      if (!ghToken) return say('Add meg a GitHub tokent a Modulok fülön!');
      say('Clean-base műhely-ág ellenőrzése...');
      try {
        var existingRes = await fetch(REPO_API + '/git/ref/heads/Clean-base?t=' + Date.now(), {
          headers: { Authorization: 'Bearer ' + ghToken, Accept: 'application/vnd.github.v3+json' }
        });
        if (existingRes.ok) {
          localStorage.setItem('kain_work_branch', SAFE_WRITE_BRANCH);
          diagLog('evolver_clone_blocked_exists', { branch: SAFE_WRITE_BRANCH });
          return say('A Clean-base ág már létezik, ezért biztonsági okokból nem írom felül a main ágról. A fejlesztéseid érintetlenek.');
        }
        if (existingRes.status !== 404) {
          throw new Error('Nem sikerült ellenőrizni a Clean-base ágat (' + existingRes.status + ').');
        }
        var refRes = await fetch(REPO_API + '/git/ref/heads/main?t=' + Date.now(), {
          headers: { Authorization: 'Bearer ' + ghToken, Accept: 'application/vnd.github.v3+json' }
        });
        if (!refRes.ok) throw new Error('Nem sikerült elérni a main ágat.');
        var refData = await refRes.json();
        var mainSha = refData.object.sha;
        var createRes = await fetch(REPO_API + '/git/refs', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + ghToken,
            'Content-Type': 'application/json',
            Accept: 'application/vnd.github.v3+json'
          },
          body: JSON.stringify({ ref: 'refs/heads/Clean-base', sha: mainSha })
        });
        if (!createRes.ok) throw new Error('Nem sikerült létrehozni a Clean-base ágat.');
        localStorage.setItem('kain_work_branch', SAFE_WRITE_BRANCH);
        diagLog('evolver_clone_ok', { branch: SAFE_WRITE_BRANCH });
        say('Kész! Létrejött az új Clean-base munkaág. A main ág érintetlen.');
      } catch (e) {
        diagLog('evolver_clone_err', { msg: e.message });
        say('Másolat hiba: ' + e.message);
      }
    },

    async promoteCloneToMain(confirmed) {
      if (confirmed !== true) return say('Biztonsági okból a main ág frissítése csak kézi megerősítéssel engedélyezett.');
      var ghToken = (localStorage.getItem('kain_gh_token') || '').trim();
      if (!ghToken) return say('Add meg a GitHub tokent a Modulok fülön!');
      say('Clean-base ág élesítése (main)...');
      try {
        var refRes = await fetch(REPO_API + '/git/ref/heads/Clean-base?t=' + Date.now(), {
          headers: { Authorization: 'Bearer ' + ghToken, Accept: 'application/vnd.github.v3+json' }
        });
        if (!refRes.ok) throw new Error('Nem található a Clean-base ág.');
        var refData = await refRes.json();
        var cleanSha = refData.object.sha;

        var patchRes = await fetch(REPO_API + '/git/refs/heads/main', {
          method: 'PATCH',
          headers: {
            Authorization: 'Bearer ' + ghToken,
            'Content-Type': 'application/json',
            Accept: 'application/vnd.github.v3+json'
          },
          body: JSON.stringify({ sha: cleanSha, force: true })
        });
        if (!patchRes.ok) throw new Error('Nem sikerült frissíteni a main ágat.');
        localStorage.setItem('kain_work_branch', SAFE_WRITE_BRANCH);
        diagLog('evolver_promote_ok', {});
        say('Kész! A Clean-base ág átkerült a main ágra, elindult az APK build.');
      } catch (e) {
        diagLog('evolver_promote_err', { msg: e.message });
        say('Élesítési hiba: ' + e.message);
      }
    },

    async rollbackLastModule() {
      var ghToken = (localStorage.getItem('kain_gh_token') || '').trim();
      if (!ghToken) return say('Add meg a GitHub tokent a visszaállításhoz!');
      var list = getSnapshots();
      if (!list.length) {
        return say('Nincs mentett előző modulállapot — használd alább a korábbi index.html verziókat.');
      }
      var snap = list[list.length - 1];
      if (!snap || !snap.path) {
        popSnapshot();
        return say('Érvénytelen mentés eltávolítva.');
      }
      if (snap.id !== 'index_html' && PROTECTED[snap.id]) {
        return say('Védett alapmodul nem állítható vissza innen.');
      }
      var branch = SAFE_WRITE_BRANCH;
      try {
        if (snap.target === 'index_html' || snap.path === INDEX_PATH) {
          if (!snap.previousCode) throw new Error('Hiányzik a mentett index.html tartalom.');
          var curIdx = await ghGet(INDEX_PATH, ghToken, branch);
          await ghPut(INDEX_PATH, snap.previousCode, 'KAIN index.html visszaállítás', ghToken, curIdx ? curIdx.sha : null, branch);
        } else if (snap.previousCode && !snap.wasNew) {
          var cur = await ghGet(snap.path, ghToken, branch);
          await ghPut(snap.path, snap.previousCode, 'KAIN modul visszaállítás: ' + snap.id, ghToken, cur ? cur.sha : null, branch);
          removeQuarantineEntry(snap.id);
        } else if (snap.wasNew) {
          var regFile = await ghGet(MOD_BASE + '/registry.json', ghToken, branch);
          if (regFile) {
            var parsed = JSON.parse(regFile.text);
            if (Array.isArray(parsed)) {
              var next = parsed.filter(function(m) { return m.id !== snap.id; });
              await ghPut(MOD_BASE + '/registry.json', JSON.stringify(next, null, 2), 'KAIN visszaállítás (eltávolítva): ' + snap.id, ghToken, regFile.sha, branch);
            }
          }
          removeQuarantineEntry(snap.id);
        }
        popSnapshot();
        var left = getSnapshots().length;
        diagLog('evolver_rollback_ok', { id: snap.id, remaining: left });
        say('Sikeresen visszaállítottam: „' + snap.id + '”. (Hátralévő mentések: ' + left + ')');
      } catch (e) {
        diagLog('evolver_rollback_err', { msg: e.message });
        say('Visszaállítási hiba: ' + e.message);
      }
    },

    async cleanIndexHtml(goal) {
      var gKey = (localStorage.getItem('kain_gemini_key') || '').trim();
      var ghToken = (localStorage.getItem('kain_gh_token') || '').trim();
      if (!gKey || !ghToken) return say('Hiányzik a Gemini kulcs vagy GitHub token!');
      var branch = getSafeWriteBranch();
      say('Alapfelület (index.html) védett frissítése (' + branch + '): ' + goal);
      if (typeof window.setFaceState === 'function') window.setFaceState('thinking', 'Alapváz ellenőrzött frissítése...');
      try {
        var idxFile = await ghGet(INDEX_PATH, ghToken, branch);
        if (!idxFile) throw new Error('Nem található az index.html');
        var prompt = [
          'Módosítsd ezt az index.html fájlt úgy, hogy tisztán teljesítse ezt a célt: "' + goal + '".',
          'SZIGORÚ SZABÁLYOK:',
          '1. Tartsd meg érintetlenül az összes alapvető hidat (AndroidAudio, KainAndroidBridge, KainVoiceIO, KainNotes, KainDiag, KainPlayer) és a végén a <script src="evolver.js"></script> betöltést.',
          '2. Ne használj display:none elrejtést törlés helyett.',
          '3. Csak a teljes, érvényes HTML kódot add vissza markdown jelölők nélkül.',
          '',
          idxFile.text
        ].join('\n');
        var newHtml = await callGemini(gKey, prompt, false);
        newHtml = newHtml.replace(/^```(?:html)?\s*/i, '').replace(/\s*```$/i, '').trim();
        var v = validateIndexHtml(newHtml, idxFile.text);
        if (!v.ok) throw new Error('Védelmi Pajzs: ' + v.reason);
        pushSnapshot({
          id: 'index_html',
          target: 'index_html',
          path: INDEX_PATH,
          branch: branch,
          previousCode: idxFile.text,
          wasNew: false,
          savedAt: new Date().toLocaleString('hu-HU')
        });
        await ghPut(INDEX_PATH, newHtml, 'KAIN alapváz frissítés: ' + goal, ghToken, idxFile.sha, branch);
        diagLog('evolver_index_ok', { bytes: newHtml.length });
        say('Kész! Az index.html biztonságosan frissült a(z) ' + branch + ' ágon (visszaállítható mentéssel).');
      } catch (e) {
        diagLog('evolver_index_err', { msg: e.message });
        say('Védelmi leállás: ' + e.message);
      } finally {
        if (typeof window.setFaceState === 'function') window.setFaceState(null, 'Koppints a beszédhez');
      }
    },

    askConfirmation(goal) {
      var g = String(goal || '').trim();
      if (!g) return say('Nem adtál meg feladatot.');
      this.pendingGoal = g;
      say('Fejlesztési terv (' + getSafeWriteBranch() + '): „' + g + '”. Elindítsam? (Igen / Mégse)');
    },

    async execute(goal, isConfirmed) {
      if (!isConfirmed) return this.askConfirmation(goal);
      this.pendingGoal = null;
      var g = String(goal || '').trim();
      var low = g.toLowerCase();
      if (low.indexOf('index.html') !== -1 || low.indexOf('alapváz') !== -1) {
        return this.cleanIndexHtml(g);
      }

      var gKey = (localStorage.getItem('kain_gemini_key') || '').trim();
      var ghToken = (localStorage.getItem('kain_gh_token') || '').trim();
      if (!gKey || !ghToken) return say('Hiányzik a Gemini kulcs vagy GitHub token!');
      var branch = getSafeWriteBranch();
      say('Új modul készítése (' + branch + '): ' + g);
      if (typeof window.setFaceState === 'function') window.setFaceState('thinking', 'Modul építése...');
      var uploadedModSha = null;
      var modPath = '';
      var prevMod = null;
      try {
        var regFile = await ghGet(MOD_BASE + '/registry.json', ghToken, branch);
        var registry = [];
        if (regFile) {
          try { registry = JSON.parse(regFile.text); } catch (e) { registry = []; }
        }
        var existingList = registry.map(function(m) { return m.id + ': ' + m.description; }).join('\n') || 'még nincs';
        var archPrompt = [
          'Te KAIN moduláris építésze vagy. Cél: "' + g + '".',
          'Meglévő modulok:\n' + existingList,
          'SZIGORÚ SZABÁLYOK:',
          '1. Soha ne használd a core_brain, voice_io, guardian_shield, evolver vagy index_html azonosítókat.',
          '2. Soha ne írd felül a window.AndroidAudio, KainAndroidBridge, KainVoiceIO, KainCoreBrain, KainEvolver, KainDiag, KainNotes, KainPlayer vagy KainMemory objektumokat.',
          '3. Ne olvass API-kulcsokat vagy tokent localStorage-ból, és ne használj eval/Function-t.',
          '4. Tiszta, önálló, hibamentes JS kódot írj DOMContentLoaded nélkül.',
          '5. Válaszolj kizárólag JSON objektummal: {"id":"modul_id","name":"Magyar név","desc":"Rövid leírás","code":"tiszta JS kód"}'
        ].join('\n');
        var rawJson = await callGemini(gKey, archPrompt, true);
        var parsed = JSON.parse(rawJson.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim());
        var modId = String(parsed.id || '').replace(/[^a-z0-9_]/gi, '_').toLowerCase();
        var modName = String(parsed.name || 'Bővítő modul').trim();
        var modDesc = String(parsed.desc || g).trim();
        var modCode = String(parsed.code || '').trim();
        var check = validateModuleCode(modId, modCode);
        if (!check.ok) {
          throw new Error('Védelmi Pajzs: ' + check.reason);
        }

        modPath = MOD_BASE + '/' + modId + '/index.js';
        prevMod = await ghGet(modPath, ghToken, branch);

        pushSnapshot({
          id: modId,
          target: 'module',
          path: modPath,
          branch: branch,
          previousCode: prevMod ? prevMod.text : null,
          wasNew: !prevMod,
          savedAt: new Date().toLocaleString('hu-HU')
        });

        var putModRes = await ghPut(modPath, modCode, 'KAIN modul (' + modId + '): ' + modName, ghToken, prevMod ? prevMod.sha : null, branch);
        uploadedModSha = putModRes && putModRes.content ? putModRes.content.sha : null;

        var idx = registry.findIndex(function(m) { return m.id === modId; });
        var entry = {
          id: modId,
          name: modName,
          description: modDesc,
          path: modPath,
          active: true,
          updated: new Date().toLocaleString('hu-HU')
        };
        if (idx >= 0) registry[idx] = entry;
        else registry.push(entry);
        try {
          await ghPut(MOD_BASE + '/registry.json', JSON.stringify(registry, null, 2), 'KAIN jegyzék: ' + modId, ghToken, regFile ? regFile.sha : null, branch);
        } catch (regErr) {
          // Atomic rollback of module file when registry update fails
          if (prevMod && prevMod.text && uploadedModSha) {
            try {
              await ghPut(modPath, prevMod.text, 'KAIN automata visszaállítás: ' + modId, ghToken, uploadedModSha, branch);
            } catch (rbErr) {}
          }
          popSnapshot();
          throw regErr;
        }
        removeQuarantineEntry(modId);
        diagLog('evolver_module_ok', { id: modId });
        say('Kész! A(z) „' + modName + '” modul ellenőrizve és mentve (' + branch + '). Indítsd újra az appot!');
      } catch (e) {
        diagLog('evolver_module_err', { msg: e.message });
        say('Fejlesztés leállítva: ' + e.message);
      } finally {
        if (typeof window.setFaceState === 'function') window.setFaceState(null, 'Koppints a beszédhez');
      }
    }
  };

  window.selfImprove = function(goal) {
    var g = String(goal || '').toLowerCase().trim();
    if (window.KainEvolver.pendingGoal) {
      if (/\b(igen|indítsd|indítsa|jóváhagy|mehet)\b/.test(g)) return window.KainEvolver.execute(window.KainEvolver.pendingGoal, true);
      if (/\b(nem|mégse|töröld|állj)\b/.test(g)) { window.KainEvolver.pendingGoal = null; return say('Elvetve.'); }
    }
    window.KainEvolver.askConfirmation(goal);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootModules);
  else bootModules();
  diagLog('evolver_ready', { branch: getSafeWriteBranch(), quarantineCount: Object.keys(getQuarantine()).length });
})();
