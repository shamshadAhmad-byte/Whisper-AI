import React from 'react';
import { ShieldAlert } from 'lucide-react';

export default function FallbackModal({ prompt, onResolve }) {
  if (!prompt) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
          <ShieldAlert size={20} color="#f59e0b" />
          <h3 style={{ margin: 0, fontSize: '16px' }}>Cloud Fallback Permission Required</h3>
        </div>

        <p style={{ margin: '0 0 10px', fontSize: '13px', color: '#cbd5e1', lineHeight: 1.5 }}>
          Local Whisper transcription could not complete:
        </p>
        <div
          style={{
            padding: '10px 12px',
            borderRadius: '8px',
            background: '#0b1120',
            border: '1px solid rgba(245,158,11,0.3)',
            fontSize: '12.5px',
            color: '#fde68a',
            marginBottom: '12px'
          }}
        >
          {prompt.localError}
        </div>

        <p style={{ margin: 0, fontSize: '12.5px', color: '#94a3b8', lineHeight: 1.45 }}>
          VoiceFlow AI never uploads your audio without permission. Would you like to send this
          recording to the OpenAI Audio Transcription API instead?
        </p>

        <div className="modal-actions">
          <button
            type="button"
            className="btn"
            onClick={() => onResolve(prompt.requestId, 'deny')}
          >
            Keep Local (Cancel)
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => onResolve(prompt.requestId, 'once')}
          >
            Allow Once
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => onResolve(prompt.requestId, 'always')}
          >
            Always Allow Fallback
          </button>
        </div>
      </div>
    </div>
  );
}
