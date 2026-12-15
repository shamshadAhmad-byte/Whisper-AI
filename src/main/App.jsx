import React, { useEffect, useState } from 'react';
import { RECORDING_STATES } from '../shared/constants';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Settings from './components/Settings';
import FallbackModal from './components/FallbackModal';

export default function App() {
  useAudioRecorder();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [settings, setSettings] = useState(null);
  const [shortcutStatus, setShortcutStatus] = useState(null);
  const [whisperStatus, setWhisperStatus] = useState(null);
  const [whisperProgress, setWhisperProgress] = useState(null);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [hasGeminiApiKey, setHasGeminiApiKey] = useState(false);
  const [history, setHistory] = useState([]);

  const [recordingState, setRecordingState] = useState(RECORDING_STATES.IDLE);
  const [bars, setBars] = useState(() => new Array(16).fill(0.08));
  const [durationMs, setDurationMs] = useState(0);
  const [progress, setProgress] = useState(null);
  const [processingStage, setProcessingStage] = useState('transcribing');
  const [targetApp, setTargetApp] = useState('');
  const [lastResult, setLastResult] = useState(null);
  const [lastError, setLastError] = useState(null);
  const [fallbackPrompt, setFallbackPrompt] = useState(null);

  useEffect(() => {
    window.voiceflow.getAppState().then((snapshot) => {
      if (!snapshot) return;
      setSettings(snapshot.settings);
      setShortcutStatus(snapshot.shortcut);
      setWhisperStatus(snapshot.whisper);
      setHasApiKey(Boolean(snapshot.hasApiKey));
      setHasGeminiApiKey(Boolean(snapshot.hasGeminiApiKey));
      setHistory(snapshot.history || []);
      if (snapshot.recording) {
        setRecordingState(snapshot.recording.state || RECORDING_STATES.IDLE);
        setLastResult(snapshot.recording.lastResult || null);
        setLastError(snapshot.recording.lastError || null);
      }
    });

    const unsubState = window.voiceflow.onRecordingStateChanged((payload) => {
      if (!payload) return;
      setRecordingState(payload.state || RECORDING_STATES.IDLE);
      if (payload.state === RECORDING_STATES.RECORDING) {
        setDurationMs(0);
        setProgress(null);
        setProcessingStage('transcribing');
        setLastError(null);
        setTargetApp(payload.targetApp || '');
      } else if (payload.state === RECORDING_STATES.PROCESSING) {
        if (payload.stage) {
          setProcessingStage(payload.stage);
        }
        if (typeof payload.progress === 'number') {
          setProgress(payload.progress);
        }
      } else if (payload.state === RECORDING_STATES.SUCCESS) {
        setLastResult(payload.result || null);
        setLastError(null);
        setTargetApp('');
      } else if (payload.state === RECORDING_STATES.ERROR) {
        setLastError(payload.error || 'Transcription error.');
        if (payload.result) setLastResult(payload.result);
        setTargetApp('');
      } else if (payload.state === RECORDING_STATES.IDLE) {
        setBars(new Array(16).fill(0.08));
        setDurationMs(0);
        setProgress(null);
      }
    });

    const unsubLevel = window.voiceflow.onRecordingLevel((payload) => {
      if (!payload) return;
      if (Array.isArray(payload.bars)) setBars(payload.bars);
      if (typeof payload.durationMs === 'number') setDurationMs(payload.durationMs);
    });

    const unsubComplete = window.voiceflow.onTranscriptionComplete(async () => {
      const updatedHistory = await window.voiceflow.getHistory();
      setHistory(updatedHistory || []);
    });

    const unsubSettings = window.voiceflow.onSettingsChanged((updated) => {
      setSettings(updated);
      if (!updated?.saveHistory) {
        setHistory([]);
      }
    });

    const unsubWhisperProgress = window.voiceflow.onWhisperProgress(async (prog) => {
      setWhisperProgress(prog);
      if (prog?.stage === 'complete' || prog?.stage === 'error') {
        const status = await window.voiceflow.getWhisperStatus();
        setWhisperStatus(status);
      }
    });

    const unsubFallback = window.voiceflow.onFallbackPrompt((prompt) => {
      setFallbackPrompt(prompt);
    });

    return () => {
      unsubState();
      unsubLevel();
      unsubComplete();
      unsubSettings();
      unsubWhisperProgress();
      unsubFallback();
    };
  }, []);

  if (!settings) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#94a3b8'
        }}
      >
        Loading VoiceFlow AI...
      </div>
    );
  }

  const handleUpdateSettings = async (partial) => {
    const updated = await window.voiceflow.updateSettings(partial);
    setSettings(updated);
    if (!updated.saveHistory) {
      setHistory([]);
    }
  };

  const handleSaveShortcut = async (accelerator) => {
    const status = await window.voiceflow.updateShortcut(accelerator);
    setShortcutStatus(status);
    return status;
  };

  const handleSetApiKey = async (key) => {
    const res = await window.voiceflow.setApiKey(key);
    setHasApiKey(Boolean(res?.hasApiKey));
    return res;
  };

  const handleClearApiKey = async () => {
    const res = await window.voiceflow.clearApiKey();
    setHasApiKey(Boolean(res?.hasApiKey));
  };

  const handleSetGeminiApiKey = async (key) => {
    const res = await window.voiceflow.setGeminiApiKey(key);
    setHasGeminiApiKey(Boolean(res?.hasGeminiApiKey));
    return res;
  };

  const handleClearGeminiApiKey = async () => {
    const res = await window.voiceflow.clearGeminiApiKey();
    setHasGeminiApiKey(Boolean(res?.hasGeminiApiKey));
  };

  const handleDownloadBinary = async () => {
    const res = await window.voiceflow.downloadWhisperBinary();
    if (res?.status) {
      setWhisperStatus(res.status);
    } else {
      setWhisperStatus(await window.voiceflow.getWhisperStatus());
    }
  };

  const handleDownloadModel = async (modelId) => {
    const res = await window.voiceflow.downloadWhisperModel(modelId);
    if (res?.status) {
      setWhisperStatus(res.status);
    } else {
      setWhisperStatus(await window.voiceflow.getWhisperStatus());
    }
  };

  const handleDeleteModel = async (modelId) => {
    const status = await window.voiceflow.deleteWhisperModel(modelId);
    setWhisperStatus(status);
  };

  const handleClearHistory = async () => {
    const next = await window.voiceflow.clearHistory();
    setHistory(next || []);
  };

  const handleResolveFallback = async (requestId, decision) => {
    setFallbackPrompt(null);
    await window.voiceflow.resolveFallbackPrompt(requestId, decision);
  };

  return (
    <div className="app-layout">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        settings={settings}
        shortcutStatus={shortcutStatus}
        onToggleWidget={() => window.voiceflow.toggleWidget()}
        onQuit={() => window.voiceflow.quitApp()}
      />

      <main className="main-content">
        {activeTab === 'dashboard' ? (
          <Dashboard
            recordingState={recordingState}
            bars={bars}
            durationMs={durationMs}
            progress={progress}
            processingStage={processingStage}
            targetApp={targetApp}
            lastResult={lastResult}
            lastError={lastError}
            settings={settings}
            whisperStatus={whisperStatus}
            hasApiKey={hasApiKey}
            hasGeminiApiKey={hasGeminiApiKey}
            history={history}
            onToggleRecording={() => window.voiceflow.toggleRecording()}
            onCancelRecording={() => window.voiceflow.cancelRecording()}
            onCopyText={(text) => window.voiceflow.copyText(text)}
            onClearHistory={handleClearHistory}
            onGoToSettings={() => setActiveTab('settings')}
          />
        ) : (
          <Settings
            settings={settings}
            shortcutStatus={shortcutStatus}
            whisperStatus={whisperStatus}
            whisperProgress={whisperProgress}
            hasApiKey={hasApiKey}
            hasGeminiApiKey={hasGeminiApiKey}
            onUpdateSettings={handleUpdateSettings}
            onSaveShortcut={handleSaveShortcut}
            onSetApiKey={handleSetApiKey}
            onClearApiKey={handleClearApiKey}
            onSetGeminiApiKey={handleSetGeminiApiKey}
            onClearGeminiApiKey={handleClearGeminiApiKey}
            onDownloadBinary={handleDownloadBinary}
            onDownloadModel={handleDownloadModel}
            onDeleteModel={handleDeleteModel}
          />
        )}
      </main>

      <FallbackModal prompt={fallbackPrompt} onResolve={handleResolveFallback} />
    </div>
  );
}
