'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { WHISPER_MODELS } = require('../shared/constants');

const WHISPER_RELEASES_API = 'https://api.github.com/repos/ggml-org/whisper.cpp/releases?per_page=15';
const WHISPER_FALLBACK_ZIP_URL =
'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip';

class WhisperService {
  constructor({ userDataPath, settingsService }) {
    this.userDataPath = userDataPath;
    this.settingsService = settingsService;
    this.whisperDir = path.join(userDataPath, 'whisper');
    this.binDir = path.join(this.whisperDir, 'bin');
    this.modelsDir = path.join(this.whisperDir, 'models');
    this.activeDownloads = new Map();
  }

  ensureDirs() {
    fs.mkdirSync(this.binDir, { recursive: true });
    fs.mkdirSync(this.modelsDir, { recursive: true });
  }

  findExecutableRecursive(dir, targets = ['whisper-cli.exe', 'main.exe']) {
    if (!fs.existsSync(dir)) return null;

    const findExact = (currentDir, targetLower) => {
      const entries = fs.readdirSync(currentDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isFile() && entry.name.toLowerCase() === targetLower) {
          return path.join(currentDir, entry.name);
        }
      }
      for (const entry of entries) {
        if (entry.isDirectory()) {
          const found = findExact(path.join(currentDir, entry.name), targetLower);
          if (found) return found;
        }
      }
      return null;
    };

    for (const target of targets) {
      const found = findExact(dir, target.toLowerCase());
      if (found) return found;
    }
    return null;
  }

  getBinaryPath() {
    if (process.env.WHISPER_CPP_BIN && fs.existsSync(process.env.WHISPER_CPP_BIN)) {
      return process.env.WHISPER_CPP_BIN;
    }
    return this.findExecutableRecursive(this.binDir);
  }

  getModelPath(modelId) {
    const model = WHISPER_MODELS.find((m) => m.id === modelId);
    if (!model) return null;
    return path.join(this.modelsDir, model.fileName);
  }

  isModelDownloaded(modelId) {
    const modelPath = this.getModelPath(modelId);
    if (!modelPath || !fs.existsSync(modelPath)) return false;
    try {
      const stat = fs.statSync(modelPath);
      return stat.size > 1024 * 1024;
    } catch {
      return false;
    }
  }

  getSystemResources() {
    const totalRamGb = Number((os.totalmem() / (1024 ** 3)).toFixed(1));
    const freeRamGb = Number((os.freemem() / (1024 ** 3)).toFixed(1));
    const cpuCores = os.cpus().length || 2;
    const recommendedModel = this.settingsService.getRecommendedModelId();
    return {
      totalRamGb,
      freeRamGb,
      cpuCores,
      recommendedModel
    };
  }

  getStatus() {
    this.ensureDirs();
    const binaryPath = this.getBinaryPath();
    const models = WHISPER_MODELS.map((model) => {
      const filePath = this.getModelPath(model.id);
      const downloaded = this.isModelDownloaded(model.id);
      let diskSizeBytes = 0;
      if (downloaded && filePath) {
        try {
          diskSizeBytes = fs.statSync(filePath).size;
        } catch {
          diskSizeBytes = 0;
        }
      }
      return {
        ...model,
        downloaded,
        diskSizeBytes,
        downloading: this.activeDownloads.has(`model:${model.id}`)
      };
    });

    return {
      binaryInstalled: Boolean(binaryPath),
      binaryPath: binaryPath || null,
      binaryDownloading: this.activeDownloads.has('binary'),
      modelsDir: this.modelsDir,
      resources: this.getSystemResources(),
      models
    };
  }

  async downloadFile(url, destPath, onProgress) {
    const response = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'VoiceFlow-AI/1.0'
      }
    });

    if (!response.ok) {
      throw new Error(`Download failed (${response.status} ${response.statusText}) from ${url}`);
    }

    const totalBytes = Number(response.headers.get('content-length') || 0);
    const tempPath = `${destPath}.downloading`;
    const fileStream = fs.createWriteStream(tempPath);

    let receivedBytes = 0;
    const reader = response.body.getReader();

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          receivedBytes += value.byteLength;
          if (!fileStream.write(Buffer.from(value))) {
            await new Promise((resolve) => fileStream.once('drain', resolve));
          }
          if (typeof onProgress === 'function') {
            const percent = totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : null;
            onProgress({ receivedBytes, totalBytes, percent });
          }
        }
      }
      await new Promise((resolve, reject) => {
        fileStream.end((err) => (err ? reject(err) : resolve()));
      });
      if (fs.existsSync(destPath)) {
        fs.unlinkSync(destPath);
      }
      fs.renameSync(tempPath, destPath);
    } catch (err) {
      fileStream.destroy();
      if (fs.existsSync(tempPath)) {
        try {
          fs.unlinkSync(tempPath);
        } catch {
          // ignore
        }
      }
      throw err;
    }
  }

  pickWindowsX64Asset(assets) {
    if (!Array.isArray(assets) || assets.length === 0) return null;
    return (
      assets.find((a) => /^whisper-bin-x64\.zip$/i.test(a.name)) ||
      assets.find(
        (a) =>
          /bin.*x64.*\.zip$/i.test(a.name) &&
          !/blas|cuda|vulkan|arm64|ubuntu|xcframework|opencl/i.test(a.name)
      ) ||
      null
    );
  }

  async resolveLatestWindowsBinaryUrl() {
    try {
        const res = await fetch(WHISPER_RELEASES_API, {
          headers: {
            'User-Agent': 'VoiceFlow-AI/1.0',
            Accept: 'application/vnd.github+json'
          }
        });
        if(res.ok) {
        const releases = await res.json();
        if (Array.isArray(releases)) {
          for (const release of releases) {
            const preferred = this.pickWindowsX64Asset(release && release.assets);
            if (preferred && preferred.browser_download_url) {
              return preferred.browser_download_url;
            }
          }
        }
      }
    } catch {
      // Fall back to pinned verified release zip URL
    }
    return WHISPER_FALLBACK_ZIP_URL;
  }

  extractZipWindows(zipPath, destDir) {
    return new Promise((resolve, reject) => {
      if (process.platform !== 'win32') {
        reject(new Error('Binary archive extraction is configured for Windows.'));
        return;
      }
      const escapedZip = zipPath.replace(/'/g, "''");
      const escapedDest = destDir.replace(/'/g, "''");
      const psCmd = `Expand-Archive -LiteralPath '${escapedZip}' -DestinationPath '${escapedDest}' -Force`;
      const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psCmd], {
        windowsHide: true
      });
      let stderr = '';
      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
      });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(stderr.trim() || `Expand-Archive exited with code ${code}`));
        }
      });
    });
  }

  async downloadBinary(onProgress) {
    if (this.activeDownloads.has('binary')) {
      return this.activeDownloads.get('binary');
    }

    const promise = (async () => {
      this.ensureDirs();
      const zipPath = path.join(this.whisperDir, 'whisper-bin-x64.zip');
      const url = await this.resolveLatestWindowsBinaryUrl();

      if (typeof onProgress === 'function') {
        onProgress({ target: 'binary', stage: 'downloading', percent: 0 });
      }

      await this.downloadFile(url, zipPath, ({ percent, receivedBytes, totalBytes }) => {
        if (typeof onProgress === 'function') {
          onProgress({ target: 'binary', stage: 'downloading', percent, receivedBytes, totalBytes });
        }
      });

      if (typeof onProgress === 'function') {
        onProgress({ target: 'binary', stage: 'extracting', percent: 100 });
      }

      await this.extractZipWindows(zipPath, this.binDir);
      if (fs.existsSync(zipPath)) {
        fs.unlinkSync(zipPath);
      }

      const exePath = this.getBinaryPath();
      if (!exePath) {
        throw new Error('whisper-cli.exe was not found inside the downloaded archive.');
      }

      if (typeof onProgress === 'function') {
        onProgress({ target: 'binary', stage: 'complete', percent: 100 });
      }
      return { binaryPath: exePath };
    })().finally(() => {
      this.activeDownloads.delete('binary');
    });

    this.activeDownloads.set('binary', promise);
    return promise;
  }

  async downloadModel(modelId, onProgress) {
    const model = WHISPER_MODELS.find((m) => m.id === modelId);
    if (!model) {
      throw new Error(`Unknown Whisper model: ${modelId}`);
    }

    const key = `model:${modelId}`;
    if (this.activeDownloads.has(key)) {
      return this.activeDownloads.get(key);
    }

    const promise = (async () => {
      this.ensureDirs();
      const destPath = this.getModelPath(modelId);

      if (typeof onProgress === 'function') {
        onProgress({ target: 'model', modelId, stage: 'downloading', percent: 0 });
      }

      await this.downloadFile(model.url, destPath, ({ percent, receivedBytes, totalBytes }) => {
        if (typeof onProgress === 'function') {
          onProgress({
            target: 'model',
            modelId,
            stage: 'downloading',
            percent,
            receivedBytes,
            totalBytes
          });
        }
      });

      if (typeof onProgress === 'function') {
        onProgress({ target: 'model', modelId, stage: 'complete', percent: 100 });
      }
      return { modelId, path: destPath };
    })().finally(() => {
      this.activeDownloads.delete(key);
    });

    this.activeDownloads.set(key, promise);
    return promise;
  }

  deleteModel(modelId) {
    const modelPath = this.getModelPath(modelId);
    if (modelPath && fs.existsSync(modelPath)) {
      fs.unlinkSync(modelPath);
    }
    return this.getStatus();
  }

  cleanTranscriptOutput(rawStdout) {
    if (!rawStdout) return '';
    return rawStdout
      .replace(/\[\d{2}:\d{2}:\d{2}\.\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}\.\d{3}\]\s*/g, '')
      .replace(/\[BLANK_AUDIO\]/gi, '')
      .replace(/\r/g, '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async transcribe(wavBuffer, { modelId, language = 'en', onProgress } = {}) {
    if (!Buffer.isBuffer(wavBuffer) || wavBuffer.length < 44) {
      throw new Error('Recorded audio buffer is empty or invalid.');
    }

    const binaryPath = this.getBinaryPath();
    if (!binaryPath) {
      throw new Error(
        'Local whisper.cpp engine is not installed yet. Download it from Settings > Local Whisper Engine.'
      );
    }

    const selectedModel = modelId || this.settingsService.getSettings().whisperModel || 'base';
    const modelPath = this.getModelPath(selectedModel);
    if (!this.isModelDownloaded(selectedModel)) {
      throw new Error(
        `Whisper model "${selectedModel}" is not downloaded yet. Please download it in Settings.`
      );
    }

    const tempWav = path.join(
      os.tmpdir(),
      `voiceflow-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.wav`
    );
    fs.writeFileSync(tempWav, wavBuffer);

    const threads = Math.max(1, Math.min(8, os.cpus().length || 4));
    const args = [
      '-m',
      modelPath,
      '-f',
      tempWav,
      '-nt',
      '-np',
      '-pp',
      '-t',
      String(threads)
    ];

    if (language && language !== 'auto') {
      args.push('-l', language);
    } else {
      args.push('-l', 'auto');
    }

    try {
      const stdoutText = await new Promise((resolve, reject) => {
        const child = spawn(binaryPath, args, {
          cwd: path.dirname(binaryPath),
          windowsHide: true
        });

        let stdout = '';
        let stderr = '';

        child.stdout.on('data', (chunk) => {
          stdout += chunk.toString('utf8');
        });

        child.stderr.on('data', (chunk) => {
          const text = chunk.toString('utf8');
          stderr += text;
          const match = text.match(/progress\s*=\s*(\d+)%/i);
          if (match && typeof onProgress === 'function') {
            onProgress(Math.min(100, Math.max(0, Number(match[1]))));
          }
        });

        child.on('error', (err) => {
          reject(new Error(`Failed to start whisper.cpp: ${err.message}`));
        });

        child.on('close', (code) => {
          if (code === 0) {
            resolve(stdout);
          } else {
            reject(
              new Error(
                stderr.trim() || `whisper.cpp exited with code ${code}`
              )
            );
          }
        });
      });

      const cleaned = this.cleanTranscriptOutput(stdoutText);
      return {
        text: cleaned,
        engine: 'local',
        model: selectedModel
      };
    } finally {
      if (fs.existsSync(tempWav)) {
        try {
          fs.unlinkSync(tempWav);
        } catch {
          // ignore temp cleanup errors
        }
      }
    }
  }
}

module.exports = { WhisperService };
