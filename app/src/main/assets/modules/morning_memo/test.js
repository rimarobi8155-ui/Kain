try {
  const testObj = { notes: ['Teszt jegyzet'], lastCheckedDate: 'old' };
  KainMemory.set(testObj);
  const fetched = KainMemory.get();
  return fetched && fetched.notes.length === 1 && fetched.notes[0] === 'Teszt jegyzet';
} catch(e) {
  return false;
}