(function () {
    const KEY = 'kain_notes_v2';
    const NOTIF_KEY = 'kain_notes_notified';

    function getNotes() {
        try {
            return JSON.parse(localStorage.getItem(KEY)) || [];
        } catch (e) {
            return [];
        }
    }

    function saveNotes(notes) {
        localStorage.setItem(KEY, JSON.stringify(notes));
    }

    window.KainNotes = {
        add: function (text) {
            if (!text || typeof text !== 'string') return false;
            const notes = getNotes();
            notes.push({ id: Date.now(), text: text.trim() });
            saveNotes(notes);
            return true;
        },
        list: function () {
            return getNotes();
        },
        remove: function (id) {
            const notes = getNotes().filter(n => n.id !== id);
            saveNotes(notes);
            return true;
        },
        clear: function () {
            localStorage.removeItem(KEY);
            return true;
        }
    };

    function checkMorningReminder() {
        const now = new Date();
        const hour = now.getHours();
        if (hour < 6 || hour > 11) return;

        const todayStr = now.toISOString().slice(0, 10);
        const lastNotified = localStorage.getItem(NOTIF_KEY);

        if (lastNotified === todayStr) return;

        const notes = getNotes();
        if (notes.length === 0) return;

        localStorage.setItem(NOTIF_KEY, todayStr);

        const summary = notes.map(n => n.text).join('. ');
        const utterance = new SpeechSynthesisUtterance('Jó reggelt! A következő jegyzeteid vannak: ' + summary);
        utterance.lang = 'hu-HU';
        window.speechSynthesis.speak(utterance);
    }

    if (document.readyState === 'complete') {
        checkMorningReminder();
    } else {
        window.addEventListener('load', checkMorningReminder);
    }
})();