(function() {
  let isContinuousActive = false;
  let recognition = null;
  let synth = window.speechSynthesis;
  let stopButton = null;
  let currentUtterance = null;

  function initContinuousModule() {
    if (document.getElementById('continuousStopBtn')) return;

    // Külön leállító gomb létrehozása a kezelőfelületen
    const controlsRow = document.querySelector('.controls .actions-row');
    if (controlsRow) {
      stopButton = document.createElement('div');
      stopButton.id = 'continuousStopBtn';
      stopButton.className = 'chip';
      stopButton.style.background = '#d9534f';
      stopButton.style.color = '#fff';
      stopButton.style.display = 'none';
      stopButton.textContent = '🛑 Beszélgetés Vége';
      stopButton.onclick = stopContinuousMode;
      controlsRow.appendChild(stopButton);
    }

    // Hangfelismerés inicializálása
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognition = new SpeechRecognition();
      recognition.lang = 'hu-HU';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onresult = function(event) {
        if (!isContinuousActive) return;
        const transcript = event.results[0][0].transcript;
        if (transcript.trim()) {
          addMsg(transcript, 'user');
          processUserCommand(transcript);
        }
      };

      recognition.onerror = function(event) {
        console.warn('Speech recognition error:', event.error);
        if (isContinuousActive && event.error !== 'aborted') {
          setTimeout(startListening, 1000);
        }
      };

      recognition.onend = function() {
        // Ha aktív a mód, de nem beszél a TTS, indítsuk újra a figyelést
        if (isContinuousActive && (!synth || !synth.speaking)) {
          setTimeout(startListening, 500);
        }
      };
    }
  }

  window.toggleVoice = function() {
    if (!isContinuousActive) {
      startContinuousMode();
    } else {
      stopContinuousMode();
    }
  };

  function startContinuousMode() {
    isContinuousActive = true;
    if (stopButton) stopButton.style.display = 'inline-block';
    setFaceState('listening', 'Folyamatos hallgatás...');
    addMsg('Folyamatos beszélgetési mód elindítva.', 'kain');
    startListening();
  }

  function stopContinuousMode() {
    isContinuousActive = false;
    if (stopButton) stopButton.style.display = 'none';
    if (recognition) {
      try { recognition.stop(); } catch(e){}
    }
    if (synth) {
      synth.cancel();
    }
    setFaceState('', 'Koppints a beszédhez');
    addMsg('Beszélgetés leállítva.', 'kain');
  }

  function startListening() {
    if (!isContinuousActive) return;
    if (synth && synth.speaking) return; // Ne hallgasson, ha éppen beszél
    try {
      setFaceState('listening', 'Hallgatlak...');
      recognition.start();
    } catch(e) {
      // Ha már fut, elengedjük
    }
  }

  function processUserCommand(text) {
    setFaceState('thinking', 'Gondolkodom...');
    cmdInput.value = text;
    
    // API hívás a Gemini felé vagy helyi válasz
    const gKey = localStorage.getItem('kain_gemini_key');
    if (!gKey) {
      const resp = 'Kérlek add meg a Gemini API kulcsot a beállításokban!';
      addMsg(resp, 'kain');
      speakNaturalHungarian(resp);
      return;
    }

    let gemUrl = ['https:/', 'generativelanguage' + '.googleapis.com', 'v1beta/models/gemini-3.5-flash:generateContent?key='].join('/') + encodeURIComponent(gKey);
    let payload = { contents: [{ parts: [{ text: text }] }] };

    fetch(gemUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    .then(res => res.json())
    .then(data => {
      let reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Rendben.';
      // Tisztítás markdown jelektől
      reply = reply.replace(/```[\s\S]*?```/g, '').trim();
      addMsg(reply, 'kain');
      speakNaturalHungarian(reply);
    })
    .catch(err => {
      const errResp = 'Hiba történt a válaszadás során.';
      addMsg(errResp, 'kain');
      speakNaturalHungarian(errResp);
    });
  }

  function speakNaturalHungarian(text) {
    if (!synth) {
      if (isContinuousActive) setTimeout(startListening, 1000);
      return;
    }

    synth.cancel(); // Félbeszakítás támogatás
    currentUtterance = new SpeechSynthesisUtterance(text);
    currentUtterance.lang = 'hu-HU';
    currentUtterance.rate = 1.0;
    currentUtterance.pitch = 1.1; // Természetesebb női hangmagasság

    // Magyar női hang keresése
    const voices = synth.getVoices();
    const hungarianVoice = voices.find(v => v.lang.includes('hu') && (v.name.toLowerCase().includes('female') || v.name.includes('Google') || v.name.includes('Eszter') || v.name.includes('Mariska')));
    if (hungarianVoice) {
      currentUtterance.voice = hungarianVoice;
    }

    setFaceState('speaking', 'Beszélek...');

    currentUtterance.onend = function() {
      setFaceState('', '');
      if (isContinuousActive) {
        setTimeout(startListening, 300); // Automatikus újrahallgatás válasz után
      }
    };

    currentUtterance.onerror = function() {
      setFaceState('', '');
      if (isContinuousActive) {
        setTimeout(startListening, 500);
      }
    };

    synth.speak(currentUtterance);
  }

  // Biztonsági mentés a KainMemory-ba
  try {
    const memory = KainMemory.get() || {};
    memory.continuous_module_installed = true;
    KainMemory.set(memory);
  } catch(e) {}

  setTimeout(initContinuousModule, 1000);
})();