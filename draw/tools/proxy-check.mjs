// Проверка прокси: работает ли он вообще и из какой страны выходит.
// Секреты не печатаются.
// usage: node tools/proxy-check.mjs
import fs from 'node:fs';

function readText(f) {
  const b = fs.readFileSync(f);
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

const proxyUrl = readSetting('PROXY_URL') || readSetting('HTTPS_PROXY');
console.log('прокси: ' + (proxyUrl ? maskProxy(proxyUrl) : 'не задан'));

let dispatcher;
if (proxyUrl) {
  const { ProxyAgent } = await import('undici');
  dispatcher = new ProxyAgent(proxyUrl);
}

async function get(url, { viaProxy = true, ms = 20000 } = {}) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  try {
    const res = await fetch(url, { signal: ac.signal, ...(viaProxy && dispatcher ? { dispatcher } : {}) });
    return { status: res.status, text: (await res.text()).slice(0, 400) };
  } catch (e) {
    return { error: (e.cause && (e.cause.code || e.cause.message)) || e.message };
  } finally {
    clearTimeout(timer);
  }
}

const eps = [
  'https://api.ipify.org?format=json',
  'https://ipinfo.io/json',
  'https://ifconfig.co/json',
];
for (const ep of eps) {
  const r = await get(ep);
  if (r.error) { console.log(`${ep} -> ошибка ${r.error}`); continue; }
  console.log(`${ep} -> HTTP ${r.status}  ${r.text.replace(/\s+/g, ' ')}`);
  break;
}

// страну самого адреса прокси спрашиваем напрямую, без прокси
if (proxyUrl) {
  try {
    const host = new URL(proxyUrl).hostname;
    console.log(`\nстрана адреса прокси (${host}):`);
    for (const ep of [`https://ipapi.co/${host}/json/`, `https://ipwho.is/${host}`]) {
      const r = await get(ep, { viaProxy: false, ms: 15000 });
      if (r.error) { console.log(`  ${ep} -> ошибка ${r.error}`); continue; }
      console.log(`  ${ep} -> HTTP ${r.status}  ${r.text.replace(/\s+/g, ' ')}`);
      break;
    }
  } catch {}
}
