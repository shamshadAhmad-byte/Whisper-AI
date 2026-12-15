'use strict';

const { TRANSCRIPTION_MODES } = require('../shared/constants');

class TranscriptionService {
  constructor({ settingsService, whisperService, cloudService }) {
    this.settingsService = settingsService;
    this.whisperService = whisperService;
    this.cloudService = cloudService;
  }

  async transcribe(wavBuffer, { onProgress, requestCloudFallback } = {}) {
    const settings = this.settingsService.getSettings();
    const mode = settings.transcriptionMode;

    if (mode === TRANSCRIPTION_MODES.LOCAL) {
      // Local mode strictly never uploads audio externally.
      return this.whisperService.transcribe(wavBuffer, {
        modelId: settings.whisperModel,
        language: settings.language,
        onProgress
      });
    }

    if (mode === TRANSCRIPTION_MODES.CLOUD) {
      return this.cloudService.transcribe(wavBuffer, {
        language: settings.language
      });
    }

    // Auto mode: attempt local first; never upload audio without explicit user permission.
    try {
      return await this.whisperService.transcribe(wavBuffer, {
        modelId: settings.whisperModel,
        language: settings.language,
        onProgress
      });
    } catch (localErr) {
      if (settings.cloudFallbackBehavior === 'never') {
        throw localErr;
      }

      if (!this.settingsService.hasApiKey()) {
        throw new Error(
          `Local transcription failed (${localErr.message}), and no OpenAI API key is configured for cloud fallback.`
        );
      }

      if (
        settings.cloudFallbackBehavior === 'always_with_permission' &&
        settings.cloudFallbackPermitted
      ) {
        return this.cloudService.transcribe(wavBuffer, {
          language: settings.language
        });
      }

      if (typeof requestCloudFallback === 'function') {
        const permitted = await requestCloudFallback(localErr.message);
        if (permitted) {
          return this.cloudService.transcribe(wavBuffer, {
            language: settings.language
          });
        }
      }

      throw new Error(`Local transcription failed: ${localErr.message}`);
    }
  }
}

module.exports = { TranscriptionService };
