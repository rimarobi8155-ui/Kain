(function() {
    console.log("Tartós Memória Modul betöltve.");
    
    // Alapértelmezett memóriastruktúra
    let memory = KainMemory.get() || { userName: "", facts: [] };

    // Globális segédfüggvények a KAIN számára
    window.KainMemoryModule = {
        getUserName: function() {
            return memory.userName || "Ismeretlen";
        },
        setUserName: function(name) {
            memory.userName = name;
            KainMemory.set(memory);
        },
        addFact: function(fact) {
            if (fact && !memory.facts.includes(fact)) {
                memory.facts.push(fact);
                // Legfeljebb 20 fontos tényt őrzünk meg a zsúfoltság elkerülése végett
                if (memory.facts.length > 20) {
                    memory.facts.shift();
                }
                KainMemory.set(memory);
            }
        },
        getMemoryPromptContext: function() {
            let ctx = "";
            if (memory.userName) {
                ctx += `A felhasználó neve: ${memory.userName}. `;
            }
            if (memory.facts && memory.facts.length > 0) {
                ctx += `Korábbi fontos tények róla / a beszélgetéseinkből: ${memory.facts.join("; ")}. `;
            }
            return ctx;
        },
        clearMemory: function() {
            memory = { userName: "", facts: [] };
            KainMemory.set(memory);
        }
    };

    // Automatikus üzenetfigyelés: név és tények kinyerése a beszélgetésből
    const originalSendCmd = window.sendCmd;
    if (typeof originalSendCmd === 'function') {
        window.sendCmd = async function() {
            if (cmdInput && cmdInput.value) {
                const text = cmdInput.value.trim();
                
                // Egyszerű heurisztika név megjegyzésére (pl. "A nevem Péter", "Hívj Péternek")
                const nameMatch1 = text.match(/(?:a\s+nevem|nevem\s+is|hívhatsz|hívj)\s+([A-ZÉÁŰŐÚÖÜÓÍ][a-zéáűőúöüóí]+)/i);
                if (nameMatch1 && nameMatch1[1]) {
                    window.KainMemoryModule.setUserName(nameMatch1[1]);
                }

                // Tények kinyerése kulcsszavak alapján (pl. "szeretem a kutyákat", "lakhelyem Budapest")
                if (text.length > 5 && (text.toLowerCase().includes("szeretek") || text.toLowerCase().includes("szeretem") || text.toLowerCase().includes("lakom") || text.toLowerCase().includes("kedvenc"))) {
                    window.KainMemoryModule.addFact(text);
                }
            }
            return originalSendCmd.apply(this, arguments);
        };
    }

    // AI kérések kiegészítése a memóriakontextussal
    // Ha a fetch függvényben hívják a Geminit, befűzzük a memóriát a rendszerutasításba vagy a prompt elejére.
    const originalFetch = window.fetch;
    window.fetch = async function(resource, init) {
        if (typeof resource === 'string' && resource.includes('generativelanguage.googleapis.com')) {
            try {
                if (init && init.body) {
                    let bodyObj = JSON.parse(init.body);
                    const memCtx = window.KainMemoryModule.getMemoryPromptContext();
                    if (memCtx && bodyObj.contents && bodyObj.contents.length > 0) {
                        // Hozzáadjuk a memóriát az első rész elejéhez
                        let firstPart = bodyObj.contents[0].parts[0];
                        if (firstPart && firstPart.text) {
                            firstPart.text = `[Memória kontextus - ${memCtx}]\n` + firstPart.text;
                            init.body = JSON.stringify(bodyObj);
                        }
                    }
                }
            } catch (e) {
                console.error("Hiba a memória kontextus befűzésekor:", e);
            }
        }
        return originalFetch.apply(this, arguments);
    };

    // Parancsértelmező kiegészítés a törléshez
    const originalClearChat = window.clearChat;
    if (typeof originalClearChat === 'function') {
        window.clearChat = function() {
            if (typeof originalClearChat === 'function') originalClearChat();
            // Megkérdezzük, töröljük-e a memóriát is, vagy csak jelzünk
            addMsg('Memória modul aktív. Korábbi tények megjegyezve.', 'kain');
        };
    }
})();