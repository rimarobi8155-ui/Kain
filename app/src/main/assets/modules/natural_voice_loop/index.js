(function() {
  if (!window.KAIN_MODULES) window.KAIN_MODULES = {};

  const VoiceLoop = {
    active: false,
    reopenTimer: null,

    start() {
      this.active = true;
      if (typeof setFaceState === 'function') setFaceState('listening', 'Folyamatos mód: hallgatlak...');
      this.listenNow();
    },

    listenNow() {
      if (!this.active) return;
      clearTimeout(this.reopenTimer);
      this.reopenTimer = setTimeout(() => {
        if (!this.active) return;
        try {
          if (typeof window.onRecordingStarted === 'function') window.onRecordingStarted();
          if (window.AndroidAudio && typeof window.AndroidAudio.startRecording === 'function') {
            window.AndroidAudio.startRecording();
          } else if (typeof window.toggleVoice === 'function') {
            window.toggleVoice();
          }
        } catch (e) {}
      }, 150);
    },

    stop() {
      this.active = false;
      clearTimeout(this.reopenTimer);
      try {
        if (window.AndroidAudio && typeof window.AndroidAudio.stopRecording === 'function') {
          window.AndroidAudio.stopRecording();
        }
      } catch (e) {}
      if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez');
    }
  };

  // Amikor KAIN befejezi a beszédet (natív TTS onDone), folyamatos módban azonnal újranyitja a mikrofont
  function hookTtsLoop() {
    if (typeof window.onTtsState === 'function' && !window.onTtsState._loopHooked) {
      const origTts = window.onTtsState;
      const wrappedTts = function(isSpeaking) {
        origTts(isSpeaking);
        if (!isSpeaking && VoiceLoop.active) {
          VoiceLoop.listenNow();
        }
      };
      wrappedTts._loopHooked = true;
      window.onTtsState = wrappedTts;
    }

    // Ha üres felvétel vagy csend miatt leállt volna válasz nélkül, akkor is nyissa újra
    if (typeof window.onAudioRecorded === 'function' && !window.onAudioRecorded._loopHooked) {
      const origRec = window.onAudioRecorded;
      const wrappedRec = function(b64) {
        origRec(b64);
        if (!b64 && VoiceLoop.active) {
          VoiceLoop.listenNow();
        }
      };
      wrappedRec._loopHooked = true;
      window.onAudioRecorded = wrappedRec;
    }
  }

  hookTtsLoop();
  setInterval(hookTtsLoop, 1000);

  window.KainVoiceLoop = VoiceLoop;
  window.KAIN_MODULES['natural_voice_loop'] = VoiceLoop;
})();
