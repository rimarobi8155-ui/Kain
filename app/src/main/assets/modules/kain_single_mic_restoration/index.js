(function() {
  const memoryKey = 'kain_single_mic_backup_state';
  let micState = KainMemory.get() || { mode: 'single', active: false };

  micState.mode = 'single';
  micState.active = false;
  KainMemory.set(micState);

  window.toggleVoice = function() {
    let state = KainMemory.get() || { mode: 'single', active: false };
    state.active = !state.active;
    KainMemory.set(state);

    if (state.active) {
      if (typeof setFaceState === 'function') {
        setFaceState('listening', 'Hallgatom...');
      }
      if (window.AndroidAudio && typeof window.AndroidAudio.startListening === 'function') {
        window.AndroidAudio.startListening();
      } else if (window.KainAndroidBridge && typeof window.KainAndroidBridge.startListening === 'function') {
        window.KainAndroidBridge.startListening();
      } else {
        console.log('Single mic mode: Listening started (Web fallback)');
      }
    } else {
      if (typeof setFaceState === 'function') {
        setFaceState('', 'Koppints a beszédhez');
      }
      if (window.AndroidAudio && typeof window.AndroidAudio.stopListening === 'function') {
        window.AndroidAudio.stopListening();
      } else if (window.KainAndroidBridge && typeof window.KainAndroidBridge.stopListening === 'function') {
        window.KainAndroidBridge.stopListening();
      } else {
        console.log('Single mic mode: Listening stopped (Web fallback)');
      }
    }
  };
})();