(function() {
  const moduleId = 'single_press_mic_activation_module';
  console.log("Modul betöltése: " + moduleId);

  // KainMemory inicializálás vagy olvasás
  let mem = KainMemory.get() || {};
  mem.single_press_mic_active = true;
  KainMemory.set(mem);

  // Jelenlegi toggleVoice felülírása az egyszeri nyomáshoz
  window.toggleVoice = function() {
    console.log("Egyszeri gombnyomásos mikrofon aktiválás meghívva.");
    if (typeof setFaceState === 'function') {
      setFaceState('listening', 'Beszélj most...');
    }
    if (window.AndroidAudio && typeof window.AndroidAudio.startListening === 'function') {
      window.AndroidAudio.startListening();
    } else if (window.KainAndroidBridge && typeof window.KainAndroidBridge.startListening === 'function') {
      window.KainAndroidBridge.startListening();
    } else {
      console.warn("Nincs natív hangfelvételi híd, webes szimuláció.");
      if (typeof addMsg === 'function') {
        addMsg('Mikrofon engedélyezve (egyszeri nyomás).', 'kain');
      }
    }
  };

  // Biztosítjuk, hogy a digitális arc eseménykezelője is megfelelően hívja
  const digitalFaceEl = document.getElementById('digitalFace');
  if (digitalFaceEl) {
    // Eltávolítjuk a régi eseményeket klónozással, ha szükséges, vagy simán felülírjuk az onclick-et
    digitalFaceEl.onclick = function() {
      window.toggleVoice();
    };
  }

  // Modul regisztráció a KAIN rendszerben
  if (!window.kainModules) {
    window.kainModules = {};
  }
  window.kainModules[moduleId] = {
    status: 'active',
    version: '1.0.0'
  };
})();