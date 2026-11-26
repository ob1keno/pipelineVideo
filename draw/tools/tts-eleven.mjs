// ElevenLabs voice-over: same outputs as tools/tts.mjs (voice.wav + timings.json), so the renderer,
// the scenes and the templates do not care which engine produced the voice.
//
// The advantage over the local model is the alignment the API returns: exact per-character times,
// which give real word timings for the karaoke captions instead of an estimate from the envelope.
//
// usage:
//   set ELEVENLABS_API_KEY=...            (or put ELEVENLABS_API_KEY=... in ai-reels/.env.local)
//   node tools/tts-eleven.mjs --list-voices
//   node tools/tts-eleven.mjs --voice-id <id> --script reels/001-cinematic/script.json --out-dir work/voice-el
//   node tools/tts-eleven.mjs ... --model eleven_multilingual_v2 --gap 0.3 --pitch 0.94
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes(n);

const API = 'api.elevenlabs.io';

// Reads a setting from the environment or from ai-reels/.env.local, so secrets never travel
// through the chat: ELEVENLABS_API_KEY=... and (if the region is blocked) PROXY_URL=http://user:pass@host:port
// Notepad and PowerShell may save the file as UTF-8 with a BOM, or as UTF-16: read all of them,
// otherwise a hand-edited file fails with a confusing "setting not found".
function readText(file) {
  const b = fs.readFileSync(file);
  if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) return b.toString('utf16le').replace(/^\uFEFF/, '');
  if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) return b.swap16().toString('utf16le').replace(/^\uFEFF/, '');
  return b.toString('utf8').replace(/^\uFEFF/, '');
}

function readSetting(name) {
  if (process.env[name]) return process.env[name].trim();
  for (const f of ['.env.local', '../.env.local']) {
    if (!fs.existsSync(f)) continue;
    for (const line of readText(f).split(/\r?\n/)) {
      const m = line.match(new RegExp('^\\s*' + name + '\\s*=\\s*(.+?)\\s*$'));
      if (m) return m[1].replace(/^["']|["']$/g, '').trim();
    }
  }
  return null;
}

// A value that is still the sample text from .env.local must not be sent anywhere.
function isPlaceholder(v) {
  return !v || /ВПИШИ|ЛОГИН|ПАРОЛЬ|ХОСТ|ПОРТ|your_|example/i.test(v);
}

// Никогда не печатаем логин и пароль прокси: маскируем всё до хоста, и с "@", и без него.
function maskProxy(p) {
  const m = String(p).match(/^([a-z0-9+.-]+:\/\/)(.*)$/i);
  if (!m) return '***';
  const rest = m[2];
  const at = rest.lastIndexOf('@');
  if (at >= 0) return m[1] + '***:***@' + rest.slice(at + 1);
  const parts = rest.split(':');
  if (parts.length >= 3) return m[1] + '***:***@' + parts.slice(-2).join(':');
  return m[1] + rest;
}

const proxySetting = readSetting('HTTPS_PROXY') || readSetting('PROXY_URL');
const proxyUrl = isPlaceholder(proxySetting) ? null : proxySetting;
if (proxySetting && !proxyUrl) console.warn('PROXY_URL ещё не заполнен в .env.local — иду напрямую');
let dispatcher;
if (proxyUrl) {
  let host = '';
  try { host = new URL(proxyUrl).host; } catch {}
  if (!host) {
    console.error('PROXY_URL не разбирается как адрес: ' + maskProxy(proxyUrl));
    console.error('нужен формат http://логин:пароль@хост:порт');
    if (/^[a-z]+:\/\/[^/@]+:[^/@]+:[^/@]+/i.test(proxyUrl)) {
      console.error('похоже, между паролем и хостом стоит ":" вместо "@"');
    }
    process.exit(3);
  }
  const { ProxyAgent } = await import('undici');
  dispatcher = new ProxyAgent(proxyUrl);
  console.log('через прокси: ' + maskProxy(proxyUrl));
}

// A failed request must say whether the proxy was involved — debugging this blind is pointless.
function failRequest(e) {
  const code = (e && e.cause && (e.cause.code || e.cause.message)) || e.message;
  console.error('запрос не прошёл: ' + code);
  if (proxyUrl) console.error('прокси: ' + maskProxy(proxyUrl));
  console.error('проверьте PROXY_URL: схема, хост, порт, логин и пароль');
  process.exit(3);
}

async function request(pathname, { method = 'GET', key, body } = {}) {
  const res = await fetch(`https://${API}${pathname}`, {
    method,
    headers: {
      'xi-api-key': key,
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',          // the geo-block is a 302: following it would hide the reason
    ...(dispatcher ? { dispatcher } : {}),
  });
  return { status: res.status, location: res.headers.get('location'), body: Buffer.from(await res.arrayBuffer()) };
}

const key = readSetting('ELEVENLABS_API_KEY');
if (isPlaceholder(key)) {
  console.error('ключ не заполнен: откройте ai-reels/.env.local и впишите ELEVENLABS_API_KEY');
  process.exit(1);
}

// --- list voices ----------------------------------------------------------------
if (flag('--list-voices')) {
  let r;
  try { r = await request('/v1/voices', { key }); }
  catch (e) { failRequest(e); }
  if (r.status === 302) {
    console.error('ElevenLabs недоступен из этой сети: сервис перенаправил запрос на свою статью');
    console.error('о странах, где он не работает: ' + (r.location || ''));
    console.error(proxyUrl ? 'Прокси подключён, но, судя по ответу, выходит в заблокированный регион.' : 'Прокси не задан: добавьте PROXY_URL в .env.local.');
    process.exit(2);
  }
  if (r.status !== 200) { console.error('HTTP ' + r.status + ': ' + r.body.toString().slice(0, 300)); process.exit(1); }
  const list = JSON.parse(r.body.toString()).voices || [];
  console.log(`${list.length} голосов:`);
  for (const v of list) {
    console.log(`  ${v.voice_id}  ${v.name}  (${v.labels?.language || '?'}, ${v.labels?.gender || '?'}, ${v.labels?.accent || ''})`);
  }
  process.exit(0);
}

// --- script ---------------------------------------------------------------------
const scriptPath = arg('--script');
const outDir = arg('--out-dir', 'work/voice');
const voiceId = arg('--voice-id');
const modelId = arg('--model', 'eleven_multilingual_v2');
if (!scriptPath || !voiceId) {
  console.error('нужны --voice-id и --script (список голосов: --list-voices)');
  process.exit(1);
}
const spec = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));
const gap = Number(spec.gap ?? arg('--gap', '0.30'));
// пауза после фразы задаётся в сценарии полем pauseAfter (например, перед финальным вопросом)
const pitch = Number(spec.pitch ?? arg('--pitch', '1'));
const lines = (spec.lines || []).filter(l => l && l.text && l.text.trim());
if (!lines.length) { console.error('в сценарии нет строк'); process.exit(1); }

const TMP = path.join(outDir, '.tmp');
fs.mkdirSync(TMP, { recursive: true });

// Кэш на каждую фразу отдельно: правка одной строки не перегенерирует остальные и не тратит кредиты.
// Ключ — текст + голос + модель + настройки голоса. --force заставляет перегенерировать всё.
function writeWavCache(file, samples, sampleRate) {
  const n = samples.length;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sampleRate, 24); b.writeUInt32LE(sampleRate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  fs.writeFileSync(file, b);
}

const CACHE = path.join(outDir, 'cache');
fs.mkdirSync(CACHE, { recursive: true });
let cacheHits = 0, apiCalls = 0;

function lineHash(text, extra) {
  return crypto.createHash('sha1')
    .update(JSON.stringify({ text, voiceId, modelId, pitch, ...extra }))
    .digest('hex').slice(0, 16);
}

function readCachedWav(file) {
  const raw = fs.readFileSync(file);
  let off = 12, dataOff = 44, dataLen = raw.length - 44;
  while (off + 8 <= raw.length) {
    const id = raw.toString('ascii', off, off + 4);
    const size = raw.readUInt32LE(off + 4);
    if (id === 'data') { dataOff = off + 8; dataLen = Math.min(size, raw.length - dataOff); break; }
    off += 8 + size + (size % 2);
  }
  const samples = new Float32Array(Math.floor(dataLen / 2));
  for (let k = 0; k < samples.length; k++) samples[k] = raw.readInt16LE(dataOff + k * 2) / 32768;
  return samples;
}

function run(cmd, argv) {
  return new Promise(resolve => {
    let p;
    try { p = spawn(cmd, argv, { stdio: ['ignore', 'ignore', 'inherit'] }); }
    catch (e) { console.log('не удалось запустить ' + cmd + ': ' + e.message); resolve(-1); return; }
    p.on('error', e => { console.log(cmd + ': ' + e.message); resolve(-1); });
    p.on('close', c => resolve(c));
  });
}

// --- per phrase: audio + alignment ----------------------------------------------
const SR = 22050;
const chunks = [];
const timings = [];
// тишина перед первой фразой: ролик не должен начинаться с середины слова
const leadIn = Number(spec.leadIn ?? 0);
if (leadIn > 0) chunks.push(new Float32Array(Math.round(leadIn * SR)));
let cursor = leadIn;

for (const [i, line] of lines.entries()) {
  const started = Date.now();
  // в кадре может быть «1979», а голосу нужно «тысяча девятьсот семьдесят девятом»:
  // say — что произносим, text — что показываем. Кэш считаем по произносимому.
  const spoken = line.say || line.text;
  const h = lineHash(spoken, { stability: 0.5, similarity: 0.75, style: 0.0 });
  const cachedWav = path.join(CACHE, h + '.wav');
  const cachedJson = path.join(CACHE, h + '.json');
  if (!flag('--force') && fs.existsSync(cachedWav) && fs.existsSync(cachedJson)) {
    const samples = readCachedWav(cachedWav);
    const meta = JSON.parse(fs.readFileSync(cachedJson, 'utf8'));
    const dur = samples.length / SR;
    timings.push({
      index: i, id: line.id ?? 'l' + i, text: line.text,
      start: Number(cursor.toFixed(3)),
      end: Number((cursor + dur).toFixed(3)),
      dur: Number(dur.toFixed(3)),
      synthMs: 0,
      cached: true,
      words: (meta.words || []).map(w => ({ w: w.w, start: Number((cursor + w.start).toFixed(3)), end: Number((cursor + w.end).toFixed(3)) })),
    });
    const pauseCached = line.pauseAfter ?? gap;
    chunks.push(samples);
    if (i < lines.length - 1 && pauseCached > 0) chunks.push(new Float32Array(Math.round(pauseCached * SR)));
    cursor += dur + (i < lines.length - 1 ? pauseCached : 0);
    cacheHits++;
    process.stdout.write(`\r${i + 1}/${lines.length} кэш ${dur.toFixed(2)}s  `);
    continue;
  }
  let r;
  try {
    r = await request(`/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`, {
      method: 'POST', key,
      body: {
        text: spoken,
        model_id: modelId,
        voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.0, use_speaker_boost: true },
      },
    });
  } catch (e) { failRequest(e); }
  if (r.status === 302) {
    console.error('\nElevenLabs недоступен из этой сети (302 на ' + (r.location || '') + ').');
    console.error(proxyUrl ? 'Прокси подключён, но выходит в заблокированный регион.' : 'Прокси не задан: добавьте PROXY_URL в .env.local.');
    process.exit(2);
  }
  if (r.status !== 200) {
    console.error(`\nHTTP ${r.status} на фразе ${i + 1}: ${r.body.toString().slice(0, 300)}`);
    process.exit(1);
  }
  const data = JSON.parse(r.body.toString());
  const mp3 = path.join(TMP, `p${String(i).padStart(2, '0')}.mp3`);
  const wav = path.join(TMP, `p${String(i).padStart(2, '0')}.wav`);
  fs.writeFileSync(mp3, Buffer.from(data.audio_base64, 'base64'));
  const code = await run('ffmpeg', ['-y', '-v', 'error', '-i', mp3, '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le', wav]);
  if (code !== 0) { console.error('ffmpeg не смог декодировать ответ'); process.exit(1); }

  const raw = fs.readFileSync(wav);
  let off = 12, dataOff = 44, dataLen = raw.length - 44;
  while (off + 8 <= raw.length) {
    const id = raw.toString('ascii', off, off + 4);
    const size = raw.readUInt32LE(off + 4);
    if (id === 'data') { dataOff = off + 8; dataLen = Math.min(size, raw.length - dataOff); break; }
    off += 8 + size + (size % 2);
  }
  const samples = new Float32Array(Math.floor(dataLen / 2));
  for (let k = 0; k < samples.length; k++) samples[k] = raw.readInt16LE(dataOff + k * 2) / 32768;

  const dur = samples.length / SR;
  const al = data.alignment || data.normalized_alignment;
  const words = [];
  if (al && al.characters) {
    let cur = null;
    for (let c = 0; c < al.characters.length; c++) {
      const ch = al.characters[c];
      const s = al.character_start_times_seconds[c];
      const e = al.character_end_times_seconds[c];
      if (/\s/.test(ch)) { if (cur) { words.push(cur); cur = null; } continue; }
      if (!cur) cur = { w: ch, start: s, end: e };
      else { cur.w += ch; cur.end = e; }
    }
    if (cur) words.push(cur);
  }

  // сохраняем фразу в кэш: звук и пословные тайминги внутри неё
  writeWavCache(cachedWav, samples, SR);
  fs.writeFileSync(cachedJson, JSON.stringify({ dur, words }, null, 1));
  apiCalls++;

  timings.push({
    index: i, id: line.id ?? 'l' + i, text: line.text,
    start: Number(cursor.toFixed(3)),
    end: Number((cursor + dur).toFixed(3)),
    dur: Number(dur.toFixed(3)),
    synthMs: Date.now() - started,
    words: words.map(w => ({ w: w.w, start: Number((cursor + w.start).toFixed(3)), end: Number((cursor + w.end).toFixed(3)) })),
  });
  const pause = line.pauseAfter ?? gap;
  chunks.push(samples);
  if (i < lines.length - 1 && pause > 0) chunks.push(new Float32Array(Math.round(pause * SR)));
  cursor += dur + (i < lines.length - 1 ? pause : 0);
  process.stdout.write(`\r${i + 1}/${lines.length} "${line.text.slice(0, 40)}" ${dur.toFixed(2)}s  `);
}
console.log();

const all = new Float32Array(chunks.reduce((s, c) => s + c.length, 0));
let o = 0;
for (const c of chunks) { all.set(c, o); o += c.length; }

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

const voiceFile = path.join(outDir, 'voice.wav');
writeWav(voiceFile, all, SR);

if (Math.abs(pitch - 1) > 0.001) {
  const tmp = path.join(outDir, 'voice-pitched.wav');
  const steps = [];
  let rem = 1 / pitch;
  while (rem > 2) { steps.push(2); rem /= 2; }
  while (rem < 0.5) { steps.push(0.5); rem /= 0.5; }
  steps.push(rem);
  const af = `asetrate=${Math.round(SR * pitch)},aresample=${SR},` + steps.map(s => `atempo=${s.toFixed(4)}`).join(',');
  if ((await run('ffmpeg', ['-y', '-v', 'error', '-i', voiceFile, '-af', af, tmp])) === 0) {
    fs.renameSync(tmp, voiceFile);
    console.log(`pitch x${pitch} применён`);
  }
}

fs.writeFileSync(path.join(outDir, 'timings.json'), JSON.stringify({
  engine: 'elevenlabs', voiceId, model: modelId, sampleRate: SR, gap, duration: Number((all.length / SR).toFixed(3)), lines: timings,
}, null, 2));
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`voice.wav: ${(all.length / SR).toFixed(2)}s, ${timings.length} фраз -> ${outDir}`);
console.log(`  из кэша: ${cacheHits} · новых запросов к ElevenLabs: ${apiCalls}`);
for (const t of timings) console.log(`  ${t.start.toFixed(2)}-${t.end.toFixed(2)}  ${t.id}: ${(t.words || []).length} слов`);
