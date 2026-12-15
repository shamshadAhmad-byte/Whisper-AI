'use strict';

const { clipboard } = require('electron');

const INPUT_KEYBOARD = 1;
const KEYEVENTF_KEYUP = 0x0002;
const VK_SHIFT = 0x10;
const VK_CONTROL = 0x11;
const VK_MENU = 0x12; // Alt
const VK_LSHIFT = 0xa0;
const VK_RSHIFT = 0xa1;
const VK_LMENU = 0xa4;
const VK_RMENU = 0xa5;
const VK_LWIN = 0x5b;
const VK_RWIN = 0x5c;
const VK_V = 0x56;

const SHELL_WINDOW_CLASSES = new Set([
  'Shell_TrayWnd',
  'Shell_SecondaryTrayWnd',
  'NotifyIconOverflowWindow',
  'TaskListThumbnailWnd',
  'Windows.UI.Core.CoreWindow'
]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class Win32Adapter {
  constructor() {
    this.available = false;
    this.initError = null;
    this.user32 = null;
    this.kernel32 = null;
    this.INPUT = null;
    this.fns = {};
    this.init();
  }

  init() {
    if (process.platform !== 'win32') {
      this.initError = 'Win32 text insertion is only supported on Windows.';
      return;
    }

    try {
      const koffi = require('koffi');
      const user32 = koffi.load('user32.dll');
      const kernel32 = koffi.load('kernel32.dll');

      const KEYBDINPUT = koffi.struct('KEYBDINPUT', {
        wVk: 'uint16',
        wScan: 'uint16',
        dwFlags: 'uint32',
        time: 'uint32',
        dwExtraInfo: 'uintptr'
      });

      const MOUSEINPUT = koffi.struct('MOUSEINPUT', {
        dx: 'int32',
        dy: 'int32',
        mouseData: 'uint32',
        dwFlags: 'uint32',
        time: 'uint32',
        dwExtraInfo: 'uintptr'
      });

      const HARDWAREINPUT = koffi.struct('HARDWAREINPUT', {
        uMsg: 'uint32',
        wParamL: 'uint16',
        wParamH: 'uint16'
      });

      const INPUT_UNION = koffi.union('INPUT_UNION', {
        mi: MOUSEINPUT,
        ki: KEYBDINPUT,
        hi: HARDWAREINPUT
      });

      const INPUT = koffi.struct('INPUT', {
        type: 'uint32',
        u: INPUT_UNION
      });

      this.koffi = koffi;
      this.INPUT = INPUT;
      this.inputStructSize = koffi.sizeof(INPUT);

      this.fns = {
        GetForegroundWindow: user32.func('uintptr __stdcall GetForegroundWindow()'),
        SetForegroundWindow: user32.func('bool __stdcall SetForegroundWindow(uintptr hWnd)'),
        BringWindowToTop: user32.func('bool __stdcall BringWindowToTop(uintptr hWnd)'),
        IsWindow: user32.func('bool __stdcall IsWindow(uintptr hWnd)'),
        IsIconic: user32.func('bool __stdcall IsIconic(uintptr hWnd)'),
        ShowWindow: user32.func('bool __stdcall ShowWindow(uintptr hWnd, int nCmdShow)'),
        GetWindowThreadProcessId: user32.func(
          'uint32 __stdcall GetWindowThreadProcessId(uintptr hWnd, _Out_ uint32 *lpdwProcessId)'
        ),
        AttachThreadInput: user32.func(
          'bool __stdcall AttachThreadInput(uint32 idAttach, uint32 idAttachTo, bool fAttach)'
        ),
        GetWindowTextLengthW: user32.func('int __stdcall GetWindowTextLengthW(uintptr hWnd)'),
        GetWindowTextW: user32.func('int __stdcall GetWindowTextW(uintptr hWnd, _Out_ uint16 *lpString, int nMaxCount)'),
        GetClassNameW: user32.func('int __stdcall GetClassNameW(uintptr hWnd, _Out_ uint16 *lpClassName, int nMaxCount)'),
        GetAsyncKeyState: user32.func('int16 __stdcall GetAsyncKeyState(int vKey)'),
        MapVirtualKeyW: user32.func('uint32 __stdcall MapVirtualKeyW(uint32 uCode, uint32 uMapType)'),
        SendInput: user32.func('uint32 __stdcall SendInput(uint32 cInputs, INPUT *pInputs, int cbSize)'),
        GetCurrentThreadId: kernel32.func('uint32 __stdcall GetCurrentThreadId()'),
        GetLastError: kernel32.func('uint32 __stdcall GetLastError()')
      };

      this.available = true;
    } catch (err) {
      this.available = false;
      this.initError = err.message || 'Failed to initialize Win32 APIs.';
    }
  }

  getForegroundWindow() {
    if (!this.available) return { hwnd: 0, title: '', className: '' };
    const hwnd = Number(this.fns.GetForegroundWindow()) || 0;
    const title = hwnd ? this.getWindowTitle(hwnd) : '';
    const className = hwnd ? this.getWindowClassName(hwnd) : '';
    return { hwnd, title, className };
  }

  getWindowTitle(hwnd) {
    if (!this.available || !hwnd) return '';
    try {
      const len = this.fns.GetWindowTextLengthW(hwnd);
      if (len <= 0) return '';
      const buf = Buffer.alloc((len + 2) * 2);
      const copied = this.fns.GetWindowTextW(hwnd, buf, len + 1);
      if (copied <= 0) return '';
      return buf.toString('utf16le', 0, copied * 2);
    } catch {
      return '';
    }
  }

  getWindowClassName(hwnd) {
    if (!this.available || !hwnd) return '';
    try {
      const buf = Buffer.alloc(512);
      const copied = this.fns.GetClassNameW(hwnd, buf, 256);
      if (copied <= 0) return '';
      return buf.toString('utf16le', 0, copied * 2);
    } catch {
      return '';
    }
  }

  isWindowValid(hwnd) {
    if (!this.available || !hwnd) return false;
    try {
      return Boolean(this.fns.IsWindow(hwnd));
    } catch {
      return false;
    }
  }

  focusWindow(hwnd) {
    if (!this.available || !hwnd || !this.isWindowValid(hwnd)) return false;

    try {
      const currentFg = Number(this.fns.GetForegroundWindow()) || 0;
      if (currentFg === hwnd) return true;

      if (this.fns.IsIconic(hwnd)) {
        this.fns.ShowWindow(hwnd, 9); // SW_RESTORE
      }

      const fgPid = [0];
      const targetPid = [0];
      const fgThread = currentFg ? this.fns.GetWindowThreadProcessId(currentFg, fgPid) : 0;
      const targetThread = this.fns.GetWindowThreadProcessId(hwnd, targetPid);
      const currentThread = this.fns.GetCurrentThreadId();

      if (fgThread && fgThread !== currentThread) {
        this.fns.AttachThreadInput(currentThread, fgThread, true);
      }
      if (targetThread && targetThread !== currentThread) {
        this.fns.AttachThreadInput(currentThread, targetThread, true);
      }

      const focused = this.fns.SetForegroundWindow(hwnd);
      this.fns.BringWindowToTop(hwnd);

      if (fgThread && fgThread !== currentThread) {
        this.fns.AttachThreadInput(currentThread, fgThread, false);
      }
      if (targetThread && targetThread !== currentThread) {
        this.fns.AttachThreadInput(currentThread, targetThread, false);
      }

      return Boolean(focused || Number(this.fns.GetForegroundWindow()) === hwnd);
    } catch {
      return false;
    }
  }

  isKeyPressed(vk) {
    if (!this.available) return false;
    const state = this.fns.GetAsyncKeyState(vk);
    return (state & 0x8000) !== 0;
  }

    makeKeyInput(vk, flags = 0) {
      const scan = this.fns.MapVirtualKeyW ? this.fns.MapVirtualKeyW(vk, 0) : 0;
      return {
        type: INPUT_KEYBOARD,
        u: {
          ki: {
            wVk: vk,
            wScan: scan & 0xffff,
            dwFlags: flags,
            time: 0,
            dwExtraInfo: 0
          }
        }
      };
    }

  async waitForModifiersReleased(maxWaitMs = 450) {
      if (!this.available) return;
      const start = Date.now();
      const keys = [VK_SHIFT, VK_CONTROL, VK_MENU, VK_LWIN, VK_RWIN];
      while (Date.now() - start < maxWaitMs) {
        const anyPressed = keys.some((vk) => this.isKeyPressed(vk));
        if (!anyPressed) return;
        await sleep(20);
      }

      // Release stray Shift/Alt key state so Ctrl+V is never interpreted as Ctrl+Shift+V
      const releaseInputs = [];
      for (const vk of [VK_LSHIFT, VK_RSHIFT, VK_LMENU, VK_RMENU]) {
        if (this.isKeyPressed(vk)) {
          releaseInputs.push(this.makeKeyInput(vk, KEYEVENTF_KEYUP));
        }
      }
      if (releaseInputs.length > 0) {
        this.fns.SendInput(releaseInputs.length, releaseInputs, this.inputStructSize);
        await sleep(15);
      }
    }

  async sendCtrlV() {
        if (!this.available) {
          return { sent: 0, expected: 4, error: this.initError || 'Win32 unavailable' };
        }

    const keyDowns = [
          this.makeKeyInput(VK_CONTROL, 0),
          this.makeKeyInput(VK_V, 0)
        ];
        const keyUps = [
          this.makeKeyInput(VK_V, KEYEVENTF_KEYUP),
          this.makeKeyInput(VK_CONTROL, KEYEVENTF_KEYUP)
        ];

          const sentDown = this.fns.SendInput(keyDowns.length, keyDowns, this.inputStructSize);
          await sleep(25);
          const sentUp = this.fns.SendInput(keyUps.length, keyUps, this.inputStructSize);
          const sent = sentDown + sentUp;

          if (sent !== 4) {
            const errCode = this.fns.GetLastError();
            return {
              sent,
        expected: 4,
              error: `SendInput sent ${sent}/4 events (Win32 error ${errCode}). Target window may require elevated privileges.`
            };
          }

          return { sent, expected: 4, error: null };
        }
      }

      class TextInsertionService {
        constructor({ win32Adapter } = {}) {
          this.win32 = win32Adapter || new Win32Adapter();
          this.capturedTarget = null;
        }

        isExternalTarget(info, ownWindowHandles = []) {
          if (!info || !info.hwnd) return false;
          const ownSet = new Set(ownWindowHandles.map((h) => Number(h)));
          if (ownSet.has(Number(info.hwnd))) return false;
          if (info.className && SHELL_WINDOW_CLASSES.has(info.className)) return false;
          return true;
        }

        captureActiveWindow(ownWindowHandles = []) {
          const info = this.win32.getForegroundWindow();
            if (this.isExternalTarget(info, ownWindowHandles)) {
              this.capturedTarget = info;
            }
            return this.capturedTarget;
          }

          getCapturedTarget() {
            return this.capturedTarget;
          }

          clearCapturedTarget() {
            this.capturedTarget = null;
          }

          snapshotClipboard() {
            try {
              const formats = clipboard.availableFormats();
              if (formats.includes('text/plain')) {
                return { kind: 'text', value: clipboard.readText() };
              }
              const img = clipboard.readImage();
              if (img && !img.isEmpty()) {
                return { kind: 'image', value: img };
              }
              return { kind: 'empty' };
            } catch {
              return { kind: 'empty' };
            }
          }

          restoreClipboardSnapshot(snapshot, expectedCurrentText) {
            if (!snapshot) return;
            try {
              const current = clipboard.readText();
              if (current !== expectedCurrentText) {
                return;
              }
              if (snapshot.kind === 'text') {
                clipboard.writeText(snapshot.value);
              } else if (snapshot.kind === 'image') {
                clipboard.writeImage(snapshot.value);
              } else if (snapshot.kind === 'empty') {
                clipboard.clear();
              }
            } catch {
              // Ignore clipboard restore failures
            }
          }

          normalizeTextForWindows(text) {
            if (typeof text !== 'string') return '';
            return text.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
          }

  async insertText(rawText, options = {}) {
            const text = typeof rawText === 'string' ? rawText.trim() : '';
            if (!text) {
              return { inserted: false, copiedOnly: false, targetApp: '', error: 'No speech detected.' };
            }

            const {
              autoInsert = true,
              restoreClipboard = true,
      targetWindow = this.capturedTarget,
              ownWindowHandles = []
            } = options;

            const normalizedText = this.normalizeTextForWindows(text);

            // Prefer the current live external foreground window (where the cursor currently is),
            // falling back to the captured target window if VoiceFlow AI itself is currently focused.
            const liveFg = this.win32.getForegroundWindow();
            let activeTarget = null;
            if (this.isExternalTarget(liveFg, ownWindowHandles)) {
              activeTarget = liveFg;
            } else if (
              targetWindow &&
              this.isExternalTarget(targetWindow, ownWindowHandles) &&
              this.win32.isWindowValid(targetWindow.hwnd)
            ) {
              activeTarget = targetWindow;
            }

            const targetTitle = activeTarget && activeTarget.title ? activeTarget.title : '';

            if (!autoInsert) {
              clipboard.writeText(normalizedText);
              return {
                inserted: false,
                copiedOnly: true,
                targetApp: targetTitle,
                text
              };
            }

              if (!this.win32.available) {
                clipboard.writeText(normalizedText);
                return {
                  inserted: false,
                  copiedOnly: true,
                  targetApp: targetTitle,
                  text,
        error: this.win32.initError || 'Native keyboard simulation unavailable; text copied to clipboard.'
                };
              }

                if (!activeTarget) {
                  clipboard.writeText(normalizedText);
                  return {
                    inserted: false,
                    copiedOnly: true,
                    targetApp: '',
                    text,
                    error: 'No external target window detected. Place your cursor in an app before recording, or paste with Ctrl+V.'
                  };
                }

                const prevClipboard = restoreClipboard ? this.snapshotClipboard() : null;

                try {
                  clipboard.writeText(normalizedText);
                } catch (err) {
                  return {
                    inserted: false,
                    copiedOnly: false,
                    targetApp: targetTitle,
                    text,
        error: `Clipboard write failed: ${err.message}`
                  };
                }

                  // Restore focus only if an own/shell window stole foreground from the cursor's app
                  if (liveFg.hwnd !== activeTarget.hwnd) {
                    this.win32.focusWindow(activeTarget.hwnd);
                    await sleep(90);
                  }

                  await this.win32.waitForModifiersReleased(450);
                  await sleep(25);

                  const pasteResult = await this.win32.sendCtrlV();
                  if (pasteResult.error) {
                    return {
                      inserted: false,
                      copiedOnly: true,
                      targetApp: targetTitle,
                      text,
                      error: pasteResult.error
                    };
                  }

                  if (restoreClipboard && prevClipboard) {
                    setTimeout(() => {
                      this.restoreClipboardSnapshot(prevClipboard, normalizedText);
                  }, 600);
                }

                return {
                  inserted: true,
                  copiedOnly: false,
                  targetApp: targetTitle,
                  text
                };
              }
            }

module.exports = { Win32Adapter, TextInsertionService };
