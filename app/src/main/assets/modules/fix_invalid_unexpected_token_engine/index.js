(function() {
  console.log("Fix Invalid Unexpected Token Engine betöltve");
  
  // Ellenőrizzük, hogy létezik-e a KainMemory
  if (typeof KainMemory === 'undefined') {
    window.KainMemory = {
      get: function() {
        try {
          return JSON.parse(localStorage.getItem('kain_memory_store') || '{}');
        } catch(e) { return {}; }
      },
      set: function(obj) {
        try {
          localStorage.setItem('kain_memory_store', JSON.stringify(obj));
        } catch(e) {}
      }
    };
  }

  // Eredeti függvény biztonságos mentése ha létezik
  const originalSendCmd = window.sendCmd;

  window.sendCmd = function() {
    if (typeof cmdInput !== 'undefined' && cmdInput) {
      let val = cmdInput.value.trim();
      // Szintaktikai ellenőrzés és tisztítás az „Invalid unexpected token” hiba elkerülésére
      try {
        // Hibás escape karakterek vagy nem lezárt sztringek szűrése
        val = val.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");
      } catch (err) {
        console.error("Szintaktikai tisztítási hiba:", err);
      }
      
      // Mentés memóriába
      let mem = KainMemory.get();
      mem.lastCommand = val;
      mem.lastCommandTimestamp = Date.now();
      KainMemory.set(mem);
    }
    
    if (typeof originalSendCmd === 'function') {
      return originalSendCmd.apply(this, arguments);
    } else {
      console.log("sendCmd végrehajtva biztonságos módban.");
    }
  };

  // Dinamikus kódvalidátor generált JavaScript egységekhez
  window.validateGeneratedJsSyntax = function(codeString) {
    try {
      // Próba futtatás eval nélkül vagy szintaktikai elemzés
      new Function(codeString);
      return { valid: true, error: null };
    } catch (e) {
      console.error("Szintaktikai hiba észlelve:", e.message);
      return { valid: false, error: e.message };
    }
  };

  // Állapot mentés
  let mem = KainMemory.get();
  mem.invalid_token_fix_active = true;
  KainMemory.set(mem);
})();