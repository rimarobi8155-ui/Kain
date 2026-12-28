(function() {
  const MODULE_ID = "model_response_diagnostic_module_fix";
  
  // 1. Biztonsági mentés készítése a KainMemory-ból
  function createBackup() {
    try {
      const currentData = KainMemory.get() || {};
      const backupKey = "kain_backup_" + Date.now();
      localStorage.setItem(backupKey, JSON.stringify(currentData));
      console.log("[KAIN ARCHITECT] Biztonsági mentés létrehozva: " + backupKey);
      return true;
    } catch (e) {
      console.error("[KAIN ARCHITECT] Hiba a biztonsági mentés során:", e);
      return false;
    }
  }

  // 2. Diagnosztikai motor a Gemini API válaszokhoz
  function diagnoseResponse(aiData) {
    const diagnosticReport = {
      isValid: true,
      errors: [],
      warnings: [],
      finishReason: null,
      isTruncated: false
    };

    if (!aiData) {
      diagnosticReport.isValid = false;
      diagnosticReport.errors.push("Üres válasz objektum érkezett.");
      return diagnosticReport;
    }

    if (aiData.error) {
      diagnosticReport.isValid = false;
      diagnosticReport.errors.push("API hiba: " + (aiData.error.message || JSON.stringify(aiData.error)));
      return diagnosticReport;
    }

    const candidate = aiData?.candidates?.[0];
    if (!candidate) {
      diagnosticReport.isValid = false;
      diagnosticReport.errors.push("Nincs érvényes jelölt (candidate) a válaszban.");
      return diagnosticReport;
    }

    diagnosticReport.finishReason = candidate.finishReason;
    
    // Csonkolás vagy tokenkorlát túllépés ellenőrzése
    if (candidate.finishReason && candidate.finishReason !== "STOP") {
      diagnosticReport.isTruncated = true;
      diagnosticReport.isValid = false;
      diagnosticReport.errors.push("A modell válasza csonkolva lett. Befejezési ok: " + candidate.finishReason);
    }

    const textResponse = candidate?.content?.parts?.[0]?.text;
    if (!textResponse || textResponse.trim() === "") {
      diagnosticReport.isValid = false;
      diagnosticReport.errors.push("A válasz szöveges tartalma üres.");
      return diagnosticReport;
    }

    // JSON formátum integritás ellenőrzés (ha van JSON blokk a válaszban)
    const jsonMatch = textResponse.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || textResponse.match(/(\[\s*\{[\s\S]*\}\s*\])/);
    if (jsonMatch && jsonMatch[1]) {
      try {
        JSON.parse(jsonMatch[1].trim());
      } catch (jsonErr) {
        diagnosticReport.isTruncated = true;
        diagnosticReport.isValid = false;
        diagnosticReport.errors.push("Érvénytelen vagy csonka JSON formátum: " + jsonErr.message);
      }
    }

    return diagnosticReport;
  }

  // 3. Modul inicializálása és integráció a KainMemory-val
  function initModule() {
    createBackup();
    
    const memory = KainMemory.get() || {};
    memory.diagnosticSystemActive = true;
    memory.lastDiagnosticCheck = new Date().toISOString();
    KainMemory.set(memory);

    // Globális diagnosztikai segédfüggvény regisztrálása a rendszer számára
    window.KainModelDiagnostic = {
      diagnose: diagnoseResponse,
      backup: createBackup,
      status: "Operational - A hiányos válaszok kezelése szigorítva."
    };

    console.log("[KAIN ARCHITECT] Model Response Diagnostic Module Fix sikeresen betöltve.");
  }

  initModule();
})();