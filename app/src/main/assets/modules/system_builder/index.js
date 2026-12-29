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

  function isValidJs(code) {
    if (!code || code.length < 40) return false;
    try { new Function(code); return true; } catch (e) { return false; }
  }

  async function askValidJs(apiKey, prompt) {
    let lastErr = 'Érvénytelen vagy hiányos JS válasz';
    for (let attempt = 0; attempt < 3; attempt++) {
      for (const m of MODELS) {
        try {
          const url = ['https:/', 'generativelanguage' + '.googleapis.com', `v1beta/models/${m}:generateContent?key=`].join('/') + encodeURIComponent(apiKey);
          const cfg = { maxOutputTokens: 8192 };
          if (m === 'gemini-2.5-flash') cfg.thinkingConfig = { thinkingBudget: 0 };
          const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: cfg }) });
          const d = await r.json();
          const raw = d?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const clean = raw.replace(/^```(javascript|js)?\s*/i, '').replace(/```\s*$/i, '').trim();
          if (r.ok && isValidJs(clean)) return clean;
          lastErr = d?.error?.message || 'Szintaxis/csonkolt kód';
        } catch (e) { lastErr = e.message; }
      }
      await sleep(4500);
    }
    throw new Error(lastErr);
  }
  async function buildCleanClone() {
    const gKey = localStorage.getItem('kain_gemini_key');
    const ghToken = localStorage.getItem('kain_gh_token');
    if (!gKey || !ghToken) return addMsg('Add meg a Gemini API kulcsot és a GitHub tokent!', 'kain');

    addMsg('KAIN V2 ellenőrzése és javítása elindult (csak a hiányos modulokat építem újra)...', 'kain');
    if (typeof setFaceState === 'function') setFaceState('thinking', 'KAIN V2 építése...');

    try {
      const specs = [
        { id: 'ui_hud', name: 'Felület és Jelvények', desc: 'Elrejti a digitális órát.', req: 'Rejtse el a #digitalClock elemet.' },
        { id: 'audio_input', name: 'Mikrofon és Folyamatos Hallgatás', desc: 'Natív mikrofon gomb és folyamatos beszélgetés.', req: 'Implementálja a window.toggleVoice, window.onRecordingStarted, window.onRecordingFinished, window.onAudioRecorded függvényeket (AndroidAudio.startRecording/stopRecording) és a window.KainVoiceLoop (start/stop) ciklust.' },
        { id: 'speech_output', name: 'Emberi Beszédhang Motor', desc: 'Természetes magyar női hang és félbeszakítás.', req: 'Implementálja a window.speakResponse(text) és window.onTtsState(speaking) függvényeket magyar női hanggal (speechSynthesis hu-HU vagy AndroidAudio.speak) és avatar animációval (setFaceState speaking).' },
        { id: 'notes_memory', name: 'Okos Jegyzetek és Emlékeztetők', desc: 'Kategorizált jegyzetek és reggeli emlékeztető.', req: 'Implementálja a window.KainNotes (add, list, remove, clear) API-t localStorage alapon, és reggel 6-11 között egyszeri emlékeztető felolvasást.' },
        { id: 'device_control', name: 'Eszköz és Média Vezérlés', desc: 'Hangerő, YouTube és alkalmazások vezérlése.', req: 'Implementálja a window.KainDeviceControl.runSteps(steps) függvényt, amely átadja a lépéseket a window.AndroidAudio.executeMultiStep hídnak.' },
        { id: 'core_brain', name: 'Központi Szándék-értelmező Agy', desc: 'Egykörös laza beszédértés és modul-koordináció.', req: 'Implementálja a window.sendCmd és window.KainHandleAudio(blob) függvényeket gemini-2.5-flash-lite JSON módban, összekötve a KainVoiceLoop, KainNotes, KainDeviceControl és KainEvolver modulokat.' }
      ];

      const registry = [];
      let rebuilt = 0;
      for (const s of specs) {
        const modPath = `KAIN_V2/modules/${s.id}/index.js`;
        const existing = await ghGet(modPath, ghToken);
        if (!existing || !isValidJs(existing.text)) {
          addMsg(`Javítás/építés: ${s.id}...`, 'kain');
          const code = await askValidJs(gKey, `Írj egy tömör, hibátlan, kommentek nélküli JavaScript modult KAIN V2-höz (${s.id})! Feladat: ${s.req} Szabályok: zárd (function(){ ... })(); blokkba, NE írj magyarázatot vagy kommenteket, csak rövid, tiszta, szintaktikailag 100%-os JS kódot adj vissza!`);
          await ghPut(modPath, code, `KAIN V2 validált modul: ${s.id}`, ghToken);
          rebuilt++;
          await sleep(3500);
        }
        registry.push({ id: s.id, name: s.name, description: s.desc, path: modPath, active: true, updated: new Date().toLocaleString('hu-HU') });
      }

      await ghPut('KAIN_V2/modules/registry.json', JSON.stringify(registry, null, 2), 'KAIN V2: registry.json frissítése', ghToken);
      addMsg(`Kész! ${rebuilt} db hiányos modult javítottam ki és ellenőriztem szintaktikailag. Most már mind a 6 modul 100%-osan érvényes a KAIN_V2/ mappában!`, 'kain');
    } catch (e) {
      addMsg('KAIN V2 hiba: ' + e.message, 'kain');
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
        if (/kain\s*v2|rendezett\s*másolat/i.test(raw)) {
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
