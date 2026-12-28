(function() {
    let mem = KainMemory.get();
    if (!mem || !mem["short_press_mic_diagnostic_fix"]) {
        return false;
    }
    let data = mem["short_press_mic_diagnostic_fix"];
    // Ellenőrizzük, hogy a modul struktúrája és mezői helyesen léteznek-e
    return typeof data.shortPressDetected === 'boolean' &&
           typeof data.continuousStateChanged === 'boolean' &&
           typeof data.micStartedAfterShortPress === 'boolean' &&
           typeof data.recognitionRestartedAfterKainResponse === 'boolean';
})();