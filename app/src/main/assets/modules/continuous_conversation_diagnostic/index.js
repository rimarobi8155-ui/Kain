(function() {
    const memory = KainMemory.get() || {};
    memory.diagnostic_logs = memory.diagnostic_logs || [];

    function logStep(stepNumber, stepName, status, details) {
        const logEntry = {
            timestamp: new Date().toISOString(),
            step: stepNumber,
            name: stepName,
            status: status,
            details: details
        };
        memory.diagnostic_logs.push(logEntry);
        KainMemory.set(memory);
        console.log(`[KAIN-DIAG] Lépés ${stepNumber} (${stepName}): ${status} - ${details}`);
    }

    // 1. Elindul-e ténylegesen a mikrofon?
    try {
        const micActive = window.AndroidAudio && typeof window.AndroidAudio.startListening === 'function';
        logStep(1, "Mikrofon indítása", micActive ? "OK" : "HIBA", micActive ? "AndroidAudio.startListening elérhető." : "AndroidAudio.startListening hiányzik.");
    } catch (e) {
        logStep(1, "Mikrofon indítása", "SZAKADÁS", e.message);
    }

    // 2. Érkezik-e beszédfelismerési eredmény?
    try {
        const hasResultCallback = typeof window.onSpeechResult === 'function' || (window.AndroidAudio && window.AndroidAudio.onResult);
        logStep(2, "Beszédfelismerési eredmény", hasResultCallback ? "OK" : "HIBA", hasResultCallback ? "Eredmény callback regisztrálva." : "Nincs callback a felismeréshez.");
    } catch (e) {
        logStep(2, "Beszédfelismerési eredmény", "SZAKADÁS", e.message);
    }

    // 3. Milyen szöveget ismer fel?
    try {
        const lastText = memory.last_recognized_text || "Nincs adat";
        logStep(3, "Felismert szöveg", lastText !== "Nincs adat" ? "OK" : "FIGYELEM", `Felismert tartalom: ${lastText}`);
    } catch (e) {
        logStep(3, "Felismert szöveg", "SZAKADÁS", e.message);
    }

    // 4. Eljut-e a felismert szöveg az AI-modellhez?
    try {
        const apiKeyPresent = !!localStorage.getItem('kain_gemini_key');
        logStep(4, "AI modell elérése", apiKeyPresent ? "OK" : "HIBA", apiKeyPresent ? "API kulcs beállítva." : "API kulcs hiányzik, a kérés nem jut el a modellhez ('Nem érkezett válasz').");
    } catch (e) {
        logStep(4, "AI modell elérése", "SZAKADÁS", e.message);
    }

    // 5. Érkezik-e modellválasz?
    try {
        const lastResponse = memory.last_model_response || "";
        const isRendben = lastResponse.trim().toLowerCase() === "rendben";
        logStep(5, "Modellválasz", lastResponse ? (isRendben ? "FIGYELEM (Csak 'rendben')" : "OK") : "HIBA", `Válasz: ${lastResponse || "Nem érkezett válasz"}`);
    } catch (e) {
        logStep(5, "Modellválasz", "SZAKADÁS", e.message);
    }

    // 6. Megkapja-e a TTS a választ?
    try {
        const ttsAvailable = typeof window.speakResponse === 'function' || (window.AndroidAudio && typeof window.AndroidAudio.speak === 'function');
        logStep(6, "TTS feldolgozás", ttsAvailable ? "OK" : "HIBA", ttsAvailable ? "TTS függvény elérhető." : "TTS nem kapja meg a választ.");
    } catch (e) {
        logStep(6, "TTS feldolgozás", "SZAKADÁS", e.message);
    }

    // 7. A beszéd után újraindul-e a mikrofon?
    try {
        const continuousActive = memory.continuous_mode_active || false;
        logStep(7, "Mikrofon újraindulása", continuousActive ? "OK" : "HIBA", continuousActive ? "Folyamatos mód aktív, újraindul." : "A beszéd végén a folyamatos mód leáll, nem indul újra a mikrofon.");
    } catch (e) {
        logStep(7, "Mikrofon újraindulása", "SZAKADÁS", e.message);
    }

    console.log("=== KAIN FOLYAMATOS BESZÉGETÉS DIAGNÓZIS VÉGE ===");
})();