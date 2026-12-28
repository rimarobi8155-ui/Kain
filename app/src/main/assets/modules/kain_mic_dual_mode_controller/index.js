(function() {
  'void' === 'void';
  try {
    const moduleId = 'kain_mic_dual_mode_controller';
    let memory = KainMemory.get() || {};
    if (!memory[moduleId]) {
      memory[moduleId] = { activeMode: 'none', continuousActive: false };
      KainMemory.set(memory);
    }

    let pressTimer = null;
    let isLongPress = false;
    const longPressDuration = 500; // ms

    window.toggleVoice = function() {
      // Biztosítjuk, hogy a meglévő beszédmodult használjuk
      if (typeof window.toggleContinuousConversation === 'function') {
        window.toggleContinuousConversation();
      } else {
        const mem = KainMemory.get() || {};
        let state = mem[moduleId] || { continuousActive: false };
        state.continuousActive = !state.continuousActive;
        mem[moduleId] = state;
        KainMemory.set(mem);
        if (state.continuousActive) {
          if (typeof setFaceState === 'function') setFaceState('listening', 'Folyamatos mód aktív');
          if (typeof addMsg === 'function') addMsg('Folyamatos beszélgetési mód bekapcsolva.', 'kain');
        } else {
          if (typeof setFaceState === 'function') setFaceState('', 'Koppints a beszédhez');
          if (typeof addMsg === 'function') addMsg('Folyamatos beszélgetési mód kikapcsolva.', 'kain');
        }
      }
    };

    // Eseménykezelők a gombnyomáshoz és nyomva tartáshoz
    const faceEl = document.getElementById('digitalFace');
    if (faceEl && !faceEl.dataset.dualModeBound) {
      faceEl.dataset.dualModeBound = 'true';

      faceEl.addEventListener('mousedown', (e) => {
        isLongPress = false;
        pressTimer = setTimeout(() => {
          isLongPress = true;
          // 2. NYOMVA TARTÁS MÓD
          if (typeof setFaceState === 'function') setFaceState('listening', 'Nyomva tartás (Hallgatom...)');
          if (window.AndroidAudio && typeof window.AndroidAudio.startListening === 'function') {
            window.AndroidAudio.startListening();
          }
        }, longPressDuration);
      });

      faceEl.addEventListener('mouseup', (e) => {
        clearTimeout(pressTimer);
        if (isLongPress) {
          // Elengedéskor zárja le a hangfelvételt
          if (window.AndroidAudio && typeof window.AndroidAudio.stopListening === 'function') {
            window.AndroidAudio.stopListening();
          }
          if (typeof setFaceState === 'function') setFaceState('thinking', 'Feldolgozás...');
        } else {
          // 1. RÖVID GOMBNYOMÁS MÓD (kattintás kezeli az onclick-en keresztül is, de itt is biztosítjuk)
        }
      });

      faceEl.addEventListener('touchstart', (e) => {
        isLongPress = false;
        pressTimer = setTimeout(() => {
          isLongPress = true;
          if (typeof setFaceState === 'function') setFaceState('listening', 'Nyomva tartás (Hallgatom...)');
          if (window.AndroidAudio && typeof window.AndroidAudio.startListening === 'function') {
            window.AndroidAudio.startListening();
          }
        }, longPressDuration);
      });

      faceEl.addEventListener('touchend', (e) => {
        clearTimeout(pressTimer);
        if (isLongPress) {
          if (window.AndroidAudio && typeof window.AndroidAudio.stopListening === 'function') {
            window.AndroidAudio.stopListening();
          }
          if (typeof setFaceState === 'function') setFaceState('thinking', 'Feldolgozás...');
        }
      });
    }
  } catch (err) {
    console.error('Hiba a KainMicDualModeController modulban:', err);
  }
})();