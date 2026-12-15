'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const { SettingsService } = require('../electron/services/settingsService');
const { ShortcutService } = require('../electron/services/shortcutService');
const { WhisperService } = require('../electron/services/whisperService');
const { GeminiService } = require('../electron/services/geminiService');
const { TranscriptionService } = require('../electron/services/transcriptionService');
const { RecordingCoordinator } = require('../electron/ipc/registerHandlers');
const { TRANSCRIPTION_MODES } = require('../electron/shared/constants');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'voiceflow-test-'));
}

function makeFakeSafeStorage() {
  return {
    isEncryptionAvailable: () => true,
    encryptString: (str) => Buffer.from(`enc:${str}`, 'utf8'),
    decryptString: (buf) => {
      const s = buf.toString('utf8');
      return s.startsWith('enc:') ? s.slice(4) : s;
    }
  };
}

test('SettingsService persists settings, encrypts API key, and clears history when disabled', () => {
  const dir = makeTempDir();
  try {
    const svc = new SettingsService({
      userDataPath: dir,
      safeStorage: makeFakeSafeStorage(),
      app: { isPackaged: false, setLoginItemSettings: () => { } }
    });
    svc.init();

    const defaults = svc.getSettings();
    assert.equal(defaults.transcriptionMode, TRANSCRIPTION_MODES.LOCAL);
    assert.equal(defaults.shortcut, 'CommandOrControl+Shift+Space');
    assert.ok(['tiny', 'base', 'small'].includes(defaults.whisperModel));

    svc.setApiKey('sk-test-secret-key-123');
    svc.setGeminiApiKey('AIza-test-gemini-key');
    assert.equal(svc.hasApiKey(), true);
    assert.equal(svc.getApiKey(), 'sk-test-secret-key-123');
    assert.equal(svc.hasGeminiApiKey(), true);
    assert.equal(svc.getGeminiApiKey(), 'AIza-test-gemini-key');

    const rawSecrets = fs.readFileSync(path.join(dir, 'secrets.json'), 'utf8');
    assert.equal(rawSecrets.includes('sk-test-secret-key-123'), false);
    assert.equal(rawSecrets.includes('AIza-test-gemini-key'), false);

    svc.addHistoryEntry({ text: 'Hello world', engine: 'local', model: 'base', inserted: true });
    assert.equal(svc.getHistory().length, 1);

    svc.updateSettings({ saveHistory: false });
    assert.equal(svc.getHistory().length, 0);
    assert.equal(fs.existsSync(path.join(dir, 'history.json')), false);

    svc.clearApiKey();
    assert.equal(svc.hasApiKey(), false);
    assert.equal(svc.hasGeminiApiKey(), true);
    svc.clearGeminiApiKey();
    assert.equal(svc.hasGeminiApiKey(), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('ShortcutService handles conflicts and restores previous working shortcut', () => {
  const registered = new Set();
  const fakeGlobalShortcut = {
    isRegistered: (acc) => registered.has(acc),
    register: (acc) => {
      if (acc === 'Alt+Conflict') return false;
      registered.add(acc);
      return true;
    },
    unregister: (acc) => {
      registered.delete(acc);
    },
    unregisterAll: () => {
      registered.clear();
    }
  };

  const shortcutSvc = new ShortcutService({ globalShortcut: fakeGlobalShortcut });
  const initial = shortcutSvc.register('CommandOrControl+Shift+Space', () => { });
  assert.equal(initial.registered, true);

  const conflict = shortcutSvc.register('Alt+Conflict', () => { });
  assert.equal(conflict.registered, true); // Restored previous shortcut
  assert.equal(conflict.accelerator, 'CommandOrControl+Shift+Space');
  assert.match(conflict.error, /conflict|Could not register/i);
  assert.equal(registered.has('CommandOrControl+Shift+Space'), true);

  shortcutSvc.unregisterAll();
  assert.equal(registered.size, 0);
});

test('WhisperService cleans timestamps and reports missing binary without external calls', async () => {
  const dir = makeTempDir();
  try {
    const settingsService = new SettingsService({
      userDataPath: dir,
      safeStorage: makeFakeSafeStorage(),
      app: { isPackaged: false, setLoginItemSettings: () => { } }
    });
    settingsService.init();

    const whisper = new WhisperService({ userDataPath: dir, settingsService });
    const status = whisper.getStatus();
    assert.equal(status.binaryInstalled, false);
    assert.equal(status.models.length, 3);

    const cleaned = whisper.cleanTranscriptOutput(
      '[00:00:00.000 --> 00:00:02.500]  Hello VoiceFlow AI. \n[BLANK_AUDIO]\n[00:00:02.500 --> 00:00:04.000]  Testing 123.'
    );
    assert.equal(cleaned, 'Hello VoiceFlow AI. Testing 123.');

    await assert.rejects(
      () => whisper.transcribe(Buffer.alloc(64)),
      /whisper\.cpp engine is not installed/i
    );

    const picked = whisper.pickWindowsX64Asset([
      { name: 'whisper-bin-win-cuda-12.4.0-x64.zip', browser_download_url: 'https://example.com/cuda.zip' },
      { name: 'whisper-bin-x64.zip', browser_download_url: 'https://example.com/cpu.zip' }
    ]);
    assert.equal(picked.browser_download_url, 'https://example.com/cpu.zip');

    // Ensure whisper-cli.exe is prioritized over deprecated main.exe
    const releaseDir = path.join(dir, 'whisper', 'bin', 'Release');
    fs.mkdirSync(releaseDir, { recursive: true });
    fs.writeFileSync(path.join(releaseDir, 'main.exe'), 'stub');
    fs.writeFileSync(path.join(releaseDir, 'whisper-cli.exe'), 'cli');
    assert.equal(path.basename(whisper.getBinaryPath()), 'whisper-cli.exe');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('TranscriptionService never silently uploads local recordings to cloud', async () => {
  const dir = makeTempDir();
  try {
    const settingsService = new SettingsService({
      userDataPath: dir,
      safeStorage: makeFakeSafeStorage(),
      app: { isPackaged: false, setLoginItemSettings: () => { } }
    });
    settingsService.init();
    settingsService.setApiKey('sk-demo');

    let cloudCalls = 0;
    const fakeWhisper = {
      transcribe: async () => {
        throw new Error('local model missing');
      }
    };
    const fakeCloud = {
      transcribe: async () => {
        cloudCalls += 1;
        return { text: 'cloud text', engine: 'cloud', model: 'whisper-1' };
      }
    };

    const transcription = new TranscriptionService({
      settingsService,
      whisperService: fakeWhisper,
      cloudService: fakeCloud
    });

    // Local mode: strictly never calls cloud
    settingsService.updateSettings({ transcriptionMode: TRANSCRIPTION_MODES.LOCAL });
    await assert.rejects(() => transcription.transcribe(Buffer.alloc(64)), /local model missing/);
    assert.equal(cloudCalls, 0);

    // Auto mode with ask: denied -> never calls cloud
    settingsService.updateSettings({
      transcriptionMode: TRANSCRIPTION_MODES.AUTO,
      cloudFallbackBehavior: 'ask'
    });
    await assert.rejects(
      () =>
        transcription.transcribe(Buffer.alloc(64), {
          requestCloudFallback: async () => false
        }),
      /local model missing/
    );
    assert.equal(cloudCalls, 0);

    // Auto mode with ask: approved -> calls cloud
    const res = await transcription.transcribe(Buffer.alloc(64), {
      requestCloudFallback: async () => true
    });
    assert.equal(res.engine, 'cloud');
    assert.equal(cloudCalls, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Win32Adapter initializes koffi on Windows with exact INPUT struct size and foreground query', () => {
  // Stub electron module for non-Electron Node test run
  const origLoad = Module._load;
  let clipboardValue = 'previous clipboard';
  Module._load = function (request, parent, isMain) {
    if (request === 'electron') {
      return {
        clipboard: {
          availableFormats: () => ['text/plain'],
          readText: () => clipboardValue,
          writeText: (val) => {
            clipboardValue = val;
          },
          readImage: () => ({ isEmpty: () => true }),
          clear: () => {
            clipboardValue = '';
          }
        }
      };
    }
    return origLoad.apply(this, arguments);
  };

  try {
    const { Win32Adapter, TextInsertionService } = require('../electron/services/textInsertionService');
    const win32 = new Win32Adapter();
    assert.equal(win32.available, true, win32.initError);
    if (process.arch === 'x64') {
      assert.equal(win32.inputStructSize, 40);
    }

    const fg = win32.getForegroundWindow();
    assert.equal(typeof fg.hwnd, 'number');

    const inserter = new TextInsertionService({
      win32Adapter: {
        available: true,
        getForegroundWindow: () => ({ hwnd: 101, title: 'Notepad' }),
        isWindowValid: () => true,
        focusWindow: () => true,
        waitForModifiersReleased: async () => { },
        sendCtrlV: () => ({ sent: 4, expected: 4, error: null })
      }
    });

    assert.equal(
      inserter.normalizeTextForWindows('Hello 🌍\nLine 2 — مرحبا'),
      'Hello 🌍\r\nLine 2 — مرحبا'
    );
  } finally {
    Module._load = origLoad;
  }
});

test('TextInsertionService handles restricted apps cleanly and preserves clipboard fallback', async () => {
  const origLoad = Module._load;
  let clipboardValue = 'original';
  Module._load = function (request) {
    if (request === 'electron') {
      return {
        clipboard: {
          availableFormats: () => ['text/plain'],
          readText: () => clipboardValue,
          writeText: (val) => {
            clipboardValue = val;
          },
          readImage: () => ({ isEmpty: () => true }),
          clear: () => {
            clipboardValue = '';
          }
        }
      };
    }
    return origLoad.apply(this, arguments);
  };

  try {
    delete require.cache[require.resolve('../electron/services/textInsertionService')];
    const { TextInsertionService } = require('../electron/services/textInsertionService');

    const restrictedInserter = new TextInsertionService({
      win32Adapter: {
        available: true,
        getForegroundWindow: () => ({ hwnd: 202, title: 'Administrator Terminal' }),
        isWindowValid: () => true,
        focusWindow: () => true,
        waitForModifiersReleased: async () => { },
        sendCtrlV: () => ({
          sent: 0,
          expected: 4,
          error: 'Target window may require elevated privileges.'
        })
      }
    });

    const result = await restrictedInserter.insertText('Test Unicode 🚀', {
      autoInsert: true,
      restoreClipboard: true,
      targetWindow: { hwnd: 202, title: 'Administrator Terminal' }
    });

    assert.equal(result.inserted, false);
    assert.equal(result.copiedOnly, true);
    assert.match(result.error, /elevated privileges/i);
    assert.equal(clipboardValue, 'Test Unicode 🚀');

    // Should ignore VoiceFlow AI own handles and prefer live external cursor window
    let focusedHwnd = null;
    const cursorInserter = new TextInsertionService({
      win32Adapter: {
        available: true,
        getForegroundWindow: () => ({ hwnd: 303, title: 'Visual Studio Code', className: 'Chrome_WidgetWin_1' }),
        isWindowValid: () => true,
        focusWindow: (h) => {
          focusedHwnd = h;
          return true;
        },
        waitForModifiersReleased: async () => { },
        sendCtrlV: async () => ({ sent: 4, expected: 4, error: null })
      }
    });
    cursorInserter.captureActiveWindow([303]); // 303 treated as own window -> ignored
    assert.equal(cursorInserter.getCapturedTarget(), null);

    const livePaste = await cursorInserter.insertText('Paste at cursor', {
      autoInsert: true,
      restoreClipboard: false,
      ownWindowHandles: [999]
    });
    assert.equal(livePaste.inserted, true);
    assert.equal(livePaste.targetApp, 'Visual Studio Code');
    assert.equal(focusedHwnd, null); // Already focused, no focus steal
    assert.equal(clipboardValue, 'Paste at cursor');
  } finally {
    Module._load = origLoad;
  }
});

test('AudioUtils encodes valid 16kHz mono 16-bit PCM WAV header and samples', async () => {
  const audioUtils = await import('../src/shared/audioUtils.js');
  const samples = new Float32Array([0, 0.5, -0.5, 1.0, -1.0]);
  const wav = audioUtils.encodeWav16BitMono(samples, 16000);
  const view = new DataView(wav.buffer);

  assert.equal(wav.length, 44 + samples.length * 2);
  assert.equal(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), 'RIFF');
  assert.equal(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), 'WAVE');
  assert.equal(view.getUint16(22, true), 1); // mono
  assert.equal(view.getUint32(24, true), 16000); // sampleRate
  assert.equal(view.getUint16(34, true), 16); // bitsPerSample
});

test('GeminiService cleans text, supports auto bullet points, and RecordingCoordinator falls back safely', async () => {
  const dir = makeTempDir();
  try {
    const settingsService = new SettingsService({
      userDataPath: dir,
      safeStorage: makeFakeSafeStorage(),
      app: { isPackaged: false, setLoginItemSettings: () => {} }
    });
    settingsService.init();
    settingsService.setGeminiApiKey('AIza-demo-key');
    settingsService.updateSettings({
      geminiEnabled: true,
      geminiAutoBullets: true,
      geminiModel: 'gemini-2.5-flash'
    });

    let capturedRequest = null;
    const gemini = new GeminiService({
      settingsService,
      fetchFn: async (url, init) => {
        capturedRequest = { url, init, body: JSON.parse(init.body) };
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: '```\nToday we need to:\n- Buy milk\n- Send the project email\n```'
                    }
                  ]
                }
              }
            ]
          })
        };
      }
    });

    const refined = await gemini.refineText('um so like today we need to uh buy milk and send the project email');
    assert.equal(refined.refined, true);
    assert.equal(refined.text, 'Today we need to:\n- Buy milk\n- Send the project email');
    assert.equal(capturedRequest.init.headers['x-goog-api-key'], 'AIza-demo-key');
    assert.match(capturedRequest.url, /gemini-2\.5-flash:generateContent/);
    assert.match(capturedRequest.body.contents[0].parts[0].text, /bullet points/i);

    // Verify RecordingCoordinator inserts Gemini-refined text and falls back to raw text if Gemini fails
    const insertedTexts = [];
    const coordinator = new RecordingCoordinator({
      windowService: { broadcast: () => {}, sendToMain: () => {} },
      trayService: { setState: () => {} },
      settingsService,
      transcriptionService: {
        transcribe: async () => ({ text: 'um hello world', engine: 'local', model: 'base' })
      },
      geminiService: {
        refineText: async () => {
          throw new Error('rate limit');
        }
      },
      textInsertionService: {
        insertText: async (text) => {
          insertedTexts.push(text);
          return { inserted: true, copiedOnly: false, targetApp: 'Notepad', text };
        },
        clearCapturedTarget: () => {}
      }
    });

    const outcome = await coordinator.processAudio(Buffer.alloc(64));
    assert.equal(outcome.ok, true);
    assert.deepEqual(insertedTexts, ['um hello world']);
    assert.match(outcome.result.warning, /Gemini cleanup skipped/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('WindowService locks widget size and preserves fixed bounds when moving', () => {
  const origLoad = Module._load;
  const createdOptions = [];
  const boundsCalls = [];
  let pos = [100, 200];

  class MockBrowserWindow {
    constructor(opts) {
      createdOptions.push(opts);
    }
    setAlwaysOnTop() {}
    once() {}
    on() {}
    loadFile() { return Promise.resolve(); }
    loadURL() { return Promise.resolve(); }
    isDestroyed() { return false; }
    getPosition() { return pos; }
    setBounds(bounds) {
      boundsCalls.push(bounds);
      pos = [bounds.x, bounds.y];
    }
  }

  Module._load = function (request) {
    if (request === 'electron') {
      return {
        BrowserWindow: MockBrowserWindow,
        screen: {
          getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } })
        }
      };
    }
    return origLoad.apply(this, arguments);
  };

  try {
    delete require.cache[require.resolve('../electron/services/windowService')];
    const { WindowService } = require('../electron/services/windowService');

    const service = new WindowService({
      app: {},
      settingsService: {
        getSettings: () => ({ widgetAlwaysOnTop: true, showFloatingWidget: true, widgetPosition: null })
      },
      preloadPath: 'preload.js',
      assetsDir: 'assets'
    });

    service.createWidgetWindow();
    assert.equal(createdOptions[0].width, 148);
    assert.equal(createdOptions[0].height, 72);
    assert.equal(createdOptions[0].minWidth, 148);
    assert.equal(createdOptions[0].maxWidth, 148);
    assert.equal(createdOptions[0].minHeight, 72);
    assert.equal(createdOptions[0].maxHeight, 72);

    service.moveWidgetBy(15, -20);
    assert.deepEqual(boundsCalls, [{ x: 115, y: 180, width: 148, height: 72 }]);
  } finally {
    Module._load = origLoad;
  }
});
