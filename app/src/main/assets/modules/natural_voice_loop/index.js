  // 2. Hangparanccsal kapcsolható folyamatos beszélgetés (csendérzékeléssel)
  const VoiceLoop = {
    active: false,
    stream: null,
    audioCtx: null,
    rafId: null,
    recorder: null,
    chunks: [],
    isRecording: false,
    lastSoundTime: 0,

    async start() {
      if (this.active) return;
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const src = this.audioCtx.createMediaStreamSource(this.stream);
        const analyser = this.audioCtx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        this.active = true;
        this.lastSoundTime = Date.now();
        if (typeof setFaceState === 'function') setFaceState('listening', 'Folyamatos beszélgetés aktív...');

        const tick = () => {
          if (!this.active) return;
          const now = Date.now();

          if (!this.isRecording && now - this.lastSoundTime > 35000) {
            this.stop();
            if (typeof addMsg === 'function') addMsg('Csend miatt kiléptem a folyamatos beszélgetésből.', 'kain');
            return;
          }

          if (window._kainIsSpeaking) {
            this.lastSoundTime = now;
            this.rafId = requestAnimationFrame(tick);
            return;
          }

          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;

          if (avg > 18) {
            this.lastSoundTime = now;
            if (!this.isRecording) this.beginChunk();
          } else if (this.isRecording && now - this.lastSoundTime > 1600) {
            this.finishChunk();
          }

          this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
      } catch (e) {
        this.active = false;
        if (typeof addMsg === 'function') addMsg('Mikrofon hiba folyamatos módban: ' + e.message, 'kain');
      }
    },

    beginChunk() {
      if (!this.stream || this.isRecording) return;
      this.chunks = [];
      const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      this.recorder = new MediaRecorder(this.stream, { mimeType: mime });
      this.recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) this.chunks.push(e.data); };
      this.recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: mime });
        if (blob.size > 2500 && typeof window.sendAudioToGemini === 'function') {
          window.sendAudioToGemini(blob);
        }
      };
      this.recorder.start();
      this.isRecording = true;
      if (typeof setFaceState === 'function') setFaceState('listening', 'Hallgatlak...');
    },

    finishChunk() {
      if (this.recorder && this.isRecording) {
        this.isRecording = false;
        try { this.recorder.stop(); } catch (e) {}
      }
    },

    stop() {
      this.active = false;
      this.finishChunk();
      if (this.rafId) cancelAnimationFrame(this.rafId);
      if (this.audioCtx) { try { this.audioCtx.close(); } catch (e) {} this.audioCtx = null; }
      if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
      if (typeof setFaceState === 'function') setFaceState(null, 'Koppints a beszédhez');
    }
  };

  window.KainVoiceLoop = VoiceLoop;
  window.KAIN_MODULES['natural_voice_loop'] = VoiceLoop;
})();
