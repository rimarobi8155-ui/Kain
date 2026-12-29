(function() {
  if (!window.KAIN_MODULES) window.KAIN_MODULES = {};
  const TTS_MODELS = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-flash'];
  let currentAudioCtx = null;
  let currentSource = null;

  const _origAndroidSpeak = (window.AndroidAudio && window.AndroidAudio.speak) ? window.AndroidAudio.speak.bind(window.AndroidAudio) : null;
  const _origBridgeSpeak = (window.KainAndroidBridge && window.KainAndroidBridge.speakText) ? window.KainAndroidBridge.speakText.bind(window.KainAndroidBridge) : null;

  function stopNeuralSpeech() {
    window._kainIsSpeaking = false;
    try { if (currentSource) { currentSource.stop(); currentSource = null; } } catch (e) {}
    try { if (currentAudioCtx) { currentAudioCtx.close(); currentAudioCtx = null; } } catch (e) {}
    try { if (window.AndroidAudio && window.AndroidAudio.stopSpeaking) window.AndroidAudio.stopSpeaking(); } catch (e) {}
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  function playPcm24k(base64Pcm) {
    try {
      stopNeuralSpeech();
      window._kainIsSpeaking = true;
      if (typeof setFaceState === 'function') setFaceState('speaking', 'KAIN beszél...');
      if (typeof window.onTtsState === 'function') window.onTtsState(true);

      const bin = atob(base64Pcm);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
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
      };
      src.start(0);
      return true;
    } catch (e) {
      window._kainIsSpeaking = false;
      return false;
    }
  }

  function fallbackLocalSpeak(clean) {
    if (_origAndroidSpeak) { _origAndroidSpeak(clean); return; }
    if (_origBridgeSpeak) { _origBridgeSpeak(clean); return; }
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = 'hu-HU';
      u.onend = () => { if (typeof window.onTtsState === 'function') window.onTtsState(false); };
      window.speechSynthesis.speak(u);
    }
  }

  let lastSpokenText = '';
  let lastSpokenTime = 0;

  async function speakNeural(text) {
    const clean = String(text || '').replace(/\[STEPS:[\s\S]*?\]/g, '').replace(/[*_#`]/g, '').trim();
    if (!clean) return;
    if (clean === lastSpokenText && Date.now() - lastSpokenTime < 2500) return;
    lastSpokenText = clean;
    lastSpokenTime = Date.now();

    const apiKey = localStorage.getItem('kain_gemini_key');
    if (!apiKey) return fallbackLocalSpeak(clean);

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
        if (r.ok && part && playPcm24k(part.inlineData.data)) return;
      } catch (e) {}
    }

    fallbackLocalSpeak(clean);
  }

  // A régi Android TTS hidak átirányítása az új neurális hangra (így sosem szólal meg egyszerre a kettő!)
  if (window.AndroidAudio) window.AndroidAudio.speak = speakNeural;
  if (window.KainAndroidBridge) window.KainAndroidBridge.speakText = speakNeural;
  window.speakResponse = speakNeural;

  const faceEl = document.getElementById('digitalFace');
  if (faceEl && !faceEl._bargeHooked) {
    faceEl.addEventListener('click', () => { if (window._kainIsSpeaking) stopNeuralSpeech(); }, true);
    faceEl._bargeHooked = true;
  }

  window.KAIN_MODULES['neural_voice_tts'] = { stop: stopNeuralSpeech };
})();
