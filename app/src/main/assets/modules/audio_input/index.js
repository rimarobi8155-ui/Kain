(function(){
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
})();