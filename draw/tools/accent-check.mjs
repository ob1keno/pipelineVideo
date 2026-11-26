// Проверка разметки акцентов в титрах до рендера.
//
// Зачем: в сценах титры размечены звёздочками («*не видит*.»). Если закрывающая звёздочка стоит
// ПЕРЕД знаком препинания, наивный разбор «токен кончается на *» её не видит, выделение не
// закрывается — и акцентным становится всё до конца фразы. В исходной сцене объяснялки так
// подсвечивалась половина двух фраз из девяти; заметно это только на кадре.
//
// usage: node tools/accent-check.mjs reels/005-context/script.json
import fs from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('нужен путь к script.json'); process.exit(1); }
const spec = JSON.parse(fs.readFileSync(file, 'utf8'));
const lines = (spec.lines || []).filter(l => l && l.text);

// как в старых сценах: открываем по началу токена, закрываем по концу токена
const naive = text => {
  const out = []; let on = false;
  for (const tok of String(text).split(' ')) {
    if (tok.startsWith('*')) on = true;
    const end = tok.endsWith('*'), s = tok.replace(/\*/g, '');
    out.push({ s, acc: on });
    if (end) on = false;
  }
  return out.filter(w => w.acc).map(w => w.s).join(' ');
};
// как правильно: закрывающая звёздочка — в любом месте после первого символа токена
const fixed = text => {
  const out = []; let on = false;
  for (const tok of String(text).split(' ')) {
    const opens = tok.startsWith('*'), closes = tok.slice(1).includes('*');
    const s = tok.replace(/\*/g, '');
    if (opens) on = true;
    out.push({ s, acc: on });
    if (closes) on = false;
  }
  return out.filter(w => w.acc).map(w => w.s).join(' ');
};

let bad = 0;
const leaks = [];
for (const line of lines) {
  const a = naive(line.text), b = fixed(line.text);
  if (a !== b) { bad++; leaks.push({ id: line.id, a, b }); }
}

// Важно: риск есть только там, где сцена разбирает разметку «наивно». Если в scene.mjs стоит
// поиск закрывающей звёздочки по позиции (slice(1).includes('*')), утечки не будет.
const scenePath = file.replace(/script\.json$/, 'scene.mjs');
let sceneFixed = false;
if (fs.existsSync(scenePath)) {
  const src = fs.readFileSync(scenePath, 'utf8');
  sceneFixed = /slice\(1\)\.includes\('\*'\)/.test(src);
}

for (const l of leaks) {
  console.log(`[${l.id}] наивный разбор дал бы утечку акцента:`);
  console.log(`   получилось бы: ${l.a}`);
  console.log(`   задумано:      ${l.b}`);
}

if (!bad) {
  console.log(`\nразметка чистая: утечек акцента нет (${lines.length} фраз)`);
} else if (sceneFixed) {
  console.log(`\nфраз с потенциальной утечкой: ${bad} из ${lines.length}, но сцена разбирает разметку`);
  console.log('по позиции звёздочки — акцент не протечёт. Это проверка на будущее: если сцену');
  console.log('перепишут на «кончается на *», выделение поедет.');
} else {
  console.log(`\nфраз с риском утечки акцента: ${bad} из ${lines.length}, и сцена разбирает разметку`);
  console.log('наивно — на кадре акцент уедет на всю оставшуюся фразу.');
  process.exit(2);
}
