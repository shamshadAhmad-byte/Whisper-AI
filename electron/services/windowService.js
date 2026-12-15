'use strict';

const path = require('path');
const { BrowserWindow, screen } = require('electron');

const WIDGET_WIDTH = 148;
const WIDGET_HEIGHT = 72;

class WindowService {
  constructor({ app, settingsService, preloadPath, assetsDir }) {
    this.app = app;
    this.settingsService = settingsService;
    this.preloadPath = preloadPath;
    this.assetsDir = assetsDir;
    this.mainWindow = null;
    this.widgetWindow = null;
    this.isQuitting = false;
  }

  setQuitting(flag) {
    this.isQuitting = Boolean(flag);
  }

  getRendererTarget(pageName) {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    if (devUrl) {
      return { type: 'url', value: `${devUrl}/${pageName}` };
    }
    return {
      type: 'file',
      value: path.resolve(__dirname, '..', '..', 'dist', pageName)
    };
  }

  loadTarget(win, pageName) {
    const target = this.getRendererTarget(pageName);
    if (target.type === 'url') {
      return win.loadURL(target.value);
    }
    return win.loadFile(target.value);
  }

  createMainWindow() {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      return this.mainWindow;
    }

    this.mainWindow = new BrowserWindow({
      width: 1040,
      height: 720,
      minWidth: 860,
      minHeight: 600,
      title: 'VoiceFlow AI',
      icon: path.join(this.assetsDir, 'icon.png'),
      backgroundColor: '#0b0f19',
      show: false,
      autoHideMenuBar: true,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
        webSecurity: true
      }
    });

    this.mainWindow.once('ready-to-show', () => {
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.show();
      }
    });

    this.mainWindow.on('close', (event) => {
      const settings = this.settingsService.getSettings();
      if (!this.isQuitting && settings.minimizeToTrayOnClose) {
        event.preventDefault();
        this.mainWindow.hide();
      }
    });

    this.mainWindow.on('closed', () => {
      this.mainWindow = null;
    });

    this.loadTarget(this.mainWindow, 'index.html').catch((err) => {
      console.error('Failed to load main window:', err);
    });

    return this.mainWindow;
  }

  createWidgetWindow() {
    if (this.widgetWindow && !this.widgetWindow.isDestroyed()) {
      return this.widgetWindow;
    }

    const settings = this.settingsService.getSettings();
    const display = screen.getPrimaryDisplay();
    const workArea = display.workArea;
    const width = WIDGET_WIDTH;
    const height = WIDGET_HEIGHT;

    let x = Math.round(workArea.x + (workArea.width - width) / 2);
    let y = Math.round(workArea.y + workArea.height - height - 20);

    if (settings.widgetPosition) {
      x = settings.widgetPosition.x;
      y = settings.widgetPosition.y;
    }

    this.widgetWindow = new BrowserWindow({
      width,
      height,
      minWidth: width,
      maxWidth: width,
      minHeight: height,
      maxHeight: height,
      x,
      y,
      frame: false,
      transparent: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      skipTaskbar: true,
      focusable: false,
      hasShadow: false,
      alwaysOnTop: settings.widgetAlwaysOnTop,
      show: false,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
        webSecurity: true
      }
    });

    if (settings.widgetAlwaysOnTop) {
      this.widgetWindow.setAlwaysOnTop(true, 'screen-saver');
    }

    this.widgetWindow.once('ready-to-show', () => {
      if (this.widgetWindow && !this.widgetWindow.isDestroyed() && this.settingsService.getSettings().showFloatingWidget) {
        this.widgetWindow.showInactive();
      }
    });

    this.widgetWindow.on('closed', () => {
      this.widgetWindow = null;
    });

    this.loadTarget(this.widgetWindow, 'widget.html').catch((err) => {
      console.error('Failed to load widget window:', err);
    });

    return this.widgetWindow;
  }

  showMainWindow() {
    const win = this.createMainWindow();
    if (win.isMinimized()) {
      win.restore();
    }
    win.show();
    win.focus();
  }

  hideMainWindow() {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.hide();
    }
  }

  toggleMainWindow() {
    if (this.mainWindow && !this.mainWindow.isDestroyed() && this.mainWindow.isVisible()) {
      this.hideMainWindow();
    } else {
      this.showMainWindow();
    }
  }

  showWidgetInactive() {
    const win = this.createWidgetWindow();
    if (!win.isVisible()) {
      win.showInactive();
    }
  }

  hideWidget() {
    if (this.widgetWindow && !this.widgetWindow.isDestroyed()) {
      this.widgetWindow.hide();
    }
  }

  applyWidgetSettings(settings) {
    if (!this.widgetWindow || this.widgetWindow.isDestroyed()) {
      if (settings.showFloatingWidget) {
        this.createWidgetWindow();
      }
      return;
    }

    this.widgetWindow.setAlwaysOnTop(
      Boolean(settings.widgetAlwaysOnTop),
      settings.widgetAlwaysOnTop ? 'screen-saver' : 'normal'
    );

    if (settings.showFloatingWidget) {
      this.widgetWindow.showInactive();
    } else {
      this.widgetWindow.hide();
    }
  }

  moveWidgetBy(dx, dy) {
    if (!this.widgetWindow || this.widgetWindow.isDestroyed()) return;
    const [curX, curY] = this.widgetWindow.getPosition();
    const nextX = Math.round(curX + dx);
    const nextY = Math.round(curY + dy);
    this.widgetWindow.setBounds({
      x: nextX,
      y: nextY,
      width: WIDGET_WIDTH,
      height: WIDGET_HEIGHT
    });
  }

  saveWidgetPosition() {
    if (!this.widgetWindow || this.widgetWindow.isDestroyed()) return;
    const [x, y] = this.widgetWindow.getPosition();
    this.settingsService.updateSettings({ widgetPosition: { x, y } });
  }

  broadcast(channel, payload) {
    for (const win of [this.mainWindow, this.widgetWindow]) {
      if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
        win.webContents.send(channel, payload);
      }
    }
  }

  sendToMain(channel, payload) {
    if (this.mainWindow && !this.mainWindow.isDestroyed() && !this.mainWindow.webContents.isDestroyed()) {
      this.mainWindow.webContents.send(channel, payload);
    }
  }

  sendToWidget(channel, payload) {
    if (this.widgetWindow && !this.widgetWindow.isDestroyed() && !this.widgetWindow.webContents.isDestroyed()) {
      this.widgetWindow.webContents.send(channel, payload);
    }
  }

  destroyAll() {
    this.isQuitting = true;
    if (this.widgetWindow && !this.widgetWindow.isDestroyed()) {
      this.widgetWindow.destroy();
      this.widgetWindow = null;
    }
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.destroy();
      this.mainWindow = null;
    }
  }
}

module.exports = { WindowService };
