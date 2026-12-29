class GroqBrain {
  constructor() {
    this.apiKey = localStorage.getItem('kain_groq_api_key') || '';
    this.model = 'llama-3.3-70b-versatile';
    this.isChannelBusy = false;
    this.currentController = null;
    this.activePromise = null;
  }

  setApiKey(key) {
    this.apiKey = key;
    localStorage.setItem('kain_groq_api_key', key);
  }

  async resetChannel() {
    if (this.currentController && this.activePromise) {
      try {
        this.currentController.abort();
      } catch (e) {}
      
      try {
        await this.activePromise;
      } catch (e) {}
    }
    this.isChannelBusy = false;
    this.currentController = null;
    this.activePromise = null;
  }

  async query(prompt) {
    if (this.isChannelBusy) {
      throw new Error('A Groq csatorna jelenleg foglalt.');
    }

    if (!this.apiKey) {
      throw new Error('Hiányzó Groq API-kulcs.');
    }

    this.isChannelBusy = true;
    this.currentController = new AbortController();
    const signal = this.currentController.signal;

    const timeoutId = setTimeout(() => {
      if (this.currentController) {
        this.currentController.abort();
      }
    }, 30000);

    this.activePromise = (async () => {
      try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: this.model,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.7
          }),
          signal
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          let errorDetails = '';
          try {
            const errJson = await response.json();
            errorDetails = errJson.error?.message || JSON.stringify(errJson);
          } catch (e) {
            errorDetails = await response.text();
          }
          throw new Error(`Groq API hiba [Státusz: ${response.status}]: ${errorDetails}`);
        }

        const data = await response.json();
        return data.choices?.[0]?.message?.content || '';

      } catch (error) {
        clearTimeout(timeoutId);
        if (error.name === 'AbortError') {
          throw new Error('A Groq kérés túllépte a 30 másodperces időkorlátot vagy megszakították.');
        }
        throw error;
      } finally {
        this.isChannelBusy = false;
        this.currentController = null;
        this.activePromise = null;
      }
    })();

    return this.activePromise;
  }

  async testConnection() {
    try {
      const result = await this.query('Add vissza ezt a szót: OK');
      return typeof result === 'string';
    } catch (e) {
      console.error('Groq kapcsolat teszt hiba:', e.message);
      return false;
    }
  }
}

window.kainGroqBrain = new GroqBrain();