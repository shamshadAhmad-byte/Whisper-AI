import React, { useState } from 'react';
import { Keyboard, RotateCcw } from 'lucide-react';

function keyEventToAccelerator(event) {
  const parts = [];
  if (event.ctrlKey) parts.push('CommandOrControl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');

  const ignoredKeys = new Set(['Control', 'Shift', 'Alt', 'Meta']);
  if (ignoredKeys.has(event.key)) return null;

  if (parts.length === 0) return null; // Require at least one modifier for global shortcut

  let keyName = event.key;
  if (event.code === 'Space' || keyName === ' ') {
    keyName = 'Space';
  } else if (keyName.length === 1) {
    keyName = keyName.toUpperCase();
  } else if (keyName.startsWith('Arrow')) {
    keyName = keyName.replace('Arrow', '');
  }

  parts.push(keyName);
  return parts.join('+');
}

export default function ShortcutInput({ shortcut, shortcutStatus, onSaveShortcut }) {
  const [capturing, setCapturing] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const display = (shortcut || 'CommandOrControl+Shift+Space').replace('CommandOrControl', 'Ctrl');

  const handleKeyDown = async (event) => {
    if (!capturing) return;
    event.preventDefault();
    event.stopPropagation();

    if (event.key === 'Escape') {
      setCapturing(false);
      setFeedback(null);
      return;
    }

    const accelerator = keyEventToAccelerator(event);
    if (!accelerator) {
      setFeedback({ type: 'error', text: 'Include Ctrl, Alt, or Shift plus a key.' });
      return;
    }

    setCapturing(false);
    const result = await onSaveShortcut(accelerator);
    if (result?.registered) {
      setFeedback({
        type: 'success',
        text: `Shortcut updated to ${accelerator.replace('CommandOrControl', 'Ctrl')}`
      });
    } else {
      setFeedback({
        type: 'error',
        text: result?.error || 'Could not register shortcut.'
      });
    }
  };

  const resetDefault = async () => {
    setCapturing(false);
    const result = await onSaveShortcut('CommandOrControl+Shift+Space');
    if (result?.registered) {
      setFeedback({ type: 'success', text: 'Reset to Ctrl+Shift+Space' });
    } else {
      setFeedback({ type: 'error', text: result?.error || 'Failed to reset shortcut.' });
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn ${capturing ? 'primary' : ''}`}
          onClick={() => {
            setCapturing((v) => !v);
            setFeedback(null);
          }}
          onKeyDown={handleKeyDown}
        >
          <Keyboard size={15} />
          {capturing ? 'Press keys now (Esc to cancel)...' : display}
        </button>

        <button type="button" className="btn sm" onClick={resetDefault} title="Reset to default">
          <RotateCcw size={13} />
          Default
        </button>
      </div>

      {feedback && (
        <div
          style={{
            marginTop: '6px',
            fontSize: '12px',
            color: feedback.type === 'error' ? '#fca5a5' : '#86efac'
          }}
        >
          {feedback.text}
        </div>
      )}

      {!feedback && shortcutStatus && !shortcutStatus.registered && (
        <div style={{ marginTop: '6px', fontSize: '12px', color: '#fcd34d' }}>
          {shortcutStatus.error}
        </div>
      )}
    </div>
  );
}
