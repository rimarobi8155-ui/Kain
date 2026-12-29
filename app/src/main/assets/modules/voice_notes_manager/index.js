(function() {
  if (!window.KAIN_MODULES) window.KAIN_MODULES = {};

  class VoiceNotesModule {
    constructor() {
      this.id = 'voice_notes_manager';
    }

    getNotes() {
      try {
        const data = (typeof KainMemory !== 'undefined' && KainMemory.get) ? KainMemory.get() : {};
        return (data && Array.isArray(data.voice_notes)) ? data.voice_notes : [];
      } catch (e) { return []; }
    }

    saveNotes(notes) {
      try {
        if (typeof KainMemory !== 'undefined') {
          const data = KainMemory.get() || {};
          data.voice_notes = notes;
          KainMemory.set(data);
        }
      } catch (e) {}
    }

    handleCommand(cmd) {
      const clean = (cmd || '').trim();
      const text = clean.toLowerCase().replace(/[.!?]+$/, '');
      let notes = this.getNotes();

      if (/^(jegyezd fel|jegyzet:?|mentsd el a jegyzetet|írd fel)/i.test(text)) {
        const content = clean.replace(/^(jegyezd fel|jegyzet:?|mentsd el a jegyzetet|írd fel):?\s*/i, '').trim();
        if (!content) return 'Mondd vagy írd meg a jegyzet tartalmát is!';
        notes.push({ id: Date.now(), content, date: new Date().toLocaleString('hu-HU') });
        this.saveNotes(notes);
        return `Elmentettem a jegyzetet: „${content}”`;
      }

      if (/(olvasd fel|mik a|mutasd a|listázd a)\s*(a\s*)?jegyzeteim/i.test(text) || text === 'jegyzetek') {
        if (notes.length === 0) return 'Nincsenek elmentett jegyzeteid.';
        let out = `Összesen ${notes.length} jegyzeted van. `;
        notes.forEach((n, i) => { out += `${i + 1}.: ${n.content}. `; });
        return out;
      }

      if (/(töröld a|összes)\s*jegyzet/i.test(text)) {
        this.saveNotes([]);
        return 'Minden jegyzetet töröltem.';
      }

      return null;
    }
  }

  const mod = new VoiceNotesModule();
  window.KAIN_MODULES[mod.id] = mod;

  function attachVoiceNotes() {
    if (typeof window.sendCmd === 'function' && !window.sendCmd._notesHooked) {
      const origCmd = window.sendCmd;
      const wrappedCmd = async function(overrideText) {
        const raw = (overrideText || (document.getElementById('cmdInput') && document.getElementById('cmdInput').value) || '').trim();
        const reply = mod.handleCommand(raw);
        if (reply) {
          if (document.getElementById('cmdInput')) document.getElementById('cmdInput').value = '';
          if (typeof addMsg === 'function') {
            addMsg(raw, 'user');
            addMsg(reply, 'kain');
          }
          return;
        }
        return origCmd(overrideText);
      };
      wrappedCmd._notesHooked = true;
      window.sendCmd = wrappedCmd;
    }

    if (typeof window.sendAudioToGemini === 'function' && !window.sendAudioToGemini._notesHooked) {
      const origAudio = window.sendAudioToGemini;
      const wrappedAudio = async function(audioBlob) {
        if (window.KainEvolver && window.KainEvolver.pendingGoal) return origAudio(audioBlob);
        const apiKey = localStorage.getItem('kain_gemini_key');
        if (apiKey) {
          try {
            const b64 = await new Promise((res, rej) => {
              const r = new FileReader();
              r.onloadend = () => res(r.result.split(',')[1]);
              r.onerror = rej;
              r.readAsDataURL(audioBlob);
            });
            const url = ['https:/', 'generativelanguage' + '.googleapis.com', 'v1beta/models/gemini-3.5-flash-lite:generateContent?key='].join('/') + encodeURIComponent(apiKey);
            const r = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ contents: [{ parts: [
                { text: 'Írd le szó szerint, mit mondott a felhasználó magyarul, semmi más szöveget ne adj hozzá!' },
                { inline_data: { mime_type: audioBlob.type || 'audio/mp4', data: b64 } }
              ] }] })
            });
            const d = await r.json();
            const transcript = (d?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
            const reply = mod.handleCommand(transcript);
            if (reply) {
              if (typeof addMsg === 'function') {
                addMsg(transcript, 'user');
                addMsg(reply, 'kain');
              }
              if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez');
              return;
            }
          } catch (e) {}
        }
        return origAudio(audioBlob);
      };
      wrappedAudio._notesHooked = true;
      window.sendAudioToGemini = wrappedAudio;
    }
  }

  attachVoiceNotes();
  setInterval(attachVoiceNotes, 1600);
})();
