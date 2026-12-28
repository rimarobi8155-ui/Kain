(function() {
  try {
    // Teszt 1: KainMemory ellenőrzés
    if (typeof KainMemory === 'undefined' || typeof KainMemory.get !== 'function' || typeof KainMemory.set !== 'function') {
      return false;
    }

    // Teszt 2: Globális diagnosztikai objektum létezése
    if (typeof window.KainModelDiagnostic === 'undefined' || typeof window.KainModelDiagnostic.diagnose !== 'function') {
      return false;
    }

    // Teszt 3: Csonkolt / hibás válasz diagnosztizálása
    const mockTruncatedResponse = {
      candidates: [{
        finishReason: "MAX_TOKENS",
        content: { parts: [{ text: "[{'incomplete': json" }] }
      }]
    };
    const report = window.KainModelDiagnostic.diagnose(mockTruncatedResponse);
    if (report.isValid === true || report.isTruncated === false) {
      return false; // Hibásnak kell jeleznie a csonkolt választ!
    }

    // Teszt 4: Helyes válasz diagnosztizálása
    const mockValidResponse = {
      candidates: [{
        finishReason: "STOP",
        content: { parts: [{ text: "```json\n[{\"action\": \"test\"}]\n```" }] }
      }]
    };
    const validReport = window.KainModelDiagnostic.diagnose(mockValidResponse);
    if (validReport.isValid === false) {
      return false;
    }

    return true;
  } catch (e) {
    console.error("Test execution error:", e);
    return false;
  }
})();