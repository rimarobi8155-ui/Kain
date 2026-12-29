(function() {
  if (!window.KainMemory) {
    window.KainMemory = {
      save: function(key, data) { localStorage.setItem('kain_' + key, JSON.stringify(data)); },
      get: function(key) { try { return JSON.parse(localStorage.getItem('kain_' + key)); } catch(e) { return null; } }
    };
  }

  let notes = window.KainMemory.get('smart_notes') || [];
  
  function saveNotes() {
    window.KainMemory.save('smart_notes', notes);
  }

  window.KainNotes = {
    add: function(text, category, targetDate) {
      const note = { id: Date.now(), text, category: category || 'general', targetDate: targetDate || null };
      notes.push(note);
      saveNotes();
      return note;
    },
    list: function() {
      return notes;
    },
    remove: function(id) {
      notes = notes.filter(n => n.id !== id);
      saveNotes();
    },
    clear: function() {
      notes = [];
      saveNotes();
    }
  };

  function checkDailyReminders() {
    const now = new Date();
    const hour = now.getHours();
    if (hour >= 6 && hour < 11) {
      const todayStr = now.toISOString().split('T')[0];
      const lastRun = localStorage.getItem('kain_notes_last_read');
      if (lastRun !== todayStr) {
        const todaysNotes = notes.filter(n => n.targetDate && n.targetDate.startsWith(todayStr));
        if (todaysNotes.length > 0 && window.voice_engine && typeof window.voice_engine.speak === 'function') {
          const textToSpeak = 'Jó reggelt! Ma ' + todaysNotes.length + ' emlékeztetőd van: ' + todaysNotes.map(n => n.text).join(', ');
          window.voice_engine.speak(textToSpeak);
          localStorage.setItem('kain_notes_last_read', todayStr);
        }
      }
    }
  }

  setInterval(checkDailyReminders, 60000);
  checkDailyReminders();
})();