export const TRANSCRIPTION_MODES = {
  LOCAL: 'local',
  CLOUD: 'cloud',
  AUTO: 'auto'
};

export const WHISPER_MODELS = [
  {
    id: 'tiny',
    name: 'Tiny',
    fileName: 'ggml-tiny.bin',
    sizeLabel: '~75 MB',
    minRamGb: 2,
    description: 'Fastest local transcription with lowest memory usage.'
  },
  {
    id: 'base',
    name: 'Base',
    fileName: 'ggml-base.bin',
    sizeLabel: '~142 MB',
    minRamGb: 4,
    description: 'Balanced speed and accuracy for everyday voice typing.'
  },
  {
    id: 'small',
    name: 'Small',
    fileName: 'ggml-small.bin',
    sizeLabel: '~466 MB',
    minRamGb: 8,
    description: 'Higher accuracy for punctuation, accents, and technical terms.'
  }
];

export const LANGUAGES = [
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

export const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash (Recommended)' },
  { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash-Lite (Fastest)' },
  { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro (Best Quality)' }
];

export const RECORDING_STATES = {
  IDLE: 'idle',
  RECORDING: 'recording',
  PROCESSING: 'processing',
  SUCCESS: 'success',
  ERROR: 'error'
};
