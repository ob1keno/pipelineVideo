// Показать, что реально лежит в .env.local, не раскрывая секретов.
// Пароль и логин прокси не печатаются: видно только схему, хост, порт и факт их наличия.
// usage: node tools/env-check.mjs [путь-к-файлу]
import fs from 'node:fs';

const file = process.argv[2] || '.env.local';
if (!fs.existsSync(file)) {
  console.log(`файла нет: ${file}`);
  process.exit(1);
}

function readText(f) {
  const b = fs.readFileSync(f);
  if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) return b.toString('utf16le').replace(/^\uFEFF/, '');
  if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) return b.swap16().toString('utf16le').replace(/^\uFEFF/, '');
  return b.toString('utf8').replace(/^\uFEFF/, '');
}

const raw = readText(file);
const b = fs.readFileSync(file);
const enc = (b[0] === 0xFF && b[1] === 0xFE) || (b[0] === 0xFE && b[1] === 0xFF) ? 'UTF-16' : (b[0] === 0xEF ? 'UTF-8 с меткой' : 'UTF-8');
console.log(`${file}: ${b.length} байт, кодировка ${enc}`);

const vars = {};
for (const line of raw.split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+?)\s*$/);
  if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
}
console.log('заполненные переменные: ' + (Object.keys(vars).join(', ') || 'нет'));

const PLACEHOLDER = /ВПИШИ|ЛОГИН|ПАРОЛЬ|ХОСТ|ПОРТ|your_|example/i;

const key = vars.ELEVENLABS_API_KEY;
if (!key) console.log('ELEVENLABS_API_KEY: не найден');
else if (PLACEHOLDER.test(key)) console.log(`ELEVENLABS_API_KEY: всё ещё заглушка ("${key}")`);
else console.log(`ELEVENLABS_API_KEY: задан, ${key.length} символов, начинается с "${key.slice(0, 3)}" — ок`);

// Маскируем всё, что стоит до хоста — и с "@", и без него: в прошлой версии строка без "@"
// печаталась целиком, вместе с логином и паролем.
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

const proxy = vars.PROXY_URL || vars.HTTPS_PROXY;
if (!proxy) {
  console.log('PROXY_URL: не найден');
} else {
  console.log(`PROXY_URL: задан, ${proxy.length} символов -> ${maskProxy(proxy)}`);
  const hit = proxy.match(PLACEHOLDER);
  if (hit) console.log(`  распознан как заглушка: да, совпало "${hit[0]}" — инструмент его проигнорирует`);
  else console.log('  распознан как заглушка: нет — будет использован');
  try {
    const u = new URL(proxy);
    console.log(`  схема ${u.protocol.replace(':', '')}, хост ${u.hostname}, порт ${u.port || '(по умолчанию)'}, логин ${u.username ? 'есть' : 'нет'}, пароль ${u.password ? 'есть' : 'нет'}`);
    if (u.protocol === 'socks5:' || u.protocol === 'socks:') console.log('  ВНИМАНИЕ: SOCKS не поддерживается текущим клиентом, нужен отдельный пакет');
  } catch (e) {
    console.log('  адрес не разбирается как URL: ' + e.message);
    console.log('  проверьте формат: http://логин:пароль@хост:порт (@ : / в пароле кодируются как %40 %3A %2F)');
  }
}
