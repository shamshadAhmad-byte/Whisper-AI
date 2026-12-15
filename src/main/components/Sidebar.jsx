import React from 'react';
import { LayoutDashboard, Settings, Mic, PictureInPicture2, Power } from 'lucide-react';

export default function Sidebar({
  activeTab,
  onSelectTab,
  settings,
  shortcutStatus,
  onToggleWidget,
  onQuit
}) {
  const shortcutDisplay = (settings?.shortcut || 'CommandOrControl+Shift+Space').replace(
    'CommandOrControl',
    'Ctrl'
  );

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Mic size={19} />
        </div>
        <div>
          <div className="brand-title">VoiceFlow AI</div>
          <div className="brand-sub">Windows AI Voice Typing</div>
        </div>
      </div>

      <nav className="nav-list">
        <button
          type="button"
          className={`nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => onSelectTab('dashboard')}
        >
          <LayoutDashboard size={16} />
          Dashboard
        </button>

        <button
          type="button"
          className={`nav-btn ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => onSelectTab('settings')}
        >
          <Settings size={16} />
          Settings
        </button>
      </nav>

      <div className="sidebar-footer">
        <div className="shortcut-badge">
          <span className="shortcut-badge-label">Global Shortcut</span>
          <span className="shortcut-badge-value">{shortcutDisplay}</span>
          {shortcutStatus && !shortcutStatus.registered && (
            <span className="shortcut-badge-warn">
              {shortcutStatus.error || 'Not registered'}
            </span>
          )}
        </div>

        <button type="button" className="btn" onClick={onToggleWidget}>
          <PictureInPicture2 size={15} />
          {settings?.showFloatingWidget ? 'Hide Floating Widget' : 'Show Floating Widget'}
        </button>

        <button type="button" className="btn danger" onClick={onQuit}>
          <Power size={15} />
          Exit VoiceFlow AI
        </button>
      </div>
    </aside>
  );
}
