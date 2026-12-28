(function() {
  try {
    if (!window.KainIncompleteFixer || typeof window.KainIncompleteFixer.diagnose !== 'function') {
      return false;
    }
    const testTruncated = '[{"action": "play_youtube", "query": "test"';
    const result = window.KainIncompleteFixer.diagnose(testTruncated);
    if (result.success && Array.isArray(result.data) && result.data[0].action === 'play_youtube') {
      return true;
    }
    return false;
  } catch (e) {
    return false;
  }
})();