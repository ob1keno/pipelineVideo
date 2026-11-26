// «Что реально слышно в записи» — сырой транскрипт без сравнения со сценарием.
//
// Зачем отдельный инструмент: tools/voice-check.mjs сравнивает звук со script.json и при несовпадении
// пишет «услышано: (ничего)» — по этому нельзя понять, что в файле сказано. А нужно это регулярно:
// например, когда запись приходит по фразам отдельными файлами и надо понять, где какая фраза.
// Модель та же (sherpa-onnx + GigaAM v3 Russian, посимвольный CTC), логика разбора токенов та же.
//
// usage:
//   node tools/hear.mjs <файл|папка> [--model-dir models/sherpa-onnx-nemo-ctc-giga-am-v3-russian-2025-12-16]
//                        [--words]   показать ещё и границы слов
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const sherpa = require('sherpa-onnx-node');

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes(n);
const target = process.argv[2];
const modelDir = arg('--model-dir', 'models/sherpa-onnx-nemo-ctc-giga-am-v3-russian-2025-12-16');
const SR = 16000;

if (!target) { console.error('нужен файл или папка'); process.exit(1); }
const encoder = path.join(modelDir, 'model.int8.onnx');
const tokensFile = path.join(modelDir, 'tokens.txt');
for (const f of [encoder, tokensFile]) if (!fs.existsSync(f)) { console.error('нет модели: ' + f); process.exit(1); }

// --- аудио ---------------------------------------------------------------------
function readWav(file) {
  const raw = fs.readFileSync(file);
  let off = 12, dataOff = 44, dataLen = Math.max(0, raw.length - 44), sr = SR, ch = 1, bits = 16;
  while (off + 8 <= raw.length) {
    const id = raw.toString('ascii', off, off + 4);
    const size = raw.readUInt32LE(off + 4);
    if (id === 'fmt ') { ch = raw.readUInt16LE(off + 10); sr = raw.readUInt32LE(off + 12); bits = raw.readUInt16LE(off + 22); }
    if (id === 'data') { dataOff = off + 8; dataLen = Math.min(size, raw.length - dataOff); break; }
    off += 8 + size + (size % 2);
  }
  if (bits !== 16) throw new Error('только 16-битный PCM WAV: ' + file);
  const frames = Math.floor(dataLen / 2 / ch);
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i++) out[i] = raw.readInt16LE(dataOff + i * 2 * ch) / 32768;
  return { samples: out, sr };
}
function resample(samples, sr, to = SR) {
  if (sr === to) return samples;
  const n = Math.floor((samples.length * to) / sr);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * sr) / to, i0 = Math.floor(x), i1 = Math.min(samples.length - 1, i0 + 1);
    out[i] = samples[i0] + (samples[i1] - samples[i0]) * (x - i0);
  }
  return out;
}
let tmpDir = null;
function decodeWithFfmpeg(file) {
  return new Promise(resolve => {
    if (!tmpDir) tmpDir = fs.mkdtempSync(path.join(process.env.TEMP || '.', 'hear-'));
    const wav = path.join(tmpDir, 'd.wav');
    let p;
    try { p = spawn('ffmpeg', ['-y', '-v', 'error', '-i', file, '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le', wav], { stdio: ['ignore', 'ignore', 'inherit'] }); }
    catch (e) { resolve({ error: e.message }); return; }
    p.on('error', e => resolve({ error: e.message }));
    p.on('close', code => {
      if (code !== 0 || !fs.existsSync(wav)) { resolve({ error: 'ffmpeg не прочитал ' + path.basename(file) }); return; }
      try { const w = readWav(wav); resolve({ samples: resample(w.samples, w.sr) }); } catch (e) { resolve({ error: e.message }); }
    });
  });
}
async function loadAudio(file) {
  if (/\.wav$/i.test(file)) {
    try { const w = readWav(file); return { samples: resample(w.samples, w.sr) }; } catch { /* к ffmpeg */ }
  }
  return decodeWithFfmpeg(file);
}

// --- распознавание --------------------------------------------------------------
const recognizer = new sherpa.OfflineRecognizer({
  featConfig: { sampleRate: SR, featureDim: 80 },
  modelConfig: {
    nemoCtc: { model: encoder }, tokens: tokensFile,
    numThreads: Math.max(2, Math.min(4, (process.env.NUMBER_OF_PROCESSORS | 0) || 4)),
    provider: 'cpu', debug: false,
  },
});
function recognise(samples) {
  const stream = recognizer.createStream();
  stream.acceptWaveform({ samples, sampleRate: SR });
  recognizer.decode(stream);
  const r = recognizer.getResult(stream);
  const toks = r.tokens || [], ts = r.timestamps || [];
  const words = [];
  let cur = null, last = 0;
  const flush = end => { if (cur) { cur.end = Math.max(end, cur.start + 0.04); words.push(cur); cur = null; } };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i], time = ts[i] ?? last; last = time;
    if (t === ' ' || t === '▁') { flush(time); continue; }
    if (/^<.*>$/.test(t)) continue;
    if (!cur) cur = { w: '', start: time };
    cur.w += t;
  }
  flush(last + 0.05);
  return { text: (r.text || '').trim(), words };
}

// --- обход файлов ---------------------------------------------------------------
const files = [];
const st = fs.statSync(target);
if (st.isDirectory()) {
  for (const f of fs.readdirSync(target).sort()) {
    if (/\.(wav|mp3|m4a|ogg|flac)$/i.test(f)) files.push(path.join(target, f));
  }
} else files.push(target);

let n = 0;
for (const f of files) {
  const a = await loadAudio(f);
  if (a.error) { console.log(`${path.basename(f)}: ошибка чтения — ${a.error}`); continue; }
  const r = recognise(a.samples);
  const dur = (a.samples.length / SR).toFixed(2);
  n++;
  console.log(`[${String(n).padStart(2, '0')}] ${path.basename(f)}  ${dur} с`);
  console.log(`     ${r.text || '(ничего не разобрано)'}`);
  if (flag('--words') && r.words.length) {
    console.log('     ' + r.words.map(w => `${w.w}(${w.start.toFixed(2)}–${w.end.toFixed(2)})`).join(' '));
  }
}
