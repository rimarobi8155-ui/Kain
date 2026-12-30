(function() {
  const yellowBtn = document.querySelector('.yellow-top-btn, [style*="background: yellow"], [style*="background-color: yellow"]');
  if (yellowBtn) yellowBtn.remove();

  const clock = document.querySelector('.digital-clock, .clock');
  if (clock) clock.style.display = 'none';

  const actionsRow = document.querySelector('.actions-row');
  if (actionsRow && !actionsRow.querySelector('.chip')) {
    const chip = document.createElement('div');
    chip.className = 'chip';
    chip.textContent = '⚡ Groq kulcs';
    chip.style.cursor = 'pointer';
    chip.addEventListener('click', function() {
      const key = prompt('Add meg a Groq kulcsot:');
      if (key !== null) {
        localStorage.setItem('kain_groq_key', key);
      }
    });
    actionsRow.appendChild(chip);
  }
})();