(function() {
  if (!window.KAIN_MODULES) window.KAIN_MODULES = {};
  const TTS_MODELS = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-flash'];
  let currentAudioCtx = null;
  let currentSource = null;

  function stopNeuralSpeech() {
    window._kainIsSpeaking = false;
    try { if (currentSource) { currentSource.stop(); currentSource = null; } } catch (e) {}
    try { if (currentAudioCtx) { currentAudioCtx.close(); currentAudioCtx = null; } } catch (e) {}
    try { if (window.AndroidAudio && window.AndroidAudio.stopSpeaking) window.AndroidAudio.stopSpeaking(); } catch (e) {}
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  function playPcm24k(base64Pcm, onDone) {
    try {
      stopNeuralSpeech();
      window._kainIsSpeaking = true;
      if (typeof setFaceState === 'function') setFaceState('speaking', 'KAIN beszél...');
      if (typeof window.onTtsState === 'function') window.onTtsState(true);

      const bin = atob(base64Pcm);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      const samples = new Int16Array(bytes.buffer);

      const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
      currentAudioCtx = ctx;
      const buf = ctx.createBuffer(1, samples.length, 24000);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < samples.length; i++) ch[i] = samples[i] / 32768.0;

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      currentSource = src;
      src.onended = () => {
        window._kainIsSpeaking = false;
        if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez');
        if (typeof window.onTtsState === 'function') window.onTtsState(false);
        if (onDone) onDone();
      };
      src.start(0);
      return true;
    } catch (e) {
      window._kainIsSpeaking = false;
      return false;
    }
  }
  async function speakNeural(text, fallbackFn) {
    const clean = String(text || '').replace(/\[STEPS:[\s\S]*?\]/g, '').replace(/[*_#`]/g, '').trim();
    if (!clean) return;
    const apiKey = localStorage.getItem('kain_gemini_key');
    if (!apiKey) return fallbackFn(clean);

    stopNeuralSpeech();
    if (typeof setFaceState === 'function') setFaceState('thinking', 'Hang előkészítése...');

    for (const model of TTS_MODELS) {
      try {
        const url = ['https:/', 'generativelanguage' + '.googleapis.com', `v1beta/models/${model}:generateContent?key=`].join('/') + encodeURIComponent(apiKey);
        const body = {
          contents: [{ parts: [{ text: 'Mondd ki természetes, meleg, élőbeszédes magyar hangsúllyal: ' + clean }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } } }
          }
        };
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const d = await r.json();
        const part = d?.candidates?.[0]?.content?.parts?.find(p => p.inlineData && p.inlineData.data);
        if (r.ok && part) {
          const mime = (part.inlineData.mimeType || '').toLowerCase();
          if (mime.includes('pcm') || mime.includes('l16') || !mime.includes('wav')) {
            if (playPcm24k(part.inlineData.data)) return;
          }
          const audio = new Audio('data:' + (part.inlineData.mimeType || 'audio/wav') + ';base64,' + part.inlineData.data);
          window._kainIsSpeaking = true;
          if (typeof setFaceState === 'function') setFaceState('speaking', 'KAIN beszél...');
          if (typeof window.onTtsState === 'function') window.onTtsState(true);
          audio.onended = () => {
            window._kainIsSpeaking = false;
            if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez');
            if (typeof window.onTtsState === 'function') window.onTtsState(false);
          };
          await audio.play();
          return;
        }
      } catch (e) {}
    }

    // Csendes visszaváltás a helyi hangra, ha a neurális szerver épp foglalt
    if (typeof fallbackFn === 'function') fallbackFn(clean);
  }

  function hookNeuralVoice() {
    if (typeof window.speakResponse === 'function' && !window.speakResponse._neuralHooked) {
      const origSpeak = window.speakResponse;
      const wrapped = function(text) {
        speakNeural(text, origSpeak);
      };
      wrapped._neuralHooked = true;
      window.speakResponse = wrapped;
    }
  }

  // Ha beszéd közben rákoppintasz az arcra, azonnal elhallgat (barge-in)
  const faceEl = document.getElementById('digitalFace');
  if (faceEl && !faceEl._bargeHooked) {
    faceEl.addEventListener('click', () => { if (window._kainIsSpeaking) stopNeuralSpeech(); }, true);
    faceEl._bargeHooked = true;
  }

  hookNeuralVoice();
  setInterval(hookNeuralVoice, 1200);
  window.KAIN_MODULES['neural_voice_tts'] = { stop: stopNeuralSpeech };
})();
