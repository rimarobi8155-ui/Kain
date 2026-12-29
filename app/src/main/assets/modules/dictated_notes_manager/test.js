return (function() {
  try {
    const testNote = "Holnap ne felejts el tejet venni";
    let memory = KainMemory.get() || {};
    if (!memory.dictated_notes) memory.dictated_notes = [];
    
    const initialCount = memory.dictated_notes.length;
    memory.dictated_notes.push({
      id: Date.now(),
      text: testNote,
      category: 'Vásárlás',
      date: new Date().toISOString(),
      reminded: false
    });
    KainMemory.set(memory);
    
    const updatedMemory = KainMemory.get();
    return updatedMemory.dictated_notes.length === initialCount + 1;
  } catch(e) {
    return false;
  }
})();