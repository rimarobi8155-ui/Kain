(function() {
    const moduleId = "short_press_mic_diagnostic_fix";
    
    // 1. Állapot betöltése vagy inicializálása
    let mem = KainMemory.get() || {};
    if (!mem[moduleId]) {
        mem[moduleId] = {
            shortPressDetected: false,
            continuousStateChanged: false,
            micStartedAfterShortPress: false,
            recognitionRestartedAfterKainResponse: false,
            lastError: null,
            status: "initialized"
        };
        KainMemory.set(mem);
    }

    // 2. Diagnosztikai vizsgálat és eseményfigyelés
    window.addEventListener('kain_short_press_mic_event', function(e) {
        let currentMem = KainMemory.get() || {};
        let data = currentMem[moduleId] || {};
        
        data.shortPressDetected = true;
        data.status = "short_press_recognized";
        
        // Ellenőrizzük, hogy a folyamatos beszélgetési mód állapota megváltozott-e
        if (typeof continuousConversationActive !== 'undefined' || window.isContinuousActive) {
            data.continuousStateChanged = true;
        }

        // Mikrofon indításának ellenőrzése
        try {
            if (typeof startListening === 'function') {
                startListening();
                data.micStartedAfterShortPress = true;
            } else if (window.AndroidAudio && typeof window.AndroidAudio.startMic === 'function') {
                window.AndroidAudio.startMic();
                data.micStartedAfterShortPress = true;
            }
        } catch (err) {
            data.lastError = err.toString();
        }

        currentMem[moduleId] = data;
        KainMemory.set(currentMem);
    });

    // KAIN válaszadás utáni felismerés újraindítás figylése
    const originalAddMsg = window.addMsg;
    if (typeof originalAddMsg === 'function' && !window._kainShortPressPatched) {
        window._kainShortPressPatched = true;
        window.addMsg = function(text, who, imgSrc) {
            originalAddMsg(text, who, imgSrc);
            if (who === 'kain') {
                setTimeout(() => {
                    let currentMem = KainMemory.get() || {};
                    let data = currentMem[moduleId] || {};
                    
                    // KAIN válasza után újraindítjuk a felismerést, ha korábban rövid nyomás volt
                    if (data.shortPressDetected) {
                        try {
                            if (typeof startListening === 'function') {
                                startListening();
                                data.recognitionRestartedAfterKainResponse = true;
                                data.status = "fully_recovered";
                            }
                        } catch (err) {
                            data.lastError = err.toString();
                        }
                    }
                    currentMem[moduleId] = data;
                    KainMemory.set(currentMem);
                }, 1000);
            }
        };
    }
})();