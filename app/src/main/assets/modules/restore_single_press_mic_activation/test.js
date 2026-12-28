return (function() {
  try {
    const mod = window.KainModules && window.KainModules["restore_single_press_mic_activation"];
    if (!mod) return false;
    return mod.test();
  } catch(e) {
    return false;
  }
})();