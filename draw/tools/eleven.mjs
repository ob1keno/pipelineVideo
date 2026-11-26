#!/usr/bin/env node
// ElevenLabs TTS: script.json -> mp3/wav по фразе. Кэширует по хешу текста:
// если текст фразы не менялся, повторная генерация не тратит символы.
//
//   node tools/eleven.mjs --script reels/025-voice-note/script.json --out-dir work/025/el
//   node tools/eleven.mjs --text "Проверка" --out work/025/check.mp3
//
// Окружение: XI_KEY (обязательно), XI_PROXY (опционально), XI_VOICE (опционально).
// Флаги: --model, --voice, --proxy, --stability, --similarity, --force (перегенерировать всё)

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

const KEY = process.env.XI_KEY;
if (!KEY) { console.error('нет XI_KEY в окружении'); process.exit(1); }
const PROXY = arg('proxy', process.env.XI_PROXY || '');
const VOICE = arg('voice', process.env.XI_VOICE || 'TOpPPdZFlJSA22SJ2wt2');
const MODEL = arg('model', 'eleven_multilingual_v2');
const STAB = Number(arg('stability', '0.5'));
const SIM = Number(arg('similarity', '0.75'));
const FORCE = args.includes('--force');

const hash = (s) => crypto.createHash('sha1').update(s + '|' + VOICE + '|' + MODEL).digest('hex').slice(0, 16);

async function tts(text, outFile, attempt = 1) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`;
  const tmp = outFile + '.req.json';
  fs.writeFileSync(tmp, JSON.stringify({
    text, model_id: MODEL,
    voice_settings: { stability: STAB, similarity_boost: SIM },
  }), 'utf8');
  const curl = ['-s', '-m', '120', '-H', `xi-api-key: ${KEY}`, '-H', 'Content-Type: application/json'];
  if (PROXY) curl.push('-x', PROXY);
  curl.push('--data-binary', '@' + tmp, url, '-o', outFile);
  execFileSync('curl.exe', curl, { stdio: ['ignore', 'ignore', 'pipe'] });
  fs.unlinkSync(tmp);

  const size = fs.existsSync(outFile) ? fs.statSync(outFile).size : 0;
  if (size < 2000) {
    const err = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8').slice(0, 300) : 'нет файла';
    if (attempt < 3) {
      await new Promise(r => setTimeout(r, 1200 * attempt));
      return tts(text, outFile, attempt + 1);
    }
    throw new Error('TTS не удался: ' + err);
  }
  return size;
}

const toWav = (mp3, wav) => {
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mp3,
    '-af', 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse,loudnorm=I=-16:TP=-1.5:LRA=11',
    '-ar', '48000', '-ac', '1', wav]);
  return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', wav]).toString().trim());
};

if (args.includes('--text')) {
  const text = arg('text');
  const out = arg('out', 'out/tts.mp3');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const size = await tts(text, out);
  console.log(`${out}  ${Math.round(size / 1024)} КБ`);
  process.exit(0);
}

const scriptPath = arg('script');
if (!scriptPath) { console.error('нужен --script <script.json> или --text <строка>'); process.exit(1); }
const script = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));
const outDir = arg('out-dir', path.join('work', 'eleven'));
fs.mkdirSync(outDir, { recursive: true });

// карта уже сгенерированных фраз: id -> hash текста
const cachePath = path.join(outDir, 'cache.json');
const cache = fs.existsSync(cachePath) ? JSON.parse(fs.readFileSync(cachePath, 'utf8')) : {};

let generated = 0, reused = 0;
const result = [];
for (const line of script.lines) {
  const mp3 = path.join(outDir, `${line.id}.mp3`);
  const wav = path.join(outDir, `${line.id}.wav`);
  const h = hash(line.text);
  const cached = !FORCE && cache[line.id] === h && fs.existsSync(wav);

  let dur;
  if (cached) {
    dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', wav]).toString().trim());
    reused++;
    console.log(`${line.id.padEnd(10)} ${dur.toFixed(2)} с  [кэш]`);
  } else {
    await tts(line.text, mp3);
    dur = toWav(mp3, wav);
    cache[line.id] = h;
    generated++;
    console.log(`${line.id.padEnd(10)} ${dur.toFixed(2)} с  [новый]`);
  }
  result.push({ id: line.id, dur: +dur.toFixed(2), text: line.text });
}

fs.writeFileSync(cachePath, JSON.stringify(cache, null, 2), 'utf8');
fs.writeFileSync(path.join(outDir, 'durations.json'), JSON.stringify(result, null, 2), 'utf8');
console.log(`\nновых: ${generated} · из кэша: ${reused}`);
console.log('всего речи:', result.reduce((a, r) => a + r.dur, 0).toFixed(2), 'с');
