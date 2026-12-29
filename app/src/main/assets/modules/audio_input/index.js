(function() {
  let isRecording = false;
  let loopActive = false;
  let lastAutoStart = 0;

  function setMicUI(state, text) {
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
    const blob = new Blob([bytes], { type: 'audio/mp4' });
    if (typeof window.KainHandleAudio === 'function') {
      window.KainHandleAudio(blob);
    }
  };

  // Folyamatos beszélgetés figyelő: amint KAIN elhallgatott és kész a válasz, újranyitja a mikrofont
  setInterval(() => {
    if (!loopActive || isRecording || window._kainIsSpeaking) return;
    const f = document.getElementById('digitalFace');
    if (f && (f.classList.contains('speaking') || f.classList.contains('thinking') || f.classList.contains('listening'))) return;
    if (Date.now() - lastAutoStart < 1500) return;

    if (window.AndroidAudio && window.AndroidAudio.startRecording) {
      lastAutoStart = Date.now();
      isRecording = true;
      setMicUI('listening', '🎙️ Folyamatos mód...');
      window.AndroidAudio.startRecording();
    }
  }, 400);

  window.KainVoiceLoop = {
    isActive: () => loopActive,
    start() { loopActive = true; lastAutoStart = 0; },
    next() { lastAutoStart = 0; },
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
