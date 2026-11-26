# Сцены: как писать свою

Сцена — это модуль, который по времени `t` рисует кадр. Рендер вызывает её для каждого кадра, поэтому функция должна быть чистой: один и тот же `t` даёт один и тот же кадр.

## Контракт

```js
export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 26 };

export function draw(ctx, t, env) {
  // t — секунды от начала
  // env = { W, H, FPS, DURATION, timings, scale, style }
}
```

- `ctx` — обычный Canvas2D из `@napi-rs/canvas`. Всё, что умеет канва, умеет и сцена.
- `env.timings` — тайминги озвучки, если рендер вызван с `--timings`. Если их нет, сцена обязана работать: у шаблонов есть запасной режим по 3 секунды на фразу.

## Что уже есть

| Файл | Что рисует |
|---|---|
| `reels/_news/scene-shots.mjs` | кадры из источников: фото, видео фоном, караоке, источник, финальный блок |
| `reels/_news/scene.mjs` | призма: число граней равно числу фраз, поворот в паузах |

Подключение одной строкой в `scene.mjs` ролика:

```js
export * from '../_news/scene-shots.mjs';
```

## Утилиты движка

`skill/ig-reel/lib/reel.mjs`:

| Функция | Зачем |
|---|---|
| `W`, `H`, `CONTENT_TOP`, `CONTENT_BOTTOM` | безопасные границы кадра |
| `wrap(ctx, text, width)` | перенос строк |
| `layoutWords(ctx, text, width)` | раскладка с подсветкой по словам |
| `indexAt(lines, t)` | какая фраза идёт в момент t |
| `seg(t, from, to)`, `outCubic`, `outExpo`, `outBack` | прогресс и сглаживание |
| `roundRect`, `drawProgress`, `resolveStyle` | вспомогательное |

`skill/ig-reel/lib/stage3d.mjs` — свой 3D-движок: камера, очередь рисования по глубине, `box()`, `card()`, `prism()`, `ring3()`, `floor()`, `dustField()`. Видимый размер объекта примерно равен `size * f / distance`.

## Минимальная своя сцена

```js
import * as R from '../../skill/ig-reel/lib/reel.mjs';

export const meta = { W: R.W, H: R.H, FPS: 30, DURATION: 8 };

export function draw(ctx, t) {
  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, R.W, R.H);

  const p = R.outCubic(R.seg(t, 0.2, 1.2));
  ctx.fillStyle = '#ffc45a';
  ctx.beginPath();
  ctx.arc(R.W / 2, R.H / 2, 40 + 120 * p, 0, Math.PI * 2);
  ctx.fill();
}
```

## Проверка сцены

```bash
node tools/still.mjs --scene reels/001-demo/scene.mjs --out out/frame.png --at 3.5
```

Один кадр дешевле полного рендера и показывает верстку сразу.

## Стили

`scene-shots` и `scene` принимают `--style` (например `dark-clean`). Стиль меняет только палитру и шрифтовые токены, логику сцены менять не нужно. Если делаете свой стиль — добавляйте его в `resolveStyle`, не копируя сцену.

## Обложка

`draw(ctx, -1, env)` вызывается для кадра обложки. У шаблона `scene-shots` обложка задаётся блоком `cover` в `script.json`:

```json
"cover": {
  "img": 0, "imgW": 820, "imgH": 560, "imgY": 1330,
  "kicker": "поиск подключили к кошельку",
  "lines": ["ГУГЛ", "УВИДИТ ТВОИ", "ТРАТЫ?"]
}
```

Проверить: `node tools/still.mjs --scene reels/001-demo/scene.mjs --out out/cover.png --at -1`
