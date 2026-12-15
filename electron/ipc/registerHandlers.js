'use strict';

const { clipboard } = require('electron');
const { CHANNELS } = require('./channels');
const { RECORDING_STATES } = require('../shared/constants');

function getNativeHwndNumber(win) {
  if (!win || win.isDestroyed()) return 0;
  try {
    const buf = win.getNativeWindowHandle();
    if (buf.length >= 8) {
      return Number(buf.readBigUInt64LE(0));
    }
    if (buf.length >= 4) {
      return buf.readUInt32LE(0);
    }
    return 0;
  } catch {
    return 0;
  }
}

class RecordingCoordinator {
  constructor({
    windowService,
    trayService,
    settingsService,
    transcriptionService,
    geminiService,
    textInsertionService
  }) {
    this.windowService = windowService;
    this.trayService = trayService;
    this.settingsService = settingsService;
    this.transcriptionService = transcriptionService;
    this.geminiService = geminiService;
    this.textInsertionService = textInsertionService;

    this.state = RECORDING_STATES.IDLE;
    this.lastResult = null;
    this.lastError = null;
    this.pendingFallbackResolvers = new Map();
    this.statusResetTimer = null;
  }

  getStateSnapshot() {
    return {
      state: this.state,
      lastResult: this.lastResult,
      lastError: this.lastError
    };
  }

  setState(nextState, extra = {}) {
    if (this.statusResetTimer) {
      clearTimeout(this.statusResetTimer);
      this.statusResetTimer = null;
    }

    this.state = nextState;
    if (extra.error !== undefined) {
      this.lastError = extra.error;
    } else if (nextState === RECORDING_STATES.RECORDING || nextState === RECORDING_STATES.IDLE) {
      this.lastError = null;
    }

    if (extra.result !== undefined) {
      this.lastResult = extra.result;
    }

    this.trayService.setState(nextState);
    this.windowService.broadcast(CHANNELS.RECORDING_STATE_CHANGED, {
      state: nextState,
      ...extra
    });
  }

  scheduleIdleReset(delayMs = 3500) {
    if (this.statusResetTimer) {
      clearTimeout(this.statusResetTimer);
    }
    this.statusResetTimer = setTimeout(() => {
      if (this.state === RECORDING_STATES.SUCCESS || this.state === RECORDING_STATES.ERROR) {
        this.setState(RECORDING_STATES.IDLE);
      }
    }, delayMs);
  }

  getOwnWindowHandles() {
    const handles = [];
    if (this.windowService.mainWindow) {
      handles.push(getNativeHwndNumber(this.windowService.mainWindow));
    }
    if (this.windowService.widgetWindow) {
      handles.push(getNativeHwndNumber(this.windowService.widgetWindow));
    }
    return handles.filter(Boolean);
  }

  toggleRecording() {
    if (this.state === RECORDING_STATES.PROCESSING) {
      return { ok: false, state: this.state, message: 'Still transcribing previous audio.' };
    }

    if (this.state === RECORDING_STATES.RECORDING) {
      this.stopRecording();
      return { ok: true, state: this.state };
    }

    this.startRecording();
    return { ok: true, state: this.state };
  }

  startRecording() {
    const target = this.textInsertionService.captureActiveWindow(this.getOwnWindowHandles());
    const mainWin = this.windowService.createMainWindow();
    const settings = this.settingsService.getSettings();

    if (settings.showFloatingWidget) {
      this.windowService.showWidgetInactive();
    }

    this.setState(RECORDING_STATES.RECORDING, {
      targetApp: target ? target.title : ''
    });

    const sendStart = () => {
      this.windowService.sendToMain(CHANNELS.RECORDING_START, {
        deviceId: settings.microphoneDeviceId
      });
    };

    if (mainWin.webContents.isLoading()) {
      mainWin.webContents.once('did-finish-load', sendStart);
    } else {
      sendStart();
    }
  }

  stopRecording() {
    if (this.state !== RECORDING_STATES.RECORDING) return;
    // Refresh target in case the user placed their cursor in a different app while speaking
    this.textInsertionService.captureActiveWindow(this.getOwnWindowHandles());
    this.setState(RECORDING_STATES.PROCESSING, { progress: 0 });
    this.windowService.sendToMain(CHANNELS.RECORDING_STOP, {});
  }

  cancelRecording() {
    if (this.state === RECORDING_STATES.RECORDING) {
      this.windowService.sendToMain(CHANNELS.RECORDING_STOP, { cancel: true });
    }
    this.textInsertionService.clearCapturedTarget();
    this.setState(RECORDING_STATES.IDLE);
  }

  async handleRecordingError(message) {
    const errText = typeof message === 'string' && message.trim() ? message.trim() : 'Microphone error.';
    this.setState(RECORDING_STATES.ERROR, { error: errText });
    this.scheduleIdleReset(5000);
    return { ok: false, error: errText };
  }

  requestCloudFallbackPermission(localErrorMessage) {
    return new Promise((resolve) => {
      const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const timer = setTimeout(() => {
        if (this.pendingFallbackResolvers.has(requestId)) {
          this.pendingFallbackResolvers.delete(requestId);
          resolve(false);
        }
      }, 30000);

      this.pendingFallbackResolvers.set(requestId, (decision) => {
        clearTimeout(timer);
        if (decision === 'always') {
          this.settingsService.updateSettings({
            cloudFallbackBehavior: 'always_with_permission',
            cloudFallbackPermitted: true
          });
          resolve(true);
          return;
        }
        resolve(decision === 'once');
      });

      this.windowService.showMainWindow();
      this.windowService.sendToMain(CHANNELS.TRANSCRIPTION_FALLBACK_PROMPT, {
        requestId,
        localError: localErrorMessage
      });
    });
  }

  resolveFallbackPrompt(requestId, decision) {
    const resolver = this.pendingFallbackResolvers.get(requestId);
    if (!resolver) return { ok: false };
    this.pendingFallbackResolvers.delete(requestId);
    resolver(decision);
    return { ok: true };
  }

  async processAudio(rawBytes) {
    try {
      const wavBuffer = Buffer.isBuffer(rawBytes) ? rawBytes : Buffer.from(rawBytes || []);
      if (wavBuffer.length < 44) {
        throw new Error('No audio captured.');
      }

      if (this.state !== RECORDING_STATES.PROCESSING) {
        this.setState(RECORDING_STATES.PROCESSING, { progress: 0 });
      }

      const transcription = await this.transcriptionService.transcribe(wavBuffer, {
        onProgress: (percent) => {
          this.windowService.broadcast(CHANNELS.RECORDING_STATE_CHANGED, {
            state: RECORDING_STATES.PROCESSING,
            progress: percent
          });
        },
        requestCloudFallback: (localErrMsg) => this.requestCloudFallbackPermission(localErrMsg)
      });

      const rawText = transcription.text ? transcription.text.trim() : '';
      if (!rawText) {
        throw new Error('No speech recognized in the recording.');
      }

      const settings = this.settingsService.getSettings();
      let finalText = rawText;
      let refinedByGemini = false;
      let geminiWarning = null;

      if (settings.geminiEnabled && this.geminiService && this.settingsService.hasGeminiApiKey()) {
        this.windowService.broadcast(CHANNELS.RECORDING_STATE_CHANGED, {
          state: RECORDING_STATES.PROCESSING,
          stage: 'refining'
        });
        try {
          const refined = await this.geminiService.refineText(rawText, {
            model: settings.geminiModel,
            autoBullets: settings.geminiAutoBullets
          });
          if (refined && refined.text) {
            finalText = refined.text;
            refinedByGemini = Boolean(refined.refined);
          }
        } catch (geminiErr) {
          geminiWarning = `Gemini cleanup skipped: ${geminiErr.message}`;
        }
      }

      const insertion = await this.textInsertionService.insertText(finalText, {
        autoInsert: settings.autoInsertText,
        restoreClipboard: settings.restoreClipboard,
        ownWindowHandles: this.getOwnWindowHandles()
      });

      const entry = {
        text: finalText,
        rawText: refinedByGemini ? rawText : undefined,
        engine: transcription.engine,
        model: transcription.model,
        refinedByGemini,
        inserted: insertion.inserted,
        copiedOnly: insertion.copiedOnly,
        targetApp: insertion.targetApp || '',
        warning: insertion.error || geminiWarning || null
      };

      this.settingsService.addHistoryEntry(entry);
      this.windowService.broadcast(CHANNELS.TRANSCRIPTION_COMPLETE, entry);

      if (insertion.error && !insertion.inserted) {
        this.setState(RECORDING_STATES.ERROR, {
          error: insertion.error,
          result: entry
        });
        this.scheduleIdleReset(6000);
      } else {
        this.setState(RECORDING_STATES.SUCCESS, { result: entry });
        this.scheduleIdleReset(3500);
      }

      return { ok: true, result: entry };
    } catch (err) {
      const message = err.message || 'Transcription failed.';
      this.setState(RECORDING_STATES.ERROR, { error: message });
      this.scheduleIdleReset(5000);
      return { ok: false, error: message };
    } finally {
      this.textInsertionService.clearCapturedTarget();
    }
  }
}

function registerIpcHandlers({
  ipcMain,
  app,
  settingsService,
  windowService,
  trayService,
  shortcutService,
  whisperService,
  coordinator
}) {
  ipcMain.handle(CHANNELS.APP_GET_STATE, () => ({
    recording: coordinator.getStateSnapshot(),
    settings: settingsService.getSettings(),
    shortcut: shortcutService.getStatus(),
    hasApiKey: settingsService.hasApiKey(),
    hasGeminiApiKey: settingsService.hasGeminiApiKey(),
    whisper: whisperService.getStatus(),
    history: settingsService.getHistory()
  }));

  ipcMain.handle(CHANNELS.APP_SHOW_MAIN, () => {
    windowService.showMainWindow();
    trayService.refreshMenu();
    return { ok: true };
  });

  ipcMain.handle(CHANNELS.APP_HIDE_MAIN, () => {
    windowService.hideMainWindow();
    trayService.refreshMenu();
    return { ok: true };
  });

  ipcMain.handle(CHANNELS.APP_TOGGLE_WIDGET, (_event, visible) => {
    const current = settingsService.getSettings();
    const nextVisible = typeof visible === 'boolean' ? visible : !current.showFloatingWidget;
    const updated = settingsService.updateSettings({ showFloatingWidget: nextVisible });
    windowService.applyWidgetSettings(updated);
    trayService.refreshMenu();
    return updated;
  });

  ipcMain.handle(CHANNELS.APP_QUIT, () => {
    windowService.setQuitting(true);
    app.quit();
    return { ok: true };
  });

  ipcMain.handle(CHANNELS.APP_COPY_TEXT, (_event, text) => {
    if (typeof text !== 'string' || !text.trim()) {
      return { ok: false };
    }
    clipboard.writeText(text);
    return { ok: true };
  });

  ipcMain.handle(CHANNELS.SETTINGS_GET, () => settingsService.getSettings());

  ipcMain.handle(CHANNELS.SETTINGS_UPDATE, (_event, partial) => {
    const updated = settingsService.updateSettings(partial);
    windowService.applyWidgetSettings(updated);
    trayService.refreshMenu();
    return updated;
  });

  ipcMain.handle(CHANNELS.SETTINGS_SET_API_KEY, (_event, apiKey) => {
    return settingsService.setApiKey(apiKey);
  });

  ipcMain.handle(CHANNELS.SETTINGS_HAS_API_KEY, () => ({
    hasApiKey: settingsService.hasApiKey()
  }));

  ipcMain.handle(CHANNELS.SETTINGS_CLEAR_API_KEY, () => {
    return settingsService.clearApiKey();
  });

  ipcMain.handle(CHANNELS.SETTINGS_SET_GEMINI_KEY, (_event, apiKey) => {
    return settingsService.setGeminiApiKey(apiKey);
  });

  ipcMain.handle(CHANNELS.SETTINGS_HAS_GEMINI_KEY, () => ({
    hasGeminiApiKey: settingsService.hasGeminiApiKey()
  }));

  ipcMain.handle(CHANNELS.SETTINGS_CLEAR_GEMINI_KEY, () => {
    return settingsService.clearGeminiApiKey();
  });

  ipcMain.handle(CHANNELS.SETTINGS_GET_HISTORY, () => settingsService.getHistory());

  ipcMain.handle(CHANNELS.SETTINGS_CLEAR_HISTORY, () => {
    settingsService.clearHistory();
    return [];
  });

  ipcMain.handle(CHANNELS.SHORTCUT_GET_STATUS, () => shortcutService.getStatus());

  ipcMain.handle(CHANNELS.SHORTCUT_UPDATE, (_event, accelerator) => {
    const status = shortcutService.register(accelerator, () => coordinator.toggleRecording());
    if (status.registered) {
      settingsService.updateSettings({ shortcut: status.accelerator });
      trayService.refreshMenu();
    }
    return status;
  });

  ipcMain.handle(CHANNELS.RECORDING_TOGGLE, () => coordinator.toggleRecording());

  ipcMain.handle(CHANNELS.RECORDING_CANCEL, () => {
    coordinator.cancelRecording();
    return { ok: true };
  });

  ipcMain.handle(CHANNELS.RECORDING_ERROR, (_event, message) => {
    return coordinator.handleRecordingError(message);
  });

  ipcMain.handle(CHANNELS.RECORDING_PROCESS_AUDIO, (_event, wavBytes) => {
    return coordinator.processAudio(wavBytes);
  });

  ipcMain.handle(CHANNELS.TRANSCRIPTION_FALLBACK_RESOLVE, (_event, payload) => {
    return coordinator.resolveFallbackPrompt(payload && payload.requestId, payload && payload.decision);
  });

  ipcMain.on(CHANNELS.RECORDING_LEVEL, (_event, levels) => {
    windowService.broadcast(CHANNELS.RECORDING_LEVEL, levels);
  });

  ipcMain.on(CHANNELS.WIDGET_MOVE, (_event, payload) => {
    if (payload && Number.isFinite(payload.dx) && Number.isFinite(payload.dy)) {
      windowService.moveWidgetBy(payload.dx, payload.dy);
    }
  });

  ipcMain.on(CHANNELS.WIDGET_MOVE_END, () => {
    windowService.saveWidgetPosition();
  });

  ipcMain.handle(CHANNELS.WHISPER_GET_STATUS, () => whisperService.getStatus());

  ipcMain.handle(CHANNELS.WHISPER_DOWNLOAD_BINARY, async () => {
    try {
      const res = await whisperService.downloadBinary((progress) => {
        windowService.broadcast(CHANNELS.WHISPER_PROGRESS, progress);
      });
      return { ok: true, ...res, status: whisperService.getStatus() };
    } catch (err) {
      windowService.broadcast(CHANNELS.WHISPER_PROGRESS, {
        target: 'binary',
        stage: 'error',
        error: err.message
      });
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle(CHANNELS.WHISPER_DOWNLOAD_MODEL, async (_event, modelId) => {
    try {
      const res = await whisperService.downloadModel(modelId, (progress) => {
        windowService.broadcast(CHANNELS.WHISPER_PROGRESS, progress);
      });
      return { ok: true, ...res, status: whisperService.getStatus() };
    } catch (err) {
      windowService.broadcast(CHANNELS.WHISPER_PROGRESS, {
        target: 'model',
        modelId,
        stage: 'error',
        error: err.message
      });
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle(CHANNELS.WHISPER_DELETE_MODEL, (_event, modelId) => {
    return whisperService.deleteModel(modelId);
  });
}

module.exports = { RecordingCoordinator, registerIpcHandlers };
