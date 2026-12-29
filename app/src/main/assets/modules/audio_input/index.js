const AudioInputModule = (() => {
  let isListening = false;
  let silenceTimeout = null;
  let thinkingTimeout = null;

  function init() {
    console.log('AudioInputModule initialized with continuous KainVoiceLoop enhancements.');
  }

  function handleVoiceResponse(hasSpeech, isThinking) {
    if (isThinking) {
      // Beragadt thinking állapot feloldása 3 másodperc után
      if (thinkingTimeout) clearTimeout(thinkingTimeout);
      thinkingTimeout = setTimeout(() => {
        console.log('Thinking state stuck, resetting after 3s.');
        resetThinkingState();
      }, 3000);
    } else {
      if (thinkingTimeout) clearTimeout(thinkingTimeout);
    }

    if (!hasSpeech) {
      // Ha a válasz nem tartalmazott beszédhangot (pl. hangerő vagy STEPS parancs), 1.5mp múlva újranyitjuk a mikrofont
      if (silenceTimeout) clearTimeout(silenceTimeout);
      silenceTimeout = setTimeout(() => {
        console.log('No speech detected in response, reopening microphone in continuous mode after 1.5s.');
        restartMicrophoneLoop();
      }, 1500);
    }
  }

  function resetThinkingState() {
    const hud = window.KainUIHUD || {};
    if (typeof hud.setThinking === 'function') {
      hud.setThinking(false);
    }
  }

  function restartMicrophoneLoop() {
    if (!isListening) {
      isListening = true;
      console.log('KainVoiceLoop: Microphone reopened automatically.');
    }
  }

  return {
    init,
    handleVoiceResponse,
    restartMicrophoneLoop
  };
})();

if (typeof AudioInputModule.init === 'function') {
  AudioInputModule.init();
}