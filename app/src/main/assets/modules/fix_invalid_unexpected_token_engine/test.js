return (function() {
  try {
    if (typeof window.validateGeneratedJsSyntax === 'function') {
      const testGood = window.validateGeneratedJsSyntax("const a = 1; console.log(a);");
      const testBad = window.validateGeneratedJsSyntax("const a = ;");
      if (testGood.valid && !testBad.valid) {
        return true;
      }
    }
    return typeof window.sendCmd === 'function';
  } catch (e) {
    return false;
  }
})();