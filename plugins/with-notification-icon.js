const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const ICON_META_NAME = 'expo.modules.audio.NOTIFICATION_ICON';
const DENSITIES = [
  { folder: 'drawable-mdpi', size: 24 },
  { folder: 'drawable-hdpi', size: 36 },
  { folder: 'drawable-xhdpi', size: 48 },
  { folder: 'drawable-xxhdpi', size: 72 },
  { folder: 'drawable-xxxhdpi', size: 96 },
];
const ICON_NAME = 'ic_stat_playpal';
const LEGACY_ICON_NAMES = ['media_session_service_notification_ic_music_note'];
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const name = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([len, name, data, crcBuf]);
}
function decodeRgbaPng(buf) {
  let pos = 8;
  let width = 0;
  let height = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
    } else if (type === 'IDAT') {
      idat.push(data);
    }
    pos += len + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const rowBytes = width * 4;
  const rgba = Buffer.alloc(width * height * 4);
  const prev = Buffer.alloc(rowBytes);
  const cur = Buffer.alloc(rowBytes);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (rowBytes + 1)];
    const start = y * (rowBytes + 1) + 1;
    for (let i = 0; i < rowBytes; i++) {
      const x = raw[start + i];
      const a = i >= 4 ? cur[i - 4] : 0;
      const b = prev[i];
      const c = i >= 4 ? prev[i - 4] : 0;
      let v = x;
      if (filter === 1) v = (x + a) & 0xff;
      else if (filter === 2) v = (x + b) & 0xff;
      else if (filter === 3) v = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) v = (x + paeth(a, b, c)) & 0xff;
      cur[i] = v;
    }
    cur.copy(rgba, y * rowBytes);
    cur.copy(prev);
  }
  return { width, height, rgba };
}
function encodeRgbaPng(width, height, rgba) {
  const rowBytes = width * 4;
  const raw = Buffer.alloc(height * (rowBytes + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (rowBytes + 1)] = 0;
    rgba.copy(raw, y * (rowBytes + 1) + 1, y * rowBytes, (y + 1) * rowBytes);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}
function buildMonochromeNotificationPngs(sourcePngPath) {
  const { width, height, rgba } = decodeRgbaPng(fs.readFileSync(sourcePngPath));
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    minX = 0;
    minY = 0;
    maxX = width - 1;
    maxY = height - 1;
  }
  const span = Math.max(maxX - minX + 1, maxY - minY + 1);
  const box = span / 0.88;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const originX = cx - box / 2;
  const originY = cy - box / 2;
  return DENSITIES.map(({ folder, size }) => {
    const out = Buffer.alloc(size * size * 4);
    const scale = box / size;
    for (let dy = 0; dy < size; dy++) {
      const sy0 = Math.max(0, Math.floor(originY + dy * scale));
      const sy1 = Math.min(height, Math.ceil(originY + (dy + 1) * scale));
      for (let dx = 0; dx < size; dx++) {
        const sx0 = Math.max(0, Math.floor(originX + dx * scale));
        const sx1 = Math.min(width, Math.ceil(originX + (dx + 1) * scale));
        let sum = 0;
        let count = 0;
        for (let sy = sy0; sy < sy1; sy++) {
          for (let sx = sx0; sx < sx1; sx++) {
            sum += rgba[(sy * width + sx) * 4 + 3];
            count++;
          }
        }
        const alpha = count > 0 ? Math.min(255, Math.round(sum / count)) : 0;
        const idx = (dy * size + dx) * 4;
        if (alpha > 0) {
          out[idx] = 255;
          out[idx + 1] = 255;
          out[idx + 2] = 255;
          out[idx + 3] = alpha;
        }
      }
    }
    return { folder, data: encodeRgbaPng(size, size, out) };
  });
}
function withNotificationIcon(config) {
  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const resDir = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      const sourcePath = path.join(mod.modRequest.projectRoot, 'assets', 'images', 'icon-monochrome.png');
      const pngs = buildMonochromeNotificationPngs(sourcePath);
      const baseDrawable = path.join(resDir, 'drawable');
      const xmlPath = path.join(baseDrawable, `${ICON_NAME}.xml`);
      if (fs.existsSync(xmlPath)) await fs.promises.unlink(xmlPath);
      for (const { folder, data } of pngs) {
        const dir = path.join(resDir, folder);
        await fs.promises.mkdir(dir, { recursive: true });
        for (const legacy of LEGACY_ICON_NAMES) {
          const legacyPng = path.join(dir, `${legacy}.png`);
          if (fs.existsSync(legacyPng)) await fs.promises.unlink(legacyPng);
        }
        await fs.promises.writeFile(path.join(dir, `${ICON_NAME}.png`), data);
      }
      return mod;
    },
  ]);
  config = withAndroidManifest(config, (mod) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(
      application,
      ICON_META_NAME,
      '@drawable/ic_stat_playpal',
      'resource'
    );
    return mod;
  });
  return config;
}
module.exports = withNotificationIcon;