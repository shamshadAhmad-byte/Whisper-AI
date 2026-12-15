'use strict';

class GeminiService {
  constructor({ settingsService, fetchFn } = {}) {
    this.settingsService = settingsService;
    this.fetchFn = fetchFn || globalThis.fetch;
  }

  buildPrompt(rawText, { autoBullets = true } = {}) {
    const bulletRule = autoBullets
      ? '- If the text contains multiple distinct items, action points, steps, or a list, format those points cleanly as bullet points using "- " (keeping any short intro line if helpful). Otherwise keep it as clean, well-punctuated sentences or paragraphs.'
      : '- Format the output as clean, natural, well-punctuated sentences or paragraphs (do not convert into bullet points unless the speaker explicitly says bullet points).';

    return [
      'You are a voice-dictation post-processor. Clean and polish the dictated transcript below.',
      'Rules:',
      '- Fix grammar, spelling, capitalization, and punctuation.',
      '- Remove filler words (e.g., "um", "uh", "like", "you know", "basically"), false starts, stumbles, and unnecessary repetition.',
      '- Preserve the original meaning, facts, names, and language of the speaker.',
      bulletRule,
      '- Return ONLY the final cleaned text with no commentary, no quotes, and no markdown code fences.',
      '',
      'Dictated transcript:',
      rawText
    ].join('\n');
  }

  cleanResponseText(text) {
    if (typeof text !== 'string') return '';
    return text
      .replace(/^```[\w-]*\r?\n/, '')
      .replace(/\r?\n```$/, '')
      .trim();
  }

  async refineText(rawText, { model, autoBullets } = {}) {
    const input = typeof rawText === 'string' ? rawText.trim() : '';
    if (!input) return { text: '', refined: false };

    const apiKey = this.settingsService.getGeminiApiKey();
    if (!apiKey) {
      throw new Error('Gemini API key is not configured.');
    }

    const settings = this.settingsService.getSettings();
    const targetModel = model || settings.geminiModel || 'gemini-2.5-flash';
    const useBullets = typeof autoBullets === 'boolean' ? autoBullets : Boolean(settings.geminiAutoBullets);

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      targetModel
    )}:generateContent`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    let response;
    try {
      response = await this.fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: this.buildPrompt(input, { autoBullets: useBullets }) }]
            }
          ],
          generationConfig: {
            temperature: 0.2
          }
        }),
        signal: controller.signal
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('Gemini API request timed out.');
      }
      throw new Error(`Network error reaching Gemini API: ${err.message}`);
    } finally {
      clearTimeout(timeout);
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok) {
      const apiMsg = data && data.error && data.error.message ? data.error.message : response.statusText;
      if (response.status === 400 || response.status === 401 || response.status === 403) {
        throw new Error(`Gemini API authentication/request error: ${apiMsg}`);
      }
      if (response.status === 429) {
        throw new Error(`Gemini API rate limit exceeded: ${apiMsg}`);
      }
      throw new Error(`Gemini API failed (${response.status}): ${apiMsg}`);
    }

    const parts = data?.candidates?.[0]?.content?.parts;
    const rawOutput = Array.isArray(parts)
      ? parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('')
      : '';
    const cleaned = this.cleanResponseText(rawOutput);

    if (!cleaned) {
      throw new Error('Gemini API returned an empty response.');
    }

    return {
      text: cleaned,
      refined: true,
      model: targetModel
    };
  }
}

module.exports = { GeminiService };
