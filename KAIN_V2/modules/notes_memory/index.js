(function() {
    'use strict';

    const STORAGE_KEY = 'kain_notes_v2';
    const LAST_REMINDER_KEY = 'kain_last_reminder_date';

    // Segédfüggvények a tárolóhoz
    function getNotes() {
        try {
            const data = localStorage.getItem(STORAGE_KEY);
            return data ? JSON.parse(data) : [];
        } catch (e) {
            return [];
        }
    }

    function saveNotes(notes) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
        } catch (e) {}
    }

    // Nyilvános API implementációja
    const KainNotes = {
        add: function(text) {
            if (!text || typeof text !== 'string') return false;
            const notes = getNotes();
            const newNote = {
                id: Date.now().toString(36) + Math.random().toString(36.substring(2)),
                text: text.trim(),
                date: new Date().toISOString()
            };
            notes.push(newNote);
            saveNotes(notes);
            return newNote.id;
        },

        list: function() {
            return getNotes();
        },

        remove: function(id) {
            const notes = getNotes();
            const filtered = notes.filter(note => note.id !== id);
            if (filtered.length !== notes.length) {
                saveNotes(filtered);
                return true;
            }
            return false;
        },

        clear: function() {
            try {
                localStorage.removeItem(STORAGE_KEY);
                return true;
            } catch (e) {
                return false;
            }
        }
    };

    // API expozíció
    window.KainNotes = KainNotes;

    // Reggeli emlékeztető logika (6:00 - 11:00 között, naponta egyszer)
    function checkMorningReminder() {
        const now = new Date();
        const hours = now.getHours();

        if (hours >= 6 && hours <= 11) {
            const todayStr = now.toISOString().split('T')[0];
            const lastReminder = localStorage.getItem(LAST_REMINDER_KEY);

            if (lastReminder !== todayStr) {
                const notes = getNotes();
                if (notes.length > 0 && 'speechSynthesis' in window) {
                    const count = notes.length;
                    const text = `Jó reggelt! Emlékeztető: ${count} darab jegyzeted van elmentve.`;
                    
                    const utterance = new SpeechSynthesisUtterance(text);
                    utterance.lang = 'hu-HU';
                    
                    window.speechSynthesis.speak(utterance);
                    localStorage.setItem(LAST_REMINDER_KEY, todayStr);
                }
            }
        }
    }

    // Ellenőrzés indításkor
    checkMorningReminder();
})();