(function() {
  window.KainModules = window.KainModules || {};
  
  const moduleId = "restore_single_press_mic_activation";
  
  window.KainModules[moduleId] = {
    init: function() {
      console.log("Modul inicializálva: " + moduleId);
      
      // Memória állapot betöltése vagy inicializálása
      let mem = KainMemory.get() || {};
      mem.micMode = "single_press";
      mem.longPressEnabled = false;
      mem.continuousConversationEnabled = false;
      KainMemory.set(mem);
      
      // Mikrofon logika felülírása/biztosítása a rövid gombnyomáshoz
      window.toggleVoice = function() {
        if (typeof setFaceState === 'function') {
          setFaceState('listening', 'Hangfelvétel indítva...');
        }
        if (window.AndroidAudio && typeof window.AndroidAudio.startRecording === 'function') {
          window.AndroidAudio.startRecording();
        } else {
          console.warn("AndroidAudio.startRecording nem elérhető, szimuláció.");
          setTimeout(() => {
            if (typeof setFaceState === 'function') {
              setFaceState('thinking', 'Feldolgozás...');
            }
          }, 3000);
        }
      };
      
      // Hosszú gombnyomási és folyamatos beszélgetési események eltávolítása/semlegesítése
      const digitalFaceElem = document.getElementById('digitalFace');
      if (digitalFaceElem) {
        // Klónozás az összes eddigi event listener eltávolításához
        const newFace = digitalFaceElem.cloneNode(true);
        digitalFaceElem.parentNode.replaceChild(newFace, digitalFaceElem);
        
        newFace.addEventListener('click', function() {
          window.toggleVoice();
        });
      }
    },
    
    test: function() {
      try {
        const mem = KainMemory.get();
        if (!mem || mem.micMode !== "single_press") return false;
        if (typeof window.toggleVoice !== 'function') return false;
        return true;
      } catch (e) {
        return false;
      }
    }
  };

  if (window.KainModules[moduleId].test()) {
    window.KainModules[moduleId].init();
  }
})();