// Download a sherpa-onnx model archive with Node's fetch (curl/.NET TLS is blocked in this sandbox).
// usage: node tools/fetch-model.mjs <url> <outFile>
import fs from 'node:fs';
import path from 'node:path';

const [url, out] = process.argv.slice(2);
if (!url || !out) {
  console.error('usage: node tools/fetch-model.mjs <url> <outFile>');
  process.exit(1);
}

const res = await fetch(url);
if (!res.ok) {
  console.error('HTTP', res.status, res.statusText);
  process.exit(1);
}
const total = Number(res.headers.get('content-length') || 0);
fs.mkdirSync(path.dirname(out), { recursive: true });

const file = fs.createWriteStream(out);
let got = 0;
let lastLog = 0;
for await (const chunk of res.body) {
  got += chunk.length;
  if (!file.write(chunk)) await new Promise(r => file.once('drain', r));
  const now = Date.now();
  if (now - lastLog > 3000) {
    lastLog = now;
    const pct = total ? ((got / total) * 100).toFixed(0) + '%' : '';
    process.stdout.write(`\r${(got / 1048576).toFixed(1)}MB ${pct}   `);
  }
}
await new Promise(r => file.end(r));
console.log(`\ndownloaded ${out} (${(got / 1048576).toFixed(1)}MB)`);
