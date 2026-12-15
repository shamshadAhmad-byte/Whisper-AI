'use strict';

const path = require('path');
const { Tray, Menu, nativeImage } = require('electron');
const { RECORDING_STATES } = require('../shared/constants');

class TrayService {
  constructor({ assetsDir, windowService, settingsService, onToggleRecording, onQuit }) {
    this.assetsDir = assetsDir;
    this.windowService = windowService;
    this.settingsService = settingsService;
    this.onToggleRecording = onToggleRecording;
    this.onQuit = onQuit;
    this.tray = null;
    this.currentState = RECORDING_STATES.IDLE;
    this.icons = {};
  }

  init() {
    this.icons = {
      [RECORDING_STATES.IDLE]: this.loadIcon('tray-idle.png'),
      [RECORDING_STATES.RECORDING]: this.loadIcon('tray-recording.png'),
      [RECORDING_STATES.PROCESSING]: this.loadIcon('tray-processing.png')
    };

    this.tray = new Tray(this.icons[RECORDING_STATES.IDLE]);
    this.tray.setToolTip('VoiceFlow AI — Ready');

    this.tray.on('click', () => {
      this.windowService.toggleMainWindow();
    });

    this.tray.on('double-click', () => {
      this.windowService.showMainWindow();
    });

    this.refreshMenu();
  }

  loadIcon(fileName) {
    const fullPath = path.join(this.assetsDir, fileName);
    const img = nativeImage.createFromPath(fullPath);
    return img.resize({ width: 16, height: 16 });
  }

  setState(state) {
    this.currentState = state;
    if (!this.tray) return;

    const icon = this.icons[state] || this.icons[RECORDING_STATES.IDLE];
    this.tray.setImage(icon);

    const tooltipMap = {
      [RECORDING_STATES.IDLE]: 'VoiceFlow AI — Ready',
      [RECORDING_STATES.RECORDING]: 'VoiceFlow AI — Recording...',
      [RECORDING_STATES.PROCESSING]: 'VoiceFlow AI — Transcribing...',
      [RECORDING_STATES.SUCCESS]: 'VoiceFlow AI — Text Inserted',
      [RECORDING_STATES.ERROR]: 'VoiceFlow AI — Error'
    };
    this.tray.setToolTip(tooltipMap[state] || 'VoiceFlow AI');
    this.refreshMenu();
  }

  refreshMenu() {
    if (!this.tray) return;
    const settings = this.settingsService.getSettings();
    const isMainVisible = Boolean(
      this.windowService.mainWindow &&
        !this.windowService.mainWindow.isDestroyed() &&
        this.windowService.mainWindow.isVisible()
    );
    const isRecording = this.currentState === RECORDING_STATES.RECORDING;

    const menu = Menu.buildFromTemplate([
      {
        label: `VoiceFlow AI (${settings.transcriptionMode.toUpperCase()})`,
        enabled: false
      },
      {
        label: `Shortcut: ${settings.shortcut.replace('CommandOrControl', 'Ctrl')}`,
        enabled: false
      },
      { type: 'separator' },
      {
        label: isRecording ? 'Stop Recording' : 'Start Recording',
        click: () => this.onToggleRecording()
      },
      {
        label: isMainVisible ? 'Hide Dashboard' : 'Show Dashboard',
        click: () => {
          if (isMainVisible) {
            this.windowService.hideMainWindow();
          } else {
            this.windowService.showMainWindow();
          }
          this.refreshMenu();
        }
      },
      {
        label: settings.showFloatingWidget ? 'Hide Floating Widget' : 'Show Floating Widget',
        click: () => {
          const updated = this.settingsService.updateSettings({
            showFloatingWidget: !settings.showFloatingWidget
          });
          this.windowService.applyWidgetSettings(updated);
          this.refreshMenu();
        }
      },
      { type: 'separator' },
      {
        label: 'Start with Windows',
        type: 'checkbox',
        checked: settings.startWithWindows,
        click: (menuItem) => {
          this.settingsService.updateSettings({
            startWithWindows: menuItem.checked
          });
        }
      },
      { type: 'separator' },
      {
        label: 'Exit VoiceFlow AI',
        click: () => this.onQuit()
      }
    ]);

    this.tray.setContextMenu(menu);
  }

  destroy() {
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
  }
}

module.exports = { TrayService };
