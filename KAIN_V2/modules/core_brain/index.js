(function() {
    'use strict';
    window.sendCmd = async function(promptText) {
        try {
            const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=' + (window.KAIN_API_KEY || ''), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: promptText }] }],
                    generationConfig: { responseMimeType: "application/json" }
                })
            });
            const data = await response.json();
            const jsonResult = JSON.parse(data.candidates[0].content.parts[0].text);
            
            if (jsonResult.action && window.KainDeviceControl) {
                window.KainDeviceControl.execute(jsonResult.action);
            }
            if (jsonResult.notes && window.KainNotes) {
                window.KainNotes.handle(jsonResult.notes);
            }
            if (jsonResult.evolve && window.KainEvolver) {
                window.KainEvolver.process(jsonResult.evolve);
            }
            return jsonResult;
        } catch (err) {
            console.error("KAIN Core Error:", err);
            return null;
        }
    };

    window.KainHandleAudio = async function(blob) {
        if (!window.KainVoiceLoop) return;
        const text = await window.KainVoiceLoop.transcribe(blob);
        if (text) {
            return window.sendCmd(text);
        }
    };
})();