(function() {
  const clk = document.getElementById('digitalClock');
  if (clk) clk.style.display = 'none';

  window.setGroqKey = function() {
    const cur = localStorage.getItem('kain_groq_key') || '';
    const k = prompt('Add meg a Groq API kulcsodat (gsk_...):', cur);
    if (k !== null) {
      localStorage.setItem('kain_groq_key', k.trim());
      if (typeof addMsg === 'function') addMsg('Villámgyors Groq API kulcs elmentve!', 'kain');
    }
  };

  const row = document.querySelector('.actions-row');
  if (row && !document.getElementById('groqKeyChip')) {
    const chip = document.createElement('div');
    chip.id = 'groqKeyChip';
    chip.className = 'chip';
    chip.textContent = '⚡ Groq kulcs';
    chip.onclick = window.setGroqKey;
    row.appendChild(chip);
  }
})();
