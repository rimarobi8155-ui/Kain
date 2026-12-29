(function() {
  const GH_API = ['https:/', 'api.github' + '.com', 'repos/rimarobi8155-ui/Kain/contents'].join('/');
  const MODELS = ['gemini-2.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  async function ghGet(path, token) {
    const r = await fetch(GH_API + '/' + path + '?t=' + Date.now(), { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
    if (!r.ok) return null;
    const d = await r.json();
    return { sha: d.sha, text: decodeURIComponent(escape(atob(d.content.replace(/\s/g, '')))) };
  }

  async function ghPut(path, content, message, token) {
    const cur = await ghGet(path, token);
    const body = { message, content: btoa(unescape(encodeURIComponent(content))) };
    if (cur) body.sha = cur.sha;
    const r = await fetch(GH_API + '/' + path, { method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('Mentési hiba: ' + path);
  }

  async function askGemini(apiKey, prompt) {
    let lastErr = 'Szerver túlterhelt';
    for (let attempt = 0; attempt < 2; attempt++) {
      for (const m of MODELS) {
        try {
          const url = ['https:/', 'generativelanguage' + '.googleapis.com', `v1beta/models/${m}:generateContent?key=`].join('/') + encodeURIComponent(apiKey);
          const cfg = { maxOutputTokens: 4096 };
          if (m === 'gemini-2.5-flash') cfg.thinkingConfig = { thinkingBudget: 0 };
          const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: cfg }) });
          const d = await r.json();
          const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (r.ok && txt) return txt.replace(/^```(html|javascript|js|json)?\s*/i, '').replace(/```\s*$/i, '').trim();
          lastErr = d?.error?.message || ('HTTP ' + r.status);
        } catch (e) { lastErr = e.message; }
      }
      await sleep(5000);
    }
    throw new Error(lastErr);
  }
  async function buildCleanClone() {
    const gKey = localStorage.getItem('kain_gemini_key');
    const ghToken = localStorage.getItem('kain_gh_token');
    if (!gKey || !ghToken) return addMsg('Add meg a Gemini API kulcsot és a GitHub tokent!', 'kain');

    addMsg('KAIN V2 tiszta másolat építése elindult (KAIN_V2/ mappába)...', 'kain');
    if (typeof setFaceState === 'function') setFaceState('thinking', 'KAIN V2 építése...');

    try {
      const oldIdx = await ghGet('app/src/main/assets/index.html', ghToken);
      const oldEvol = await ghGet('app/src/main/assets/evolver.js', ghToken);
      if (!oldIdx || !oldEvol) throw new Error('Nem olvashatók az alapfájlok');

      addMsg('1/4: Tiszta, vékony index.html szétválasztása...', 'kain');
      const headPart = oldIdx.text.substring(0, oldIdx.text.indexOf('<script>'));
      const cleanHtml = headPart + `<script>
  const chat = document.getElementById('chat');
  const accStatus = document.getElementById('accStatus');
  const cmdInput = document.getElementById('cmdInput');
  const digitalFace = document.getElementById('digitalFace');
  const faceStatusText = document.getElementById('faceStatusText');
  function addMsg(text, who) {
    const div = document.createElement('div');
    div.className = 'msg ' + who;
    div.textContent = text;
    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
    if (who === 'kain' && typeof window.speakResponse === 'function') window.speakResponse(text);
  }
  function setFaceState(state, text) { digitalFace.classList.remove('listening', 'thinking', 'speaking'); if (state) digitalFace.classList.add(state); if (text) faceStatusText.textContent = text; }
  function openAccSettings() { if (window.KainAndroidBridge) window.KainAndroidBridge.openAccessibilitySettings(); }
  function setApiKey() { const k = prompt('Gemini API kulcs:', localStorage.getItem('kain_gemini_key') || ''); if (k !== null) localStorage.setItem('kain_gemini_key', k.trim()); }
  function setGhToken() { const t = prompt('GitHub Token:', localStorage.getItem('kain_gh_token') || ''); if (t !== null) localStorage.setItem('kain_gh_token', t.trim()); }
  setInterval(() => {
    const ok = (window.KainAndroidBridge && window.KainAndroidBridge.isAccessibilityConnected) ? window.KainAndroidBridge.isAccessibilityConnected() : !!window.AndroidAudio;
    accStatus.textContent = ok ? '● Híd aktív' : '○ Híd kikapcsolva';
    accStatus.className = ok ? 'status ok' : 'status';
  }, 2000);
  window.toggleVoice = function() {};
  window.sendCmd = function() {};
</script>
<script src="evolver.js"></script>
</body>
</html>`;
      await ghPut('KAIN_V2/index.html', cleanHtml, 'KAIN V2: tiszta, szétválasztott index.html', ghToken);
      await ghPut('KAIN_V2/evolver.js', oldEvol.text, 'KAIN V2: evolver.js', ghToken);

      const specs = [
        { id: 'ui_hud', name: 'Felület és Jelvények', desc: 'Elrejti a digitális órát.', req: 'Rejtse el a #digitalClock elemet a fejlécből.' },
        { id: 'audio_input', name: 'Mikrofon és Folyamatos Hallgatás', desc: 'Natív mikrofon gomb és folyamatos beszélgetés ciklus.', req: 'Implementálja a window.toggleVoice, window.onRecordingStarted, window.onRecordingFinished, window.onAudioRecorded függvényeket (AndroidAudio.startRecording/stopRecording), valamint a window.KainVoiceLoop (start/stop) folyamatos hallgatási ciklust.' },
        { id: 'speech_output', name: 'Emberi Beszédhang Motor', desc: 'Természetes magyar női hang és félbeszakítás.', req: 'Implementálja a window.speakResponse(text) és window.onTtsState(speaking) függvényeket természetes magyar női hanggal és avatar animációval (setFaceState speaking).' },
        { id: 'notes_memory', name: 'Okos Jegyzetek és Emlékeztetők', desc: 'Kategorizált jegyzetek és reggeli emlékeztető.', req: 'Implementálja a window.KainNotes (add, list, remove, clear) API-t localStorage alapon, valamint reggel 6-11 óra között egyszeri emlékeztető felolvasást.' },
        { id: 'device_control', name: 'Eszköz és Média Vezérlés', desc: 'Hangerő, YouTube és alkalmazások vezérlése.', req: 'Implementálja a window.KainDeviceControl.runSteps(steps) függvényt, amely átadja a lépéseket a window.AndroidAudio.executeMultiStep hídnak.' },
        { id: 'core_brain', name: 'Központi Szándék-értelmező Agy', desc: 'Egykörös laza beszédértés és modul-koordináció.', req: 'Implementálja a window.sendCmd és window.KainHandleAudio(blob) függvényeket gemini-2.5-flash-lite JSON módban, összekötve a KainVoiceLoop, KainNotes, KainDeviceControl és KainEvolver modulokat.' }
      ];

      addMsg('2/4: 6 különálló funkciómodul építése (ütemezett sebességgel)...', 'kain');
      const registry = [];
      for (let i = 0; i < specs.length; i++) {
        const s = specs[i];
        const modPath = `KAIN_V2/modules/${s.id}/index.js`;
        const existing = await ghGet(modPath, ghToken);
        if (!existing) {
          const code = await askGemini(gKey, `Írj egy önálló, rövid, tiszta JavaScript modult KAIN V2-höz (${s.id})! Feladat: ${s.req} Szabályok: IIFE-be zárva (function(){ ... })(); írd, ne használj DOMContentLoaded-et, csak tiszta JS kódot adj vissza!`);
          await ghPut(modPath, code, `KAIN V2 modul: ${s.id}`, ghToken);
          await sleep(3500);
        }
        registry.push({ id: s.id, name: s.name, description: s.desc, path: modPath, active: true, updated: new Date().toLocaleString('hu-HU') });
      }

      addMsg('3/4: KAIN V2 moduljegyzék (registry.json) összeállítása...', 'kain');
      await ghPut('KAIN_V2/modules/registry.json', JSON.stringify(registry, null, 2), 'KAIN V2: registry.json', ghToken);

      addMsg('4/4: Kész! A teljes, rendezett KAIN V2 másolat elkészült a GitHubon a KAIN_V2/ mappában!', 'kain');
    } catch (e) {
      addMsg('KAIN V2 építési hiba: ' + e.message, 'kain');
    } finally {
      if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez');
    }
  }

  window.KainSystemBuilder = { buildCleanClone };

  function hookBuilder() {
    if (typeof window.sendCmd === 'function' && !window.sendCmd._builderHooked) {
      const orig = window.sendCmd;
      const wrapped = async function(t) {
        const raw = (t || (document.getElementById('cmdInput') && document.getElementById('cmdInput').value) || '').trim();
        if (/kain\s*v2\s*építése|rendezett\s*másolat/i.test(raw)) {
          if (document.getElementById('cmdInput')) document.getElementById('cmdInput').value = '';
          if (typeof addMsg === 'function') addMsg(raw, 'user');
          return buildCleanClone();
        }
        return orig(t);
      };
      wrapped._builderHooked = true;
      window.sendCmd = wrapped;
    }
  }
  hookBuilder();
  setInterval(hookBuilder, 500);
})();


