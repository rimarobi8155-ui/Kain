return (function() {
    let mem = KainMemory.get();
    return mem && mem.mic_mode === "single_press_only" && mem.long_press_enabled === false && mem.apk_rebuild_required === true;
})();