// Голос считается один раз. Скрипт сверяет текст сценария с хешем прошлой генерации:
// если текст не менялся — берёт готовый voice.wav из work/<ролик>/voice-el и не тратит кредиты
// ElevenLabs. Если менялся — вызывает tools/tts-eleven.mjs и обновляет хеш.
//
// Зачем: правки в вёрстке и кадры не должны стоить генерации. Раньше каждый прогон писался заново.
//
// usage:
//   node tools/voice-cached.mjs --reel reels/025-nvidia
//   node tools/voice-cached.mjs --reel reels/025-nvidia --force      # перегенерировать принудительно
//   node tools/voice-cached.mjs --reel reels/025-nvidia --voice-id <id>   # переопределить голос
//
// читает ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID, PROXY_URL из ai-reels/.env.local
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes(n);

const reelDir = arg('--reel');
if (!reelDir) {
  console.error('usage: node tools/voice-cached.mjs --reel reels/NNN [--force] [--voice-id id]');
  process.exit(2);
}

const root = path.resolve('.');
const scriptPath = path.resolve(reelDir, 'script.json');
const script = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));
const slug = path.basename(path.resolve(reelDir));
const outDir = path.resolve(arg('--out-dir', `work/${slug}/voice-el`));
const hashFile = path.join(outDir, '.script-hash');
const voiceFile = path.join(outDir, 'voice.wav');

function envValue(key) {
  if (process.env[key]) return process.env[key];
  try {
    const line = fs.readFileSync(path.join(root, '.env.local'), 'utf8')
      .split(/\r?\n/).find(l => l.startsWith(key + '='));
    return line ? line.slice(key.length + 1).trim() : '';
  } catch { return ''; }
}

const voiceId = arg('--voice-id', envValue('ELEVENLABS_VOICE_ID'));
const key = envValue('ELEVENLABS_API_KEY');
if (!voiceId || !key) {
  console.error('нет ELEVENLABS_VOICE_ID или ELEVENLABS_API_KEY (в окружении или .env.local)');
  process.exit(2);
}

// хеш = текст фраз + голос + скорость: любое изменение требует новой генерации
const fingerprint = crypto.createHash('sha1').update(JSON.stringify({
  voiceId,
  speed: script.speed || 1,
  lines: (script.lines || []).map(l => l.text),
})).digest('hex').slice(0, 16);

fs.mkdirSync(outDir, { recursive: true });
const prev = fs.existsSync(hashFile) ? fs.readFileSync(hashFile, 'utf8').trim() : '';

// Раньше здесь был выход «хеш не изменился — беру готовое». Он экономил на неизменных сценариях,
// но при правке одной строки перегенерировал все: кэш жил на уровне сценария.
// Теперь кэш пофразовый в tools/tts-eleven.mjs, поэтому просто идём туда: неизменные фразы
// возьмутся из кэша, к ElevenLabs уйдут только новые.
if (prev === fingerprint && fs.existsSync(voiceFile)) {
  console.log(`сценарий не менялся (${fingerprint}) — всё должно прийти из кэша`);
} else {
  console.log(`сценарий изменился (${fingerprint}) — генерируем только новые фразы`);
}
const child = spawn(process.execPath, [
  'tools/tts-eleven.mjs',
  '--voice-id', voiceId,
  '--script', scriptPath,
  '--out-dir', outDir,
], { stdio: 'inherit', env: process.env });

child.on('exit', code => {
  if (code === 0 && fs.existsSync(voiceFile)) {
    fs.writeFileSync(hashFile, fingerprint + '\n', 'utf8');
    console.log(`готово, хеш сохранён: ${path.relative(root, hashFile)}`);
  }
  process.exit(code ?? 1);
});
