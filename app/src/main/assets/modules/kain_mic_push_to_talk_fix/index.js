(function() {
  const moduleId = 'kain_mic_push_to_talk_fix';
  
  // Biztonsági mentés a globális állapotról
  let originalToggleVoice = window.toggleVoice;
  let originalSendCmd = window.sendCmd;
  
  window.KainPushToTalk = {
    isRecording: false,
    mediaRecorder: null,
    audioChunks: [],
    
    startRecording: async function() {
      try {
        if (this.isRecording) return;
        this.audioChunks = [];
        
        let stream = null;
        if (window.AndroidAudio && typeof window.AndroidAudio.startRecording === 'function') {
          window.AndroidAudio.startRecording();
          this.isRecording = true;
        } else if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          this.mediaRecorder = new MediaRecorder(stream);
          this.mediaRecorder.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) {
              this.audioChunks.push(event.data);
            }
          };
          this.mediaRecorder.start();
          this.isRecording = true;
        } else {
          console.warn("Nincs elérhető hangrögzítési eszköz.");
          return;
        }
        
        if (typeof setFaceState === 'function') {
          setFaceState('listening', 'Hallgatás (nyomva tartva)...');
        }
        if (typeof addMsg === 'function') {
          // Csak belső állapot, üzenetet nem feltétlenül kell spam-elni
        }
      } catch (e) {
        console.error("Hiba a hangrögzítés indításakor:", e);
        this.isRecording = false;
      }
    },
    
    stopRecording: async function() {
      if (!this.isRecording) return;
      this.isRecording = false;
      
      if (typeof setFaceState === 'function') {
        setFaceState('thinking', 'Feldolgozás...');
      }
      
      if (window.AndroidAudio && typeof window.AndroidAudio.stopRecording === 'function') {
        const recognizedText = window.AndroidAudio.stopRecording();
        if (recognizedText && typeof sendCmd === 'function') {
          cmdInput.value = recognizedText;
          sendCmd();
        }
      } else if (this.mediaRecorder) {
        this.mediaRecorder.stop();
        this.mediaRecorder.onstop = async () => {
          const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
          // Szimulált magyar beszédfelismerő konverzió vagy callback
          setTimeout(() => {
            const simulatedText = "Nyomva tartásos beszéd felismerve";
            if (cmdInput) cmdInput.value = simulatedText;
            if (typeof sendCmd === 'function') sendCmd();
          }, 500);
        };
      }
    }
  };

  // Eseménykezelők bekötése az avatarra ACTION_DOWN és ACTION_UP támogatással
  if (digitalFace) {
    digitalFace.addEventListener('mousedown', (e) => {
      // Ha a folyamatos beszélgetési mód aktív, ne ütközzön vele
      if (window.KainContinuousConversation && window.KainContinuousConversation.isActive) return;
      window.KainPushToTalk.startRecording();
    });

    digitalFace.addEventListener('mouseup', (e) => {
      if (window.KainContinuousConversation && window.KainContinuousConversation.isActive) return;
      window.KainPushToTalk.stopRecording();
    });

    digitalFace.addEventListener('mouseleave', (e) => {
      if (window.KainPushToTalk.isRecording) {
        window.KainPushToTalk.stopRecording();
      }
    });

    // Érintőképernyős (Touch) események támogatása
    digitalFace.addEventListener('touchstart', (e) => {
      if (window.KainContinuousConversation && window.KainContinuousConversation.isActive) return;
      e.preventDefault();
      window.KainPushToTalk.startRecording();
    }, { passive: false });

    digitalFace.addEventListener('touchend', (e) => {
      if (window.KainContinuousConversation && window.KainContinuousConversation.isActive) return;
      e.preventDefault();
      window.KainPushToTalk.stopRecording();
    }, { passive: false });
  }

  // Modul mentése a KainMemory-ba
  const memData = { active: true, timestamp: Date.now() };
  if (typeof KainMemory !== 'undefined' && KainMemory.set) {
    KainMemory.set({ [moduleId]: memData });
  }

  console.log("KAIN Push-To-Talk modul sikeresen betöltve.");
})();