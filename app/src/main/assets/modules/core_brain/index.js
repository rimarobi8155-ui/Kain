(function() {
  const GEMINI_MODELS = ['gemini-2.5-flash-lite', 'gemini-2.5-flash'];
  const CTX_KEY = 'kain_intent_ctx_v2';

  function getCtx() {
    try { return JSON.parse(localStorage.getItem(CTX_KEY) || '{"pending":null,"lastSong":"","lastSteps":[]}'); } catch (e) { return { pending: null, lastSong: '', lastSteps: [] }; }
  }
  function saveCtx(c) {
    try { localStorage.setItem(CTX_KEY, JSON.stringify(c)); } catch (e) {}
  }

  async function transcribeWithGroq(groqKey, audioBlob) {
    const fd = new FormData();
    fd.append('file', audioBlob, 'voice.m4a');
    fd.append('model', 'whisper-large-v3-turbo');
    fd.append('language', 'hu');
    fd.append('response_format', 'json');
    const url = ['https:/', 'api.groq' + '.com', 'openai/v1/audio/transcriptions'].join('/');
    const r = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + groqKey }, body: fd });
    const d = await r.json();
    if (!r.ok || !d?.text) throw new Error('Groq STT hiba');
    return d.text.trim();
  }

  async function askGroqJson(groqKey, sysPrompt, userMsg) {
    const url = ['https:/', 'api.groq' + '.com', 'openai/v1/chat/completions'].join('/');
    const r = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + groqKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: userMsg }],
        response_format: { type: 'json_object' },
        temperature: 0.3,
        max_tokens: 600
      })
    });
    const d = await r.json();
    const txt = d?.choices?.[0]?.message?.content;
    if (!r.ok || !txt) throw new Error('Groq LLM hiba');
    return JSON.parse(txt);
  }

  async function askGeminiFallback(apiKey, parts) {
    for (const model of GEMINI_MODELS) {
      try {
        const url = ['https:/', 'generativelanguage' + '.googleapis.com', `v1beta/models/${model}:generateContent?key=`].join('/') + encodeURIComponent(apiKey);
        const cfg = { responseMimeType: 'application/json', maxOutputTokens: 768 };
        if (model === 'gemini-2.5-flash') cfg.thinkingConfig = { thinkingBudget: 0 };
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts }], generationConfig: cfg }) });
        const d = await r.json();
        const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (r.ok && txt) return JSON.parse(txt.replace(/^```(json)?\s*/i, '').replace(/```\s*$/i, '').trim());
      } catch (e) {}
    }
    throw new Error('Minden AI csatorna foglalt');
  }
  async function runIntentRouter(userText, audioBlob) {
    const groqKey = localStorage.getItem('kain_groq_key');
    const geminiKey = localStorage.getItem('kain_gemini_key');
    if (!groqKey && !geminiKey) return addMsg('Add meg a Groq vagy Gemini API kulcsot!', 'kain');
    if (typeof setFaceState === 'function') setFaceState('thinking', 'Villámfeldolgozás...');

    const ctx = getCtx();
    const notes = (window.KainNotes && typeof window.KainNotes.list === 'function') ? window.KainNotes.list() : [];
    const today = new Date().toISOString().slice(0, 10);

    const sysPrompt = `Te vagy KAIN, magyar Android asszisztens. Mai dátum:${today}. Függő:${JSON.stringify(ctx.pending)}. Zene:"${ctx.lastSong || ''}". Jegyzetek:${JSON.stringify(notes.slice(-15))}.
Válaszolj KIZÁRÓLAG érvényes JSON objektummal: {"transcript":"mit mondott a felhasználó","intent":"CHAT|CONTROL|MUSIC_ASK|MUSIC_YT|MUSIC_LOCAL|DEV_ASK|DEV_CONFIRM|NOTE_ADD|NOTE_READ|NOTE_DEL|NOTE_CLEAR|VOICE_LOOP_START|VOICE_LOOP_STOP","reply":"rövid, élőbeszédszerű magyar válasz","song":"","devGoal":"","noteContent":"","noteCat":"Bevásárlás|Ügyintézés|Emlékeztető|Általános","noteDate":null,"delKeyword":"","steps":[]}
Szabályok:
1."most beszélgessünk"/"beszélgessünk"->VOICE_LOOP_START,reply="Átváltottam folyamatos beszélgetésre, hallgatlak!". "ennyi volt"/"állj le"->VOICE_LOOP_STOP,reply="Kiléptem a folyamatos beszélgetésből."
2.TELEFON VEZÉRLÉS: hangerő/app kérés->CONTROL,reply="Rendben.",steps=[{"action":"volume_down","value":"3"} vagy {"action":"volume_up","value":"3"} vagy {"action":"media_pause"} vagy {"action":"open_app","app":"név"}].
3.ZENE: forrás nélkül->MUSIC_ASK,reply="A tablet zenetárából indítsam, vagy YouTube-on?",song=dal,hangerő steps-be. MUSIC_ASK+YouTube->MUSIC_YT,steps=[{"action":"play_youtube","query":"${ctx.lastSong || 'zene'}"}]. MUSIC_ASK+tablet->MUSIC_LOCAL,steps=[{"action":"open_app","app":"music"}].
4.Laza fejlesztés kérés->DEV_ASK,reply="Ezt új modulként fejlesszem le magamnak?",devGoal=cél. DEV_ASK+igen->DEV_CONFIRM.
5.Jegyzet: mentés->NOTE_ADD; olvasás/időrendi elemzés->NOTE_READ; törlés->NOTE_DEL/NOTE_CLEAR.`;

    try {
      let res = null;
      let cleanText = userText || '';

      // 1. Villámgyors Groq útvonal (0,3 mp)
      if (groqKey) {
        try {
          if (audioBlob && !cleanText) {
            cleanText = await transcribeWithGroq(groqKey, audioBlob);
          }
          if (cleanText) {
            res = await askGroqJson(groqKey, sysPrompt, cleanText);
            if (!res.transcript) res.transcript = cleanText;
          }
        } catch (e) { res = null; }
      }

      // 2. Gemini tartalék útvonal (ha Groq nincs megadva vagy pihen)
      if (!res && geminiKey) {
        const parts = [{ text: sysPrompt + (cleanText ? '\nÜzenet: ' + cleanText : '') }];
        if (audioBlob && !cleanText) {
          const b64 = await new Promise((resolve, reject) => { const r = new FileReader(); r.onloadend = () => resolve(r.result.split(',')[1]); r.onerror = reject; r.readAsDataURL(audioBlob); });
          parts.push({ inline_data: { mime_type: audioBlob.type || 'audio/mp4', data: b64 } });
        }
        res = await askGeminiFallback(geminiKey, parts);
      }

      if (!res) throw new Error('Nincs elérhető AI válasz');
      if (!userText && res.transcript && typeof addMsg === 'function') addMsg(res.transcript, 'user');

      let extraSteps = Array.isArray(res.steps) ? res.steps : [];
      if (res.intent === 'VOICE_LOOP_START') {
        if (window.KainVoiceLoop && window.KainVoiceLoop.start) setTimeout(() => window.KainVoiceLoop.start(), 600);
      } else if (res.intent === 'VOICE_LOOP_STOP') {
        if (window.KainVoiceLoop && window.KainVoiceLoop.stop) window.KainVoiceLoop.stop();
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
        if (window.KainNotes && window.KainNotes.add) window.KainNotes.add(res.noteContent, res.noteCat || 'Általános', res.noteDate || null);
        ctx.pending = null;
      } else if (res.intent === 'NOTE_DEL' && res.delKeyword) {
        if (window.KainNotes && window.KainNotes.remove) window.KainNotes.remove(res.delKeyword);
        ctx.pending = null;
      } else if (res.intent === 'NOTE_CLEAR') {
        if (window.KainNotes && window.KainNotes.clear) window.KainNotes.clear();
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
      if (typeof addMsg === 'function') addMsg('Épp túlterhelt a vonal, mondd újra kérlek!', 'kain');
    } finally {
      if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez');
    }
  }

  window.KainHandleAudio = (blob) => runIntentRouter('', blob);

  function hookIntent() {
    if (typeof window.sendCmd === 'function' && !window.sendCmd._intentHooked) {
      const origCmd = window.sendCmd;
      const wrapped = async function(overrideText) {
        const raw = (overrideText || (document.getElementById('cmdInput') && document.getElementById('cmdInput').value) || '').trim();
        if (/^(önállóan\s+)?fejleszd\s+magad:/i.test(raw) || raw.toLowerCase() === 'visszaállítás' || /kain\s*v2|v2\s*élesítése/i.test(raw) || (window.KainEvolver && window.KainEvolver.pendingGoal)) return origCmd(overrideText);
        if (!raw) return;
        if (document.getElementById('cmdInput')) document.getElementById('cmdInput').value = '';
        if (typeof addMsg === 'function') addMsg(raw, 'user');
        return runIntentRouter(raw, null);
      };
      wrapped._intentHooked = true;
      window.sendCmd = wrapped;
    }

    if (typeof window.onAudioRecorded === 'function' && !window.onAudioRecorded._intentHooked) {
      const origOnAudio = window.onAudioRecorded;
      const wrappedOnAudio = async function(b64) {
        if (!b64 || b64.startsWith('Hiba:')) return origOnAudio(b64);
        if (typeof setFaceState === 'function') setFaceState('thinking', 'Villámfeldolgozás...');
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: 'audio/mp4' });
        if (window.KainEvolver && window.KainEvolver.pendingGoal && typeof window.sendAudioToGemini === 'function') {
          return window.sendAudioToGemini(blob);
        }
        return runIntentRouter('', blob);
      };
      wrappedOnAudio._intentHooked = true;
      window.onAudioRecorded = wrappedOnAudio;
    }
  }

  hookIntent();
  setInterval(hookIntent, 1000);
})();
