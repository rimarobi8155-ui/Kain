(() => {
  let ws = null;
  let audioCtx = null;
  let mediaStream = null;
  let processor = null;
  let source = null;
  let nextPlayTime = 0;

  async function initAudioContext() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
    }
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }
  }

  function base64ToUint8Array(base64) {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
  }

  function arrayBufferToBase64(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function convertPCM16ToInt16(inputData) {
    const output = new Int16Array(inputData.length);
    for (let i = 0; i < inputData.length; i++) {
      const s = Math.max(-1, Math.min(1, inputData[i]));
      output[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return output.buffer;
  }

  async function startLiveSession() {
    if (ws) return;
    await initAudioContext();

    const apiKey = window.GEMINI_API_KEY || localStorage.getItem('gemini_api_key');
    if (!apiKey) {
      console.error('Hiányzik a GEMINI_API_KEY!');
      return;
    }

    const host = 'generativelanguage.googleapis.com';
    const path = '/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent';
    const url = `wss://${host}${path}?key=${apiKey}`;

    ws = new WebSocket(url);

    ws.onopen = async () => {
      console.log('Gemini Live WS Kapcsolódva.');
      const setupMessage = {
        setup: {
          model: 'models/gemini-2.0-flash-exp',
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: 'Aoede'
                }
              }
            }
          },
          systemInstruction: {
            parts: [
              {
                text: 'Te egy segítőkész magyar asszisztens vagy a KAIN rendszerben. Magyarul válaszolj, természetesen, röviden és emberi hangon.'
              }
            ]
          }
        }
      };
      ws.send(JSON.stringify(setupMessage));

      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, sampleRate: 16000 } });
        source = audioCtx.createMediaStreamSource(mediaStream);
        
        const inputSampleRate = audioCtx.sampleRate;
        processor = audioCtx.createScriptProcessor(4096, 1, 1);

        processor.onaudioprocess = (e) => {
          const inputData = e.inputBuffer.getChannelData(0);
          // Downsample or send direct if 16kHz
          const int16Buffer = convertPCM16ToInt16(inputData);
          const base64Audio = arrayBufferToBase64(int16Buffer);

          const realTimeInput = {
            realtimeInput: {
              mediaChunks: [
                {
                  mimeType: 'audio/pcm',
                  data: base64Audio
                }
              ]
            }
          };
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(realTimeInput));
          }
        };

        source.connect(processor);
        processor.connect(audioCtx.destination);
      } catch (err) {
        console.error('Mikrofon hiba:', err);
      }
    };

    ws.onmessage = async (event) => {
      let messageData;
      if (event.data instanceof Blob) {
        messageData = await event.data.text();
      } else {
        messageData = event.data;
      }

      try {
        const response = JSON.parse(messageData);
        if (response.serverContent && response.serverContent.modelTurn) {
          const parts = response.serverContent.modelTurn.parts;
          for (const part of parts) {
            if (part.inlineData && part.inlineData.mimeType.startsWith('audio/')) {
              const pcmData = base64ToUint8Array(part.inlineData.data);
              playAudioChunk(pcmData);
            }
          }
        }
      } catch (e) {
        console.error('WS üzenet feldolgozási hiba:', e);
      }
    };

    ws.onerror = (error) => {
      console.error('Gemini WS Hiba:', error);
    };

    ws.onclose = () => {
      console.log('Gemini WS Bezárva.');
      stopLiveSession();
    };
  }

  function playAudioChunk(pcmBytes) {
    if (!audioCtx) return;

    const int16View = new Int16Array(pcmBytes.buffer);
    const float32View = new Float32Array(int16View.length);
    for (let i = 0; i < int16View.length; i++) {
      float32View[i] = int16View[i] / 32768.0;
    }

    const buffer = audioCtx.createBuffer(1, float32View.length, 24000);
    buffer.getChannelData(0).set(float32View);

    const audioSource = audioCtx.createBufferSource();
    audioSource.buffer = buffer;
    audioSource.connect(audioCtx.destination);

    const currentTime = audioCtx.currentTime;
    if (nextPlayTime < currentTime) {
      nextPlayTime = currentTime;
    }

    audioSource.start(nextPlayTime);
    nextPlayTime += buffer.duration;
  }

  function stopLiveSession() {
    if (processor && source) {
      source.disconnect();
      processor.disconnect();
      processor = null;
      source = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach(track => track.stop());
      mediaStream = null;
    }
    if (ws) {
      ws.close();
      ws = null;
    }
    nextPlayTime = 0;
  }

  window.addEventListener('kain_command', (e) => {
    if (e.detail && e.detail.command === 'Most beszélgessünk') {
      console.log('Live Voice aktiválva a parancsra.');
      startLiveSession();
    }
    if (e.detail && e.detail.command === 'stop') {
      stopLiveSession();
    }
  });
})();