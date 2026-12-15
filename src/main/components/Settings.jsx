import React, { useEffect, useState } from 'react';
import {
  Sliders,
  KeyRound,
  Monitor,
  Shield,
  Volume2,
  Check,
  Trash2,
  Sparkles
} from 'lucide-react';
import { GEMINI_MODELS, LANGUAGES, TRANSCRIPTION_MODES } from '../../shared/constants';
import ModelManager from './ModelManager';
import ShortcutInput from './ShortcutInput';

function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    />
  );
}

export default function Settings({
  settings,
  shortcutStatus,
  whisperStatus,
  whisperProgress,
  hasApiKey,
  hasGeminiApiKey,
  onUpdateSettings,
  onSaveShortcut,
  onSetApiKey,
  onClearApiKey,
  onSetGeminiApiKey,
  onClearGeminiApiKey,
  onDownloadBinary,
  onDownloadModel,
  onDeleteModel
}) {
  const [microphones, setMicrophones] = useState([]);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [apiFeedback, setApiFeedback] = useState(null);
  const [geminiKeyDraft, setGeminiKeyDraft] = useState('');
  const [geminiFeedback, setGeminiFeedback] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadMics() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (!active) return;
        const inputs = devices.filter((d) => d.kind === 'audioinput');
        setMicrophones(inputs);
      } catch {
        // ignore enumeration errors
      }
    }

    loadMics();
    navigator.mediaDevices?.addEventListener?.('devicechange', loadMics);
    return () => {
      active = false;
      navigator.mediaDevices?.removeEventListener?.('devicechange', loadMics);
    };
  }, []);

  const handleSaveApiKey = async (event) => {
    event.preventDefault();
    if (!apiKeyDraft.trim()) return;
    const res = await onSetApiKey(apiKeyDraft.trim());
    if (res?.ok) {
      setApiKeyDraft('');
      setApiFeedback('API key encrypted and saved.');
      setTimeout(() => setApiFeedback(null), 3000);
    }
  };

  const handleClearApiKey = async () => {
    await onClearApiKey();
    setApiFeedback('API key removed.');
    setTimeout(() => setApiFeedback(null), 3000);
  };

  const handleSaveGeminiKey = async (event) => {
    event.preventDefault();
    if (!geminiKeyDraft.trim()) return;
    const res = await onSetGeminiApiKey(geminiKeyDraft.trim());
    if (res?.ok) {
      setGeminiKeyDraft('');
      setGeminiFeedback('Gemini API key encrypted and saved.');
      setTimeout(() => setGeminiFeedback(null), 3000);
    }
  };

  const handleClearGeminiKey = async () => {
    await onClearGeminiApiKey();
    setGeminiFeedback('Gemini API key removed.');
    setTimeout(() => setGeminiFeedback(null), 3000);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Configure speech recognition engines, shortcut, microphone, text insertion, and privacy.
          </p>
        </div>
      </div>

      <div className="card">
        <h3 className="card-title">
          <Sliders size={16} />
          Transcription Mode
        </h3>
        <p className="card-desc">
          Choose how VoiceFlow AI converts speech to text. Auto mode never uploads audio without
          your permission.
        </p>

        <div className="mode-group">
          <button
            type="button"
            className={`mode-card ${settings.transcriptionMode === TRANSCRIPTION_MODES.LOCAL ? 'active' : ''}`}
            onClick={() => onUpdateSettings({ transcriptionMode: TRANSCRIPTION_MODES.LOCAL })}
          >
            <div className="mode-card-title">Local Mode</div>
            <div className="mode-card-desc">
              Always uses whisper.cpp offline. Works without internet.
            </div>
          </button>

          <button
            type="button"
            className={`mode-card ${settings.transcriptionMode === TRANSCRIPTION_MODES.CLOUD ? 'active' : ''}`}
            onClick={() => onUpdateSettings({ transcriptionMode: TRANSCRIPTION_MODES.CLOUD })}
          >
            <div className="mode-card-title">Cloud Mode</div>
            <div className="mode-card-desc">
              Uses OpenAI Audio Transcription API with your API key.
            </div>
          </button>

          <button
            type="button"
            className={`mode-card ${settings.transcriptionMode === TRANSCRIPTION_MODES.AUTO ? 'active' : ''}`}
            onClick={() => onUpdateSettings({ transcriptionMode: TRANSCRIPTION_MODES.AUTO })}
          >
            <div className="mode-card-title">Auto Mode</div>
            <div className="mode-card-desc">
              Tries local Whisper first; asks before cloud fallback if local fails.
            </div>
          </button>
        </div>
      </div>

      <ModelManager
        whisperStatus={whisperStatus}
        selectedModelId={settings.whisperModel}
        progressState={whisperProgress}
        onSelectModel={(id) => onUpdateSettings({ whisperModel: id })}
        onDownloadBinary={onDownloadBinary}
        onDownloadModel={onDownloadModel}
        onDeleteModel={onDeleteModel}
      />

      <div className="card">
        <h3 className="card-title">
          <Volume2 size={16} />
          Audio, Language & Shortcut
        </h3>

        <div className="setting-row">
          <div>
            <div className="setting-label">Global Keyboard Shortcut</div>
            <div className="setting-help">
              Starts and stops voice recording from any Windows application.
            </div>
          </div>
          <ShortcutInput
            shortcut={settings.shortcut}
            shortcutStatus={shortcutStatus}
            onSaveShortcut={onSaveShortcut}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Transcription Language</div>
            <div className="setting-help">
              Select a specific language for faster accuracy or Auto Detect.
            </div>
          </div>
          <select
            className="select"
            value={settings.language}
            onChange={(e) => onUpdateSettings({ language: e.target.value })}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.name}
              </option>
            ))}
          </select>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Microphone Input</div>
            <div className="setting-help">
              Choose which microphone VoiceFlow AI records from.
            </div>
          </div>
          <select
            className="select"
            value={settings.microphoneDeviceId}
            onChange={(e) => onUpdateSettings({ microphoneDeviceId: e.target.value })}
          >
            <option value="default">System Default Microphone</option>
            {microphones
              .filter((m) => m.deviceId && m.deviceId !== 'default')
              .map((mic, idx) => (
                <option key={mic.deviceId} value={mic.deviceId}>
                  {mic.label || `Microphone ${idx + 1}`}
                </option>
              ))}
          </select>
        </div>
      </div>

      <div className="card">
        <h3 className="card-title">
          <KeyRound size={16} />
          Cloud API & Fallback Permissions
        </h3>
        <p className="card-desc">
          Your OpenAI API key is encrypted locally via Windows DPAPI (Electron safeStorage) and is
          never stored in plaintext.
        </p>

        <div className="setting-row">
          <div>
            <div className="setting-label">
              OpenAI API Key{' '}
              <span className={`pill ${hasApiKey ? 'green' : 'amber'}`} style={{ marginLeft: '6px' }}>
                {hasApiKey ? 'Configured' : 'Not Set'}
              </span>
            </div>
            <div className="setting-help">
              Required only for Cloud mode or optional Auto fallback.
            </div>
          </div>

          <form onSubmit={handleSaveApiKey} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              type="password"
              className="input"
              placeholder={hasApiKey ? 'Enter new key to replace...' : 'sk-...'}
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
            />
            <button type="submit" className="btn primary" disabled={!apiKeyDraft.trim()}>
              <Check size={14} />
              Save
            </button>
            {hasApiKey && (
              <button type="button" className="btn danger" onClick={handleClearApiKey} title="Remove key">
                <Trash2 size={14} />
              </button>
            )}
          </form>
        </div>
        {apiFeedback && (
          <div style={{ fontSize: '12px', color: '#86efac', marginBottom: '8px' }}>{apiFeedback}</div>
        )}

        <div className="setting-row">
          <div>
            <div className="setting-label">Auto Mode Cloud Fallback</div>
            <div className="setting-help">
              Control what happens when local transcription fails in Auto mode.
            </div>
          </div>
          <select
            className="select"
            value={settings.cloudFallbackBehavior}
            onChange={(e) =>
              onUpdateSettings({
                cloudFallbackBehavior: e.target.value,
                cloudFallbackPermitted:
                  e.target.value === 'always_with_permission'
                    ? settings.cloudFallbackPermitted
                    : false
              })
            }
          >
            <option value="ask">Ask me before uploading audio</option>
            <option value="never">Never fall back to cloud</option>
            <option value="always_with_permission">
              Automatic fallback (with my permission below)
            </option>
          </select>
        </div>

        {settings.cloudFallbackBehavior === 'always_with_permission' && (
          <div className="setting-row">
            <div>
              <div className="setting-label">Grant Cloud Fallback Permission</div>
              <div className="setting-help">
                Explicitly permit uploading audio to OpenAI if local Whisper fails in Auto mode.
              </div>
            </div>
            <Toggle
              label="Grant Cloud Fallback Permission"
              checked={settings.cloudFallbackPermitted}
              onChange={(val) => onUpdateSettings({ cloudFallbackPermitted: val })}
            />
          </div>
        )}
      </div>

      <div className="card">
        <h3 className="card-title">
          <Sparkles size={16} />
          AI Text Cleanup & Formatting (Gemini API)
        </h3>
        <p className="card-desc">
          Optionally polish transcribed text with Google Gemini: fixes grammar and sentences,
          removes filler words and clutter, and formats lists into bullet points when needed.
          {settings.transcriptionMode === TRANSCRIPTION_MODES.LOCAL && settings.geminiEnabled
            ? ' Note: While audio stays offline in Local mode, enabling Gemini sends the transcribed text to Google Gemini.'
            : ''}
        </p>

        <div className="setting-row">
          <div>
            <div className="setting-label">Enable Gemini Text Cleanup</div>
            <div className="setting-help">
              Corrects sentences and removes unnecessary words before pasting at your cursor.
            </div>
          </div>
          <Toggle
            label="Enable Gemini Text Cleanup"
            checked={Boolean(settings.geminiEnabled)}
            onChange={(val) => onUpdateSettings({ geminiEnabled: val })}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Smart Bullet Points</div>
            <div className="setting-help">
              Automatically format multi-point speech, tasks, or lists into clean bullet points.
            </div>
          </div>
          <Toggle
            label="Smart Bullet Points"
            checked={Boolean(settings.geminiAutoBullets)}
            onChange={(val) => onUpdateSettings({ geminiAutoBullets: val })}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Gemini Model</div>
            <div className="setting-help">
              Flash is recommended for fast voice-typing cleanup.
            </div>
          </div>
          <select
            className="select"
            value={settings.geminiModel || 'gemini-2.5-flash'}
            onChange={(e) => onUpdateSettings({ geminiModel: e.target.value })}
          >
            {GEMINI_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">
              Gemini API Key{' '}
              <span
                className={`pill ${hasGeminiApiKey ? 'green' : 'amber'}`}
                style={{ marginLeft: '6px' }}
              >
                {hasGeminiApiKey ? 'Configured' : 'Not Set'}
              </span>
            </div>
            <div className="setting-help">
              Encrypted locally via Windows DPAPI (Electron safeStorage).
            </div>
          </div>

          <form
            onSubmit={handleSaveGeminiKey}
            style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
          >
            <input
              type="password"
              className="input"
              placeholder={hasGeminiApiKey ? 'Enter new key to replace...' : 'AIza...'}
              value={geminiKeyDraft}
              onChange={(e) => setGeminiKeyDraft(e.target.value)}
            />
            <button type="submit" className="btn primary" disabled={!geminiKeyDraft.trim()}>
              <Check size={14} />
              Save
            </button>
            {hasGeminiApiKey && (
              <button
                type="button"
                className="btn danger"
                onClick={handleClearGeminiKey}
                title="Remove Gemini key"
              >
                <Trash2 size={14} />
              </button>
            )}
          </form>
        </div>
        {geminiFeedback && (
          <div style={{ fontSize: '12px', color: '#86efac', marginTop: '4px' }}>
            {geminiFeedback}
          </div>
        )}
      </div>

      <div className="card">
        <h3 className="card-title">
          <Monitor size={16} />
          Windows Integration & Floating Widget
        </h3>

        <div className="setting-row">
          <div>
            <div className="setting-label">Automatic Text Insertion</div>
            <div className="setting-help">
              Copy recognized text and automatically paste it into the active Windows app.
            </div>
          </div>
          <Toggle
            label="Automatic Text Insertion"
            checked={settings.autoInsertText}
            onChange={(val) => onUpdateSettings({ autoInsertText: val })}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Restore Previous Clipboard</div>
            <div className="setting-help">
              Restore what was in your clipboard after pasting recognized text.
            </div>
          </div>
          <Toggle
            label="Restore Previous Clipboard"
            checked={settings.restoreClipboard}
            onChange={(val) => onUpdateSettings({ restoreClipboard: val })}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Show Floating Microphone Widget</div>
            <div className="setting-help">
              Display the compact non-intrusive recording bar while running.
            </div>
          </div>
          <Toggle
            label="Show Floating Microphone Widget"
            checked={settings.showFloatingWidget}
            onChange={(val) => onUpdateSettings({ showFloatingWidget: val })}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Floating Widget Always on Top</div>
            <div className="setting-help">
              Keep the floating microphone indicator visible above other windows.
            </div>
          </div>
          <Toggle
            label="Floating Widget Always on Top"
            checked={settings.widgetAlwaysOnTop}
            onChange={(val) => onUpdateSettings({ widgetAlwaysOnTop: val })}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Minimize to Tray on Close</div>
            <div className="setting-help">
              Keep VoiceFlow AI running in the Windows background when closing the main window.
            </div>
          </div>
          <Toggle
            label="Minimize to Tray on Close"
            checked={settings.minimizeToTrayOnClose}
            onChange={(val) => onUpdateSettings({ minimizeToTrayOnClose: val })}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Start with Windows</div>
            <div className="setting-help">
              Automatically launch VoiceFlow AI when you sign into Windows.
            </div>
          </div>
          <Toggle
            label="Start with Windows"
            checked={settings.startWithWindows}
            onChange={(val) => onUpdateSettings({ startWithWindows: val })}
          />
        </div>
      </div>

      <div className="card">
        <h3 className="card-title">
          <Shield size={16} />
          Privacy Settings
        </h3>

        <div className="setting-row">
          <div>
            <div className="setting-label">Save Recent Transcription Preview</div>
            <div className="setting-help">
              Store the latest transcriptions locally on your PC for quick copy on the Dashboard.
              Disabling this deletes saved history immediately.
            </div>
          </div>
          <Toggle
            label="Save Recent Transcription Preview"
            checked={settings.saveHistory}
            onChange={(val) => onUpdateSettings({ saveHistory: val })}
          />
        </div>
      </div>
    </div>
  );
}
