return (function() {
    const mem = KainMemory.get();
    return mem && mem.diagnostic_logs && mem.diagnostic_logs.length === 7;
})();