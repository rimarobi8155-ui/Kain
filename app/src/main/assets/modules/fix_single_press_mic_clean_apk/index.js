(function() {
    try {
        let mem = KainMemory.get() || {};
        mem.mic_mode = "single_press_only";
        mem.long_press_enabled = false;
        mem.short_press_fixed = true;
        mem.apk_rebuild_required = true;
        KainMemory.set(mem);

        if (typeof toggleVoice === 'function') {
            window.toggleVoice = function() {
                if (typeof startListening === 'function') {
                    startListening();
                } else if (window.AndroidAudio && window.AndroidAudio.startListening) {
                    window.AndroidAudio.startListening();
                } else {
                    console.log("Mikrofon rövid nyomás aktiválva.");
                }
            };
        }

        const face = document.getElementById('digitalFace');
        if (face) {
            face.onmousedown = null;
            face.onmouseup = null;
            face.ontouchstart = null;
            face.ontouchend = null;
            face.onclick = function() {
                if (typeof window.toggleVoice === 'function') {
                    window.toggleVoice();
                }
            };
        }

        if (typeof addMsg === 'function') {
            addMsg("A mikrofon rövid gombnyomása javítva. Új, telepíthető APK verzió fordítása és telepítése szükséges!", "kain");
        }
    } catch (e) {
        console.error("Hiba a short_press_mic modullal kapcsolatban:", e);
    }
})();