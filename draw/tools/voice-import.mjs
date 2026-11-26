// Import a voice-over recorded elsewhere (ElevenLabs web UI, a human, another service) into the
// pipeline: produces voice.wav + timings.json in exactly the same shape as tools/tts.mjs.
//
// Two modes:
//   --in <dir>    one file per line (01.mp3, 02.mp3, ... or sorted names) — exact boundaries
//   --in <file>   one continuous take — boundaries are recovered from the pauses and matched to the
//                 script lines by expected duration (weighted by vowels)
//
// Word timings are distributed over the *voiced* part of each phrase, so the caption highlight does
// not crawl during the internal pauses.
//
// usage: node tools/voice-import.mjs --in <file|dir> --script reels/001-cinematic/script.json \
//          --out-dir work/cine/voice [--gap 0.3] [--silence -35] [--min-silence 0.25]
//          [--no-check] [--no-word-timings]
//
// At the end it recognises the recording locally and compares it with the script (tools/voice-check.mjs),
// because pauses say nothing about which words were spoken. Exit code 2 = the words do not match.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes(n);
const SR = Number(arg('--sr', '22050'));
const inPath = arg('--in');
const scriptPath = arg('--script');
const outDir = arg('--out-dir', 'work/voice');
const gap = Number(arg('--gap', '0.30'));
const silenceDb = Number(arg('--silence', '-35'));
const minSilence = Number(arg('--min-silence', '0.25'));
if (!inPath || !scriptPath) {
  console.error('нужны --in и --script');
  process.exit(1);
}

const spec = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));
const lines = (spec.lines || []).filter(l => l && l.text && l.text.trim());
if (!lines.length) { console.error('в сценарии нет строк'); process.exit(1); }

const TMP = path.join(outDir, '.tmp');
fs.mkdirSync(TMP, { recursive: true });

function run(cmd, argv) {
  return new Promise(resolve => {
    let p;
    try { p = spawn(cmd, argv, { stdio: ['ignore', 'ignore', 'inherit'] }); }
    catch (e) { console.log(cmd + ': ' + e.message); resolve(-1); return; }
    p.on('error', e => { console.log(cmd + ': ' + e.message); resolve(-1); });
    p.on('close', c => resolve(c));
  });
}

function readWav(file) {
  const raw = fs.readFileSync(file);
  let off = 12, dataOff = 44, dataLen = raw.length - 44, sr = SR;
  while (off + 8 <= raw.length) {
    const id = raw.toString('ascii', off, off + 4);
    const size = raw.readUInt32LE(off + 4);
    if (id === 'fmt ') sr = raw.readUInt32LE(off + 12);
    if (id === 'data') { dataOff = off + 8; dataLen = Math.min(size, raw.length - dataOff); break; }
    off += 8 + size + (size % 2);
  }
  const n = Math.floor(dataLen / 2);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = raw.readInt16LE(dataOff + i * 2) / 32768;
  return { samples: out, sr };
}

async function decode(file, tag) {
  const wav = path.join(TMP, tag + '.wav');
  const code = await run('ffmpeg', ['-y', '-v', 'error', '-i', file, '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le', wav]);
  if (code !== 0) { console.error('ffmpeg не смог прочитать ' + file); process.exit(1); }
  return readWav(wav).samples;
}

function writeWav(file, samples, sr) {
  const n = samples.length;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  fs.writeFileSync(file, b);
}

// --- silence map ---------------------------------------------------------------
function silenceMap(samples, sr) {
  const win = Math.round(sr * 0.01);
  const thr = Math.pow(10, silenceDb / 20);
  const sil = [];
  let cur = null;
  for (let i = 0; i + win <= samples.length; i += win) {
    let s = 0;
    for (let k = 0; k < win; k++) s += samples[i + k] * samples[i + k];
    const rms = Math.sqrt(s / win);
    const t = i / sr, t1 = (i + win) / sr;
    if (rms < thr) { if (!cur) cur = { start: t, end: t1 }; else cur.end = t1; }
    else if (cur) { if (cur.end - cur.start >= minSilence) sil.push(cur); cur = null; }
  }
  if (cur && cur.end - cur.start >= minSilence) sil.push(cur);
  const lead = sil.find(s => s.start <= 0.05);
  const tail = [...sil].reverse().find(s => s.end >= samples.length / sr - 0.05);
  const inner = sil.filter(s => s !== lead && s !== tail);
  return { all: sil, inner, lead, tail };
}

const vowels = t => (String(t).match(/[аеёиоуыэюяaeiouy]/gi) || []).length || 1;

// Укладываем слова в озвученную часть фразы: паузы внутри не «съедают» подсветку.
function wordsForText(text, start, end, silences) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const inner = silences.filter(s => s.start > start && s.end < end).sort((a, b) => a.start - b.start);
  const speech = (end - start) - inner.reduce((s, x) => s + (x.end - x.start), 0);
  const weights = words.map(vowels);
  const sum = weights.reduce((a, b) => a + b, 0);
  const toReal = st => {
    let t = start + st, passed = 0;
    for (const s of inner) {
      const len = s.end - s.start;
      const silStartInSpeech = (s.start - start) - passed;
      if (st > silStartInSpeech) { t += len; passed += len; } else break;
    }
    return t;
  };
  const out = [];
  let acc = 0;
  for (let i = 0; i < words.length; i++) {
    const w0 = (speech * acc) / sum;
    const w1 = (speech * (acc + weights[i])) / sum;
    acc += weights[i];
    out.push({ w: words[i], start: Number(toReal(w0).toFixed(3)), end: Number(toReal(w1).toFixed(3)) });
  }
  return out;
}

// --- input ---------------------------------------------------------------------
let windows = [];

if (fs.statSync(inPath).isDirectory()) {
  const files = fs.readdirSync(inPath)
    .filter(f => /\.(mp3|wav|m4a|ogg|opus|flac|aac)$/i.test(f))
    .sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
  if (files.length !== lines.length) {
    console.error(`в папке ${files.length} файлов, а в сценарии ${lines.length} строк — имена должны идти по порядку`);
    process.exit(1);
  }
  console.log(`режим: по файлу на строку (${files.length})`);
  for (const [i, f] of files.entries()) {
    const s = await decode(path.join(inPath, f), 'line' + i);
    windows.push({ i, samples: s, start: 0, end: s.length / SR, silences: silenceMap(s, SR).inner });
    console.log(`  ${f}: ${(s.length / SR).toFixed(2)}s`);
  }
} else {
  console.log('режим: один непрерывный файл, границы ищем по паузам');
  const s = await decode(inPath, 'all');
  const total = s.length / SR;
  const map = silenceMap(s, SR);
  console.log(`  длительность ${total.toFixed(2)}s, пауз >= ${minSilence}s: ${map.all.length}, внутренних ${map.inner.length}`);

  const firstStart = map.lead ? map.lead.end : 0;
  const lastEnd = map.tail ? map.tail.start : total;
  const span = lastEnd - firstStart;
  const weights = lines.map(l => vowels(l.text));
  const totalW = weights.reduce((a, b) => a + b, 0);

  // Выбираем границы перебором: из всех пауз нужно взять ровно (фраз-1) так, чтобы темп
  // (время на фразу относительно её веса) был как можно ровнее. Жадный выбор по ближайшей
  // паузе ошибается, когда внутри фразы есть своя пауза — например, после точки в хуке.
  const P = map.inner;
  const spanTotal = span;
  let bestCombo = null, bestCost = Infinity;
  const combo = [];
  const evaluate = () => {
    let cost = 0;
    for (let k = 0; k < lines.length; k++) {
      const s = k === 0 ? firstStart : P[combo[k - 1]].end;
      const e = k === lines.length - 1 ? lastEnd : P[combo[k]].start;
      const obs = e - s;
      const exp = (spanTotal * weights[k]) / totalW;
      if (obs <= 0.35) return Infinity;
      cost += Math.pow((obs - exp) / exp, 2);
    }
    return cost;
  };
  const rec = start => {
    if (combo.length === lines.length - 1) {
      const c = evaluate();
      if (c < bestCost) { bestCost = c; bestCombo = combo.slice(); }
      return;
    }
    for (let i = start; i < P.length; i++) { combo.push(i); rec(i + 1); combo.pop(); }
  };
  if (P.length >= lines.length - 1) rec(0);

  if (bestCombo) {
    console.log(`  подобрано сочетание пауз: ${bestCombo.map(i => P[i].start.toFixed(2)).join(', ')} (отклонение ${Math.sqrt(bestCost / lines.length).toFixed(3)} по фразе)`);
    let s = firstStart;
    for (let k = 0; k < lines.length; k++) {
      const e = k === lines.length - 1 ? lastEnd : P[bestCombo[k]].start;
      windows.push({ i: k, samples: null, start: s, end: e, silences: P.filter(x => x.start > s && x.end < e) });
      if (k < lines.length - 1) s = P[bestCombo[k]].end;
    }
  } else {
    console.log('  ! пауз не хватает для надёжного разбора, делю по расчёту');
    let s = firstStart, cum = 0;
    for (let k = 0; k < lines.length; k++) {
      cum += weights[k];
      const e = k === lines.length - 1 ? lastEnd : firstStart + (spanTotal * cum) / totalW;
      windows.push({ i: k, samples: null, start: s, end: e, silences: [] });
      s = e;
    }
  }

  for (const w of windows) {
    w.samples = s.slice(Math.round(w.start * SR), Math.round(w.end * SR));
  }
}

// --- assemble ------------------------------------------------------------------
const chunks = [];
const timings = [];
let cursor = 0;
for (const w of windows) {
  const samples = w.samples;
  const dur = samples.length / SR;
  // паузы внутри фразы переносим в новую шкалу вместе с самой фразой
  const localSil = (w.silences || []).map(s => ({ start: cursor + (s.start - w.start), end: cursor + (s.end - w.start) }));
  timings.push({
    index: w.i, id: lines[w.i].id ?? 'l' + w.i, text: lines[w.i].text,
    start: Number(cursor.toFixed(3)),
    end: Number((cursor + dur).toFixed(3)),
    dur: Number(dur.toFixed(3)),
    words: wordsForText(lines[w.i].text, cursor, cursor + dur, localSil),
  });
  chunks.push(samples);
  if (w.i < windows.length - 1 && gap > 0) chunks.push(new Float32Array(Math.round(gap * SR)));
  cursor += dur + (w.i < windows.length - 1 ? gap : 0);
}

const all = new Float32Array(chunks.reduce((s, c) => s + c.length, 0));
let o = 0;
for (const c of chunks) { all.set(c, o); o += c.length; }
writeWav(path.join(outDir, 'voice.wav'), all, SR);
fs.writeFileSync(path.join(outDir, 'timings.json'), JSON.stringify({
  engine: 'import', source: path.basename(inPath), sampleRate: SR, gap,
  duration: Number((all.length / SR).toFixed(3)), lines: timings,
}, null, 2));

console.log(`\nvoice.wav: ${(all.length / SR).toFixed(2)}s из ${windows.length} фраз -> ${outDir}`);
for (const t of timings) {
  const w = t.words || [];
  console.log(`  ${t.start.toFixed(2)}-${t.end.toFixed(2)} (${t.dur.toFixed(2)}s) ${t.id}: ${w.length} слов, первое "${w[0]?.w ?? '-'}" последнее "${w[w.length - 1]?.w ?? '-'}"`);
}
fs.rmSync(TMP, { recursive: true, force: true });

// --- verify the recording against the script ----------------------------------
// Pauses give the phrase boundaries, but they say nothing about WHICH words were spoken, and the
// word timings above are distributed from script.json. So an import of a completely different text
// looks perfectly successful — that is exactly how the captions once ended up disagreeing with the
// voice. This step recognises the audio locally (tools/voice-check.mjs) and refuses to report
// success while the words do not match. --no-check skips it (then the import is simply unverified).
if (!flag('--no-check')) {
  const target = fs.statSync(inPath).isDirectory() ? inPath : path.join(outDir, 'voice.wav');
  console.log('\n--- проверка записи распознаванием (tools/voice-check.mjs) ---');
  const checkScript = fileURLToPath(new URL('./voice-check.mjs', import.meta.url));
  // --write-word-timings: границы слов внутри фразы измеряются по звуку, а не раскладываются по
  // гласным (эта раскладка ошибалась в среднем на 0,18 с, из-за чего подсветка титров плыла).
  // Пишется только при положительном вердикте, поэтому расхождение текста это скрыть не может.
  const checkArgs = [checkScript, '--voice', target, '--script', scriptPath, '--timings', path.join(outDir, 'timings.json')];
  if (!flag('--no-word-timings')) checkArgs.push('--write-word-timings');
  const code = await new Promise(resolve => {
    let p;
    try { p = spawn(process.execPath, checkArgs, { stdio: 'inherit' }); }
    catch (e) { console.error('не удалось запустить проверку: ' + e.message); resolve(-1); return; }
    p.on('error', e => { console.error('не удалось запустить проверку: ' + e.message); resolve(-1); });
    p.on('close', c => resolve(c));
  });
  if (code === 0) {
    console.log('запись совпадает со сценарием — титры можно строить по сценарию');
  } else if (code === 2) {
    console.error('\nСТОП: запись не совпадает со сценарием. Титры разойдутся с речью —');
    console.error('пока это не приведено в соответствие, рендерить нельзя.');
    console.error('Отчёт: ' + path.join(outDir, 'voice-check.txt') + ' (вердикт записан в timings.json, render.mjs его читает)');
    process.exit(2);
  } else {
    console.error('\nПроверка не выполнилась. Импорт НЕ подтверждён: неизвестно, что в записи.');
    console.error('Повторить отдельно: node tools/voice-check.mjs --voice ' + target + ' --script ' + scriptPath);
    process.exit(1);
  }
} else {
  console.log('\n! проверка распознаванием пропущена (--no-check): что в записи — неизвестно');
}
