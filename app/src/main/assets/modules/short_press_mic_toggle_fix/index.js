(function() {
  window.shortPressMicToggleManager = {
    active: false,
    init: function() {
      const digitalFace = document.getElementById('digitalFace');
      if (!digitalFace) return;

      // Eltávolítjuk a régi kattintási eseményt, ha van, és beállítjuk a sajátunkat
      digitalFace.onclick = function(e) {
        // Ellenőrizzük, hogy a hosszú nyomás (ha van külön logika) nem futott-e le
        window.shortPressMicToggleManager.toggle();
      };
      
      // Hozzáadjuk a folyamatos beszélgetési figyelőt, ha a continuous_conversation_module aktív
      if (window.ContinuousConversation && typeof window.ContinuousConversation.onResponseFinished === 'function') {
        const originalOnFinish = window.ContinuousConversation.onResponseFinished;
        window.ContinuousConversation.onResponseFinished = function() {
          originalOnFinish();
          if (window.shortPressMicToggleManager.active && typeof toggleVoice === 'function') {
            setTimeout(() => {
              if (window.shortPressMicToggleManager.active) {
                toggleVoice();
              }
            }, 1000);
          }
        };
      }
    },
    toggle: function() {
      this.active = !this.active;
      if (this.active) {
        if (typeof addMsg === 'function') addMsg('Folyamatos beszélgetés bekapcsolva.', 'kain');
        if (typeof toggleVoice === 'function') toggleVoice();
      } else {
        if (typeof addMsg === 'function') addMsg('Mikrofon kikapcsolva.', 'kain');
        if (typeof stopVoice === 'function') stopVoice();
      }
      if (typeof KainMemory !== 'undefined' && KainMemory.get) {
        let mem = KainMemory.get() || {};
        mem.shortMicActive = this.active;
        KainMemory.set(mem);
      }
    }
  };

  try {
    window.shortPressMicToggleManager.init();
  } catch (err) {
    console.error("Hiba a rövid nyomásos mikrofon modul inicializálásakor:", err);
  }
})();