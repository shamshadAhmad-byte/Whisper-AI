# VoiceFlow AI

Windows desktop AI voice typing application built with **Electron**, **React**, **Vite**, **Node.js**, **whisper.cpp**, **OpenAI Audio Transcription API**, and native **Win32** focus preservation + keyboard input.

## Features

- **Global Shortcut (`Ctrl + Shift + Space`)**: Start and stop microphone recording from any Windows app (Notepad, VS Code, Chrome, Microsoft Word, Gmail, WhatsApp Desktop, etc.) without stealing focus.
- **Non-Focus-Stealing Floating Microphone Widget**: Compact dark-themed always-on-top bar with live audio waveform, recording timer, processing indicator, and copy fallback toast.
- **Local Offline Transcription (`whisper.cpp`)**: Downloads prebuilt Windows x64 `whisper.cpp` binaries and GGML models (`Tiny`, `Base`, `Small`) into the app data directory with hardware-aware recommendations. Never uploads audio in Local mode.
- **Cloud Transcription (OpenAI API)**: Supports `whisper-1` via encrypted API key storage (`safeStorage` / Windows DPAPI).
- **Safe Auto Mode**: Attempts local Whisper first and asks for explicit permission before any cloud fallback.
- **Automatic Windows Text Insertion**: Captures the active foreground window handle before recording, writes Unicode/multiline text to the clipboard, waits for shortcut modifier release, simulates `Ctrl + V` via Win32 `SendInput`, and optionally restores the previous clipboard.
- **Windows Background Operation**: System tray icon with Show/Hide Dashboard, Show/Hide Floating Widget, Start with Windows, and clean Exit.

## Installation & Running

```powershell
# 1. Install dependencies
npm install

# (If npm skips postinstall scripts on npm 11+, ensure Electron & esbuild binaries are installed)
node node_modules/esbuild/install.js
node node_modules/electron/install.js

# 2. Run in development mode (Vite + Electron)
npm run dev

# 3. Or build frontend and launch production Electron app
npm run build
npm start

# 4. Run automated tests
npm test

# 5. Package Windows installer (.exe NSIS + portable)
npm run dist
```

## First-Time Setup in the App

1. Open **Settings** from the sidebar.
2. Under **Local AI Engine (whisper.cpp)**, click **Install Engine** and download a model (`Tiny`, `Base`, or `Small`).
3. (Optional) Under **Cloud API & Fallback Permissions**, save your OpenAI API key if you want to use Cloud mode or permitted Auto fallback.
4. Click into Notepad, VS Code, Chrome, or another app, press **`Ctrl + Shift + Space`**, speak, and press **`Ctrl + Shift + Space`** again to transcribe and insert text at your cursor.
