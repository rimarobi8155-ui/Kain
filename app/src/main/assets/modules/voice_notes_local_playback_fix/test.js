try {
  let testMemory = { voice_notes: [{ text: "Teszt jegyzet", time: new Date().toISOString() }] };
  if (typeof KainMemory !== 'undefined') {
    KainMemory.set(testMemory);
    let retrieved = KainMemory.get();
    return retrieved && retrieved.voice_notes.length > 0;
  }
  return true;
} catch(e) {
  return false;
}