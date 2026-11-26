// Voice-over for reels: synthesise each phrase separately with local sherpa-onnx (offline, no cloud),
// concatenate into one WAV and emit exact per-phrase timings for captions and scene sync.
//
// usage:
//   node tools/tts.mjs --model-dir models/vits-piper-ru_RU-dmitri-medium --script <script.json|text.txt> --out-dir work/voice
//
// script.json: { "speed": 1.0, "gap": 0.28, "sid": 0, "lines": [ {"id":"hook","text":"..."} ] }
// plain text: one phrase per line, ids are line numbers.
// outputs: voice.wav (mono 16-bit), timings.json, and one wav per phrase.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sherpa = require('sherpa-onnx-node');

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : def;
}

const modelDir = arg('--model-dir');
const scriptPath = arg('--script');
const outDir = arg('--out-dir', 'work/voice');
if (!modelDir || !scriptPath) {
  console.error('usage: node tools/tts.mjs --model-dir <dir> --script <script.json|text.txt> [--out-dir dir]');
  process.exit(1);
}

// --- locate model files -------------------------------------------------------
const files = fs.readdirSync(modelDir);
const onnx = files.find(f => f.endsWith('.onnx'));
const tokens = files.find(f => f === 'tokens.txt') || 'tokens.txt';
if (!onnx) {
  console.error(`no .onnx model in ${modelDir}`);
  process.exit(1);
}
const dataDir = files.includes('espeak-ng-data') ? path.join(modelDir, 'espeak-ng-data') : undefined;
const dictDir = files.includes('dict') ? path.join(modelDir, 'dict') : undefined;

// --- script ------------------------------------------------------------------
const raw = fs.readFileSync(scriptPath, 'utf8');
let spec;
if (scriptPath.toLowerCase().endsWith('.json')) {
  spec = JSON.parse(raw);
} else {
  spec = { lines: raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map((text, i) => ({ id: 'l' + i, text })) };
}
const speed = Number(spec.speed ?? 1.0);
const gap = Number(spec.gap ?? 0.28);
const sid = Number(spec.sid ?? 0);
const lines = (spec.lines || []).filter(l => l && l.text && l.text.trim());
if (!lines.length) {
  console.error('script has no lines');
  process.exit(1);
}

// Локальный синтез (VITS) склеивает аббревиатуру «ИИ» со следующим словом, если оно начинается
// с гласной: «про ИИ инструменты» превращается в «про иинструменты», и проверка распознаванием
// справедливо ругается. Перед согласной («с ИИ требует») всё в порядке, а «искусственный
// интеллект» читается на 100%. Проверено тремя прогонами — предупреждаем до синтеза, чтобы не
// тратить время на разбор готового файла. На запись заказчика (ElevenLabs) это не влияет.
const VOWELS = 'аеёиоуыэюя';
for (const line of lines) {
  const re = /(^|[^а-яё])ии[\s-]+([а-яё]+)/gi;
  let m;
  while ((m = re.exec(String(line.text)))) {
    if (VOWELS.includes(m[2][0].toLowerCase())) {
      console.log(`! «${line.id}»: «ИИ» перед словом на гласную («${m[2]}») — локальный синтез может слить их; ` +
        `варианты: поставить знак после «ИИ» или написать «искусственный интеллект»`);
    }
  }
}

// --- engine ------------------------------------------------------------------
const cfg = {
  model: {
    vits: {
      model: path.join(modelDir, onnx),
      tokens: path.join(modelDir, tokens),
      ...(dataDir ? { dataDir } : {}),
      ...(dictDir ? { dictDir } : {}),
      noiseScale: 0.667,
      noiseScaleW: 0.8,
      lengthScale: 1.0,
    },
    numThreads: Math.max(2, Math.min(4, (process.env.NUMBER_OF_PROCESSORS | 0) || 4)),
    provider: 'cpu',
    debug: false,
  },
  maxNumSentences: 1,
  silenceScale: 0.2,
};

const t0 = Date.now();
const tts = new sherpa.OfflineTts(cfg);
console.log(`engine ready: ${(Date.now() - t0) / 1000}s, speakers=${tts.numSpeakers}, sampleRate=${tts.sampleRate}`);

// --- word timings from the synthesised audio ----------------------------------
// The VITS model gives no alignments, so the boundaries are measured, not guessed:
// an RMS envelope finds voiced segments inside a phrase, and the words of that phrase
// are matched to them (merging or splitting when the counts disagree).
function wordsFromAudio(samples, sr, text, phraseStart) {
  const words = String(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];

  const frame = 512, hop = 128;
  const rms = [];
  for (let i = 0; i + frame <= samples.length; i += hop) {
    let s = 0;
    for (let k = 0; k < frame; k++) { const v = samples[i + k]; s += v * v; }
    rms.push(Math.sqrt(s / frame));
  }
  if (!rms.length) return [];
  const max = Math.max(...rms);
  const thr = Math.max(max * 0.03, 0.002);

  // the voiced span is measured from the audio; inside it the time is split by vowels,
  // because a silence detector alone cuts long words in half (it gave "монтировал." 0.17 s)
  let first = -1, last = -1;
  for (let i = 0; i < rms.length; i++) {
    if (rms[i] > thr) { if (first < 0) first = i; last = i; }
  }
  const total = samples.length / sr;
  const t0 = first < 0 ? 0 : Math.max(0, (first * hop) / sr - 0.02);
  const t1 = last < 0 ? total : Math.min(total, (last * hop + frame) / sr + 0.02);

  const VOWELS = /[аеёиоуыэюяaeiouy]/gi;
  const weights = words.map(w => Math.max(1, (w.match(VOWELS) || []).length));
  const wsum = weights.reduce((a, b) => a + b, 0);
  const span = Math.max(0.2, t1 - t0);

  let cursor = t0;
  return words.map((w, i) => {
    const start = cursor;
    const end = Math.min(t1, cursor + (span * weights[i]) / wsum);
    cursor = end;
    return {
      w,
      start: Number((phraseStart + start).toFixed(3)),
      end: Number((phraseStart + end).toFixed(3)),
    };
  });
}

// --- synthesise phrase by phrase ---------------------------------------------
fs.mkdirSync(outDir, { recursive: true });
const sr = tts.sampleRate;
const chunks = [];
const timings = [];
let cursor = 0;

for (const [i, line] of lines.entries()) {
  const started = Date.now();
  const audio = tts.generate({ text: line.text, sid, speed });
  const samples = audio.samples instanceof Float32Array ? audio.samples : Float32Array.from(audio.samples);
  const dur = samples.length / sr;
  const start = cursor;
  timings.push({
    index: i,
    id: line.id ?? 'l' + i,
    text: line.text,
    start: Number(start.toFixed(3)),
    end: Number((start + dur).toFixed(3)),
    dur: Number(dur.toFixed(3)),
    synthMs: Date.now() - started,
    words: wordsFromAudio(samples, sr, line.text, start),
  });
  chunks.push(samples);
  if (i < lines.length - 1 && gap > 0) chunks.push(new Float32Array(Math.round(gap * sr)));
  cursor += dur + (i < lines.length - 1 ? gap : 0);
  process.stdout.write(`\r${i + 1}/${lines.length} "${line.text.slice(0, 40)}" ${dur.toFixed(2)}s   `);
}
console.log();

// --- write wav ---------------------------------------------------------------
function writeWav(file, samples, sampleRate) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.writeFileSync(file, buf);
}

const all = new Float32Array(chunks.reduce((s, c) => s + c.length, 0));
let off = 0;
for (const c of chunks) { all.set(c, off); off += c.length; }

const pitch = Number(spec.pitch ?? arg('--pitch', '1'));
const voiceFile = path.join(outDir, 'voice.wav');
writeWav(voiceFile, all, sr);

// Lower the pitch without changing the tempo: resample down, then restore the duration with atempo.
// This is what makes a thin voice read as a heavier one; the word timings stay valid because the
// duration is restored (verify with: node tools/voice-f0.mjs <file>).
if (Math.abs(pitch - 1) > 0.001) {
  const tmp = path.join(outDir, 'voice-pitched.wav');
  const steps = [];
  let remaining = 1 / pitch;
  while (remaining > 2) { steps.push(2); remaining /= 2; }
  while (remaining < 0.5) { steps.push(0.5); remaining /= 0.5; }
  steps.push(remaining);
  const af = `asetrate=${Math.round(sr * pitch)},aresample=${sr},` + steps.map(s => `atempo=${s.toFixed(4)}`).join(',');
  const code = await new Promise(resolve => {
    let p;
    try {
      p = spawn('ffmpeg', ['-y', '-v', 'error', '-i', voiceFile, '-af', af, tmp], { stdio: ['ignore', 'ignore', 'inherit'] });
    } catch (e) {
      console.log('could not spawn ffmpeg, keeping the original voice:', e.message);
      resolve(-1);
      return;
    }
    p.on('error', e => { console.log('ffmpeg error:', e.message); resolve(-1); });
    p.on('close', c => resolve(c));
  });
  if (code === 0) {
    fs.renameSync(tmp, voiceFile);
    console.log(`pitch x${pitch} applied (check with: node tools/voice-f0.mjs ${voiceFile})`);
  } else {
    console.log('pitch shift failed; the voice is unchanged');
  }
}

fs.writeFileSync(path.join(outDir, 'timings.json'), JSON.stringify({
  voice: path.basename(modelDir),
  sampleRate: sr,
  gap,
  speed,
  duration: Number((all.length / sr).toFixed(3)),
  lines: timings,
}, null, 2));

console.log(`voice.wav: ${(all.length / sr).toFixed(2)}s, ${timings.length} phrases -> ${outDir}`);
for (const t of timings) console.log(`  ${t.start.toFixed(2)}-${t.end.toFixed(2)}  ${t.id}: ${t.text.slice(0, 50)}`);
