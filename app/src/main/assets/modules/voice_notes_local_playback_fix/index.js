(function() {
  const moduleId = 'voice_notes_local_playback_fix';
  
  function initModule() {
    console.log("Hangjegyzet Helyi Felolvasó Modul inicializálva.");

    // Eredeti sendCmd vagy üzenetkezelő elkapása, ha szükséges, 
    // vagy a KainMemory integráció biztosítása.
    if (typeof window.KainMemory !== 'undefined') {
      let memory = window.KainMemory.get() || {};
      if (!memory.voice_notes) {
        memory.voice_notes = [];
        window.KainMemory.set(memory);
      }
    }

    // Interceptáljuk a hangparancsokat vagy üzenetküldést, ha a felhasználó jegyzetet diktál
    const originalSendCmd = window.sendCmd;
    if (typeof originalSendCmd === 'function') {
      window.sendCmd = function() {
        const text = cmdInput.value.trim();
        const lowerText = text.toLowerCase();

        // Hangjegyzet mentése vagy olvasása parancs felismerése
        if (lowerText.includes('jegyzet') || lowerText.includes('emlékeztető') || lowerText.includes('visszaolvas')) {
          addMsg(text, 'user');
          cmdInput.value = '';

          let memory = window.KainMemory ? window.KainMemory.get() : {};
          if (!memory.voice_notes) memory.voice_notes = [];

          if (lowerText.includes('mentsd') || lowerText.includes('jegyezd meg') || lowerText.startsWith('jegyzet:')) {
            const noteText = text.replace(/jegyzet:|mentsd el|jegyezd meg/gi, '').trim();
            memory.voice_notes.push({ text: noteText, time: new Date().toISOString() });
            if (window.KainMemory) window.KainMemory.set(memory);
            addMsg("Jegyzet sikeresen elmentve a memóriámba: " + noteText, 'kain');
            return;
          } else if (lowerText.includes('visszaolvas') || lowerText.includes('mik a jegyzeteim') || lowerText.includes('olvasd fel')) {
            if (memory.voice_notes.length === 0) {
              addMsg("Nincsenek elmentett jegyzeteid a memóriámban.", 'kain');
            } else {
              let notesList = memory.voice_notes.map((n, i) => `${i + 1.}. jegyzet: ${n.text}`).join('. ');
              addMsg("Íme a memóriámból olvasott jegyzeteid: " + notesList, 'kain');
            }
            return;
          }
        }

        // Ha nem hangjegyzet parancs, futtassuk az eredetit
        if (originalSendCmd) {
          originalSendCmd.apply(this, arguments);
        }
      };
    }
  }

  if (document.readyState === 'loading') {
    window.addEventListener('load', initModule);
  } else {
    initModule();
  }
})();