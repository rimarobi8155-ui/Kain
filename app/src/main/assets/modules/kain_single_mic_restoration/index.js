(function() {
  console.log("KAIN // Single Mic Restoration Modul inicializálása...");

  // Biztonsági mentés készítése a localStorage állapotról
  try {
    const memoryData = KainMemory.get() || {};
    memoryData.single_mic_backup = {
      timestamp: new Date().toISOString(),
      previous_mode: memoryData.mic_mode || 'dual'
    };
    KainMemory.set(memoryData);
    console.log("Biztonsági mentés sikeresen elmentve.");
  } catch (e) {
    console.error("Hiba a biztonsági mentés során:", e);
  }

  // Dual mic / push-to-talk vezérlők letiltása és egységesítése
  window.toggleVoice = function() {
    if (typeof startListening === 'function') {
      startListening();
    } else if (window.AndroidAudio && typeof window.AndroidAudio.startListening === 'function') {
      window.AndroidAudio.startListening();
    } else {
      console.warn("A hangfelismerő funkció nem elérhető.");
      if (typeof addMsg === 'function') {
        addMsg("Hangfelismerés indítása...", "kain");
      }
    }
  };

  // Eredeti, egyetlen mikrofonmód logika biztosítása
  window.handleSingleMicRecordingComplete = function(transcript) {
    if (!transcript) return;
    if (typeof cmdInput !== 'undefined' && cmdInput) {
      cmdInput.value = transcript;
    }
    if (typeof sendCmd === 'function') {
      sendCmd();
    }
  };

  return true;
})();