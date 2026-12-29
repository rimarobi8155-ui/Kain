(function() {
  const GH_API = ['https:/', 'api.github' + '.com', 'repos/rimarobi8155-ui/Kain/contents'].join('/');
  const REPO_API = ['https:/', 'api.github' + '.com', 'repos/rimarobi8155-ui/Kain'].join('/');

  async function ghGet(path, token) {
    const r = await fetch(GH_API + '/' + path + '?t=' + Date.now(), { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
    if (!r.ok) return null;
    const d = await r.json();
    return { sha: d.sha, text: decodeURIComponent(escape(atob(d.content.replace(/\s/g, '')))) };
  }

  async function ghPut(path, content, message, token) {
    const cur = await ghGet(path, token);
    const body = { message, content: btoa(unescape(encodeURIComponent(content))) };
    if (cur) body.sha = cur.sha;
    const r = await fetch(GH_API + '/' + path, { method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('Mentési hiba: ' + path);
  }

  async function ghDelete(path, message, token) {
    const cur = await ghGet(path, token);
    if (!cur) return;
    await fetch(GH_API + '/' + path, { method: 'DELETE', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ message, sha: cur.sha }) });
  }

  async function activateV2Now() {
    const ghToken = localStorage.getItem('kain_gh_token');
    if (!ghToken) return addMsg('Add meg a GitHub tokent!', 'kain');
    addMsg('1/3: KAIN V2 modulok élesítése az app/src/main/assets/modules/ alá...', 'kain');
    if (typeof setFaceState === 'function') setFaceState('thinking', 'V2 élesítése...');

    try {
      const mods = ['ui_hud', 'audio_input', 'speech_output', 'notes_memory', 'device_control', 'core_brain'];
      for (const m of mods) {
        const src = await ghGet(`KAIN_V2/modules/${m}/index.js`, ghToken);
        if (src) await ghPut(`app/src/main/assets/modules/${m}/index.js`, src.text, `KAIN V2 élesítés: ${m}`, ghToken);
      }
      const reg = await ghGet('KAIN_V2/modules/registry.json', ghToken);
      if (reg) await ghPut('app/src/main/assets/modules/registry.json', reg.text, 'KAIN V2 élesítés: registry.json', ghToken);

      addMsg('2/3: Régi modulok és az ideiglenes KAIN_V2 mappa törlése...', 'kain');
      const treeRes = await fetch(REPO_API + '/git/trees/main?recursive=1&t=' + Date.now(), { headers: { Authorization: 'Bearer ' + ghToken }, cache: 'no-store' });
      const treeData = await treeRes.json();
      const allFiles = (treeData.tree || []).filter(i => i.type === 'blob').map(i => i.path);
      const keep = ['ui_hud', 'audio_input', 'speech_output', 'notes_memory', 'device_control', 'core_brain', 'system_builder'];

      for (const p of allFiles) {
        if (p.startsWith('KAIN_V2/')) {
          await ghDelete(p, 'KAIN V2 ideiglenes fájl törlése', ghToken);
        } else if (p.startsWith('app/src/main/assets/modules/') && p !== 'app/src/main/assets/modules/registry.json') {
          const folder = p.slice('app/src/main/assets/modules/'.length).split('/')[0];
          if (!keep.includes(folder)) await ghDelete(p, 'KAIN régi modul törlése: ' + folder, ghToken);
        }
      }

      addMsg('3/3: Kész! A 6 tiszta V2 modul élesítve, és a KAIN_V2 mappa is törölve. Indítsd újra az appot!', 'kain');
    } catch (e) { addMsg('Élesítési hiba: ' + e.message, 'kain'); }
    finally { if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez'); }
  }

  function hookAct() {
    if (typeof window.sendCmd === 'function' && !window.sendCmd._actHooked) {
      const orig = window.sendCmd;
      const wrapped = async function(t) {
        const raw = (t || (document.getElementById('cmdInput') && document.getElementById('cmdInput').value) || '').trim();
        if (/v2\s*élesítése|élesítsd\s*a\s*v2/i.test(raw)) {
          if (document.getElementById('cmdInput')) document.getElementById('cmdInput').value = '';
          if (typeof addMsg === 'function') addMsg(raw, 'user');
          return activateV2Now();
        }
        return orig(t);
      };
      wrapped._actHooked = true;
      window.sendCmd = wrapped;
    }
  }
  hookAct();
  setInterval(hookAct, 500);
})();
