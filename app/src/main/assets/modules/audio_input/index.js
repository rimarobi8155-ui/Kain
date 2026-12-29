(function() {
  let isRecording = false;
  let loopActive = false;
  let lastAutoStart = 0;
  let thinkingSince = 0;

  function setMicUI(state, text) {
    if (state === 'thinking') thinkingSince = Date.now();
    else thinkingSince = 0;
    if (typeof setFaceState === 'function') setFaceState(state, text);
  }

  window.onRecordingStarted = function() {
    isRecording = true;
    setMicUI('listening', loopActive ? '🎙️ Folyamatos mód...' : '🎙️ Hallgatlak...');
  };

  window.onRecordingFinished = function() {
    isRecording = false;
    setMicUI('thinking', 'Feldolgozás...');
  };

  function handleMicTap(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    if (window._kainIsSpeaking) {
      if (typeof window.stopKainSpeech === 'function') window.stopKainSpeech();
      return;
    }
    if (!window.AndroidAudio) return;
    if (!isRecording) {
      isRecording = true;
      setMicUI('listening', '🎙️ Hallgatlak...');
      window.AndroidAudio.startRecording();
    } else {
      isRecording = false;
      setMicUI('thinking', 'Feldolgozás...');
      window.AndroidAudio.stopRecording();
    }
  }

  const face = document.getElementById('digitalFace');
  if (face) {
    face.removeAttribute('onclick');
    face.onclick = handleMicTap;
  }
  window.toggleVoice = handleMicTap;

  function ensureAudioHook() {
    if (typeof window.onAudioRecorded === 'function' && !window.onAudioRecorded._aiWrapped) {
      const prevOnAudio = window.onAudioRecorded;
      const wrapped = function(b64) {
        isRecording = false;
        if (!b64 || b64.startsWith('Hiba:')) {
          setMicUI(null, 'Koppints a beszédhez');
          if (b64 && !loopActive && typeof addMsg === 'function') addMsg(b64, 'kain');
          return;
        }
        return prevOnAudio(b64);
      };
      wrapped._aiWrapped = true;
      window.onAudioRecorded = wrapped;
    }
  }

  window.onAudioRecorded = function(b64) {
    isRecording = false;
    if (!b64 || b64.startsWith('Hiba:')) {
      setMicUI(null, 'Koppints a beszédhez');
      if (b64 && !loopActive && typeof addMsg === 'function') addMsg(b64, 'kain');
      return;
    }
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (typeof window.KainHandleAudio === 'function') {
      window.KainHandleAudio(new Blob([bytes], { type: 'audio/mp4' }));
    }
  };
  ensureAudioHook();
  setInterval(ensureAudioHook, 1000);

  setInterval(() => {
    if (!loopActive || isRecording || window._kainIsSpeaking) return;
    const f = document.getElementById('digitalFace');
    if (f && f.classList.contains('thinking') && thinkingSince && Date.now() - thinkingSince > 3500) {
      f.classList.remove('thinking');
      thinkingSince = 0;
    }
    if (f && (f.classList.contains('speaking') || f.classList.contains('thinking') || f.classList.contains('listening'))) return;
    if (Date.now() - lastAutoStart < 1200) return;

    if (window.AndroidAudio && window.AndroidAudio.startRecording) {
      lastAutoStart = Date.now();
      isRecording = true;
      setMicUI('listening', '🎙️ Folyamatos mód...');
      window.AndroidAudio.startRecording();
    }
  }, 350);

  window.KainVoiceLoop = {
    isActive: () => loopActive,
    start() { loopActive = true; isRecording = false; lastAutoStart = 0; },
    next() { isRecording = false; lastAutoStart = 0; },
    stop() {
      loopActive = false;
      if (isRecording && window.AndroidAudio && window.AndroidAudio.stopRecording) {
        isRecording = false;
        window.AndroidAudio.stopRecording();
      }
      setMicUI(null, 'Koppints a beszédhez');
    }
  };
})();
