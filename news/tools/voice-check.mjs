// Check what is actually IN a voice recording, before it is rendered into a reel.
//
// Why this exists: tools/voice-import.mjs recovers phrase boundaries from pauses but takes the
// word timings from script.json, so if the recording says something else, the captions silently
// disagree with the speech. A report of the form "all six phrases matched by first and last word"
// is worthless in that case, because those words were printed from the script, not from the sound.
// This tool closes that hole: it recognises the audio locally (sherpa-onnx + GigaAM v3 Russian,
// character-level CTC) and diffs the recognised words against the script, phrase by phrase.
//
// usage:
//   node tools/voice-check.mjs --voice work/003/voice/voice.wav --script reels/001-demo-demo/script.json \
//        [--timings work/003/voice/timings.json] [--model-dir models/sherpa-onnx-nemo-ctc-giga-am-v3-russian-2025-12-16] \
//        [--min 0.85] [--report out/voice-check.txt] [--json] [--quiet]
//
//   --voice <dir>   one file per phrase (01.mp3, 02.mp3, ... or sorted names) — exact comparison per phrase
//   --voice <file>  one continuous take — words are aligned to the script as a whole, then attributed to phrases
//
// Exit codes: 0 = the recording says what the script says; 2 = it does not; 1 = could not check.
//
// What is deliberately NOT scored (reported separately, so the number cannot be accused of being
// rigged): words containing Latin letters or digits — the Russian model has no tokens for them, so
// it cannot be blamed for missing them.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const sherpa = require('sherpa-onnx-node');

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes(n);

const DEFAULT_MODEL = 'models/sherpa-onnx-nemo-ctc-giga-am-v3-russian-2025-12-16';
const voicePath = arg('--voice');
const scriptPath = arg('--script');
const timingsPath = arg('--timings');
const modelDir = arg('--model-dir', DEFAULT_MODEL);
const min = Number(arg('--min', '0.85'));
const phraseSlack = Number(arg('--phrase-slack', '0.15'));
const asJson = flag('--json');
const quiet = flag('--quiet');
const writeWordTimings = flag('--write-word-timings');
const SR = 16000;

if (!voicePath || !scriptPath) {
  console.error('нужны --voice <файл|папка> и --script <script.json>');
  process.exit(1);
}
const encoder = path.join(modelDir, 'model.int8.onnx');
const tokensFile = path.join(modelDir, 'tokens.txt');
for (const f of [encoder, tokensFile]) {
  if (!fs.existsSync(f)) { console.error('нет модели: ' + f + '\n(скачать: см. README, раздел «Проверка озвучки»)'); process.exit(1); }
}

const spec = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));
const lines = (spec.lines || []).filter(l => l && l.text && String(l.text).trim());
if (!lines.length) { console.error('в сценарии нет строк'); process.exit(1); }

// --- text normalisation -------------------------------------------------------
// Only what is spoken is compared: case, ё/е, punctuation and dashes are not pronunciation.
function normWord(w) {
  let s = String(w).toLowerCase().replace(/ё/g, 'е');
  s = s.replace(/[^0-9a-zа-я]/g, '');
  return s;
}
// A word with Latin letters or digits cannot be verified by a Russian character-level model.
const checkable = w => /^[а-я]+$/.test(normWord(w));

// Words are split on spaces AND on hyphens/dashes: "телеграм-канале" and "телеграм канале" are the
// same two spoken words, and the model writes them with a space. Splitting both sides keeps that
// from turning into a false divergence. Pure punctuation ("—", "…") is not a word at all and is
// dropped, rather than being reported as "unverifiable".
function splitWords(text) {
  return String(text)
    .split(/[\s\u002d\u2010-\u2015]+/)
    .filter(Boolean)
    .map(raw => ({ raw, n: normWord(raw), ok: checkable(raw) }))
    .filter(w => /[0-9a-zа-я]/.test(w.n));
}

// --- audio in -----------------------------------------------------------------
// ffmpeg is used only when it must be (mp3/m4a/ogg); a WAV is read and resampled in-process,
// because spawn('ffmpeg') occasionally refuses in this sandbox.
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
  if (bits !== 16) throw new Error('поддерживается только 16-битный PCM WAV: ' + file);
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
    const x = (i * sr) / to;
    const i0 = Math.floor(x), i1 = Math.min(samples.length - 1, i0 + 1);
    out[i] = samples[i0] + (samples[i1] - samples[i0]) * (x - i0);
  }
  return out;
}

function decodeWithFfmpeg(file, tmpDir) {
  return new Promise(resolve => {
    const wav = path.join(tmpDir, 'decoded.wav');
    let p;
    try { p = spawn('ffmpeg', ['-y', '-v', 'error', '-i', file, '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le', wav], { stdio: ['ignore', 'ignore', 'inherit'] }); }
    catch (e) { resolve({ error: 'ffmpeg не запускается: ' + e.message }); return; }
    p.on('error', e => resolve({ error: 'ffmpeg не запускается: ' + e.message }));
    p.on('close', code => {
      if (code !== 0 || !fs.existsSync(wav)) { resolve({ error: 'ffmpeg не прочитал ' + path.basename(file) }); return; }
      try { const w = readWav(wav); resolve({ samples: resample(w.samples, w.sr) }); }
      catch (e) { resolve({ error: e.message }); }
    });
  });
}

let tmpDir = null;
async function loadAudio(file) {
  if (/\.wav$/i.test(file)) {
    try { const w = readWav(file); return { samples: resample(w.samples, w.sr), via: 'wav' }; }
    catch (e) { /* fall through to ffmpeg */ }
  }
  if (!tmpDir) { tmpDir = fs.mkdtempSync(path.join(process.env.TEMP || '.', 'voice-check-')); }
  const r = await decodeWithFfmpeg(file, tmpDir);
  if (r.error) return r;
  return { samples: r.samples, via: 'ffmpeg' };
}

// --- recognition --------------------------------------------------------------
const cfg = {
  featConfig: { sampleRate: SR, featureDim: 80 },
  modelConfig: {
    nemoCtc: { model: encoder },
    tokens: tokensFile,
    numThreads: Math.max(2, Math.min(4, (process.env.NUMBER_OF_PROCESSORS | 0) || 4)),
    provider: 'cpu',
    debug: false,
  },
};
const tEngine = Date.now();
const recognizer = new sherpa.OfflineRecognizer(cfg);

// Character-level CTC: a word ends at a space token; its end is when the next word starts.
function recognise(samples) {
  const stream = recognizer.createStream();
  stream.acceptWaveform({ samples, sampleRate: SR });
  recognizer.decode(stream);
  const r = recognizer.getResult(stream);
  const toks = r.tokens || [], ts = r.timestamps || [];
  const words = [];
  let cur = null;
  const flush = end => { if (cur) { cur.end = Math.max(end, cur.start + 0.04); words.push(cur); cur = null; } };
  let last = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const time = ts[i] ?? last;
    last = time;
    if (t === ' ' || t === '▁') { flush(time); continue; }
    if (/^<.*>$/.test(t)) continue;
    if (!cur) cur = { w: '', start: time };
    cur.w += t;
  }
  flush(last + 0.05);
  return { text: r.text || '', raw: words };
}

const prepared = words => words.map(x => ({ ...x, n: normWord(x.w) })).filter(x => x.n);

// --- alignment ----------------------------------------------------------------
// Levenshtein on words with a backtrace, so a divergence can be pointed at precisely.
function align(a, b) {
  const n = a.length, m = b.length;
  const d = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1].n === b[j - 1].n ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    }
  }
  const ops = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1].n === b[j - 1].n ? 0 : 1)) {
      ops.push({ op: a[i - 1].n === b[j - 1].n ? '=' : '~', exp: a[i - 1], got: b[j - 1] });
      i--; j--;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      ops.push({ op: '-', exp: a[i - 1], got: null });
      i--;
    } else {
      ops.push({ op: '+', exp: null, got: b[j - 1] });
      j--;
    }
  }
  ops.reverse();
  return { dist: d[n][m], ops };
}

// --- per-phrase scoring -------------------------------------------------------
function scorePhrases(expectedByPhrase, gotWords, lineTexts) {
  const flat = [];
  expectedByPhrase.forEach((words, p) => words.forEach(w => flat.push({ ...w, p })));
  const { dist, ops } = align(flat, gotWords);

  const stat = expectedByPhrase.map((words, p) => ({ p, id: lines[p].id ?? 'l' + p, text: lineTexts[p], expected: words.length, got: 0, err: 0, diffs: [] }));
  let ei = 0;
  for (const o of ops) {
    const pi = o.exp ? o.exp.p : (ei < flat.length ? flat[ei].p : stat.length - 1);
    const s = stat[pi] ?? stat[stat.length - 1];
    if (o.op === '=') { s.got++; ei++; continue; }
    s.err++;
    if (o.op === '+') { s.got++; s.diffs.push({ kind: 'лишнее', got: o.got.w, at: ei }); }
    else if (o.op === '-') { s.diffs.push({ kind: 'пропущено', exp: o.exp.raw, at: ei }); ei++; }
    else { s.got++; s.diffs.push({ kind: 'не то', exp: o.exp.raw, got: o.got.w, at: ei, t: Number(o.got.start.toFixed(2)) }); ei++; }
  }
  const totalExpected = flat.length, totalGot = gotWords.length;
  const similarity = 1 - dist / Math.max(1, Math.max(totalExpected, totalGot));
  for (const s of stat) {
    const denom = Math.max(1, Math.max(s.expected, s.got));
    s.sim = Math.max(0, 1 - s.err / denom);
  }
  return { stat, similarity, dist, totalExpected, totalGot, ops };
}

// --- reports ------------------------------------------------------------------
function fmtTime(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

function humanReport(ctx) {
  const L = [];
  const { mode, model, phrases, overall, unchecked, duration, worst, engineSeconds } = ctx;
  L.push('ПРОВЕРКА ОЗВУЧКИ — что реально слышно в записи');
  L.push('='.repeat(72));
  L.push(`режим:        ${mode === 'dir' ? 'по файлу на фразу' : 'один непрерывный файл'}`);
  L.push(`запись:       ${ctx.source} (${duration.toFixed(2)} с)`);
  L.push(`сценарий:     ${ctx.script}`);
  L.push(`модель:       ${model} (загрузилась за ${engineSeconds.toFixed(1)} с)`);
  L.push(`итог:         сходство ${(overall * 100).toFixed(1)}% (порог ${(min * 100).toFixed(0)}%), хуже всех фраза ${worst ? `«${worst.id}» ${(worst.sim * 100).toFixed(0)}%` : '—'}`);
  L.push(`вердикт:      ${ctx.ok ? 'СОВПАДАЕТ — титры можно строить по сценарию' : 'НЕ СОВПАДАЕТ — титры разойдутся с речью'}`);
  L.push('');
  for (const p of phrases) {
    const mark = p.sim >= min ? 'ок  ' : p.sim >= min - phraseSlack ? 'флаг' : 'БЕДА';
    L.push(`[${mark}] ${p.id}  сходство ${(p.sim * 100).toFixed(0)}%  слов: в сценарии ${p.expected}, услышано ${p.got}`);
    L.push(`        сценарий: ${p.text}`);
    L.push(`        услышано: ${p.heardText || '(ничего)'}`);
    for (const d of p.diffs.slice(0, 12)) {
      if (d.kind === 'не то') L.push(`        - на слове ${d.at + 1}: в сценарии «${d.exp}», услышано «${d.got}»${d.t !== undefined ? ` (~${fmtTime(d.t)})` : ''}`);
      else if (d.kind === 'пропущено') L.push(`        - слово ${d.at + 1} «${d.exp}» в записи не найдено`);
      else L.push(`        - лишнее слово «${d.got}» (перед словом ${d.at + 1})`);
    }
    if (p.diffs.length > 12) L.push(`        … ещё ${p.diffs.length - 12} расхождений`);
    L.push('');
  }
  if (unchecked.length) {
    L.push(`Не проверялось (${unchecked.length}) — в этих словах есть латиница или цифры, у русской`);
    L.push('посимвольной модели нет для них токенов. Это не ошибка записи, но и не подтверждение:');
    L.push('  ' + unchecked.map(u => `«${u.raw}» (${u.phrase})`).join(', '));
    L.push('');
  }
  L.push('Напоминание: смысл проверки — поймать запись, прочитанную не по сценарию. Совпадение');
  L.push('слов не доказывает совпадение интонации и пауз.');
  return L.join('\n');
}

// --- measured word boundaries --------------------------------------------------
// Captions once disagreed with the voice, and spreading words inside a phrase by vowel count is off
// by about 0.1 s. The recogniser gives a timestamp per character, so the word boundaries can be
// MEASURED instead of guessed. --write-word-timings replaces start/end in timings.json with measured
// ones; words the recording does not contain (and words that cannot be checked at all) are
// interpolated between their measured neighbours, so the caption highlight never jumps backwards.
function applyMeasured(lineWords, anchors, line) {
  if (!anchors || !anchors.size) return null;
  const spots = [];                                     // index in lineWords of every checkable word
  lineWords.forEach((w, i) => { if (checkable(w.w)) spots.push(i); });
  const known = new Map();
  spots.forEach((li, k) => { const a = anchors.get(k); if (a) known.set(li, a); });
  if (!known.size) return null;

  const out = lineWords.map(w => ({ w: w.w, start: w.start, end: w.end }));
  for (const [li, a] of known) { out[li].start = a.start; out[li].end = a.end; }

  const idxs = [...known.keys()].sort((a, b) => a - b);
  const D = 0.28;                                       // fallback slot for unmeasured neighbours
  for (let li = 0; li < out.length; li++) {
    if (known.has(li)) continue;
    const before = [...idxs].reverse().find(x => x < li);
    const after = idxs.find(x => x > li);
    if (before !== undefined && after !== undefined) {
      const t0 = known.get(before).end, t1 = known.get(after).start;
      const span = Math.max(0.12, t1 - t0), local = (li - before) / (after - before);
      out[li].start = t0 + span * Math.max(0, local - 0.5);
      out[li].end = out[li].start + Math.max(0.08, span / (after - before) * 0.9);
    } else if (before !== undefined) {
      out[li].start = known.get(before).end + (li - before - 1) * D;
      out[li].end = out[li].start + D * 0.9;
    } else if (after !== undefined) {
      out[li].end = known.get(after).start - (after - li - 1) * D;
      out[li].start = out[li].end - D * 0.9;
    }
  }
  for (let i = 1; i < out.length; i++) {
    if (out[i].start < out[i - 1].end) out[i].start = out[i - 1].end;
    if (out[i].end < out[i].start + 0.06) out[i].end = out[i].start + 0.06;
  }
  return out.map(o => ({ w: o.w, start: Number(o.start.toFixed(3)), end: Number(o.end.toFixed(3)) }));
}

// --- run ----------------------------------------------------------------------
const source = path.resolve(voicePath);
const inputs = [];
let mode = 'file';
if (fs.existsSync(source) && fs.statSync(source).isDirectory()) {
  mode = 'dir';
  const files = fs.readdirSync(source)
    .filter(f => /\.(mp3|wav|m4a|ogg|opus|flac|aac)$/i.test(f))
    .sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
  if (files.length !== lines.length) {
    console.error(`в папке ${files.length} файлов, а в сценарии ${lines.length} строк — сравнение по фразам невозможно`);
    process.exit(2);
  }
  for (const f of files) inputs.push(path.join(source, f));
} else if (fs.existsSync(source)) {
  inputs.push(source);
} else {
  console.error('нет такого файла или папки: ' + source);
  process.exit(1);
}

let duration = 0;
let phraseResult;
let unchecked = [];
const matchByPhrase = [];      // phrase index -> Map(checkable word index -> measured {start,end})

try {
  if (mode === 'dir') {
    // Файлы по фразам СКЛЕИВАЮТСЯ и распознаются одним потоком — так же, как их склеивает
    // voice-import. Причина: на отдельных коротких файлах у модели нет контекста, и она слышит
    // «выпад» вместо «выпадает.», «новая» вместо «новое» — проверка ругалась бы на верную запись
    // (замерено: сходство по фразе падало до 25%). Тишина до и между фразами возвращает контекст.
    const GAP = 0.35, PAD = 0.3;
    const chunks = [new Float32Array(Math.round(PAD * SR))];
    const starts = [], durs = [];
    for (const file of inputs) {
      const a = await loadAudio(file);
      if (a.error) { console.error(a.error); process.exit(1); }
      starts.push(chunks.reduce((s, c) => s + c.length, 0) / SR);
      durs.push(a.samples.length / SR);
      duration += a.samples.length / SR;
      chunks.push(a.samples);
      chunks.push(new Float32Array(Math.round(GAP * SR)));
    }
    const all = new Float32Array(chunks.reduce((s, c) => s + c.length, 0));
    { let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; } }
    const heardAll = prepared(recognise(all).raw);

    // Слова каждой фразы — по времени внутри своего куска, в локальной шкале фразы
    // (voice-import собирает склейку с тем же порядком, а сдвиг на начало фразы добавляется
    // при записи измеренных границ, поэтому разница в величине паузы здесь не накапливается).
    const perPhrase = starts.map((st, i) => {
      const mine = heardAll
        .filter(w => w.start >= st - 0.15 && w.start < st + durs[i] + 0.25)
        .map(w => ({ ...w, start: Number((w.start - st).toFixed(3)), end: Number((w.end - st).toFixed(3)) }));
      return { line: i, words: mine, text: mine.map(w => w.w).join(' '), dur: durs[i] };
    });
    const expectedByPhrase = lines.map(l => splitWords(l.text).filter(w => w.ok));
    unchecked = lines.flatMap((l, i) => splitWords(l.text).filter(w => !w.ok).map(w => ({ raw: w.raw, phrase: l.id ?? 'l' + i })));
    const allExpected = expectedByPhrase.flat();
    const allGot = perPhrase.flatMap(x => x.words);
    const { dist } = align(allExpected, allGot);
    const overall = 1 - dist / Math.max(1, Math.max(allExpected.length, allGot.length));
    const stat = expectedByPhrase.map((words, p) => {
      const { dist: d2, ops } = align(words, perPhrase[p].words);
      const diffs = [];
      let ei = 0;
      for (const o of ops) {
        if (o.op === '=') { matchByPhrase[p] = (matchByPhrase[p] ?? new Map()).set(ei, { start: o.got.start, end: o.got.end }); ei++; continue; }
        if (o.op === '+') diffs.push({ kind: 'лишнее', got: o.got.w, at: ei });
        else if (o.op === '-') { diffs.push({ kind: 'пропущено', exp: o.exp.raw, at: ei }); ei++; }
        else {
          // «не то» — слово всё равно произнесено в этом месте, значит границу можно измерить
          matchByPhrase[p] = (matchByPhrase[p] ?? new Map()).set(ei, { start: o.got.start, end: o.got.end });
          diffs.push({ kind: 'не то', exp: o.exp.raw, got: o.got.w, at: ei, t: Number(o.got.start.toFixed(2)) });
          ei++;
        }
      }
      const denom = Math.max(1, Math.max(words.length, perPhrase[p].words.length));
      return {
        id: lines[p].id ?? 'l' + p, text: lines[p].text, expected: words.length, got: perPhrase[p].words.length,
        sim: Math.max(0, 1 - d2 / denom), diffs, heardText: perPhrase[p].text,
      };
    });
    phraseResult = { stat, similarity: overall, dist };
  } else {
    const a = await loadAudio(inputs[0]);
    if (a.error) { console.error(a.error); process.exit(1); }
    duration = a.samples.length / SR;
    const r = recognise(a.samples);
    const got = prepared(r.raw);
    const wordsByPhrase = lines.map(l => splitWords(l.text));
    unchecked = wordsByPhrase.flatMap((ws, i) => ws.filter(w => !w.ok).map(w => ({ raw: w.raw, phrase: lines[i].id ?? 'l' + i })));
    const expectedByPhrase = wordsByPhrase.map(ws => ws.filter(w => w.ok));
    const scored = scorePhrases(expectedByPhrase, got, lines.map(l => l.text));
    // attribute the recognised words to phrases, for the "услышано" line of each phrase
    let gi = 0;
    const heard = lines.map(() => []);
    let ei = 0;
    const flat = [];
    expectedByPhrase.forEach((words, p) => words.forEach(w => flat.push({ ...w, p })));
    for (const o of scored.ops) {
      const pi = o.exp ? o.exp.p : (ei < flat.length ? flat[ei].p : lines.length - 1);
      if (o.got) heard[pi].push(o.got.w);
      if (o.op !== '+') ei++;
    }
    scored.stat.forEach((s, p) => { s.heardText = heard[p].join(' '); });

    // index of every expected word inside its phrase, for the measured boundaries
    const counts = lines.map(() => 0);
    for (const o of scored.ops) {
      if (o.op === '+') continue;
      const p = o.exp ? o.exp.p : lines.length - 1;
      const idx = counts[p]++;
      if (o.op === '=' || o.op === '~') {
        matchByPhrase[p] = (matchByPhrase[p] ?? new Map()).set(idx, { start: o.got.start, end: o.got.end });
      }
    }
    phraseResult = scored;
  }
} catch (e) {
  console.error('проверка не удалась: ' + (e && e.message ? e.message : e));
  process.exit(1);
} finally {
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
}

const worst = phraseResult.stat.reduce((m, s) => (m === null || s.sim < m.sim ? s : m), null);
const allPhrasesOk = phraseResult.stat.every(s => s.sim >= min - phraseSlack);
const ok = phraseResult.similarity >= min && allPhrasesOk;

const report = humanReport({
  mode, source: path.basename(source), script: path.basename(scriptPath), model: path.basename(modelDir),
  phrases: phraseResult.stat, overall: phraseResult.similarity, worst, unchecked, duration, ok,
  engineSeconds: (Date.now() - tEngine) / 1000,
});

const verify = {
  tool: 'voice-check',
  ok,
  checkedAt: new Date().toISOString(),
  model: path.basename(modelDir),
  mode,
  source: path.basename(source),
  script: path.basename(scriptPath),
  duration: Number(duration.toFixed(2)),
  min,
  similarity: Number(phraseResult.similarity.toFixed(4)),
  editDistance: phraseResult.dist,
  words: { expected: phraseResult.stat.reduce((s, x) => s + x.expected, 0), recognised: phraseResult.stat.reduce((s, x) => s + x.got, 0) },
  phrases: phraseResult.stat.map(s => ({ id: s.id, similarity: Number(s.sim.toFixed(4)), expected: s.expected, recognised: s.got, diffs: s.diffs.length })),
  unchecked,
};

if (!quiet) console.log(report);

const reportPath = arg('--report', timingsPath ? path.join(path.dirname(timingsPath), 'voice-check.txt') : null);
if (reportPath) {
  fs.mkdirSync(path.dirname(path.resolve(reportPath)), { recursive: true });
  fs.writeFileSync(reportPath, report + '\n');
  if (!quiet) console.log('отчёт: ' + reportPath);
}
if (timingsPath) {
  if (!fs.existsSync(timingsPath)) { console.error('нет файла таймингов: ' + timingsPath); process.exit(1); }
  const t = JSON.parse(fs.readFileSync(timingsPath, 'utf8'));
  t.verify = verify;

  // Measured word boundaries go into the same file: the captions read line.words[] and nothing else.
  // Refused while the verdict is negative — rewriting timings of a recording that says something
  // else would make the divergence invisible.
  if (writeWordTimings) {
    if (!ok) {
      console.error('границы слов НЕ переписаны: запись не совпадает со сценарием (это скрыло бы расхождение)');
    } else {
      let written = 0, shifted = 0, sumShift = 0, maxShift = 0;
      for (const [p, line] of (t.lines || []).entries()) {
        const anchors = matchByPhrase[p];
        if (!Array.isArray(line.words) || !line.words.length || !anchors) continue;
        // В режиме «файл на фразу» распознавание идёт по отдельному файлу, поэтому его времена
        // отсчитываются от нуля. В склейке каждая фраза начинается позже — сдвигаем на её начало,
        // иначе подсветка всех фраз, кроме первой, уехала бы в начало ролика.
        const off = mode === 'dir' ? (line.start || 0) : 0;
        const local = new Map([...anchors].map(([k, v]) => [k, { start: v.start + off, end: v.end + off }]));
        const measured = applyMeasured(line.words, local, line);
        if (!measured) continue;
        for (let i = 0; i < line.words.length; i++) {
          const d = Math.abs(measured[i].start - line.words[i].start);
          if (d > 0.02) shifted++;
          sumShift += d; maxShift = Math.max(maxShift, d);
        }
        line.words = measured;
        written++;
      }
      t.wordTimings = 'measured';
      verify.wordTimings = {
        written,
        wordsShifted: shifted,
        meanShift: shifted ? Number((sumShift / shifted).toFixed(3)) : 0,
        maxShift: Number(maxShift.toFixed(3)),
      };
      if (!quiet) {
        console.log(`границы слов измерены по звуку: ${written} фраз, сдвинуто ${shifted} слов, ` +
          `в среднем ${(shifted ? sumShift / shifted : 0).toFixed(3)} с, максимум ${maxShift.toFixed(2)} с`);
      }
    }
  }

  fs.writeFileSync(timingsPath, JSON.stringify(t, null, 2));
  if (!quiet) console.log('вердикт записан в ' + timingsPath + ' (поле verify)');
}
if (asJson) console.log(JSON.stringify(verify, null, 2));
process.exit(ok ? 0 : 2);
