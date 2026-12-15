'use strict';

const path = require('path');
const { app, ipcMain, globalShortcut, safeStorage, session } = require('electron');

const { CHANNELS } = require('./ipc/channels');
const { RecordingCoordinator, registerIpcHandlers } = require('./ipc/registerHandlers');
const { SettingsService } = require('./services/settingsService');
const { WindowService } = require('./services/windowService');
const { TrayService } = require('./services/trayService');
const { ShortcutService } = require('./services/shortcutService');
const { WhisperService } = require('./services/whisperService');
const { CloudService } = require('./services/cloudService');
const { GeminiService } = require('./services/geminiService');
const { TranscriptionService } = require('./services/transcriptionService');
const { TextInsertionService } = require('./services/textInsertionService');

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let windowService = null;
let trayService = null;
let shortcutService = null;

function setupMediaPermissions() {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === 'media' || permission === 'audioCapture') {
      callback(true);
      return;
    }
    callback(false);
  });

  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return permission === 'media' || permission === 'audioCapture';
  });
}

app.on('second-instance', () => {
  if (windowService) {
    windowService.showMainWindow();
  }
});

app.whenReady().then(() => {
  app.setAppUserModelId('com.voiceflow.ai');
  setupMediaPermissions();

  const userDataPath = app.getPath('userData');
  const assetsDir = path.resolve(__dirname, '..', 'assets');
  const preloadPath = path.resolve(__dirname, 'preload.js');

  const settingsService = new SettingsService({ userDataPath, safeStorage, app });
  settingsService.init();

  windowService = new WindowService({
    app,
    settingsService,
    preloadPath,
    assetsDir
  });

  const whisperService = new WhisperService({ userDataPath, settingsService });
  const cloudService = new CloudService({ settingsService });
  const geminiService = new GeminiService({ settingsService });
  const transcriptionService = new TranscriptionService({
    settingsService,
    whisperService,
    cloudService
  });
  const textInsertionService = new TextInsertionService();
  shortcutService = new ShortcutService({ globalShortcut });

  let coordinator = null;

  trayService = new TrayService({
    assetsDir,
    windowService,
    settingsService,
    onToggleRecording: () => coordinator && coordinator.toggleRecording(),
    onQuit: () => {
      windowService.setQuitting(true);
      app.quit();
    }
  });

  coordinator = new RecordingCoordinator({
    windowService,
    trayService,
    settingsService,
    transcriptionService,
    geminiService,
    textInsertionService
  });

  registerIpcHandlers({
    ipcMain,
    app,
    settingsService,
    windowService,
    trayService,
    shortcutService,
    whisperService,
    coordinator
  });

  settingsService.onChange((updated) => {
    windowService.broadcast(CHANNELS.SETTINGS_CHANGED, updated);
  });

  trayService.init();
  windowService.createMainWindow();

  const settings = settingsService.getSettings();
  if (settings.showFloatingWidget) {
    windowService.createWidgetWindow();
  }

  shortcutService.register(settings.shortcut, () => {
    coordinator.toggleRecording();
  });

  if (process.argv.includes('--smoke-test')) {
    const runSmokeCheck = async () => {
      try {
        const waitForLoad = (win) =>
          new Promise((resolve, reject) => {
            if (!win || win.isDestroyed()) {
              reject(new Error('Window missing'));
              return;
            }
            if (!win.webContents.isLoading()) {
              resolve();
              return;
            }
            win.webContents.once('did-finish-load', resolve);
            win.webContents.once('did-fail-load', (_e, code, desc) => {
              reject(new Error(`did-fail-load ${code}: ${desc}`));
            });
          });

        await Promise.all([
          waitForLoad(windowService.mainWindow),
          waitForLoad(windowService.widgetWindow)
        ]);

        const mainState = await windowService.mainWindow.webContents.executeJavaScript(
          'window.voiceflow.getAppState()'
        );
        const widgetState = await windowService.widgetWindow.webContents.executeJavaScript(
          'window.voiceflow.getAppState()'
        );

        console.log('SMOKE_OK', JSON.stringify({
          win32Available: textInsertionService.win32.available,
          shortcutRegistered: shortcutService.getStatus().registered,
          mainHasBridge: Boolean(mainState && mainState.settings),
          widgetHasBridge: Boolean(widgetState && widgetState.settings)
        }));

        windowService.setQuitting(true);
        app.quit();
      } catch (err) {
        console.error('SMOKE_FAIL', err);
        windowService.setQuitting(true);
        app.exit(1);
      }
    };

    setTimeout(runSmokeCheck, 400);
  }

  app.on('activate', () => {
    windowService.showMainWindow();
  });
});

app.on('window-all-closed', (event) => {
  // Keep VoiceFlow AI running in the Windows background tray
  event.preventDefault();
});

app.on('before-quit', () => {
  if (windowService) {
    windowService.setQuitting(true);
  }
});

app.on('will-quit', () => {
  if (shortcutService) {
    shortcutService.unregisterAll();
  }
  if (trayService) {
    trayService.destroy();
  }
  if (windowService) {
    windowService.destroyAll();
  }
});
