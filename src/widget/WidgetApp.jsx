import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Loader2, Check, AlertTriangle, Copy, GripVertical, EyeOff } from 'lucide-react';
import { RECORDING_STATES } from '../shared/constants';

function formatDuration(ms) {
  const totalSec = Math.floor((ms || 0) / 1000);
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function WidgetApp() {
  const [status, setStatus] = useState(RECORDING_STATES.IDLE);
  const [bars, setBars] = useState(() => new Array(16).fill(0.08));
  const [durationMs, setDurationMs] = useState(0);
  const [progress, setProgress] = useState(null);
  const [processingStage, setProcessingStage] = useState('transcribing');
  const [toast, setToast] = useState(null);
  const [shortcutLabel, setShortcutLabel] = useState('Ctrl+Shift+Space');
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0 });
  const suppressClickRef = useRef(false);

  useEffect(() => {
    window.voiceflow.getAppState().then((snapshot) => {
      if (snapshot?.recording?.state) {
        setStatus(snapshot.recording.state);
      }
      if (snapshot?.settings?.shortcut) {
        setShortcutLabel(snapshot.settings.shortcut.replace('CommandOrControl', 'Ctrl'));
      }
    });

    const unsubState = window.voiceflow.onRecordingStateChanged((payload) => {
      if (!payload) return;
      setStatus(payload.state || RECORDING_STATES.IDLE);

      if (payload.state === RECORDING_STATES.RECORDING) {
        setDurationMs(0);
        setProgress(null);
        setProcessingStage('transcribing');
        setToast(
          payload.targetApp
            ? { type: 'info', text: `Target: ${payload.targetApp}` }
            : null
        );
      } else if (payload.state === RECORDING_STATES.PROCESSING) {
        if (payload.stage) {
          setProcessingStage(payload.stage);
        }
        if (typeof payload.progress === 'number') {
          setProgress(payload.progress);
        }
        setToast(null);
      } else if (payload.state === RECORDING_STATES.SUCCESS && payload.result) {
        const res = payload.result;
        setToast({
          type: 'success',
          text: res.inserted
            ? `Inserted${res.targetApp ? ` into ${res.targetApp}` : ''}`
            : 'Copied to clipboard',
          copyText: res.text
        });
      } else if (payload.state === RECORDING_STATES.ERROR) {
        setToast({
          type: 'error',
          text: payload.error || 'Transcription error',
          copyText: payload.result?.text || null
        });
      } else if (payload.state === RECORDING_STATES.IDLE) {
        setBars(new Array(16).fill(0.08));
        setDurationMs(0);
        setProgress(null);
        setToast(null);
      }
    });

    const unsubLevel = window.voiceflow.onRecordingLevel((payload) => {
      if (!payload) return;
      if (Array.isArray(payload.bars)) {
        setBars(payload.bars);
      }
      if (typeof payload.durationMs === 'number') {
        setDurationMs(payload.durationMs);
      }
    });

    const unsubSettings = window.voiceflow.onSettingsChanged((updated) => {
      if (updated?.shortcut) {
        setShortcutLabel(updated.shortcut.replace('CommandOrControl', 'Ctrl'));
      }
    });

    return () => {
      unsubState();
      unsubLevel();
      unsubSettings();
    };
  }, []);

  const handleDragStart = (event) => {
    if (event.button !== 0) return;
    if (event.target.closest('.hide-btn, .toast-copy')) return;

    dragRef.current = {
      active: true,
      moved: false,
      startX: event.screenX,
      startY: event.screenY,
      lastX: event.screenX,
      lastY: event.screenY
    };

    const onMove = (moveEvent) => {
      if (!dragRef.current.active) return;
      const totalDist = Math.hypot(
        moveEvent.screenX - dragRef.current.startX,
        moveEvent.screenY - dragRef.current.startY
      );
      if (!dragRef.current.moved && totalDist < 4) {
        return;
      }
      dragRef.current.moved = true;
      const dx = moveEvent.screenX - dragRef.current.lastX;
      const dy = moveEvent.screenY - dragRef.current.lastY;
      if (dx !== 0 || dy !== 0) {
        dragRef.current.lastX = moveEvent.screenX;
        dragRef.current.lastY = moveEvent.screenY;
        window.voiceflow.moveWidget(dx, dy);
      }
    };

    const onUp = () => {
      const wasMoved = dragRef.current.moved;
      dragRef.current.active = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (wasMoved) {
        suppressClickRef.current = true;
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
        window.voiceflow.endMoveWidget();
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleMicClick = () => {
    if (suppressClickRef.current) return;
    window.voiceflow.toggleRecording();
  };

  const isRecording = status === RECORDING_STATES.RECORDING;
  const isProcessing = status === RECORDING_STATES.PROCESSING;
  const isSuccess = status === RECORDING_STATES.SUCCESS;
  const isError = status === RECORDING_STATES.ERROR;

  return (
    <div className="widget-shell">
      <div
        className={`widget-pill state-${status}`}
        onPointerDown={handleDragStart}
        title={`VoiceFlow AI (${shortcutLabel}) — Drag to move`}
      >
        <span className="drag-handle" aria-hidden="true">
          <GripVertical size={10} />
        </span>

        <button
          type="button"
          className={`mic-btn ${isRecording ? 'active' : ''} ${isProcessing ? 'busy' : ''}`}
          onClick={handleMicClick}
          disabled={isProcessing}
          title={isRecording ? 'Stop recording' : 'Start recording'}
        >
          {isProcessing ? (
              <Loader2 size={12} className="spin" />
          ) : isRecording ? (
              <Square size={10} fill="currentColor" />
          ) : (
              <Mic size={12} />
          )}
        </button>

        <div className="widget-center">
          {isRecording ? (
            <>
              <div className="waveform" aria-label="Audio waveform">
              {bars.slice(0, 6).map((val, idx) => (
                <span
                  key={idx}
                  className="wave-bar"
                  style={{
                    height: `${Math.max(20, Math.min(100, Math.round(val * 100)))}%`
                  }}
                />
              ))}
            </div>
          <span className="timer">{formatDuration(durationMs)}</span>
        </>
        ) : isProcessing ? (
        <div className="status-row">
          <span className="status-dot processing" />
          <span className="status-text">
            {processingStage === 'refining'
              ? 'AI...'
              : typeof progress === 'number' && progress > 0
                ? `${progress}%`
                : '...'}
          </span>
        </div>
        ) : isSuccess ? (
        <div className="status-row success">
          <Check size={11} />
          <span className="status-text">Done</span>
        </div>
        ) : isError ? (
        <div className="status-row error">
          <AlertTriangle size={11} />
          <span className="status-text">Error</span>
        </div>
        ) : (
        <div className="status-row idle">
          <span className="status-dot idle" />
          <span className="status-text">Ready</span>
        </div>
            )}
      </div>

      <button
        type="button"
        className="hide-btn"
        onClick={() => window.voiceflow.toggleWidget(false)}
        title="Hide floating widget"
      >
        <EyeOff size={10} />
      </button>
    </div>

        {
    toast && (
      <div className={`widget-toast ${toast.type}`}>
        <span className="toast-text" title={toast.text}>
          {toast.text}
        </span>
        {toast.copyText && (
          <button
            type="button"
            className="toast-copy"
            onClick={() => window.voiceflow.copyText(toast.copyText)}
            title="Copy transcription"
          >
            <Copy size={11} />
            Copy
          </button>
        )}
      </div>
    )
  }
      </div >
      );
}
