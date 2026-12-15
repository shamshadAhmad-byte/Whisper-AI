const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const VITE_PORT = 5173;
const VITE_URL = `http://127.0.0.1:${VITE_PORT}`;

function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for Vite server at ${url}`));
          return;
        }
        setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

async function main() {
  const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const vite = spawn(npxBin, ['vite', '--host', '127.0.0.1', '--port', String(VITE_PORT)], {
    cwd: path.resolve(__dirname, '..'),
    stdio: 'inherit',
    shell: process.platform === 'win32'
  });

  let electronProcess = null;

  const cleanup = () => {
    if (electronProcess && !electronProcess.killed) {
      electronProcess.kill();
    }
    if (vite && !vite.killed) {
      vite.kill();
    }
  };

  process.on('SIGINT', () => {
    cleanup();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    cleanup();
    process.exit(0);
  });

  vite.on('exit', (code) => {
    if (code !== null && code !== 0) {
      cleanup();
      process.exit(code);
    }
  });

  await waitForServer(VITE_URL);

  const electronEnv = {
    ...process.env,
    VITE_DEV_SERVER_URL: VITE_URL
  };
  delete electronEnv.ELECTRON_RUN_AS_NODE;

  const electronBin = require('electron');
  electronProcess = spawn(electronBin, ['.'], {
    cwd: path.resolve(__dirname, '..'),
    stdio: 'inherit',
    env: electronEnv
  });

  electronProcess.on('exit', (code) => {
    cleanup();
    process.exit(code || 0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
