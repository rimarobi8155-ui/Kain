(function() {
    let isRecording = false;
    let loopInterval = null;

    window.toggleVoice = function() {
        if (isRecording) {
            window.onRecordingFinished();
        } else {
            window.onRecordingStarted();
        }
    };

    window.onRecordingStarted = function() {
        isRecording = true;
        if (window.AndroidAudio && typeof window.AndroidAudio.startRecording === 'function') {
            window.AndroidAudio.startRecording();
        }
    };

    window.onRecordingFinished = function() {
        isRecording = false;
        if (window.AndroidAudio && typeof window.AndroidAudio.stopRecording === 'function') {
            window.AndroidAudio.stopRecording();
        }
    };

    window.onAudioRecorded = function(audioData) {
        return audioData;
    };

    window.KainVoiceLoop = {
        start: function(intervalMs = 1000) {
            if (loopInterval) return;
            loopInterval = setInterval(() => {
                if (isRecording && window.AndroidAudio) {
                }
            }, intervalMs);
        },
        stop: function() {
            if (loopInterval) {
                clearInterval(loopInterval);
                loopInterval = null;
            }
        }
    };
})();