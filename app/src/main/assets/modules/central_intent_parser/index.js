(function() {
  const GEM_URL = ['https:/', 'generativelanguage' + '.googleapis.com', 'v1beta/models/gemini-3.5-flash-lite:generateContent?key='].join('/');
  const CTX_KEY = 'kain_intent_ctx_v2';
  const NOTES_KEY = 'kain_smart_notes_v3';
  const REMIND_KEY = 'kain_morning_reminded_v3';

  function getNotes() {
    try { return JSON.parse(localStorage.getItem(NOTES_KEY) || '[]'); } catch (e) { return []; }
  }
  function saveNotes(list) {
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(list)); } catch (e) {}
  }
  function getCtx() {
    try { return JSON.parse(localStorage.getItem(CTX_KEY) || '{"pending":null,"lastSong":"","lastSteps":[]}'); } catch (e) { return { pending: null, lastSong: '', lastSteps: [] }; }
  }
  function saveCtx(c) {
    try { localStorage.setItem(CTX_KEY, JSON.stringify(c)); } catch (e) {}
  }

  function checkMorning() {
    const now = new Date();
    const h = now.getHours();
    const today = now.toISOString().slice(0, 10);
    if (h < 6 || h >= 11 || localStorage.getItem(REMIND_KEY) === today) return;
    const due = getNotes().filter(n => n.targetDate === today || n.category === 'Emlékeztető');
    if (due.length > 0) {
      localStorage.setItem(REMIND_KEY, today);
      const txt = 'Mai emlékeztetőid: ' + due.map((n, i) => `${i + 1}. ${n.content}`).join('; ') + '.';
      setTimeout(() => { if (typeof addMsg === 'function') addMsg(txt, 'kain'); }, 2500);
    }
  }
  checkMorning();

  async function runIntentRouter(userText, audioBlob) {
    const apiKey = localStorage.getItem('kain_gemini_key');
    if (!apiKey) return addMsg('Add meg a Gemini API kulcsot!', 'kain');
    if (typeof setFaceState === 'function') setFaceState('thinking', 'KAIN értelmez...');

    const ctx = getCtx();
    const notes = getNotes();
    const today = new Date().toISOString().slice(0, 10);

    const prompt = `Te KAIN, egy természetes magyar Android asszisztens vagy. Mai dátum: ${today}.
Függőben lévő visszakérdezés: ${JSON.stringify(ctx.pending)}. Utolsó zene: "${ctx.lastSong || ''}".
Mentett jegyzetek (${notes.length} db): ${JSON.stringify(notes.slice(-15))}.

FELADAT: Értelmezd a bemenetet (szöveg vagy hang), és válaszolj KIZÁRÓLAG egy érvényes JSON objektummal:
{"transcript":"mit mondott a felhasználó","intent":"CHAT|MUSIC_ASK|MUSIC_YT|MUSIC_LOCAL|DEV_ASK|DEV_CONFIRM|NOTE_ADD|NOTE_READ|NOTE_DEL|NOTE_CLEAR|VOICE_LOOP_START|VOICE_LOOP_STOP","reply":"rövid magyar válasz","song":"előadó - dalcím","devGoal":"fejlesztési cél","noteContent":"jegyzet szövege","noteCat":"Bevásárlás|Ügyintézés|Emlékeztető|Általános","noteDate":"YYYY-MM-DD vagy null","delKeyword":"törlendő szó","steps":[]}

SZABÁLYOK:
1. FOLYAMATOS BESZÉLGETÉS: Ha azt mondja "most beszélgessünk", "beszélgessünk folyamatosan", "hallgass folyamatosan", intent="VOICE_LOOP_START", reply="Rendben, átváltottam folyamatos beszélgetésre, hallgatlak!" Ha azt mondja "ennyi volt", "állj le a hallgatózással", "elég volt a beszélgetésből", intent="VOICE_LOOP_STOP", reply="Rendben, kiléptem a folyamatos beszélgetésből."
2. ZENE: Ha zenét kér, de nem mondta hol (YouTube vagy tablet), intent="MUSIC_ASK", reply="A tablet saját zenetárából indítsam, vagy keressem meg a YouTube-on?", song=dal, hangerő steps-be. Ha MUSIC_ASK volt függőben és YouTube-ot mond: intent="MUSIC_YT", steps=[{"action":"play_youtube","query":"${ctx.lastSong || 'zene'}"}]. Ha tabletet mond: intent="MUSIC_LOCAL", steps=[{"action":"open_app","app":"music"}].
3. FEJLESZTÉS: Ha lazán új funkciót/programot kér magának, intent="DEV_ASK", reply="Ezt új modulként fejlesszem le magamnak?", devGoal=funkció. Ha DEV_ASK volt függőben és igent mond: intent="DEV_CONFIRM".
4. JEGYZET MENTÉS: Ha lazán megjegyzendő dolgot mond, intent="NOTE_ADD", töltsd ki a noteContent, noteCat és noteDate mezőket, a reply legyen rövid visszaigazolás kategóriával!
5. JEGYZET OLVASÁS: Ha kéri a jegyzeteit, intent="NOTE_READ", és a "reply"-ban válaszolj a fenti listából!
6. JEGYZET TÖRLÉS: Ha egy konkrét jegyzetet töröltet/kipipál, intent="NOTE_DEL", delKeyword=kulcsszó. Ha az összeset törölteti: intent="NOTE_CLEAR".`;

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
      if (res.intent === 'VOICE_LOOP_START') {
        if (window.KainVoiceLoop) setTimeout(() => window.KainVoiceLoop.start(), 1200);
      } else if (res.intent === 'VOICE_LOOP_STOP') {
        if (window.KainVoiceLoop) window.KainVoiceLoop.stop();
      } else if (res.intent === 'MUSIC_ASK') {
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
      } else if (res.intent === 'NOTE_ADD' && res.noteContent) {
        const list = getNotes();
        list.push({ id: Date.now(), content: res.noteContent, category: res.noteCat || 'Általános', targetDate: res.noteDate || null });
        saveNotes(list);
        ctx.pending = null;
      } else if (res.intent === 'NOTE_DEL' && res.delKeyword) {
        const kw = res.delKeyword.toLowerCase();
        saveNotes(getNotes().filter(n => !n.content.toLowerCase().includes(kw)));
        ctx.pending = null;
      } else if (res.intent === 'NOTE_CLEAR') {
        saveNotes([]);
        localStorage.removeItem('kain_notes');
        ctx.pending = null;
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
