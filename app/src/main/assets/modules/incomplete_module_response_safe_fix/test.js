try {
  const testInput = "{\"incomplete\": true";
  const result = window.IncompleteModuleResponseSafeFix.processResponse(testInput);
  return result.truncated === true && KainMemory.get() !== null;
} catch (e) {
  return false;
}