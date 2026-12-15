'use strict';

class CloudService {
  constructor({ settingsService }) {
    this.settingsService = settingsService;
    this.endpoint = 'https://api.openai.com/v1/audio/transcriptions';
  }

  async transcribe(wavBuffer, { language = 'en' } = {}) {
    if (!Buffer.isBuffer(wavBuffer) || wavBuffer.length < 44) {
      throw new Error('Recorded audio buffer is empty or invalid.');
    }

    const apiKey = this.settingsService.getApiKey();
    if (!apiKey) {
      throw new Error('OpenAI API key is not configured. Add it in Settings > Cloud Transcription.');
    }

    const settings = this.settingsService.getSettings();
    const model = settings.openAiModel || 'whisper-1';

    const formData = new FormData();
    const audioBlob = new Blob([wavBuffer], { type: 'audio/wav' });
    formData.append('file', audioBlob, 'recording.wav');
    formData.append('model', model);
    formData.append('response_format', 'json');
    if (language && language !== 'auto') {
      formData.append('language', language);
    }

    let response;
    try {
      response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`
        },
        body: formData
      });
    } catch (err) {
      throw new Error(`Network error reaching OpenAI API: ${err.message}`);
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok) {
      const apiMsg = data && data.error && data.error.message ? data.error.message : response.statusText;
      if (response.status === 401) {
        throw new Error('OpenAI API authentication failed. Please check your API key.');
      }
      if (response.status === 429) {
        throw new Error(`OpenAI API rate limit or quota exceeded: ${apiMsg}`);
      }
      throw new Error(`Cloud transcription failed (${response.status}): ${apiMsg}`);
    }

    const text = data && typeof data.text === 'string' ? data.text.trim() : '';
    return {
      text,
      engine: 'cloud',
      model
    };
  }
}

module.exports = { CloudService };
