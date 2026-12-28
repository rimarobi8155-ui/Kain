return (function() {
  const mem = KainMemory.get();
  if (mem && mem["file_generator_module"]) {
    return true;
  }
  return false;
})();