(function() {
  const moduleId = 'dictated_notes_manager';
  
  function initModule() {
    let memory = KainMemory.get() || {};
    if (!memory.dictated_notes) {
      memory.dictated_notes = [];
      KainMemory.set(memory);
    }

    // Reggeli emlékeztető ellenőrzés (ha új nap van)
    const todayStr = new Date().toDateString();
    if (memory.last_morning_check !== todayStr && typeof morning_memo !== 'undefined') {
      triggerMorningReminder(memory);
    }

    // Parancsértelmező bővítése a central_intent_parser megléte esetén
    if (typeof central_intent_parser !== 'undefined' && central_intent_parser.registerIntent) {
      central_intent_parser.registerIntent('dictate_note', (text) => {
        addDictatedNote(text);
        return "Jegyzet sikeresen rögzítve és kategorizálva.";
      });
    }
  }

  function addDictatedNote(text) {
    let memory = KainMemory.get() || {};
    if (!memory.dictated_notes) memory.dictated_notes = [];

    const category = categorizeNote(text);
    const newNote = {
      id: Date.now(),
      text: text,
      category: category,
      date: new Date().toISOString(),
      reminded: false
    };

    memory.dictated_notes.push(newNote);
    KainMemory.set(memory);
    return newNote;
  }

  function categorizeNote(text) {
    const lower = text.toLowerCase();
    if (lower.includes('vásárol') || lower.includes('vesz') || lower.includes('bolt') || lower.includes('tej')) return 'Vásárlás';
    if (lower.includes('találkozó') || lower.includes('megbeszélés') || lower.includes('időpont') || lower.includes('holnap')) return 'Teendő / Határidő';
    if (lower.includes('ötlet') || lower.includes('gondolat') || lower.includes('terv')) return 'Ötlet';
    return 'Általános';
  }

  function triggerMorningReminder(memory) {
    const unreminded = memory.dictated_notes.filter(n => !n.reminded);
    if (unreminded.length > 0) {
      let summary = "Jó reggelt! Itt van a tegnapi diktált jegyzeteid listája:\n";
      unreminded.forEach(n => {
        summary += `- [${n.category}] ${n.text}\n`;
        n.reminded = true;
      });
      memory.last_morning_check = new Date().toDateString();
      KainMemory.set(memory);

      if (typeof addMsg === 'function') {
        setTimeout(() => addMsg(summary, 'kain'), 2000);
      }
    }
  }

  // Modul indítása
  initModule();
})();