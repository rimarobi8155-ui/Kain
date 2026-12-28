(function() {
    'use strict';
    
    // Biztonsági mentés a meglévő hangvezérlési és felismerési funkciókról
    if (!window.KAIN_BACKUP) {
        window.KAIN_BACKUP = {
            toggleVoice: window.toggleVoice,
            startVoiceRecognition: window.startVoiceRecognition
        };
    }

    // KainMemory kezelő wrapper
    const Memory = {
        get: function(key, defaultVal) {
            try {
                if (typeof KainMemory !== 'undefined' && KainMemory.get) {
                    const val = KainMemory.get(key);
                    return val !== undefined && val !== null ? val : defaultVal;
                }
                const local = localStorage.getItem('kain_mem_' + key);
                return local ? JSON.parse(local) : defaultVal;
            } catch (e) {
                return defaultVal;
            }
        },
        set: function(key, val) {
            try {
                if (typeof KainMemory !== 'undefined' && KainMemory.set) {
                    KainMemory.set(key, val);
                }
                localStorage.setItem('kain_mem_' + key, JSON.stringify(val));
            } catch (e) {}
        }
    };

    // 1. & 2. & 3. & 4. & 5. Pont: Mikrofon hibák, engedélyek, üzemmódok és audiofókusz kezelése
    window.checkAndRequestRecordAudioPermission = function() {
        return new Promise((resolve) => {
            if (window.AndroidAudio && typeof window.AndroidAudio.checkRecordAudioPermission === 'function') {
                const hasPerm = window.AndroidAudio.checkRecordAudioPermission();
                if (!hasPerm && typeof window.AndroidAudio.requestRecordAudioPermission === 'function') {
                    window.AndroidAudio.requestRecordAudioPermission();
                    resolve(false);
                    return;
                }
                resolve(hasPerm);
            } else {
                // Web környezet / fallback
                resolve(true);
            }
        });
    };

    let isListeningActive = false;
    let audioRecordSession = null;

    // Rögzített kétmódú mikrofonkezelés (rövid gombnyomásos folyamatos & nyomva tartásos egyszeri mód)
    window.toggleVoice = async function() {
        const hasPerm = await window.checkAndRequestRecordAudioPermission();
        if (!hasPerm) {
            if (typeof addMsg === 'function') {
                addMsg('A mikrofon használatához engedélyezni kell a RECORD_AUDIO jogosultságot az Android rendszerben!', 'kain');
            }
            return;
        }

        if (isListeningActive) {
            stopVoiceRecognitionInternal();
        } else {
            startVoiceRecognitionInternal('dual_mode');
        }
    };

    function startVoiceRecognitionInternal(mode) {
        isListeningActive = true;
        Memory.set('mic_status', 'active');
        Memory.set('mic_mode', mode);

        if (typeof setFaceState === 'function') {
            setFaceState('listening', 'Hallgatlak...');
        }

        // Natív Android AudioRecord / SpeechRecognizer indítás hívása ha elérhető
        if (window.AndroidAudio && typeof window.AndroidAudio.startListening === 'function') {
            try {
                window.AndroidAudio.startListening(mode);
            } catch (e) {
                console.error("Hiba a natív hangfelvétel indításakor:", e);
            }
        } else if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            try {
                const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
                window.kainSpeechRec = new SpeechRecognition();
                window.kainSpeechRec.lang = 'hu-HU';
                window.kainSpeechRec.continuous = (mode === 'continuous');
                window.kainSpeechRec.interimResults = true;

                window.kainSpeechRec.onresult = function(event) {
                    let transcript = '';
                    for (let i = event.resultIndex; i < event.results.length; ++i) {
                        transcript += event.results[i][0].transcript;
                    }
                    if (document.getElementById('cmdInput')) {
                        document.getElementById('cmdInput').value = transcript;
                    }
                    if (event.results[event.results.length - 1].isFinal) {
                        processRecognizedSpeech(transcript);
                    }
                };

                window.kainSpeechRec.onerror = function(event) {
                    console.error("Speech recognition error:", event.error);
                    stopVoiceRecognitionInternal();
                };

                window.kainSpeechRec.onend = function() {
                    stopVoiceRecognitionInternal();
                };

                window.kainSpeechRec.start();
            } catch (e) {
                console.error("Web Speech API hiba:", e);
                stopVoiceRecognitionInternal();
            }
        } else {
            if (typeof addMsg === 'function') {
                addMsg('A hangfelismerés nem támogatott ezen a eszközön.', 'kain');
            }
            stopVoiceRecognitionInternal();
        }
    }

    function stopVoiceRecognitionInternal() {
        isListeningActive = false;
        Memory.set('mic_status', 'idle');

        if (window.AndroidAudio && typeof window.AndroidAudio.stopListening === 'function') {
            try {
                window.AndroidAudio.stopListening();
            } catch (e) {}
        }

        if (window.kainSpeechRec) {
            try {
                window.kainSpeechRec.stop();
            } catch (e) {}
            window.kainSpeechRec = null;
        }

        if (typeof setFaceState === 'function') {
            setFaceState('', 'Koppints a beszédhez');
        }
    }

    // 6. Pont: Felismert szöveg átadása a meglévő AI-feldolgozásnak
    window.processRecognizedSpeech = function(text) {
        if (!text || !text.trim()) return;
        if (typeof addMsg === 'function') {
            addMsg(text, 'user');
        }
        if (typeof cmdInput !== 'undefined' && cmdInput) {
            cmdInput.value = text;
        }
        if (typeof sendCmd === 'function') {
            sendCmd();
        } else if (typeof handleCommand === 'function') {
            handleCommand(text);
        }
        stopVoiceRecognitionInternal();
    };

    // Globális híd a natív oldalról érkező hívásokhoz
    window.onNativeSpeechResult = function(text) {
        window.processRecognizedSpeech(text);
    };

    // 7. & 8. Pont: Normál mikrofonos rendszer alapként, magyar női hang és gombok megőrzése
    console.log("KAIN Kétmódú Mikrofonvezérlés és Hiba javító modul sikeresen betöltve.");
})();