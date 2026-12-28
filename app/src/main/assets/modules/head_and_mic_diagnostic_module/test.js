try {
    const mem = KainMemory.get();
    if (mem && mem.head_and_mic_diagnostic && mem.head_and_mic_diagnostic.headIconAnalysis && mem.head_and_mic_diagnostic.microphoneLongPressAnalysis) {
        return true;
    }
    return false;
} catch(e) {
    return false;
}