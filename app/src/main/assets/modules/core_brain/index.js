const GroqBrain = (() => {
  let apiChannelBusy = false;

  async function testAndProcessGroq(prompt) {
    if (apiChannelBusy) {
      console.warn('Groq AI csatorna foglalt. Kérés elhalasztva.');
      return { success: false, error: 'CHANNEL_BUSY' };
    }

    apiChannelBusy = true;

    try {
      const apiKey = localStorage.getItem('groq_api_key') || '';
      if (!apiKey || !apiKey.startsWith('gsk_')) {
        throw new Error('Érvénytelen vagy hiányzó Groq API-kulcs.');
      }

      const endpoint = 'https://api.groq.com/openai/v1/chat/completions';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'llama3-8b-8192',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.7
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const serverMessage = errorData.error?.message || response.statusText;
        throw new Error(`HTTP hiba: ${response.status} - ${serverMessage}`);
      }

      const data = await response.json();
      return {
        success: true,
        result: data.choices?.[0]?.message?.content || ''
      };

    } catch (error) {
      console.error('Groq AI hiba történt (kulcs rejtve a naplóból).');
      return {
        success: false,
        error: error.message
      };
    } finally {
      apiChannelBusy = false;
    }
  }

  return {
    process: testAndProcessGroq,
    isBusy: () => apiChannelBusy,
    resetChannel: () => { apiChannelBusy = false; }
  };
})();