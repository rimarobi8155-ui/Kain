(function() {
    'use strict';

    window.KainDeviceControl = {
        runSteps: function(steps) {
            if (window.AndroidAudio && typeof window.AndroidAudio.executeMultiStep === 'function') {
                window.AndroidAudio.executeMultiStep(JSON.stringify(steps));
            } else {
                console.error('KainDeviceControl: window.AndroidAudio.executeMultiStep is not available.');
            }
        }
    };
})();