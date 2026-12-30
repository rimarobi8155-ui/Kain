(function() {
  window.KAIN = window.KAIN || {};
  window.KAIN.CoreBrain = {
    config: {
      groqKey: localStorage.getItem('kain_groq_key') || '',
      geminiKey: localStorage.getItem('kain_gemini_key') || '',
      sttModel: 'whisper-large-v3-turbo',
      llmModel: 'llama-3.3-70b-versatile'
    },
    init: function() {
      console.log('KAIN Core Brain inicializálva.');
    },
    setGroqKey: function(key) {
      this.config.groqKey = key;
      localStorage.setItem('kain_groq_key', key);
    },
    transcribeAudio: async function(audioBlob) {
      if (!this.config.groqKey) throw new Error('Hiányzó Groq API kulcs!');
      const formData = new FormData();
      formData.append('file', audioBlob, 'audio.wav');
      formData.append('model', this.config.sttModel);
      formData.append('language', 'hu');
      
      const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + this.config.groqKey
        },
        body: formData
      });
      const data = await response.json();
      return data.text;
    },
    processCommand: async function(prompt) {
      try {
        return await this.callGroq(prompt);
      } catch (e) {
        console.warn('Groq hiba, váltás Gemini tartalékra...', e);
        return await this.callGemini(prompt);
      }
    },
    callGroq: async function(prompt) {
      if (!this.config.groqKey) throw new Error('Hiányzó Groq API kulcs!');
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + this.config.groqKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: this.config.llmModel,
          messages: [
            { role: 'system', content: 'Te KAIN vagy, egy magyar nyelvű asszisztens. Válaszolj tömören, pontosan.' },
            { role: 'user', content: prompt }
          ],
          temperature: 0.7
        })
      });
      const data = await response.json();
      return data.choices[0].message.content;
    },
    callGemini: async function(prompt) {
      if (!this.config.geminiKey) throw new Error('Hiányzó Gemini tartalék kulcs!');
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=' + this.config.geminiKey, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }]
        })
      });
      const data = await response.json();
      return data.candidates[0].content.parts[0].text;
    },
    KainVoiceLoop: {
      active: false,
      start: function() {
        this.active = true;
        console.log('KainVoiceLoop elindítva.');
      },
      stop: function() {
        this.active = false;
        console.log('KainVoiceLoop leállítva.');
      }
    }
  };
  window.KAIN.CoreBrain.init();
})();