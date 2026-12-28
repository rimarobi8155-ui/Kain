(function() {
  try {
    const memory = KainMemory.get() || {};
    const modData = memory["model_response_diagnostic_module"];
    if (modData && modData.status === "diagnosed" && modData.findings) {
      return true;
    }
    return false;
  } catch (e) {
    return false;
  }
})();