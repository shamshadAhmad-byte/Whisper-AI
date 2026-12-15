'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ASSETS_DIR = path.resolve(__dirname, '..', 'assets');

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgbaBuffer) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter none
    rgbaBuffer.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function encodeIco(pngBuffers) {
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // ICON
  header.writeUInt16LE(count, 4);

  let offset = 6 + count * 16;
  const entries = [];

  for (const item of pngBuffers) {
    const entry = Buffer.alloc(16);
    entry[0] = item.size >= 256 ? 0 : item.size;
    entry[1] = item.size >= 256 ? 0 : item.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(item.buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += item.buffer.length;
    entries.push(entry);
  }

  return Buffer.concat([header, ...entries, ...pngBuffers.map((p) => p.buffer)]);
}

function blendPixel(buf, width, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= width || y >= width || a <= 0) return;
  const idx = (y * width + x) * 4;
  const alpha = Math.min(1, Math.max(0, a));
  const inv = 1 - alpha;
  buf[idx] = Math.round(r * alpha + buf[idx] * inv);
  buf[idx + 1] = Math.round(g * alpha + buf[idx + 1] * inv);
  buf[idx + 2] = Math.round(b * alpha + buf[idx + 2] * inv);
  buf[idx + 3] = Math.min(255, Math.round(255 * (alpha + (buf[idx + 3] / 255) * inv)));
}

function drawRoundedRect(buf, size, x0, y0, x1, y1, radius, colorFn) {
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y += 1) {
    for (let x = Math.floor(x0); x <= Math.ceil(x1); x += 1) {
      const cx = Math.max(x0 + radius, Math.min(x1 - radius, x));
      const cy = Math.max(y0 + radius, Math.min(y1 - radius, y));
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius + 0.75) {
        const cov = Math.min(1, Math.max(0, radius + 0.75 - dist));
        const [r, g, b, a = 1] = colorFn(x, y);
        blendPixel(buf, size, x, y, r, g, b, a * cov);
      }
    }
  }
}

function drawCapsule(buf, size, cx, topY, bottomY, radius, color) {
  for (let y = Math.floor(topY - radius - 1); y <= Math.ceil(bottomY + radius + 1); y += 1) {
    for (let x = Math.floor(cx - radius - 1); x <= Math.ceil(cx + radius + 1); x += 1) {
      const clampedY = Math.max(topY, Math.min(bottomY, y));
      const dist = Math.hypot(x - cx, y - clampedY);
      if (dist <= radius + 0.8) {
        const cov = Math.min(1, Math.max(0, radius + 0.8 - dist));
        blendPixel(buf, size, x, y, color[0], color[1], color[2], (color[3] ?? 1) * cov);
      }
    }
  }
}

function drawArc(buf, size, cx, cy, radius, thickness, startAngle, endAngle, color) {
  for (let y = Math.floor(cy - radius - thickness); y <= Math.ceil(cy + radius + thickness); y += 1) {
    for (let x = Math.floor(cx - radius - thickness); x <= Math.ceil(cx + radius + thickness); x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const angle = Math.atan2(dy, dx);
      if (angle >= startAngle && angle <= endAngle) {
        const dist = Math.abs(Math.hypot(dx, dy) - radius);
        if (dist <= thickness / 2 + 0.8) {
          const cov = Math.min(1, Math.max(0, thickness / 2 + 0.8 - dist));
          blendPixel(buf, size, x, y, color[0], color[1], color[2], (color[3] ?? 1) * cov);
        }
      }
    }
  }
}

function renderVoiceFlowIcon(size, variant = 'default') {
  const buf = Buffer.alloc(size * size * 4, 0);
  const pad = size * 0.06;
  const corner = size * 0.24;

  const palettes = {
    default: [
      [19, 24, 38],
      [79, 70, 229]
    ],
    recording: [
      [69, 10, 10],
      [239, 68, 68]
    ],
    processing: [
      [15, 36, 56],
      [14, 165, 233]
    ]
  };
  const [c1, c2] = palettes[variant] || palettes.default;

  drawRoundedRect(buf, size, pad, pad, size - 1 - pad, size - 1 - pad, corner, (x, y) => {
    const t = (x + y) / (2 * size);
    return [
      Math.round(c1[0] + (c2[0] - c1[0]) * t),
      Math.round(c1[1] + (c2[1] - c1[1]) * t),
      Math.round(c1[2] + (c2[2] - c1[2]) * t),
      1
    ];
  });

  const cx = size * 0.5;
  const white = [248, 250, 252, 1];
  const accent = variant === 'recording' ? [254, 202, 202, 1] : [165, 180, 252, 1];

  // Microphone capsule
  drawCapsule(buf, size, cx, size * 0.31, size * 0.50, size * 0.11, white);

  // Outer U-arc
  drawArc(buf, size, cx, size * 0.49, size * 0.21, size * 0.065, 0.12, Math.PI - 0.12, accent);

  // Stem & base
  drawCapsule(buf, size, cx, size * 0.70, size * 0.79, size * 0.032, accent);
  drawCapsule(buf, size, cx, size * 0.80, size * 0.80, size * 0.03, accent);
  for (let x = Math.round(cx - size * 0.13); x <= Math.round(cx + size * 0.13); x += 1) {
    drawCapsule(buf, size, x, size * 0.80, size * 0.80, size * 0.03, accent);
  }

  return buf;
}

function main() {
  fs.mkdirSync(ASSETS_DIR, { recursive: true });

  const variants = [
    { name: 'icon.png', size: 256, variant: 'default' },
    { name: 'tray-idle.png', size: 32, variant: 'default' },
    { name: 'tray-recording.png', size: 32, variant: 'recording' },
    { name: 'tray-processing.png', size: 32, variant: 'processing' }
  ];

  for (const item of variants) {
    const rgba = renderVoiceFlowIcon(item.size, item.variant);
    const png = encodePng(item.size, item.size, rgba);
    fs.writeFileSync(path.join(ASSETS_DIR, item.name), png);
  }

  const icoSizes = [16, 32, 48, 64, 128, 256];
  const icoPngs = icoSizes.map((size) => ({
    size,
    buffer: encodePng(size, size, renderVoiceFlowIcon(size, 'default'))
  }));
  fs.writeFileSync(path.join(ASSETS_DIR, 'icon.ico'), encodeIco(icoPngs));
  console.log('Generated VoiceFlow AI icons in', ASSETS_DIR);
}

main();
