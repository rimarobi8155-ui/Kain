function activateV2() {
  const v2Path = 'KAIN_V2';
  const targetPath = 'app/src/main/assets';
  
  console.log('KAIN V2 élesítés indítása...');
  
  if (typeof window.fs !== 'undefined') {
    try {
      if (window.fs.exists(v2Path)) {
        const files = window.fs.readDir(v2Path);
        files.forEach(file => {
          window.fs.copy(`${v2Path}/${file}`, `${targetPath}/${file}`);
        });
        
        const oldModules = ['ui_hud', 'voice_engine', 'smart_notes', 'intent_brain'];
        oldModules.forEach(mod => {
          if (window.fs.exists(mod)) {
            window.fs.deleteFolder(mod);
          }
        });
        
        window.fs.deleteFolder(v2Path);
        console.log('V2 élesítés sikeresen befejeződött.');
        return true;
      } else {
        console.error('A KAIN_V2 mappa nem található.');
        return false;
      }
    } catch (e) {
      console.error('Hiba történt az élesítés során:', e);
      return false;
    }
  } else {
    console.warn('Fájlrendszer API nem elérhető a környezetben.');
    return false;
  }
}

window.systemBuilderV2 = { activateV2 };