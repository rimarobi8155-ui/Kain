(function() {
  // Audio input and KainVoiceLoop continuous conversation state fix
  window.KainAudioInput = {
    init: function() {
      if (this.initialized) return;
      this.initialized = true;
      
      // Biztosítjuk, hogy a KainVoiceLoop ne kapcsolja ki a mikrofont parancs végrehajtás után
      document.addEventListener('kain-command-executed', (e) => {
        if (window.isContinuousModeActive && typeof window.resumeKainVoiceLoop === 'function') {
          setTimeout(() => {
            window.resumeKainVoiceLoop();
          }, 200);
        }
      });
    }
  };
  window.KainAudioInput.init();
})();