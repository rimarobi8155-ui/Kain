try {
  const mem = KainMemory.get();
  const isStored = mem && mem.single_press_mic_active === true;
  const isToggleOverwritten = typeof window.toggleVoice === 'function';
  return isStored && isToggleOverwritten;
} catch (e) {
  return false;
}