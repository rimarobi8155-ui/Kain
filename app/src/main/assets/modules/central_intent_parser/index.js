(function() {
  const modId = "central_intent_parser";
  
  function initModule() {
    console.log("Központi Szándék-értelmező modul inicializálása...");
    
    // Regisztráljuk a modult a memóriában, ha szükséges
    let mem = KainMemory.get() || {};
    if (!mem[modId]) {
      mem[modId] = { active: true, lastIntent: null };
      KainMemory.set(mem);
    }

    // Eredeti sendCmd funkció megkeresése és kiegészítése (Monkey Patching)
    if (typeof window.sendCmd === 'function' && !window.sendCmd._intentHooked) {
      const originalSendCmd = window.sendCmd;
      
      window.sendCmd = function() {
        const input = document.getElementById('cmdInput');
        if (!input) return originalSendCmd.apply(this, arguments);
        
        const text = input.value.trim();
        if (!text) return originalSendCmd.apply(this, arguments);

        const lower = text.toLowerCase();

        // Ellenőrizzük, hogy zeneindításról vagy fejlesztésről van-e szó, de hiányos a cél
        const isMusicIntent = lower.includes('zene') || lower.includes('hallgatni') || lower.includes('számot') || lower.includes('szám');
        const isDevIntent = lower.includes('fejleszt') || lower.includes('javítsd meg') || lower.includes('írj') || lower.includes('kód');

        // Ha laza beszéd és hiányos a zeneindítás (pl. csak "indíts zenét")
        if (isMusicIntent && (lower === 'indíts zenét' || lower === 'zene' || lower === 'játszott le valamit' || lower === 'hallgatnék valamit')) {
          if (typeof addMsg === 'function') {
            addMsg("Milyen előadót vagy dalt szeretnél hallgatni?", "kain");
          }
          input.value = "";
          return;
        }

        // Ha laza beszéd és hiányos a fejlesztési cél (pl. csak "fejlessz valamit")
        if (isDevIntent && (lower === 'fejlessz' || lower === 'fejlessz valamit' || lower === 'javíts ki valamit')) {
          if (typeof addMsg === 'function') {
            addMsg("Pontosan milyen fejlesztést vagy módosítást szeretnél végrehajtani?", "kain");
          }
          input.value = "";
          return;
        }

        // Ha minden rendben, futtatjuk az eredeti sendCmd-t
        return originalSendCmd.apply(this, arguments);
      };
      window.sendCmd._intentHooked = true;
    }
  }

  // Azonnali futtatás (mivel a DOMContentLoaded nem használható)
  initModule();
})();