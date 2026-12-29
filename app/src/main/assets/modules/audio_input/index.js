(function() {
  let isRecording = false;
  let loopActive = false;
  let resumeTimer = null;

  function setMicUI(state, text) {
    if (typeof window.setFaceState === 'function') window.setFaceState(state, text);
  }

  function scheduleNextListen(delayMs) {
    if (!loopActive) return;
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      if (!loopActive || isRecording || window._kainIsSpeaking) return;
      const f = document.getElementById('digitalFace');
      if (f) f.classList.remove('thinking', 'speaking');
      if (window.AndroidAudio && typeof window.AndroidAudio.startRecording === 'function') {
        isRecording = true;
        setMicUI('listening', '🎙️ Folyamatos mód...');
        window.AndroidAudio.startRecording();
      }
    }, delayMs || 450);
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
      if (loopActive) scheduleNextListen(400);
      return;
    }
    if (!window.AndroidAudio) return;
    if (!isRecording) {
      isRecording = true;
      setMicUI('listening', loopActive ? '🎙️ Folyamatos mód...' : '🎙️ Hallgatlak...');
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

  function hookAudioCallback() {
    if (typeof window.onAudioRecorded === 'function' && !window.onAudioRecorded._aiHooked) {
      const prev = window.onAudioRecorded;
      const wrapped = function(b64) {
        isRecording = false;
        if (!b64 || b64.startsWith('Hiba:')) {
          setMicUI(null, 'Koppints a beszédhez');
          if (b64 && !loopActive && typeof addMsg === 'function') addMsg(b64, 'kain');
          if (loopActive) scheduleNextListen(400);
          return;
        }
        return prev(b64);
      };
      wrapped._aiHooked = true;
      window.onAudioRecorded = wrapped;
    }
  }
  hookAudioCallback();
  setInterval(hookAudioCallback, 800);

  // Ha KAIN válasza STEPS parancsot tartalmaz (pl. hangerőállítás), az index.html nem hív TTS-t,
  // ezért itt külön ütemezzük a mikrofon újranyitását a lépések lefutása után.
  function hookAddMsg() {
    if (typeof window.addMsg === 'function' && !window.addMsg._aiStepHooked) {
      const origAddMsg = window.addMsg;
      const wrappedMsg = function(text, who, imgSrc) {
        const res = origAddMsg(text, who, imgSrc);
        if (who === 'kain' && loopActive && text && /\[STEPS:/i.test(text)) {
          scheduleNextListen(1100);
        }
        return res;
      };
      wrappedMsg._aiStepHooked = true;
      window.addMsg = wrappedMsg;
    }
  }
  hookAddMsg();
  setInterval(hookAddMsg, 800);

  function hookTts() {
    if (typeof window.onTtsState === 'function' && !window.onTtsState._aiTtsHooked) {
      const origTts = window.onTtsState;
      const wrappedTts = function(speaking) {
        origTts(speaking);
        if (!speaking && loopActive) scheduleNextListen(400);
      };
      wrappedTts._aiTtsHooked = true;
      window.onTtsState = wrappedTts;
    }
  }
  hookTts();
  setInterval(hookTts, 800);

  window.KainVoiceLoop = {
    isActive: () => loopActive,
    start() { loopActive = true; isRecording = false; scheduleNextListen(600); },
    next() { isRecording = false; scheduleNextListen(450); },
    stop() {
      loopActive = false;
      clearTimeout(resumeTimer);
      if (isRecording && window.AndroidAudio && window.AndroidAudio.stopRecording) {
        isRecording = false;
        window.AndroidAudio.stopRecording();
      }
      setMicUI(null, 'Koppints a beszédhez');
    }
  };
})();
