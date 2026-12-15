'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Keep channel names inline or synced with electron/ipc/channels.js because sandboxed preload
// cannot require arbitrary local modules unless bundled or relative-safe; let's check:
// Wait: in Electron with sandbox: true, relative require() of local files in preload is restricted!
// Defining channels directly in preload.js ensures 100% compatibility with sandbox: true.
const CHANNELS = {
  APP_GET_STATE: 'app:get-state',
  APP_SHOW_MAIN: 'app:show-main',
  APP_HIDE_MAIN: 'app:hide-main',
  APP_TOGGLE_WIDGET: 'app:toggle-widget',
  APP_QUIT: 'app:quit',
  APP_COPY_TEXT: 'app:copy-text',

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

  SHORTCUT_UPDATE: 'shortcut:update',
  SHORTCUT_GET_STATUS: 'shortcut:get-status',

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

  WHISPER_GET_STATUS: 'whisper:get-status',
  WHISPER_DOWNLOAD_BINARY: 'whisper:download-binary',
  WHISPER_DOWNLOAD_MODEL: 'whisper:download-model',
  WHISPER_DELETE_MODEL: 'whisper:delete-model',
  WHISPER_PROGRESS: 'whisper:progress',

  SETTINGS_CHANGED: 'settings:changed',
  WIDGET_MOVE: 'widget:move',
  WIDGET_MOVE_END: 'widget:move-end'
};

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => { };
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('voiceflow', {
  // App & Window controls
  getAppState: () => ipcRenderer.invoke(CHANNELS.APP_GET_STATE),
  showMainWindow: () => ipcRenderer.invoke(CHANNELS.APP_SHOW_MAIN),
  hideMainWindow: () => ipcRenderer.invoke(CHANNELS.APP_HIDE_MAIN),
  toggleWidget: (visible) => ipcRenderer.invoke(CHANNELS.APP_TOGGLE_WIDGET, visible),
  quitApp: () => ipcRenderer.invoke(CHANNELS.APP_QUIT),
  copyText: (text) => ipcRenderer.invoke(CHANNELS.APP_COPY_TEXT, text),
  moveWidget: (dx, dy) => ipcRenderer.send(CHANNELS.WIDGET_MOVE, { dx, dy }),
  endMoveWidget: () => ipcRenderer.send(CHANNELS.WIDGET_MOVE_END),

  // Settings & Secrets
  getSettings: () => ipcRenderer.invoke(CHANNELS.SETTINGS_GET),
  updateSettings: (partial) => ipcRenderer.invoke(CHANNELS.SETTINGS_UPDATE, partial),
  setApiKey: (key) => ipcRenderer.invoke(CHANNELS.SETTINGS_SET_API_KEY, key),
  hasApiKey: () => ipcRenderer.invoke(CHANNELS.SETTINGS_HAS_API_KEY),
  clearApiKey: () => ipcRenderer.invoke(CHANNELS.SETTINGS_CLEAR_API_KEY),
  setGeminiApiKey: (key) => ipcRenderer.invoke(CHANNELS.SETTINGS_SET_GEMINI_KEY, key),
  hasGeminiApiKey: () => ipcRenderer.invoke(CHANNELS.SETTINGS_HAS_GEMINI_KEY),
  clearGeminiApiKey: () => ipcRenderer.invoke(CHANNELS.SETTINGS_CLEAR_GEMINI_KEY),
  getHistory: () => ipcRenderer.invoke(CHANNELS.SETTINGS_GET_HISTORY),
  clearHistory: () => ipcRenderer.invoke(CHANNELS.SETTINGS_CLEAR_HISTORY),

  // Global Shortcut
  updateShortcut: (accelerator) => ipcRenderer.invoke(CHANNELS.SHORTCUT_UPDATE, accelerator),
  getShortcutStatus: () => ipcRenderer.invoke(CHANNELS.SHORTCUT_GET_STATUS),

  // Recording & Transcription
  toggleRecording: () => ipcRenderer.invoke(CHANNELS.RECORDING_TOGGLE),
  cancelRecording: () => ipcRenderer.invoke(CHANNELS.RECORDING_CANCEL),
  sendAudioLevel: (levels) => ipcRenderer.send(CHANNELS.RECORDING_LEVEL, levels),
  processRecordedAudio: (wavUint8Array) =>
    ipcRenderer.invoke(CHANNELS.RECORDING_PROCESS_AUDIO, wavUint8Array),
  reportRecordingError: (message) => ipcRenderer.invoke(CHANNELS.RECORDING_ERROR, message),
  resolveFallbackPrompt: (requestId, decision) =>
    ipcRenderer.invoke(CHANNELS.TRANSCRIPTION_FALLBACK_RESOLVE, { requestId, decision }),

  // Whisper Local Engine
  getWhisperStatus: () => ipcRenderer.invoke(CHANNELS.WHISPER_GET_STATUS),
  downloadWhisperBinary: () => ipcRenderer.invoke(CHANNELS.WHISPER_DOWNLOAD_BINARY),
  downloadWhisperModel: (modelId) => ipcRenderer.invoke(CHANNELS.WHISPER_DOWNLOAD_MODEL, modelId),
  deleteWhisperModel: (modelId) => ipcRenderer.invoke(CHANNELS.WHISPER_DELETE_MODEL, modelId),

  // Subscriptions
  onRecordingCommandStart: (cb) => subscribe(CHANNELS.RECORDING_START, cb),
  onRecordingCommandStop: (cb) => subscribe(CHANNELS.RECORDING_STOP, cb),
  onRecordingStateChanged: (cb) => subscribe(CHANNELS.RECORDING_STATE_CHANGED, cb),
  onRecordingLevel: (cb) => subscribe(CHANNELS.RECORDING_LEVEL, cb),
  onTranscriptionComplete: (cb) => subscribe(CHANNELS.TRANSCRIPTION_COMPLETE, cb),
  onFallbackPrompt: (cb) => subscribe(CHANNELS.TRANSCRIPTION_FALLBACK_PROMPT, cb),
  onWhisperProgress: (cb) => subscribe(CHANNELS.WHISPER_PROGRESS, cb),
  onSettingsChanged: (cb) => subscribe(CHANNELS.SETTINGS_CHANGED, cb)
});
