// Собрать тексты всех роликов в один файл: то, что отдают на озвучку (ElevenLabs или запись).
//
// Зачем: тексты лежат в reels/<ролик>/script.json, и при ручном копировании легко взять старую
// версию (в 003 их две — «тетрадь» и золотая, и они РАЗНЫЕ). Здесь берётся единственный источник
// и рядом пишется, где лежит готовая озвучка, если она уже есть.
//
// usage: node tools/texts.mjs [--out TEXTS.md]
import fs from 'node:fs';
import path from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const outFile = arg('--out', 'TEXTS.md');
const reelsDir = 'reels';

const reels = fs.readdirSync(reelsDir)
  .filter(d => fs.existsSync(path.join(reelsDir, d, 'script.json')) || fs.existsSync(path.join(reelsDir, d, 'scene.mjs')))
  .sort();

// У самых первых роликов script.json ещё не было — тексты лежат прямо в сцене (FALLBACK-строки).
function linesFromScene(reel) {
  const file = path.join(reelsDir, reel, 'scene.mjs');
  if (!fs.existsSync(file)) return [];
  const src = fs.readFileSync(file, 'utf8');
  const out = [];
  const re = /\{\s*id:\s*'([^']+)'[^}]*?text:\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(src))) out.push({ id: m[1], text: m[2] });
  return out;
}

const L = [];
const baitWords = [];      // { reel, word } — для проверки уникальности в конце
L.push('# Тексты для озвучки — все ролики');
L.push('');
L.push('Источник: `reels/<ролик>/script.json`. Этот файл собран автоматически (`node tools/texts.mjs`),');
L.push('править его бессмысленно — правьте сценарий ролика.');
L.push('');
L.push('**Как отдавать запись.** Можно одним файлом на фразу (`01.mp3`, `02.mp3`, … — надёжнее, границы');
L.push('точные) или одним сплошным файлом с паузами между фразами не меньше 0,3 с. После получения:');
L.push('`node tools/finish-reel.mjs --reel reels/<ролик> --in <папка или файл>` — он сам проверит');
L.push('распознаванием, что в записи именно этот текст, соберёт музыку, тайминги и отрендерит ролик.');
L.push('');
L.push('**Что важно не менять:** слова-байты для комментариев («пустота», «окно», «токен», «фрактал») —');
L.push('они не должны повторяться между роликами, иначе ломается атрибуция. Текст для титров берётся');
L.push('из записи: титры обязаны совпадать с произнесённым, поэтому после озвучки текст не меняют.');
L.push('');
L.push('---');
L.push('');

for (const reel of reels) {
  const specPath = path.join(reelsDir, reel, 'script.json');
  const spec = fs.existsSync(specPath)
    ? JSON.parse(fs.readFileSync(specPath, 'utf8'))
    : { lines: linesFromScene(reel), notes: 'тексты взяты из сцены (script.json у этого ролика нет)' };
  const lines = (spec.lines || []).filter(l => l && l.text && String(l.text).trim());
  if (!lines.length) continue;
  const tPath = path.join(reelsDir, reel, 'timings.json');
  let dur = null, verified = null;
  if (fs.existsSync(tPath)) {
    try {
      const t = JSON.parse(fs.readFileSync(tPath, 'utf8'));
      dur = t.duration ?? null;
      verified = t.verify ? t.verify.ok : null;
    } catch { /* без таймингов */ }
  }
  const voice = fs.existsSync(path.join('work', reel, 'voice', 'voice.wav'));
  const meta = [];
  meta.push(`${lines.length} фраз`);
  if (dur) meta.push(`≈${dur.toFixed(1)} с`);
  if (spec.bpm) meta.push(`BPM ${spec.bpm}`);
  const bait = lines.find(l => l.id === 'bait');
  // Слово байта ищем в двух формах: «…в комментариях слово пустота…» и «…в комменты пустота…».
  // Вторая форма появилась после правок заказчика (короткие концовки), и без неё сводка молчала
  // о самом важном — какое слово должно быть уникальным между роликами.
  let word = null;
  if (bait) {
    const t = String(bait.text);
    // ВАЖНО: \w в JS не матчит кириллицу — «коммент\w*» не покрывал «комментариях»,
    // поэтому нужен явный класс [а-яё].
    word = (t.match(/коммент[а-яё]*\s+слово\s+([а-яё]+)/i) || t.match(/коммент[а-яё]*\s+([а-яё]+)/i) || [])[1] || null;
  }
  if (word) { meta.push(`слово байта «${word}»`); baitWords.push({ reel, word }); }
  L.push(`## ${reel} — ${meta.join(', ')}`);
  if (reel === '003-branching-gold') {
    L.push('**Историческая версия.** Сцена берёт титры из `timings.json`, поэтому отрендеренный финал верен,');
    L.push('но этот `script.json` расходится с тем, что произносится. Для озвучки брать `003-branching`.');
  }
  if (voice) L.push(`Озвучка: есть черновая (\`work/${reel}/voice/voice.wav\`)${verified === null ? '' : verified ? ', проверена' : ', НЕ совпала со сценарием'}.`);
  if (spec.notes) L.push(`> ${spec.notes}`);
  L.push('');
  lines.forEach((l, i) => L.push(`${String(i + 1).padStart(2, ' ')}. ${l.text}`));
  L.push('');
}

// Контроль уникальности слов байта: одно слово в двух роликах смешивает комментарии, и по ним
// уже не понять, из какого видео пришёл человек. Проверка попадает и в консоль, и в сам файл.
const byWord = new Map();
for (const { reel, word } of baitWords) {
  if (reel === '_template') continue;               // шаблон не публикуется
  if (!byWord.has(word)) byWord.set(word, []);
  byWord.get(word).push(reel);
}
const dupes = [...byWord.entries()].filter(([, list]) => list.length > 1);
L.push('---');
L.push('');
L.push('## Проверка уникальности слов байта');
L.push('');
if (dupes.length) {
  L.push('**Слово повторяется — комментарии смешаются:**');
  L.push('');
  for (const [word, list] of dupes) L.push(`- «${word}» — ${list.join(', ')}`);
  console.log('! слово байта повторяется:');
  for (const [word, list] of dupes) console.log(`   «${word}» — ${list.join(', ')}`);
} else {
  L.push('Все слова уникальны.');
  console.log('слова байта уникальны во всех роликах');
}

fs.writeFileSync(outFile, L.join('\n'), 'utf8');
console.log(`тексты ${reels.length} роликов -> ${outFile}`);
