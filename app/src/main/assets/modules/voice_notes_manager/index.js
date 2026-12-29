(function() {
    // Hangvezérelt jegyzetelő és emlékeztető modul
    if (!window.KAIN_MODULES) {
        window.KAIN_MODULES = {};
    }

    class VoiceNotesModule {
        constructor() {
            this.id = 'voice_notes_manager';
        }

        init() {
            console.log('VoiceNotesModule inicializálva.');
            // Ellenőrizzük a KainMemory meglétét
            if (typeof KainMemory === 'undefined') {
                console.warn('KainMemory nem elérhető!');
            }
        }

        handleCommand(cmd) {
            const text = cmd.toLowerCase();
            let notes = this.getNotes();

            // 1. Jegyzet mentése
            if (text.startsWith('jegyezd fel') || text.startsWith('jegyzet:') || text.startsWith('mentsd el a jegyzetet')) {
                let noteContent = cmd.replace(/^(jegyezd fel|jegyzet:|mentsd el a jegyzetet)\s*/i, '').trim();
                if (!noteContent) {
                    return "Kérlek, add meg a jegyzet tartalmát is!";
                }
                const newNote = {
                    id: Date.now(),
                    content: noteContent,
                    date: new Date().toLocaleString('hu-HU')
                };
                notes.push(newNote);
                this.saveNotes(notes);
                return `Sikeresen elmentettem a jegyzetet: "${noteContent}"`;
            }

            // 2. Jegyzetek felolvasása / listázása
            if (text.includes('olvasd fel a jegyzeteimet') || text.includes('mik a jegyzeteim') || text.includes('mutasd a jegyzeteimet')) {
                if (notes.length === 0) {
                    return "Nincsenek elmentett jegyzeteid.";
                }
                let responseText = `Összesen ${notes.length} darab jegyzeted van. `;
                notes.forEach((n, index) => {
                    responseText += `${index + 1.}. jegyzet: ${n.content}. `;
                });
                return responseText;
            }

            // 3. Jegyzetek törlése
            if (text.includes('töröld a jegyzeteimet') || text.includes('összes jegyzet törlése')) {
                this.saveNotes([]);
                return "Minden jegyzetet töröltem.";
            }

            return null;
        }

        getNotes() {
            try {
                if (typeof KainMemory !== 'undefined' && KainMemory.get) {
                    const data = KainMemory.get();
                    if (data && data.voice_notes) {
                        return data.voice_notes;
                    }
                }
            } catch (e) {
                console.error("Hiba a jegyzetek betöltésekor:", e);
            }
            return [];
        }

        saveNotes(notes) {
            try {
                if (typeof KainMemory !== 'undefined') {
                    let data = KainMemory.get() || {};
                    data.voice_notes = notes;
                    KainMemory.set(data);
                }
            } catch (e) {
                console.error("Hiba a jegyzetek mentésekor:", e);
            }
        }
    }

    const mod = new VoiceNotesModule();
    mod.init();
    window.KAIN_MODULES[mod.id] = mod;

    // Regisztrálás a fő parancsfeldolgozóba, ha támogatott
    if (typeof window.registerModuleCommandHandler === 'function') {
        window.registerModuleCommandHandler(mod.id, (cmd) => mod.handleCommand(cmd));
    }
})();