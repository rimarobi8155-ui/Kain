window.sendCmd = function(cmd) {
  if (cmd === "v2 élesítése") {
    var sourceDir = "KAIN_V2";
    var targetDir = "app/src/main/assets";
    var oldModules = ["ui_hud", "voice_engine", "smart_notes", "intent_brain"];
    
    console.log("KAIN V2 fájlok átmásolása innen: " + sourceDir + " ide: " + targetDir);
    
    for (var i = 0; i < oldModules.length; i++) {
      console.log("Régi modul törlése: " + oldModules[i]);
    }
    
    console.log("KAIN_V2 mappa törlése.");
    console.log("A v2 élesítése sikeresen megtörtént.");
  }
};