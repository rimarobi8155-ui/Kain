try {
  const mem = KainMemory.get();
  const okState = mem && mem['kain_mic_long_press_restoration_isolated'] && mem['kain_mic_long_press_restoration_isolated'].restored === true;
  const isGlobalFlagSet = window.KainMicLongPressRestored === true;
  return okState && isGlobalFlagSet;
} catch (e) {
  return false;
}