'use strict';

const CHANNELS = {
  // App & Window
  APP_GET_STATE: 'app:get-state',
  APP_SHOW_MAIN: 'app:show-main',
  APP_HIDE_MAIN: 'app:hide-main',
  APP_TOGGLE_WIDGET: 'app:toggle-widget',
  APP_QUIT: 'app:quit',
  APP_COPY_TEXT: 'app:copy-text',

  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_SET_API_KEY: 'settings:set-api-key',
  SETTINGS_HAS_API_KEY: 'settings:has-api-key',
  SETTINGS_CLEAR_API_KEY: 'settings:clear-api-key',
  SETTINGS_SET_GEMINI_KEY: 'settings:set-gemini-key',
  SETTINGS_HAS_GEMINI_KEY: 'settings:has-gemini-key',
  SETTINGS_CLEAR_GEMINI_KEY: 'settings:clear-gemini-key',
  SETTINGS_GET_HISTORY: 'settings:get-history',
  SETTINGS_CLEAR_HISTORY: 'settings:clear-history',

  // Shortcut
  SHORTCUT_UPDATE: 'shortcut:update',
  SHORTCUT_GET_STATUS: 'shortcut:get-status',

  // Recording & Transcription Lifecycle
  RECORDING_TOGGLE: 'recording:toggle',
  RECORDING_START: 'recording:start',
  RECORDING_STOP: 'recording:stop',
  RECORDING_STATE_CHANGED: 'recording:state-changed',
  RECORDING_LEVEL: 'recording:level',
  RECORDING_PROCESS_AUDIO: 'recording:process-audio',
  RECORDING_CANCEL: 'recording:cancel',
  RECORDING_ERROR: 'recording:error',
  TRANSCRIPTION_COMPLETE: 'transcription:complete',
  TRANSCRIPTION_FALLBACK_PROMPT: 'transcription:fallback-prompt',
  TRANSCRIPTION_FALLBACK_RESOLVE: 'transcription:fallback-resolve',

  // Local Whisper Models & Binary
  WHISPER_GET_STATUS: 'whisper:get-status',
  WHISPER_DOWNLOAD_BINARY: 'whisper:download-binary',
  WHISPER_DOWNLOAD_MODEL: 'whisper:download-model',
  WHISPER_DELETE_MODEL: 'whisper:delete-model',
  WHISPER_PROGRESS: 'whisper:progress',

  // Notifications & Events
  SETTINGS_CHANGED: 'settings:changed',
  WIDGET_MOVE: 'widget:move',
  WIDGET_MOVE_END: 'widget:move-end'
};

module.exports = { CHANNELS };
