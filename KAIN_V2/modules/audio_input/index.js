(function() {
    'use strict';

    let isRecording = false;
    let isLooping = false;

    // Alapértelmezett callbackek (felülírhatók a KAIN V2 többi része által)
    window.onRecordingStarted = window.onRecordingStarted || function() {};
    window.onRecordingFinished = window.onRecordingFinished || function() {};
    window.onAudioRecorded = window.onAudioRecorded || function(audioData) {};

    // Hangfelvétel indítása vagy leállítása kézi triggerrel
    window.toggleVoice = function() {
        if (!isRecording) {
            window.startVoiceRecording();
        } else {
            window.stopVoiceRecording();
        }
    };

    window.startVoiceRecording = function() {
        if (isRecording) return;
        isRecording = true;
        
        try {
            if (window.AndroidAudio && typeof window.AndroidAudio.startRecording === 'function') {
                window.AndroidAudio.startRecording();
            }
            window.onRecordingStarted();
        } catch (e) {
            console.error("Hiba a felvétel indításakor:", e);
            isRecording = false;
        }
    };

    window.stopVoiceRecording = function() {
        if (!isRecording) return;
        isRecording = false;

        try {
            let audioData = null;
            if (window.AndroidAudio && typeof window.AndroidAudio.stopRecording === 'function') {
                audioData = window.AndroidAudio.stopRecording();
            }
            window.onRecordingFinished();
            window.onAudioRecorded(audioData);
        } catch (e) {
            console.error("Hiba a felvétel leállításakor:", e);
        }
    };

    // Folyamatos hallgatási ciklus (KainVoiceLoop)
    window.KainVoiceLoop = {
        start: function() {
            if (isLooping) return;
            isLooping = true;

            const processLoop = () => {
                if (!isLooping) return;

                window.startVoiceRecording();

                // Itt feltételezzük, hogy egy ciklus pl. 5 másodpercig tart, 
                // vagy az AndroidAudio küld