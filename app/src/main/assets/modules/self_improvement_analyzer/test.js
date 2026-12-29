return (function() {
  try {
    if (typeof KainMemory === 'undefined') return false;
    if (typeof window.KainSelfImprovement === 'undefined') return false;
    const res = window.KainSelfImprovement.run();
    if (!res || !res.success || !Array.isArray(res.developmentTargets)) return false;
    return true;
  } catch (e) {
    return false;
  }
})();