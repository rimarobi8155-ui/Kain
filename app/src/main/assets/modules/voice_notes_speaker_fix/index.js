(function() {
  const modId = 'voice_notes_speaker_fix';
  console.log("Modul betöltve: " + modId);

  // Figyeljük a parancsokat, és ha felolvasást kérnek, a speakResponse segítségével mondjuk ki a mentett jegyzeteket
  const originalSendCmd = window.sendCmd;
  if (typeof originalSendCmd === 'function') {
    window.sendCmd = function() {
      const text = cmdInput.value.trim();
      const lower = text.toLowerCase();
      
      if (lower.includes('felolvas') || lower.includes('mondd el a jegyzet') || lower.includes('olvasd fel a jegyzet')) {
        addMsg(text, 'user');
        cmdInput.value = '';
        
        let mem = null;
        if (typeof KainMemory !== 'undefined' && KainMemory.get) {
          mem = KainMemory.get();
        }
        
        let notes = [];
        if (mem && mem.notes) {
          notes = mem.notes;
        } else {
          try {
            notes = JSON.parse(localStorage.getItem('kain_voice_notes') || '[]');
          } catch(e) {
            notes = [];
          }
        }
        
        if (notes.length === 0) {
          const resp = "Nincsenek elmentett jegyzeteid, TesztElek.";
          addMsg(resp, 'kain');
          if (typeof speakResponse === 'function') {
            speakResponse(resp);
          }
        } else {
          const resp = "A mentett jegyzeteid a következők, TesztElek: " + notes.join(". ");
          addMsg(resp, 'kain');
          if (typeof speakResponse === 'function') {
            speakResponse(resp);
          }
        }
        return;
      }
      
      return originalSendCmd.apply(this, arguments);
    };
  }
})();