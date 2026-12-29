(function() {
  const mem = KainMemory.get() || {};
  if (!mem.notes) mem.notes = [];
  if (mem.lastCheckedDate === undefined) mem.lastCheckedDate = '';

  const todayStr = new Date().toDateString();
  const isNewDay = mem.lastCheckedDate !== todayStr;

  if (isNewDay && mem.notes.length > 0) {
    const noteList = mem.notes.join('\n- ');
    setTimeout(() => {
      if (typeof addMsg === 'function') {
        addMsg('Jó reggelt! Tegnapról megőrzött jegyzeteim:\n- ' + noteList, 'kain');
      }
    }, 1500);
    mem.notes = [];
    mem.lastCheckedDate = todayStr;
    KainMemory.set(mem);
  } else if (isNewDay) {
    mem.lastCheckedDate = todayStr;
    KainMemory.set(mem);
  }

  if (typeof central_intent_parser !== 'undefined' && central_intent_parser.registerHandler) {
    central_intent_parser.registerHandler('memo', (text) => {
      const currentMem = KainMemory.get() || { notes: [], lastCheckedDate: new Date().toDateString() };
      if (!currentMem.notes) currentMem.notes = [];
      currentMem.notes.push(text);
      KainMemory.set(currentMem);
      return 'Feljegyeztem. Holnap reggel emlékeztetni foglak rá!';
    });
  }
})();