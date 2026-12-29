(function() {
  const GEM_URL = ['https:/', 'generativelanguage' + '.googleapis.com', 'v1beta/models/gemini-3.5-flash-lite:generateContent?key='].join('/');
  const CTX_KEY = 'kain_intent_ctx_v1';

  function getCtx() {
    try { return JSON.parse(localStorage.getItem(CTX_KEY) || '{"pending":null,"lastSong":"","lastSteps":[]}'); } catch (e) { return { pending: null, lastSong: '', lastSteps: [] }; }
  }
  function saveCtx(c) {
    try { localStorage.setItem(CTX_KEY, JSON.stringify(c)); } catch (e) {}
  }

  async function runIntentRouter(userText, audioBlob) {
    const apiKey = localStorage.getItem('kain_gemini_key');
    if (!apiKey) return addMsg('Add meg a Gemini API kulcsot!', 'kain');
    if (typeof setFaceState === 'function') setFaceState('thinking', 'KAIN értelmez...');

    const ctx = getCtx();
    const prompt = `Te KAIN, egy természetes magyar Android asszisztens vagy.
Függőben lévő visszakérdezés: ${JSON.stringify(ctx.pending)}. Utolsó zene: "${ctx.lastSong || ''}".
FELADAT: Értelmezd a bemenetet (szöveg vagy hang), és válaszolj KIZÁRÓLAG egy érvényes JSON objektummal:
{"transcript":"mit mondott a felhasználó","intent":"CHAT|MUSIC_ASK|MUSIC_YT|MUSIC_LOCAL|DEV_ASK|DEV_CONFIRM","reply":"rövid magyar válasz","song":"előadó - dalcím","devGoal":"fejlesztési cél","steps":[]}

SZABÁLYOK:
1. Ha zenét kér (pl. "rakj be Manuelt", "dobj be K.Kevint"), DE nem mondta meg hol (YouTube vagy tablet/helyi), intent="MUSIC_ASK", reply="A tablet saját zenetárából indítsam, vagy keressem meg a YouTube-on?", töltsd ki a "song"-ot, és ha hangerőt is kért, tedd a "steps"-be (pl. [{"action":"volume_down","value":"2"}])!
2. Ha korábban MUSIC_ASK volt függőben:
   - Ha most azt mondja "YouTube": intent="MUSIC_YT", reply="Indítom a YouTube-on.", steps=[{"action":"play_youtube","query":"${ctx.lastSong || 'zene'}"}]
   - Ha most azt mondja "tablet" / "helyi" / "saját": intent="MUSIC_LOCAL", reply="Nyitom a tablet zenelejátszóját.", steps=[{"action":"open_app","app":"music"}]
3. Ha lazán fejlesztést kér (pl. "csinálj magadnak egy olyan funkciót, ami...", "tanulj meg..."), intent="DEV_ASK", reply="Ezt új modulként fejlesszem le magamnak?", devGoal=a kért funkció pontos leírása.
4. Ha korábban DEV_ASK volt függőben és most igent mond ("igen", "mehet", "indítsd"), intent="DEV_CONFIRM", reply="Indítom a modul tervezését."`;

    try {
      const parts = [{ text: prompt + (userText ? '\nÜzenet: ' + userText : '') }];
      if (audioBlob) {
        const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onloadend = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(audioBlob); });
        parts.push({ inline_data: { mime_type: audioBlob.type || 'audio/mp4', data: b64 } });
      }
      const r = await fetch(GEM_URL + encodeURIComponent(apiKey), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 2048 } }) });
      const d = await r.json();
      if (d.error) throw new Error(d.error.message);
      const raw = (d?.candidates?.[0]?.content?.parts?.[0]?.text || '').replace(/^```(json)?\s*/i, '').replace(/```\s*$/i, '').trim();
      const res = JSON.parse(raw);

      if (!userText && res.transcript && typeof addMsg === 'function') addMsg(res.transcript, 'user');

      let extraSteps = Array.isArray(res.steps) ? res.steps : [];
      if (res.intent === 'MUSIC_ASK') {
        ctx.pending = { type: 'MUSIC', song: res.song };
        ctx.lastSong = res.song || ctx.lastSong;
        ctx.lastSteps = extraSteps;
      } else if (res.intent === 'MUSIC_YT' || res.intent === 'MUSIC_LOCAL') {
        if (Array.isArray(ctx.lastSteps) && ctx.lastSteps.length) extraSteps = [...ctx.lastSteps, ...extraSteps];
        ctx.pending = null;
        ctx.lastSteps = [];
      } else if (res.intent === 'DEV_ASK' && res.devGoal) {
        ctx.pending = null;
        saveCtx(ctx);
        if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez');
        if (window.KainEvolver) return window.KainEvolver.askConfirmation(res.devGoal);
      } else if (res.intent === 'DEV_CONFIRM' && ctx.pending && ctx.pending.type === 'DEV') {
        const g = ctx.pending.goal;
        ctx.pending = null;
        saveCtx(ctx);
        if (window.KainEvolver) return window.KainEvolver.execute(g, true);
      } else {
        ctx.pending = null;
      }
      saveCtx(ctx);

      let reply = res.reply || 'Rendben.';
      if (extraSteps.length > 0) reply += ` [STEPS: ${JSON.stringify(extraSteps)}]`;
      if (typeof addMsg === 'function') addMsg(reply, 'kain');
    } catch (e) {
      if (typeof addMsg === 'function') addMsg('Hiba: ' + e.message, 'kain');
    } finally {
      if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez');
    }
  }

  function hookIntent() {
    if (typeof window.sendCmd === 'function' && !window.sendCmd._intentHooked) {
      const origCmd = window.sendCmd;
      const wrapped = async function(overrideText) {
        const raw = (overrideText || (document.getElementById('cmdInput') && document.getElementById('cmdInput').value) || '').trim();
        if (/^(önállóan\s+)?fejleszd\s+magad:/i.test(raw) || raw.toLowerCase() === 'visszaállítás' || (window.KainEvolver && window.KainEvolver.pendingGoal)) return origCmd(overrideText);
        if (!raw) return;
        if (document.getElementById('cmdInput')) document.getElementById('cmdInput').value = '';
        if (typeof addMsg === 'function') addMsg(raw, 'user');
        return runIntentRouter(raw, null);
      };
      wrapped._intentHooked = true;
      window.sendCmd = wrapped;
    }

    if (typeof window.sendAudioToGemini === 'function' && !window.sendAudioToGemini._intentHooked) {
      const origAudio = window.sendAudioToGemini;
      const wrappedAudio = async function(audioBlob) {
        if (window.KainEvolver && window.KainEvolver.pendingGoal) return origAudio(audioBlob);
        return runIntentRouter('', audioBlob);
      };
      wrappedAudio._intentHooked = true;
      window.sendAudioToGemini = wrappedAudio;
    }
  }

  hookIntent();
  setInterval(hookIntent, 1500);
})();
