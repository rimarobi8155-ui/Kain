(function() {
  const MODULE_ID = 'incomplete_module_response_fix';
  console.log("KAIN // " + MODULE_ID + " betöltve.");

  // 1. Diagnosztika és csonkoláskezelés
  function diagnoseAndFixResponse(rawResponseText, originalPrompt) {
    if (!rawResponseText || typeof rawResponseText !== 'string') {
      return { success: false, data: null, error: 'Üres vagy érvénytelen válasz.' };
    }

    let cleaned = rawResponseText.trim();
    // Markdown kódblokkok eltávolítása ha vannak
    cleaned = cleaned.replace(/^```(json|html|kotlin|javascript)?\s*/i, '').replace(/\s*```$/i, '').trim();

    // JSON érvényesség ellenőrzés
    try {
      const parsed = JSON.parse(cleaned);
      return { success: true, data: parsed, text: cleaned };
    } catch (e1) {
      console.warn("KAIN Diagnosztika: Érvénytelen JSON, csonkolás vagy hibás szintaxis észlelve.", e1.message);

      // Próbáljuk meg kinyerni a JSON részt (pl. tömb vagy objektum)
      const jsonMatch = cleaned.match(/(\[[\s\S]*\]|\{[\s\S]*\})/);
      if (jsonMatch) {
        let candidate = jsonMatch[1];
        try {
          const parsed = JSON.parse(candidate);
          return { success: true, data: parsed, text: candidate };
        } catch (e2) {
          // Ha lezáratlan a JSON, próbáljuk meg lezárni (csonkolás korrekció)
          let fixedCandidate = candidate.trim();
          const openBraces = (fixedCandidate.match(/\{/g) || []).length;
          const closeBraces = (fixedCandidate.match(/\}/g) || []).length;
          const openBrackets = (fixedCandidate.match(/\[/g) || []).length;
          const closeBrackets = (fixedCandidate.match(/\]/g) || []).length;

          for (let i = 0; i < (openBrackets - closeBrackets); i++) fixedCandidate += ']';
          for (let i = 0; i < (openBraces - closeBraces); i++) fixedCandidate += '}';

          try {
            const parsed = JSON.parse(fixedCandidate);
            console.log("KAIN: Sikerült helyreállítani a csonkolt JSON-t!");
            return { success: true, data: parsed, text: fixedCandidate, repaired: true };
          } catch (e3) {
            return { success: false, data: null, error: 'Nem sikerült javítani a csonkolt JSON-t: ' + e3.message };
          }
        }
      }

      return { success: false, data: null, error: 'Nem található JSON struktúra a válaszban.' };
    }
  }

  // 2. Biztonságos újrakérési logika
  window.KainIncompleteFixer = {
    diagnose: diagnoseAndFixResponse,
    safeExecute: async function(fetchFunction, prompt, maxRetries = 2) {
      let attempts = 0;
      let lastError = null;

      while (attempts <= maxRetries) {
        try {
          const responseText = await fetchFunction(prompt, attempts > 0);
          const diagnosis = diagnoseAndFixResponse(responseText, prompt);
          if (diagnosis.success) {
            return diagnosis.data;
          }
          lastError = diagnosis.error;
          console.warn(`KAIN: Próbálkozás ${attempts + 1} sikertelen (${lastError}). Újrakérés...`);
        } catch (err) {
          lastError = err.message;
          console.warn(`KAIN: Hiba a lekérdezés során (${attempts + 1}):`, err);
        }
        attempts++;
      }
      throw new Error(`Modulválasz hiba max próbálkozás után. Utolsó hiba: ${lastError}`);
    }
  };

  // KainMemory mentés
  try {
    const mem = (typeof KainMemory !== 'undefined' && KainMemory.get) ? KainMemory.get() : {};
    mem[MODULE_ID] = { status: 'active', updated: Date.now() };
    if (typeof KainMemory !== 'undefined' && KainMemory.set) {
      KainMemory.set(mem);
    }
  } catch (err) {
    console.error("Hiba a KainMemory mentéskor:", err);
  }
})();