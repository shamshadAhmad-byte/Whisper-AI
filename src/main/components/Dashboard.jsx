import React from 'react';
import {
  Mic,
  Square,
  Loader2,
  Copy,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  WifiOff,
  Cloud,
  X
} from 'lucide-react';
import { RECORDING_STATES, TRANSCRIPTION_MODES } from '../../shared/constants';

function formatDuration(ms) {
  const totalSec = Math.floor((ms || 0) / 1000);
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function Dashboard({
  recordingState,
  bars,
  durationMs,
  progress,
  processingStage,
  targetApp,
  lastResult,
  lastError,
  settings,
  whisperStatus,
  hasApiKey,
  hasGeminiApiKey,
  history,
  onToggleRecording,
  onCancelRecording,
  onCopyText,
  onClearHistory,
  onGoToSettings
}) {
  const isRecording = recordingState === RECORDING_STATES.RECORDING;
  const isProcessing = recordingState === RECORDING_STATES.PROCESSING;
  const mode = settings?.transcriptionMode || TRANSCRIPTION_MODES.LOCAL;
  const selectedModel = whisperStatus?.models?.find((m) => m.id === settings?.whisperModel);
  const localNeedsSetup =
    (mode === TRANSCRIPTION_MODES.LOCAL || mode === TRANSCRIPTION_MODES.AUTO) &&
    (!whisperStatus?.binaryInstalled || !selectedModel?.downloaded);
  const cloudNeedsKey =
    mode === TRANSCRIPTION_MODES.CLOUD && !hasApiKey;
  const geminiNeedsKey =
    Boolean(settings?.geminiEnabled) && !hasGeminiApiKey;

  const shortcutLabel = (settings?.shortcut || 'CommandOrControl+Shift+Space').replace(
    'CommandOrControl',
    'Ctrl'
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">VoiceFlow AI Dashboard</h1>
          <p className="page-subtitle">
            Press <strong>{shortcutLabel}</strong> from any Windows app to speak and insert text at
            your cursor.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {mode === TRANSCRIPTION_MODES.LOCAL && (
            <span className="pill green">
              <WifiOff size={13} />
              Local Offline ({settings?.whisperModel?.toUpperCase()})
            </span>
          )}
          {mode === TRANSCRIPTION_MODES.CLOUD && (
            <span className="pill indigo">
              <Cloud size={13} />
              Cloud OpenAI
            </span>
          )}
          {mode === TRANSCRIPTION_MODES.AUTO && (
            <span className="pill indigo">
              <Sparkles size={13} />
              Auto ({settings?.whisperModel?.toUpperCase()} + Safe Fallback)
            </span>
          )}
          {settings?.geminiEnabled && (
            <span className={`pill ${hasGeminiApiKey ? 'indigo' : 'amber'}`}>
              <Sparkles size={13} />
              Gemini Cleanup {hasGeminiApiKey ? 'On' : 'Needs Key'}
            </span>
          )}
        </div>
      </div>

      {localNeedsSetup && (
        <div className="banner warning">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={17} />
            <span>
              Local Whisper setup is incomplete (
              {!whisperStatus?.binaryInstalled ? 'whisper.cpp runtime missing' : ''}
              {!whisperStatus?.binaryInstalled && !selectedModel?.downloaded ? ' & ' : ''}
              {!selectedModel?.downloaded ? `${settings?.whisperModel} model not downloaded` : ''}
              ).
            </span>
          </div>
          <button type="button" className="btn sm primary" onClick={onGoToSettings}>
            Setup in Settings
          </button>
        </div>
      )}

      {cloudNeedsKey && (
        <div className="banner warning">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={17} />
            <span>Cloud mode is selected, but no OpenAI API key is configured.</span>
          </div>
          <button type="button" className="btn sm primary" onClick={onGoToSettings}>
            Add API Key
          </button>
        </div>
      )}

      {geminiNeedsKey && (
        <div className="banner warning">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={17} />
            <span>Gemini text cleanup is enabled, but no Gemini API key is configured.</span>
          </div>
          <button type="button" className="btn sm primary" onClick={onGoToSettings}>
            Add Gemini Key
          </button>
        </div>
      )}

      <div className={`hero-recorder ${isRecording ? 'recording' : ''}`}>
        <div className="hero-left">
          <button
            type="button"
            className={`big-mic-btn ${isRecording ? 'recording' : ''}`}
            onClick={onToggleRecording}
            disabled={isProcessing}
            title={isRecording ? 'Stop Recording' : 'Start Recording'}
          >
            {isProcessing ? (
              <Loader2 size={20} className="spin" />
            ) : isRecording ? (
              <Square size={18} fill="currentColor" />
            ) : (
              <Mic size={20} />
            )}
          </button>

          <div>
            <div className="hero-status-title">
              {isRecording
                ? `Recording... (${formatDuration(durationMs)})`
                : isProcessing
                  ? processingStage === 'refining'
                    ? 'Polishing text with Gemini...'
                    : `Transcribing audio${typeof progress === 'number' && progress > 0 ? ` (${progress}%)` : '...'}`
                  : 'Ready for Voice Typing'}
            </div>
            <div className="hero-status-sub">
              {isRecording
                ? targetApp
                  ? `Will insert into: ${targetApp}`
                  : 'Speak naturally, then press shortcut or Stop.'
                : isProcessing
                  ? processingStage === 'refining'
                    ? 'Correcting sentences & formatting with Gemini'
                    : `Using ${mode.toUpperCase()} transcription engine`
                  : `Click the microphone or press ${shortcutLabel} anywhere in Windows`}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div className="hero-waveform" aria-hidden="true">
            {bars.map((val, idx) => (
              <span
                key={idx}
                className="hero-wave-bar"
                style={{
                  height: `${Math.max(12, Math.min(100, Math.round((isRecording ? val : 0.08) * 100)))}%`
                }}
              />
            ))}
          </div>

          {isRecording && (
            <button type="button" className="btn danger sm" onClick={onCancelRecording}>
              <X size={14} />
              Cancel
            </button>
          )}
        </div>
      </div>

      {lastError && (
        <div className="banner error">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={17} />
            <span>{lastError}</span>
          </div>
          {lastResult?.text && (
            <button
              type="button"
              className="btn sm"
              onClick={() => onCopyText(lastResult.text)}
            >
              <Copy size={13} />
              Copy Transcription
            </button>
          )}
        </div>
      )}

      {lastResult && !lastError && (
        <div className="banner success">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <CheckCircle2 size={17} style={{ flexShrink: 0 }} />
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              <strong>
                {lastResult.inserted
                  ? `Inserted${lastResult.targetApp ? ` into ${lastResult.targetApp}` : ''}`
                  : 'Copied to clipboard'}
                :
              </strong>{' '}
              {lastResult.text}
            </div>
          </div>
          <button
            type="button"
            className="btn sm"
            onClick={() => onCopyText(lastResult.text)}
          >
            <Copy size={13} />
            Copy
          </button>
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <h3 className="card-title">Active Configuration</h3>
          <div className="setting-row">
            <span className="setting-help">Transcription Mode</span>
            <span className="pill indigo">{mode.toUpperCase()}</span>
          </div>
          <div className="setting-row">
            <span className="setting-help">Whisper Model & Language</span>
            <span className="pill">
              {settings?.whisperModel?.toUpperCase()} · {settings?.language?.toUpperCase()}
            </span>
          </div>
          <div className="setting-row">
            <span className="setting-help">Auto Text Insertion</span>
            <span className={`pill ${settings?.autoInsertText ? 'green' : 'amber'}`}>
              {settings?.autoInsertText ? 'Enabled (Clipboard + Paste)' : 'Clipboard Only'}
            </span>
          </div>
            <div className="setting-row">
            <span className="setting-help">AI Text Cleanup</span>
            <span className={`pill ${settings?.geminiEnabled ? 'indigo' : ''}`}>
              {settings?.geminiEnabled
                ? `Gemini (${settings?.geminiAutoBullets ? 'Auto Bullets' : 'Prose'})`
                : 'Off'}
            </span>
          </div>
          <div className="setting-row">
            <span className="setting-help">Background Mode</span>
            <span className="pill green">Tray Active</span>
          </div>
        </div>

        <div className="card">
          <h3 className="card-title">How It Works</h3>
          <p className="card-desc" style={{ marginBottom: '8px' }}>
            1. Open Notepad, VS Code, Chrome, Word, Gmail, or WhatsApp Desktop and place your
            cursor where you want to type.
          </p>
          <p className="card-desc" style={{ marginBottom: '8px' }}>
            2. Press <strong>{shortcutLabel}</strong> and speak naturally.
          </p>
          <p className="card-desc" style={{ marginBottom: 0 }}>
            3. Press <strong>{shortcutLabel}</strong> again to transcribe and automatically paste
            without losing your active app focus.
          </p>
        </div>
      </div>

      {settings?.saveHistory && (
        <div className="card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '8px'
            }}
          >
            <h3 className="card-title" style={{ margin: 0 }}>
              Recent Transcriptions
            </h3>
            {history.length > 0 && (
              <button type="button" className="btn sm" onClick={onClearHistory}>
                <Trash2 size={13} />
                Clear History
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="card-desc" style={{ marginBottom: 0 }}>
              No transcriptions recorded yet.
            </p>
          ) : (
            history.slice(0, 8).map((item) => (
              <div key={item.id} className="history-item">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="history-text">{item.text}</div>
                  <div className="history-meta">
                    <span>Engine: {item.engine} ({item.model})</span>
                    {item.refinedByGemini && <span>Refined by Gemini</span>}
                    {item.targetApp && <span>Target: {item.targetApp}</span>}
                    <span>{item.inserted ? 'Inserted' : 'Copied'}</span>
                    <span>{new Date(item.createdAt).toLocaleTimeString()}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => onCopyText(item.text)}
                  title="Copy to clipboard"
                >
                  <Copy size={13} />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
