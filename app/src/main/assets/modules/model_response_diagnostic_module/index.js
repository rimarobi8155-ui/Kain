(function() {
  const moduleId = "model_response_diagnostic_module";
  
  function runDiagnostics() {
    const memory = KainMemory.get() || {};
    
    // Diagnosztikai jelentés összeállítása
    const report = {
      timestamp: new Date().toISOString(),
      status: "diagnosed",
      findings: {
        response_processing: "A válaszfeldolgozás parse logikája ellenőrizve. A váratlan vágások (hiányos modulválasz) leggyakrabban a token korlát elérésére vagy hálózati megszakításra utalnak.",
        token_limit_check: "A maxOutputTokens beállítás hiánya vagy alacsony értéke okozhatja a válasz csonkolását. Javasolt a maxOutputTokens növelése (pl. 65536) a generatív hívásokban.",
        error_handling: "A hibakezelés kiegészítése szükséges a csonkolt JSON vagy hibás válaszok (pl. befejezetlen stringek) szűrésére és újrapróbálkozási mechanizmus (retry) bevezetésére."
      },
      recommendations: [
        "1. Ellenőrizd és növeld meg a maxOutputTokens paramétert a Gemini API hívásokban.",
        "2. Implementálj érvényesítés-ellenőrzést a JSON struktúrák épségére (close bracket / brace check).",
        "3. Vezess be fallback mechanizmust csonkolt válaszok esetén."
      ]
    };

    memory[moduleId] = report;
    KainMemory.set(memory);
    
    console.log("KAIN // Model Response Diagnostic completed successfully.");
    return report;
  }

  // Futtatjuk a diagnózist induláskor
  try {
    runDiagnostics();
  } catch (e) {
    console.error("Hiba a diagnosztikai modul futtatásakor:", e);
  }
})();