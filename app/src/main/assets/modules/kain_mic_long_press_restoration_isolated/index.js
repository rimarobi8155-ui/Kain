(function() {
  const moduleId = 'kain_mic_long_press_restoration_isolated';
  console.log(`[KAIN Module] Initializing: ${moduleId}`);

  let mem = KainMemory.get() || {};
  if (!mem[moduleId]) {
    mem[moduleId] = { restored: true, isolated: true, version: '1.0.0' };
    KainMemory.set(mem);
  }

  // Hosszú nyomásos mikrofon logika
  let longPressTimer = null;
  let isLongPressActive = false;
  const LONG_PRESS_DURATION = 600; // ms

  function handleMicTouchStart(e) {
    // Ne zavarja a rövid kattintásos folyamatos módot
    if (e.target.dataset && e.target.dataset.mode === 'short_press') return;

    isLongPressActive = false;
    longPressTimer = setTimeout(() => {
      isLongPressActive = true;
      console.log("[KAIN Mic] Long press activated. Starting PTT (Push-To-Talk) stream.");
      if (window.AndroidAudio && typeof window.AndroidAudio.startListening === 'function') {
        window.AndroidAudio.startListening();
      }
      if (typeof setFaceState === 'function') {
        setFaceState('listening', 'Hosszú nyomásos rögzítés...');
      }
    }, LONG_PRESS_DURATION);
  }

  function handleMicTouchEnd(e) {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }

    if (isLongPressActive) {
      isLongPressActive = false;
      console.log("[KAIN Mic] Long press released. Stopping PTT stream.");
      if (window.AndroidAudio && typeof window.AndroidAudio.stopListening === 'function') {
        window.AndroidAudio.stopListening();
      }
      if (typeof setFaceState === 'function') {
        setFaceState('', 'Koppints a beszédhez');
      }
      // Esemény továbbítás megakadályozása, hogy ne érintse a rövid kattintást
      e.stopPropagation();
      e.preventDefault();
    }
  }

  // Csatolás a digitális archoz vagy mikrofon vezérlőhöz ha létezik
  const faceEl = document.getElementById('digitalFace');
  if (faceEl) {
    // Eltávolítjuk a régi listener-eket ha lennének, majd hozzáadjuk a szeparáltakat
    faceEl.removeEventListener('touchstart', handleMicTouchStart);
    faceEl.removeEventListener('touchend', handleMicTouchEnd);
    faceEl.removeEventListener('mousedown', handleMicTouchStart);
    faceEl.removeEventListener('mouseup', handleMicTouchEnd);

    faceEl.addEventListener('touchstart', handleMicTouchStart, { passive: true });
    faceEl.addEventListener('touchend', handleMicTouchEnd);
    faceEl.addEventListener('mousedown', handleMicTouchStart);
    faceEl.addEventListener('mouseup', handleMicTouchEnd);
  }

  window.KainMicLongPressRestored = true;
})();