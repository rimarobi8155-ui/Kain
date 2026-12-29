(function() {
    '4strict';

    if (!window.speechSynthesis) {
        console.warn('AIN V2 (speech_output): A SpeechSynthesis API nem támogatott ebben a böngészőben.');
        return;
    }

    let hungarianVoice = null;

    function loadVoices() {
        const voices = window.speechSynthesis.getVoices();
        
        hungarianVoice = voices.find(voice => 
            voice.lang.startsWith('hu') && 
            (voice.name.toLowerCase().includes('female') || 
             voice.name.toLowerCase().includes('női') || 
             voice.name.toLowerCase().includes('zsuzsanna') ||
             voice.name.toLowerCase().includes('erika') ||
             voice.name.toLowerCase().includes('google magyar'))
        ) || voices.find(voice => voice.lang.startsWith('hu'));
    }

    loadVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    window.onTtsState = function(speaking) {
        if (typeof window.setFaceState === 'function') {
            try {
                window.setFaceState(speaking ? 'speaking' : 'idle');
            } catch (e) {
                console.error('KAIN V2 (speech_output): Hiba a setFaceState hívásakor:', e);
            }
        }
    };

    window.speakResponse = function(text) {
        if (!text) return;

        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'hu-HU';
        utterance.rate = 1.0;
        utterance.pitch = 1.1; 

        if (hungarianVoice) {
            utterance.voice = hungarianVoice;
        }

        utterance.onstart = function() {
            window.onTtsState(true);
        };

        utterance.onend = function() {
            window.onTtsState(false);
        };

        utterance.onerror = function(event) {
            console.error('KAIN V2 (speech_output): TTS hiba:', event);
            window.onTtsState(false);
        };

        window.speechSynthesis.speak(utterance);
    };
})();