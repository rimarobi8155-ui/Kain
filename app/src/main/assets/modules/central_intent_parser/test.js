try {
  let mem = KainMemory.get();
  return (mem !== undefined && typeof window.sendCmd === 'function');
} catch(e) {
  return false;
}