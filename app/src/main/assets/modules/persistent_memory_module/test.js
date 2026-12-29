try {
    if (!window.KainMemoryModule) return false;
    window.KainMemoryModule.setUserName("TesztElek");
    if (window.KainMemoryModule.getUserName() !== "TesztElek") return false;
    
    window.KainMemoryModule.addFact("Szereti az automatizált teszteket");
    const ctx = window.KainMemoryModule.getMemoryPromptContext();
    if (!ctx.includes("TesztElek") || !ctx.includes("automatizált teszteket")) return false;
    
    return true;
} catch (e) {
    return false;
}