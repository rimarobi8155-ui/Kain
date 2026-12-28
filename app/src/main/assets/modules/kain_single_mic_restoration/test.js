return (function() {
  const mem = KainMemory.get();
  return mem && mem.mode === 'single' && typeof window.toggleVoice === 'function';
})();