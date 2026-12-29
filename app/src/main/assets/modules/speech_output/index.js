(function(){
  window.stopKainSpeech = () => { window._kainIsSpeaking = false; if ('speechSynthesis' in window) window.speechSynthesis.cancel(); try { if (window.AndroidAudio && window.AndroidAudio.stopSpeaking) window.AndroidAudio.stopSpeaking(); } catch(e){} if (typeof setFaceState==='function') setFaceState(null,'Koppints a beszédhez'); };
  window.onTtsState = (s) => { window._kainIsSpeaking = !!s; if (typeof setFaceState==='function') setFaceState(s?'speaking':null, s?'KAIN beszél...':'Koppints a beszédhez'); if (!s && window.KainVoiceLoop) window.KainVoiceLoop.next(); };
  window.speakResponse = (txt) => {
    const clean = String(txt||'').replace(/\[STEPS:[\s\S]*?\]/g,'').replace(/[*_#`]/g,'').trim();
    if (!clean) return;
    window.stopKainSpeech();
    if ('speechSynthesis' in window) {
      const vs = window.speechSynthesis.getVoices() || [];
      const hu = vs.find(v => v.lang.toLowerCase().includes('hu') && /female|női|google|samsung/i.test(v.name)) || vs.find(v => v.lang.toLowerCase().includes('hu'));
      const u = new SpeechSynthesisUtterance(clean);
      if (hu) u.voice = hu; u.lang = 'hu-HU'; u.rate = 1.03; u.pitch = 1.07;
      u.onstart = () => window.onTtsState(true);
      u.onend = () => window.onTtsState(false);
      u.onerror = () => window.onTtsState(false);
      window.speechSynthesis.speak(u);
      return;
    }
    if (window.AndroidAudio && window.AndroidAudio.speak) { window.onTtsState(true); window.AndroidAudio.speak(clean); }
  };
})();