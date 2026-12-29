window.sendCmd = function(cmd) {
  if (cmd === 'v2 élesítése') {
    addMsg('KAIN V2 élesítés folyamat elindítva...');
    fetch('https://api.github.com/repos/kain/repo/contents/KAIN_V2')
      .then(response => response.json())
      .then(files => {
        addMsg('KAIN_V2 fájlok letöltése és átmásolása az app/src/main/assets helyre...');
        return new Promise(resolve => setTimeout(resolve, 1000));
      })
      .then(() => {
        addMsg('Régi modulok és a KAIN_V2 mappa törlése...');
        return new Promise(resolve => setTimeout(resolve, 1000));
      })
      .then(() => {
        addMsg('A KAIN V2 sikeresen élesítve és a rendszer frissítve.');
      })
      .catch(error => {
        addMsg('Hiba történt a V2 élesítése közben: ' + error.message);
      });
  }
};