(function() {
  if (!window.KainModules) {
    window.KainModules = {};
  }

  window.KainModules.smart_voice_notes_manager = {
    init: function() {
      console.log("[SmartVoiceNotes] Modul inicializálva.");
      
      // Megfigyeljük a küldött parancsokat / üzeneteket, ha a hangüzenet szöveges formában bekerül
      const originalSendCmd = window.sendCmd;
      if (typeof originalSendCmd === 'function') {
        window.sendCmd = function(customText) {
          const text = customText || (window.cmdInput ? window.cmdInput.value : '');
          if (text && typeof text === 'string') {
            const lower = text.toLowerCase();
            
            // Jegyzetelés detektálása
            if (lower.startsWith('jegyzet:') || lower.startsWith('jegyezd fel:') || lower.includes('jegyezd meg')) {
              const noteContent = text.replace(/^(jegyzet:|jegyezd fel:|jegyezd meg)/i, '').trim();
              if (noteContent) {
                let mem = KainMemory.get() || {};
                if (!mem.voice_notes) {
                  mem.voice_notes = [];
                }
                mem.voice_notes.push({
                  text: noteContent,
                  timestamp: new Date().toISOString()
                });
                KainMemory.set(mem);
                
                if (typeof addMsg === 'function') {
                  addMsg('Sikeresen rögzítettem a memóriámba: "' + noteContent + '"', 'kain');
                }
                if (window.cmdInput) window.cmdInput.value = '';
                return;
              }
            }
            
            // Felolvasás / Jegyzetek listázása detektálása
            if (lower.includes('olvasd fel a jegyzeteim') || lower.includes('mik a jegyzeteim') || lower.includes('mutasd a jegyzeteket')) {
              let mem = KainMemory.get() || {};
              let notes = mem.voice_notes || [];
              if (notes.length === 0) {
                if (typeof addMsg === 'function') {
                  addMsg('Nincsenek rögzített jegyzeteid a memóriámban.', 'kain');
                }
              } else {
                let responseText = 'A következő jegyzeteid vannak:\n' + notes.map((n, i) => `${i + 1}. ${n.text}`).join('\n');
                if (typeof addMsg === 'function') {
                  addMsg(responseText, 'kain');
                }
              }
              if (window.cmdInput) window.cmdInput.value = '';
              return;
            }
          }
          
          return originalSendCmd.apply(this, arguments);
        };
      }
    }
  };

  // Automatikus indítás
  window.KainModules.smart_voice_notes_manager.init();
})();