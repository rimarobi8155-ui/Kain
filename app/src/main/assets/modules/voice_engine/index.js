(function() {
  if ('speechSynthesis' in window) {
    var setHungarianVoice = function() {
      var voices = window.speechSynthesis.getVoices();
      var huVoice = voices.find(function(v) {
        return v.lang.startsWith('hu') && (v.name.toLowerCase().includes('female') || v.name.toLowerCase().includes('női') || v.name.toLowerCase().includes('zsuzsanna') || v.name.toLowerCase().includes('erika') || v.name.toLowerCase().includes('google'));
      }) || voices.find(function(v) { return v.lang.startsWith('hu'); });
      
      if (huVoice && window._kainLastUtterance) {
        window._kainLastUtterance.voice = huVoice;
      }
    };
    
    window.speechSynthesis.onvoiceschanged = setHungarianVoice;
    setHungarianVoice();
    
    var originalSpeak = window.speechSynthesis.speak;
    window.speechSynthesis.speak = function(utterance) {
      var voices = window.speechSynthesis.getVoices();
      var huVoice = voices.find(function(v) {
        return v.lang.startsWith('hu') && (v.name.toLowerCase().includes('female') || v.name.toLowerCase().includes('női') || v.name.toLowerCase().includes('google'));
      }) || voices.find(function(v) { return v.lang.startsWith('hu'); });
      
      if (huVoice) {
        utterance.voice = huVoice;
      }
      window._kainLastUtterance = utterance;
      
      utterance.onend = function() {
        if (typeof window.onTtsState === 'function') {
          window.onTtsState(false);
        }
        if (window.KainVoiceLoop && typeof window.KainVoiceLoop.start === 'function') {
          try {
            window.KainVoiceLoop.start();
          } catch(e) {}
        }
        if (window.AndroidAudio && typeof window.AndroidAudio.startRecording === 'function') {
          try {
            window.AndroidAudio.startRecording();
          } catch(e) {}
        }
      };
      
      if (window.KainVoiceLoop && typeof window.KainVoiceLoop.stop === 'function') {
        try {
          window.KainVoiceLoop.stop();
        } catch(e) {}
      }
      
      return originalSpeak.call(window.speechSynthesis, utterance);
    };
  }
})();