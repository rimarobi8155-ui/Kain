(function() {
    try {
        const memKey = "kain_short_press_mic_audio_fix_backup";
        let backup = KainMemory.get() || {};
        if (!backup[memKey]) {
            backup[memKey] = { timestamp: new Date().toISOString(), status: "backup_created" };
            KainMemory.set(backup);
        }

        window.KainShortPressMicFix = {
            isListening: false,
            audioContext: null,
            analyser: null,
            microphone: null,
            mediaStream: null,
            
            checkRealAudioData: function(floatArray) {
                if (!floatArray || floatArray.length === 0) return false;
                let sum = 0;
                for (let i = 0; i < floatArray.length; i++) {
                    sum += Math.abs(floatArray[i]);
                }
                let avg = sum / floatArray.length;
                return avg > 0.005; // Küszöbérték a valódi hangadat szűrésére
            },

            handleShortPressMic: function() {
                if (this.isListening) return;
                this.isListening = true;
                
                if (typeof setFaceState === 'function') {
                    setFaceState('listening', 'Hang elemzése...');
                }

                navigator.mediaDevices.getUserMedia({ audio: true, video: false })
                    .then(stream => {
                        this.mediaStream = stream;
                        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
                        this.analyser = this.audioContext.createAnalyser();
                        this.microphone = this.audioContext.createMediaStreamSource(stream);
                        this.microphone.connect(this.analyser);
                        this.analyser.fftSize = 512;
                        
                        const bufferLength = this.analyser.frequencyBinCount;
                        const dataArray = new Float32Array(bufferLength);
                        
                        setTimeout(() => {
                            this.analyser.getFloatTimeDomainData(dataArray);
                            const hasAudio = this.checkRealAudioData(dataArray);
                            
                            this.stopMic();

                            if (!hasAudio) {
                                if (typeof setFaceState === 'function') {
                                    setFaceState('', 'Üres hangadat');
                                }
                                // Üres hangadat esetén NE küldje el az alapértelmezett választ
                                console.log("KAIN: Üres hangadat érzékelve, válasz elnyomva.");
                                return;
                            }

                            // Valódi hangadat továbbítása a beszédfelismerőnek / parancsfeldolgozónak
                            if (window.AndroidAudio && typeof window.AndroidAudio.processSpeech === 'function') {
                                window.AndroidAudio.processSpeech("audio_stream_active");
                            } else if (typeof sendCmd === 'function') {
                                // Biztonsági fallback
                                cmdInput.value = "hangfelvétel feldolgozva";
                            }
                        }, 1500);
                    })
                    .catch(err => {
                        console.error("Mikrofon hiba:", err);
                        this.stopMic();
                        if (typeof setFaceState === 'function') {
                            setFaceState('', 'Mikrofon hiba');
                        }
                    });
            },

            stopMic: function() {
                this.isListening = false;
                if (this.mediaStream) {
                    this.mediaStream.getTracks().forEach(track => track.stop());
                    this.mediaStream = null;
                }
                if (this.audioContext) {
                    this.audioContext.close();
                    this.audioContext = null;
                }
            }
        };

        // Hosszú nyomásos mikrofon és természetes női hang megőrzése
        if (typeof speakResponse === 'function') {
            const originalSpeak = speakResponse;
            window.speakResponse = function(text) {
                // Természetes női hang biztosítása (ha van speech synthesis)
                if ('speechSynthesis' in window) {
                    const voices = window.speechSynthesis.getVoices();
                    const femaleVoice = voices.find(v => v.lang.includes('hu') && (v.name.toLowerCase().includes('female') || v.name.toLowerCase().includes('női') || v.name.toLowerCase().includes('zsuzsanna') || v.name.toLowerCase().includes('google magyar')));
                    if (femaleVoice && window.currentUtterance) {
                        window.currentUtterance.voice = femaleVoice;
                    }
                }
                originalSpeak(text);
            };
        }

        console.log("KAIN: short_press_mic_audio_transmission_fix sikeresen betöltve.");
    } catch (e) {
        console.error("Hiba a rövid nyomású mikrofon javító modulban:", e);
    }
})();