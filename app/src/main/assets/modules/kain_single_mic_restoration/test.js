try {
  const memory = KainMemory.get();
  const hasBackup = memory && memory.single_mic_backup;
  const isToggleVoiceReady = typeof window.toggleVoice === 'function';
  return Boolean(hasBackup && isToggleVoiceReady);
} catch (e) {
  return false;
}