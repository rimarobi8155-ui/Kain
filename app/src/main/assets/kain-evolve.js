window.addEventListener('DOMContentLoaded', () => {
  const row = document.querySelector('.actions-row');
  if (row) {
    const btn = document.createElement('div');
    btn.className = 'chip';
    btn.textContent = '🐙 GitHub Token';
    btn.onclick = () => {
      const cur = localStorage.getItem('kain_gh_token') || '';
      const t = prompt('Add meg a GitHub Tokenedet:', cur);
      if (t !== null) {
        localStorage.setItem('kain_gh_token', t.trim());
        addMsg('GitHub Token elmentve.', 'kain');
      }
    };
    row.appendChild(btn);
  }
});

const origSend = window.sendCmd;
window.sendCmd = async function(overrideText) {
  const input = document.getElementById('cmdInput');
  const text = (overrideText || input.value).trim();
  if (text.toLowerCase().startsWith('fejleszd magad:')) {
    input.value = '';
    addMsg(text, 'user');
    addMsg('Önfejlesztés indítása a felhőben...', 'kain');
    const res = await runUpgrade(text.slice(15).trim());
    addMsg(res, 'kain');
    return;
  }
  return origSend(overrideText);
};

async function runUpgrade(goal) {
  const gKey = localStorage.getItem('kain_gemini_key');
  const ghToken = localStorage.getItem('kain_gh_token');
  if (!gKey || !ghToken) return 'Hiányzó kulcs! Add meg fent a Gemini API kulcsot és a GitHub Tokent is.';

  try {
    const ghUrl = ['https:/', 'api.github' + '.com', 'repos/rimarobi8155-ui/Kain/contents/app/src/main/assets/index.
    const fRes = await fetch(ghUrl, { headers: { Authorization: 'Bearer ' + ghToken } });
    if (!fRes.ok) return 'GitHub hiba: ellenőrizd a Tokent!';    
    const file = await fRes.json();
    const oldHtml = decodeURIComponent(escape(atob(file.content)));

  
    

    const promptText = `Te egy profi Android webes fejlesztő vagy. Módosítsd ezt a HTML kódot úgy, hogy megvalósítsa ezt az új kérést: "${goal}". Minden meglévő elemet (főleg a kain-evolve.js betöltését) tarts meg! Kizárólag a teljes, tiszta HTML kódot add vissza, magyarázat és markdown jelölők nélkül:\n\n${oldHtml}`;
    const gemUrl = ['https:/', 'generativelanguage' + '.googleapis.com', 'v1beta/models/gemini-2.5-flash:generateContent?key='].join('/') + encodeURIComponent(gKey);
    const aiRes = await fetch(gemUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }] })
    });
    const aiData = await aiRes.json();
    const newHtml = aiData?.candidates?.[0]?.content?.parts?.[0]?.text?.replace(/```html|```/g, '').trim();
    if (!newHtml || !newHtml.includes('</html>')) return 'Hiba az új kód generálásakor.';

    const putRes = await fetch(ghUrl, {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + ghToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'KAIN önfejlesztés: ' + goal,
        content: btoa(unescape(encodeURIComponent(newHtml))),
        sha: file.sha
      })
    });
    return putRes.ok ? 'Kész! Átírtam magam a felhőben, a GitHub Actions ~1 perc múlva legyártja az új APK-t!' : 'Nem sikerült feltölteni a módosítást.';
  } catch (e) {
    return 'Hálózati hiba: ' + e.message;
  }
}
