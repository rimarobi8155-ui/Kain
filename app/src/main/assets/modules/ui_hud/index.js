(function() {
  const style = document.createElement('style');
  style.textContent = '#digital-clock, .digital-clock { display: none !important; } .kain-groq-btn { position: fixed; top: 10px; right: 10px; z-index: 9999; background: #f39c12; color: #fff; border: none; padding: 8px 12px; border-radius: 4px; font-weight: bold; cursor: pointer; }';
  document.head.appendChild(style);
  
  let btn = document.getElementById('kain-groq-btn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'kain-groq-btn';
    btn.className = 'kain-groq-btn';
    btn.innerHTML = '⚡ Groq kulcs';
    btn.onclick = function() {
      const key = prompt('Illeszd be a gsk_...V5jz kulcsodat:');
      if (key) {
        localStorage.setItem('kain_groq_key', key);
        alert('Kulcs mentve! Ha elkészült, indítsd újra az appot.');
        location.reload();
      }
    };
    document.body.appendChild(btn);
  }
})();