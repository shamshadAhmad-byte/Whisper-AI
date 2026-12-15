'use strict';

/**
 * Shared constants used across main and renderer (via preload or imports).
 * Kept in CommonJS-compatible or dual-friendly structure; Electron main uses CJS,
 * Vite renderer imports ESM or reads from IPC/constants.
 */

const TRANSCRIPTION_MODES = {
  LOCAL: 'local',
  CLOUD: 'cloud',
  AUTO: 'auto'
};

const WHISPER_MODELS = [
  {
    id: 'tiny',
    name: 'Tiny',
    fileName: 'ggml-tiny.bin',
    sizeLabel: '~75 MB',
    sizeBytes: 77691713,
    minRamGb: 2,
    description: 'Fastest local transcription with lowest memory usage.',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin'
  },
  {
    id: 'base',
    name: 'Base',
    fileName: 'ggml-base.bin',
    sizeLabel: '~142 MB',
    sizeBytes: 147951465,
    minRamGb: 4,
    description: 'Balanced speed and accuracy for everyday voice typing.',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin'
  },
  {
    id: 'small',
    name: 'Small',
    fileName: 'ggml-small.bin',
    sizeLabel: '~466 MB',
    sizeBytes: 487601967,
    minRamGb: 8,
    description: 'Higher accuracy for punctuation, accents, and technical terms.',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin'
  }
];

const LANGUAGES = [
  { code: 'auto', name: 'Auto Detect' },
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'nl', name: 'Dutch' },
  { code: 'ru', name: 'Russian' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'ar', name: 'Arabic' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ur', name: 'Urdu' },
  { code: 'tr', name: 'Turkish' }
];

const DEFAULT_SETTINGS = {
  transcriptionMode: TRANSCRIPTION_MODES.LOCAL,
  whisperModel: 'base',
  language: 'en',
  microphoneDeviceId: 'default',
  shortcut: 'CommandOrControl+Shift+Space',
  autoInsertText: true,
  restoreClipboard: true,
  cloudFallbackBehavior: 'ask', // 'ask' | 'never' | 'always_with_permission'
  cloudFallbackPermitted: false,
  openAiModel: 'whisper-1',
  geminiEnabled: false,
  geminiModel: 'gemini-2.5-flash',
  geminiAutoBullets: true,
  startWithWindows: false,
  showFloatingWidget: true,
  widgetAlwaysOnTop: true,
  widgetPosition: null,
  saveHistory: true,
  minimizeToTrayOnClose: true
};

const RECORDING_STATES = {
  IDLE: 'idle',
  RECORDING: 'recording',
  PROCESSING: 'processing',
  SUCCESS: 'success',
  ERROR: 'error'
};

const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash (Recommended)' },
  { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash-Lite (Fastest)' },
  { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro (Best Quality)' }
];

module.exports = {
  TRANSCRIPTION_MODES,
  WHISPER_MODELS,
  LANGUAGES,
  GEMINI_MODELS,
  DEFAULT_SETTINGS,
  RECORDING_STATES
};
