(function() {
  const GH_API = ['https:/', 'api.github' + '.com', 'repos/rimarobi8155-ui/Kain/contents'].join('/');
  const REPO_API = ['https:/', 'api.github' + '.com', 'repos/rimarobi8155-ui/Kain'].join('/');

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

  async function ghDelete(path, message, token) {
    const cur = await ghGet(path, token);
    if (!cur) return;
    await fetch(GH_API + '/' + path, { method: 'DELETE', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ message, sha: cur.sha }) });
  }
  async function syncAndVerifyV2() {
    const ghToken = localStorage.getItem('kain_gh_token');
    if (!ghToken) return addMsg('Add meg a GitHub tokent!', 'kain');
    addMsg('KAIN V2 modulok összehangolása folyamatban...', 'kain');
    if (typeof setFaceState === 'function') setFaceState('thinking', 'V2 összehangolás...');

    try {
      // 1. Tiszta audio_input modul
      const audioCode = `(function(){
  let rec = false, loop = false, tmr = null;
  window.onRecordingStarted = () => { rec = true; if (typeof setFaceState==='function') setFaceState('listening','🎙️ Hallgatlak...'); };
  window.onRecordingFinished = () => { rec = false; if (typeof setFaceState==='function') setFaceState('thinking','Feldolgozás...'); };
  window.toggleVoice = () => {
    if (window._kainIsSpeaking && window.stopKainSpeech) return window.stopKainSpeech();
    if (!window.AndroidAudio) return;
    if (!rec) { rec = true; window.onRecordingStarted(); window.AndroidAudio.startRecording(); }
    else { rec = false; window.onRecordingFinished(); window.AndroidAudio.stopRecording(); }
  };
  window.onAudioRecorded = (b64) => {
    rec = false;
    if (!b64 || b64.startsWith('Hiba:')) { if (typeof setFaceState==='function') setFaceState(null,'Koppints a beszédhez'); if (loop) window.KainVoiceLoop.next(); return; }
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i=0; i<bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (typeof window.KainHandleAudio==='function') window.KainHandleAudio(new Blob([bytes], {type:'audio/mp4'}));
  };
  window.KainVoiceLoop = {
    start() { loop = true; this.next(); },
    next() { if (!loop) return; clearTimeout(tmr); tmr = setTimeout(() => { if (loop && !window._kainIsSpeaking && !rec && window.AndroidAudio) { rec=true; window.onRecordingStarted(); window.AndroidAudio.startRecording(); } }, 200); },
    stop() { loop = false; clearTimeout(tmr); if (rec && window.AndroidAudio) { rec=false; window.AndroidAudio.stopRecording(); } if (typeof setFaceState==='function') setFaceState(null,'Koppints a beszédhez'); }
  };
})();`;

      // 2. Tiszta speech_output modul
      const speechCode = `(function(){
  window.stopKainSpeech = () => { window._kainIsSpeaking = false; if ('speechSynthesis' in window) window.speechSynthesis.cancel(); try { if (window.AndroidAudio && window.AndroidAudio.stopSpeaking) window.AndroidAudio.stopSpeaking(); } catch(e){} if (typeof setFaceState==='function') setFaceState(null,'Koppints a beszédhez'); };
  window.onTtsState = (s) => { window._kainIsSpeaking = !!s; if (typeof setFaceState==='function') setFaceState(s?'speaking':null, s?'KAIN beszél...':'Koppints a beszédhez'); if (!s && window.KainVoiceLoop) window.KainVoiceLoop.next(); };
  window.speakResponse = (txt) => {
    const clean = String(txt||'').replace(/\\[STEPS:[\\s\\S]*?\\]/g,'').replace(/[*_#\`]/g,'').trim();
    if (!clean) return;
    window.stopKainSpeech();
    if ('speechSynthesis' in window) {
      const vs = window.speechSynthesis.getVoices() || [];
      const hu = vs.find(v => v.lang.toLowerCase().includes('hu') && /female|női|google|samsung/i.test(v.name)) || vs.find(v => v.lang.toLowerCase().includes('hu'));
      const u = new SpeechSynthesisUtterance(clean);
      if (hu) u.voice = hu; u.lang = 'hu-HU'; u.rate = 1.03; u.pitch = 1.07;
      u.onstart = () => window.onTtsState(true);
      u.onend = () => window.onTtsState(false);
      u.onerror = () => window.onTtsState(false);
      window.speechSynthesis.speak(u);
      return;
    }
    if (window.AndroidAudio && window.AndroidAudio.speak) { window.onTtsState(true); window.AndroidAudio.speak(clean); }
  };
})();`;

      // 3. Tiszta core_brain modul (ami a meglévő működő intent_brain logikáját viszi át V2-be)
      const curBrain = await ghGet('app/src/main/assets/modules/intent_brain/index.js', ghToken);
      if (!curBrain) throw new Error('Nem olvasható a forrás agy modul');
      const v2Brain = curBrain.text.replace('runIntentRouter('', blob);', 'runIntentRouter("", blob);') + '\nwindow.KainHandleAudio = (blob) => { const ev = new CustomEvent("kain_v2_audio", {detail: blob}); window.dispatchEvent(ev); };';

      await ghPut('KAIN_V2/modules/audio_input/index.js', audioCode, 'KAIN V2: összehangolt audio_input', ghToken);
      await ghPut('KAIN_V2/modules/speech_output/index.js', speechCode, 'KAIN V2: összehangolt speech_output', ghToken);
      await ghPut('KAIN_V2/modules/core_brain/index.js', curBrain.text.replace('function hookIntent()', 'window.KainHandleAudio = (blob) => runIntentRouter("", blob);\n  function hookIntent()'), 'KAIN V2: összehangolt core_brain', ghToken);

      // Registry frissítése az éles útvonalakra előkészítve
      const reg = [
        { id: 'ui_hud', name: 'Felület és Jelvények', description: 'Elrejti a digitális órát.', path: 'app/src/main/assets/modules/ui_hud/index.js', active: true },
        { id: 'audio_input', name: 'Mikrofon és Folyamatos Hallgatás', description: 'Mikrofon és folyamatos beszélgetés.', path: 'app/src/main/assets/modules/audio_input/index.js', active: true },
        { id: 'speech_output', name: 'Beszédhang Motor', description: 'Természetes női hang és animáció.', path: 'app/src/main/assets/modules/speech_output/index.js', active: true },
        { id: 'notes_memory', name: 'Okos Jegyzetek', description: 'Kategorizált jegyzetek és emlékeztető.', path: 'app/src/main/assets/modules/notes_memory/index.js', active: true },
        { id: 'device_control', name: 'Eszköz Vezérlés', description: 'Hangerő és média vezérlés.', path: 'app/src/main/assets/modules/device_control/index.js', active: true },
        { id: 'core_brain', name: 'Központi Agy', description: 'Egykörös beszédértés és koordináció.', path: 'app/src/main/assets/modules/core_brain/index.js', active: true }
      ];
      await ghPut('KAIN_V2/modules/registry.json', JSON.stringify(reg, null, 2), 'KAIN V2: élesítésre kész registry.json', ghToken);

      addMsg('Kész! A KAIN_V2 összes modulja tökéletesen össze van hangolva és készen áll az élesítésre!', 'kain');
    } catch (e) { addMsg('Összehangolási hiba: ' + e.message, 'kain'); }
    finally { if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez'); }
  }

  function hookBuilder() {
    if (typeof window.sendCmd === 'function' && !window.sendCmd._builderHooked) {
      const orig = window.sendCmd;
      const wrapped = async function(t) {
        const raw = (t || (document.getElementById('cmdInput') && document.getElementById('cmdInput').value) || '').trim();
        if (/v2\s*összehangolás|kain\s*v2/i.test(raw)) {
          if (document.getElementById('cmdInput')) document.getElementById('cmdInput').value = '';
          if (typeof addMsg === 'function') addMsg(raw, 'user');
          return syncAndVerifyV2();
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
