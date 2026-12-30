(function() {
  const yellowBtn = document.querySelector('.top-right-yellow-btn, #yellow-btn, header .btn-warning, .hud-top-right button');
  if (yellowBtn) yellowBtn.remove();

  const digitalClock = document.querySelector('#digitalClock');
  if (digitalClock) digitalClock.style.display = 'none';

  let groqChip = document.querySelector('.chip[data-groq], .chip');
  if (!groqChip) {
    groqChip = document.createElement('button');
    groqChip.className = 'chip';
    groqChip.innerHTML = '⚡ Groq kulcs';
    groqChip.onclick = () => {
      const key = prompt('Add meg a Groq API kulcsot:');
      if (key) localStorage.setItem('groq_key', key);
    };
  }

  const actionsRow = document.querySelector('.actions-row');
  if (actionsRow) {
    const ghToken = actionsRow.querySelector('.github-token, [data-github-token], button:contains("GitHub")');
    if (ghToken) {
      actionsRow.insertBefore(groqChip, ghToken.nextSibling);
    } else {
      actionsRow.appendChild(groqChip);
    }
  }
})();