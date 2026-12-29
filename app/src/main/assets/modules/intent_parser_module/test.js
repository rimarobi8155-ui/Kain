return (function() {
    if (!window.KainIntentParser) return false;
    
    // Teszt 1: Zene visszakérdezés laza beszédre
    const res1 = window.KainIntentParser.interpret("nyomj valami zenét");
    if (res1.action !== 'clarify') return false;

    // Teszt 2: Fejlesztés visszakérdezés laza beszédre
    const res2 = window.KainIntentParser.interpret("fejleszd magad");
    if (res2.action !== 'clarify') return false;

    // Teszt 3: Pontos zene parancs
    const res3 = window.KainIntentParser.interpret("indíts el egy rock zenét");
    if (res3.action !== 'play_music') return false;

    return true;
})();