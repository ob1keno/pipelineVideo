// Одноразовая миграция: разложить уже существующий voice.wav по фразному кэшу,
// чтобы не платить за повторную генерацию того, что уже собрано.
//
// usage: node tools/voice-migrate-cache.mjs --dir work/048-pnp/voice-el --script reels/001-demo/script.json
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const dir = arg('--dir');
const scriptPath = arg('--script');
if (!dir || !scriptPath) {
  console.error('usage: node tools/voice-migrate-cache.mjs --dir work/<reel>/voice-el --script reels/<reel>/script.json');
  process.exit(2);
}

const timings = JSON.parse(fs.readFileSync(path.join(dir, 'timings.json'), 'utf8'));
const voiceFile = path.join(dir, 'voice.wav');
const raw = fs.readFileSync(voiceFile);

function readWav(buf) {
  let off = 12, dataOff = 44, dataLen = buf.length - 44;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (id === 'data') { dataOff = off + 8; dataLen = Math.min(size, buf.length - dataOff); break; }
    off += 8 + size + (size % 2);
  }
  const n = Math.floor(dataLen / 2);
  const samples = new Float32Array(n);
  for (let k = 0; k < n; k++) samples[k] = buf.readInt16LE(dataOff + k * 2) / 32768;
  return { samples, sampleRate: timings.sampleRate || 22050 };
}

function writeWav(file, samples, sampleRate) {
  const n = samples.length;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sampleRate, 24); b.writeUInt32LE(sampleRate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  fs.writeFileSync(file, b);
}

const { samples, sampleRate } = readWav(raw);
const cache = path.join(dir, 'cache');
fs.mkdirSync(cache, { recursive: true });

let saved = 0;
for (const line of timings.lines) {
  const h = crypto.createHash('sha1').update(JSON.stringify({
    text: line.text,
    voiceId: timings.voiceId,
    modelId: timings.model,
    pitch: 1,
    stability: 0.5, similarity: 0.75, style: 0.0,
  })).digest('hex').slice(0, 16);

  const a = Math.round(line.start * sampleRate);
  const b = Math.round(line.end * sampleRate);
  const slice = samples.slice(a, b);
  writeWav(path.join(cache, h + '.wav'), slice, sampleRate);

  // слова внутри фразы: из общего таймлайна в локальный
  const words = (line.words || []).map(w => ({
    w: w.w,
    start: Number((w.start - line.start).toFixed(3)),
    end: Number((w.end - line.start).toFixed(3)),
  }));
  fs.writeFileSync(path.join(cache, h + '.json'), JSON.stringify({ dur: slice.length / sampleRate, words }, null, 1));
  saved++;
}
console.log(`в кэш разложено ${saved} фраз → ${cache}`);
