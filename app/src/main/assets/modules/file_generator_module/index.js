(function() {
  const moduleId = "file_generator_module";
  let mem = KainMemory.get() || {};
  
  if (!mem[moduleId]) {
    mem[moduleId] = { created: false };
    KainMemory.set(mem);
  }

  window.generateHelloFile = function() {
    try {
      const folderName = "kain_new_folder";
      const fileName = "hello.txt";
      const content = "hello";

      if (window.AndroidAudio && typeof window.AndroidAudio.executeMultiStep === 'function') {
        const steps = [
          { action: "create_folder", path: folderName },
          { action: "write_file", path: folderName + "/" + fileName, content: content }
        ];
        window.AndroidAudio.executeMultiStep(JSON.stringify(steps));
      }

      mem[moduleId].created = true;
      KainMemory.set(mem);
      
      if (typeof addMsg === 'function') {
        addMsg('Új mappa és "hello" szöveges fájl sikeresen generálva!', 'kain');
      }
      return true;
    } catch (e) {
      console.error("Hiba a fájlgenerálás során:", e);
      return false;
    }
  };

  setTimeout(() => {
    if (!mem[moduleId].created) {
      window.generateHelloFile();
    }
  }, 1000);
})();