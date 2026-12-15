'use strict';

class ShortcutService {
  constructor({ globalShortcut }) {
    this.globalShortcut = globalShortcut;
    this.currentShortcut = null;
    this.callback = null;
    this.status = {
      accelerator: '',
      registered: false,
      error: null
    };
  }

  register(accelerator, callback) {
    const cleanAccelerator = typeof accelerator === 'string' ? accelerator.trim() : '';
    if (!cleanAccelerator) {
      this.status = {
        accelerator: cleanAccelerator,
        registered: false,
        error: 'Shortcut cannot be empty.'
      };
      return { ...this.status };
    }

    const previousShortcut = this.currentShortcut;
    const previousCallback = this.callback;

    if (previousShortcut) {
      try {
        this.globalShortcut.unregister(previousShortcut);
      } catch {
        // ignore unregister errors for stale bindings
      }
    }

    let ok = false;
    let errMsg = null;

    try {
      if (this.globalShortcut.isRegistered(cleanAccelerator)) {
        errMsg = `Shortcut "${cleanAccelerator}" is already registered by another process.`;
      } else {
        ok = this.globalShortcut.register(cleanAccelerator, callback);
        if (!ok) {
          errMsg = `Could not register "${cleanAccelerator}". It may conflict with a system or application shortcut.`;
        }
      }
    } catch (err) {
      ok = false;
      errMsg = err.message || `Invalid shortcut "${cleanAccelerator}".`;
    }

    if (ok) {
      this.currentShortcut = cleanAccelerator;
      this.callback = callback;
      this.status = {
        accelerator: cleanAccelerator,
        registered: true,
        error: null
      };
      return { ...this.status };
    }

    // Restore previous working shortcut if the update failed
    if (previousShortcut && previousCallback && previousShortcut !== cleanAccelerator) {
      try {
        const restored = this.globalShortcut.register(previousShortcut, previousCallback);
        if (restored) {
          this.currentShortcut = previousShortcut;
          this.callback = previousCallback;
        }
      } catch {
        // ignore
      }
    }

    this.status = {
      accelerator: this.currentShortcut || cleanAccelerator,
      registered: Boolean(this.currentShortcut),
      error: errMsg
    };
    return { ...this.status };
  }

  getStatus() {
    return { ...this.status };
  }

  unregisterAll() {
    try {
      this.globalShortcut.unregisterAll();
    } catch {
      // ignore
    }
    this.currentShortcut = null;
    this.status = {
      accelerator: '',
      registered: false,
      error: null
    };
  }
}

module.exports = { ShortcutService };
