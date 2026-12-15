'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const {
  DEFAULT_SETTINGS,
  TRANSCRIPTION_MODES,
  WHISPER_MODELS,
  LANGUAGES,
  GEMINI_MODELS
} = require('../shared/constants');

class SettingsService {
  constructor({ userDataPath, safeStorage, app }) {
    this.userDataPath = userDataPath;
    this.safeStorage = safeStorage;
    this.app = app;
    this.settingsFile = path.join(userDataPath, 'settings.json');
    this.secretsFile = path.join(userDataPath, 'secrets.json');
    this.historyFile = path.join(userDataPath, 'history.json');
    this.settings = { ...DEFAULT_SETTINGS };
    this.history = [];
    this.listeners = new Set();
  }

  init() {
    fs.mkdirSync(this.userDataPath, { recursive: true });
    this.loadSettings();
    this.loadHistory();
  }

  getRecommendedModelId() {
    const totalRamGb = os.totalmem() / (1024 ** 3);
    if (totalRamGb >= 10) return 'small';
    if (totalRamGb >= 5) return 'base';
    return 'tiny';
  }

  loadSettings() {
    if (!fs.existsSync(this.settingsFile)) {
      this.settings = {
        ...DEFAULT_SETTINGS,
        whisperModel: this.getRecommendedModelId()
      };
      this.saveSettings();
      return;
    }

    try {
      const raw = fs.readFileSync(this.settingsFile, 'utf8');
      const parsed = JSON.parse(raw);
      this.settings = this.sanitizeSettings({ ...DEFAULT_SETTINGS, ...parsed });
    } catch {
      this.settings = {
        ...DEFAULT_SETTINGS,
        whisperModel: this.getRecommendedModelId()
      };
    }
  }

  sanitizeSettings(candidate) {
    const validModes = new Set(Object.values(TRANSCRIPTION_MODES));
    const validModels = new Set(WHISPER_MODELS.map((m) => m.id));
    const validLangs = new Set(LANGUAGES.map((l) => l.code));
    const validFallback = new Set(['ask', 'never', 'always_with_permission']);
    const validGeminiModels = new Set(GEMINI_MODELS.map((m) => m.id));

    return {
      transcriptionMode: validModes.has(candidate.transcriptionMode)
        ? candidate.transcriptionMode
        : DEFAULT_SETTINGS.transcriptionMode,
      whisperModel: validModels.has(candidate.whisperModel)
        ? candidate.whisperModel
        : DEFAULT_SETTINGS.whisperModel,
      language: validLangs.has(candidate.language)
        ? candidate.language
        : DEFAULT_SETTINGS.language,
      microphoneDeviceId:
        typeof candidate.microphoneDeviceId === 'string' && candidate.microphoneDeviceId.trim()
          ? candidate.microphoneDeviceId.trim()
          : 'default',
      shortcut:
        typeof candidate.shortcut === 'string' && candidate.shortcut.trim()
          ? candidate.shortcut.trim()
          : DEFAULT_SETTINGS.shortcut,
      autoInsertText: Boolean(candidate.autoInsertText),
      restoreClipboard: Boolean(candidate.restoreClipboard),
      cloudFallbackBehavior: validFallback.has(candidate.cloudFallbackBehavior)
        ? candidate.cloudFallbackBehavior
        : DEFAULT_SETTINGS.cloudFallbackBehavior,
      cloudFallbackPermitted: Boolean(candidate.cloudFallbackPermitted),
      openAiModel:
        typeof candidate.openAiModel === 'string' && candidate.openAiModel.trim()
          ? candidate.openAiModel.trim()
          : 'whisper-1',
      geminiEnabled: Boolean(candidate.geminiEnabled),
      geminiModel: validGeminiModels.has(candidate.geminiModel)
        ? candidate.geminiModel
        : DEFAULT_SETTINGS.geminiModel,
      geminiAutoBullets:
        typeof candidate.geminiAutoBullets === 'boolean'
          ? candidate.geminiAutoBullets
          : DEFAULT_SETTINGS.geminiAutoBullets,
      startWithWindows: Boolean(candidate.startWithWindows),
      showFloatingWidget: Boolean(candidate.showFloatingWidget),
      widgetAlwaysOnTop: Boolean(candidate.widgetAlwaysOnTop),
      widgetPosition:
        candidate.widgetPosition &&
        Number.isFinite(candidate.widgetPosition.x) &&
        Number.isFinite(candidate.widgetPosition.y)
          ? { x: Math.round(candidate.widgetPosition.x), y: Math.round(candidate.widgetPosition.y) }
          : null,
      saveHistory: Boolean(candidate.saveHistory),
      minimizeToTrayOnClose: Boolean(candidate.minimizeToTrayOnClose)
    };
  }

  saveSettings() {
    fs.mkdirSync(this.userDataPath, { recursive: true });
    fs.writeFileSync(this.settingsFile, JSON.stringify(this.settings, null, 2), 'utf8');
  }

  getSettings() {
    return { ...this.settings };
  }

  updateSettings(partial) {
    if (!partial || typeof partial !== 'object') {
      return this.getSettings();
    }

    const prev = this.settings;
    const next = this.sanitizeSettings({ ...prev, ...partial });
    this.settings = next;
    this.saveSettings();

    if (prev.startWithWindows !== next.startWithWindows) {
      this.applyLoginItemSetting(next.startWithWindows);
    }

    if (!next.saveHistory && prev.saveHistory) {
      this.clearHistory();
    }

    this.emitChange();
    return this.getSettings();
  }

  applyLoginItemSetting(openAtLogin) {
    if (!this.app || typeof this.app.setLoginItemSettings !== 'function') return;
    try {
      if (this.app.isPackaged) {
        this.app.setLoginItemSettings({
          openAtLogin: Boolean(openAtLogin),
          path: process.execPath
        });
      } else {
        this.app.setLoginItemSettings({
          openAtLogin: Boolean(openAtLogin)
        });
      }
    } catch (err) {
      console.warn('Unable to update Windows login item setting:', err.message);
    }
  }

  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emitChange() {
    const snapshot = this.getSettings();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch (err) {
        console.error('Settings listener error:', err);
      }
    }
  }

  readSecretsMap() {
    if (!fs.existsSync(this.secretsFile)) return {};
    try {
      const parsed = JSON.parse(fs.readFileSync(this.secretsFile, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  writeSecretsMap(map) {
    const keys = Object.keys(map || {});
    if (keys.length === 0) {
      if (fs.existsSync(this.secretsFile)) {
        fs.unlinkSync(this.secretsFile);
      }
      return;
    }
    fs.mkdirSync(this.userDataPath, { recursive: true });
    fs.writeFileSync(this.secretsFile, JSON.stringify(map, null, 2), 'utf8');
  }

  setSecret(keyName, rawValue) {
    const trimmed = typeof rawValue === 'string' ? rawValue.trim() : '';
    if (!trimmed) {
      return this.clearSecret(keyName);
    }

    let payload;
    if (this.safeStorage && this.safeStorage.isEncryptionAvailable()) {
      const encrypted = this.safeStorage.encryptString(trimmed);
      payload = { encrypted: true, value: encrypted.toString('base64') };
    } else {
      payload = { encrypted: false, value: Buffer.from(trimmed, 'utf8').toString('base64') };
    }

    const secrets = this.readSecretsMap();
    secrets[keyName] = payload;
    this.writeSecretsMap(secrets);
    return true;
  }

  getSecret(keyName, envVarName) {
    const secrets = this.readSecretsMap();
    const entry = secrets[keyName];
    if (!entry || !entry.value) {
      return (envVarName && process.env[envVarName]) || '';
    }
    try {
      const buf = Buffer.from(entry.value, 'base64');
      if (entry.encrypted && this.safeStorage && this.safeStorage.isEncryptionAvailable()) {
        return this.safeStorage.decryptString(buf);
      }
      if (!entry.encrypted) {
        return buf.toString('utf8');
      }
      return '';
    } catch {
      return '';
    }
  }

  clearSecret(keyName) {
    const secrets = this.readSecretsMap();
    delete secrets[keyName];
    this.writeSecretsMap(secrets);
    return false;
  }

  setApiKey(apiKey) {
    const hasApiKey = this.setSecret('openAiApiKey', apiKey);
    return { ok: true, hasApiKey };
  }

  getApiKey() {
    return this.getSecret('openAiApiKey', 'OPENAI_API_KEY');
  }

  hasApiKey() {
    return Boolean(this.getApiKey());
  }

  clearApiKey() {
    this.clearSecret('openAiApiKey');
    return { ok: true, hasApiKey: false };
  }

  setGeminiApiKey(apiKey) {
    const hasGeminiApiKey = this.setSecret('geminiApiKey', apiKey);
    return { ok: true, hasGeminiApiKey };
  }

  getGeminiApiKey() {
    return this.getSecret('geminiApiKey', 'GEMINI_API_KEY');
  }

  hasGeminiApiKey() {
    return Boolean(this.getGeminiApiKey());
  }

  clearGeminiApiKey() {
    this.clearSecret('geminiApiKey');
    return { ok: true, hasGeminiApiKey: false };
  }

  loadHistory() {
    if (!fs.existsSync(this.historyFile)) {
      this.history = [];
      return;
    }
    try {
      const raw = fs.readFileSync(this.historyFile, 'utf8');
      const parsed = JSON.parse(raw);
      this.history = Array.isArray(parsed) ? parsed.slice(0, 25) : [];
    } catch {
      this.history = [];
    }
  }

  saveHistoryList() {
    fs.mkdirSync(this.userDataPath, { recursive: true });
    fs.writeFileSync(this.historyFile, JSON.stringify(this.history, null, 2), 'utf8');
  }

  addHistoryEntry(entry) {
    if (!this.settings.saveHistory) return;
    const item = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      text: entry.text,
      engine: entry.engine,
      model: entry.model,
      refinedByGemini: Boolean(entry.refinedByGemini),
      inserted: Boolean(entry.inserted),
      targetApp: entry.targetApp || '',
      createdAt: new Date().toISOString()
    };
    this.history = [item, ...this.history].slice(0, 25);
    this.saveHistoryList();
  }

  getHistory() {
    if (!this.settings.saveHistory) return [];
    return [...this.history];
  }

  clearHistory() {
    this.history = [];
    if (fs.existsSync(this.historyFile)) {
      fs.unlinkSync(this.historyFile);
    }
  }
}

module.exports = { SettingsService };
