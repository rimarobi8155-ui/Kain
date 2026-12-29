(function() {
    console.log("Intent Parser Module betöltve.");

    const memoryKey = "kain_intent_state";

    function getMemory() {
        if (typeof KainMemory !== 'undefined' && KainMemory.get) {
            return KainMemory.get(memoryKey) || {};
        }
        return {};
    }

    function setMemory(state) {
        if (typeof KainMemory !== 'undefined' && KainMemory.set) {
            KainMemory.set(memoryKey, state);
        }
    }

    window.KainIntentParser = {
        interpret: function(rawText) {
            const text = rawText.trim().toLowerCase();
            let state = getMemory();

            // Ha éppen tisztázatlan státuszban vagyunk (visszakérdezésre várva)
            if (state.pendingAction) {
                const action = state.pendingAction;
                setMemory({}); // Reset state
                if (text.match(/igen|aha|persze|mindegy|nyomjad/)) {
                    return { action: action, confirmed: true, text: rawText };
                } else {
                    return { action: 'cancelled', text: rawText };
                }
            }

            // Zeneindítás vizsgálat (laza beszéd: "nyomj valami zenét", "szóljon valami", "zenélni kéne")
            if (text.match(/(zene|szólj|hallgassunk|nyomj.*zenét|muzsika)/)) {
                if (!text.match(/(rock|pop|jazz|metal|sláger|playlist|[a-z0-9\s]+számot)/)) {
                    setMemory({ pendingAction: 'play_music_general' });
                    return {
                        action: 'clarify',
                        message: "Milyen zenét szeretnél indítani? Adj meg egy előadót vagy stílust, vagy írd be, hogy 'mindegy'!"
                    };
                }
                return { action: 'play_music', text: rawText };
            }

            // Fejlesztés vizsgálat (laza beszéd: "fejleszd magad", "újra kéne írni", "javíts ki valamit")
            if (text.match(/(fejleszt|javíts|írd át|kódol|applikáció|frissíts)/)) {
                if (!text.match(/(kotlin|html|app|gomb|modul|funkció|hibát)/)) {
                    setMemory({ pendingAction: 'self_improve_general' });
                    return {
                        action: 'clarify',
                        message: "Pontosan mit szeretnél fejleszteni vagy módosítani? (Pl.: 'Kotlin natív funkció' vagy 'HTML felület')"
                    };
                }
                return { action: 'self_improve', text: rawText };
            }

            return { action: 'default', text: rawText };
        }
    };

    // Parancs elfogás integráció a meglévő sendCmd elé ha létezik
    const originalSendCmd = window.sendCmd;
    if (typeof originalSendCmd === 'function') {
        window.sendCmd = function() {
            const input = document.getElementById('cmdInput');
            if (input && input.value) {
                const result = window.KainIntentParser.interpret(input.value);
                if (result.action === 'clarify') {
                    if (typeof addMsg === 'function') {
                        addMsg(input.value, 'user');
                        addMsg(result.message, 'kain');
                    }
                    input.value = '';
                    return;
                }
            }
            if (originalSendCmd) originalSendCmd();
        };
    }
})();