# Передача проекта в другой чат / другого агента

Самодостаточный документ. Прочитав только его, агент в другой папке сможет продолжить работу
без доступа к истории переписки.

Обновлено: после ролика 043 (сикофантия на альтернативном ките).

---

## 1. Что это за проект

Конвейер коротких вертикальных роликов 1080×1920 для канала про ИИ.
Всё считается локально кодом: кадры рисуются на Canvas2D, звук синтезируется, сборка через ffmpeg.

- Стиль: **пиксель-арт 16-bit**, логический кадр 270×480, масштаб ×4.
- Формула кадра: **чистая функция от времени** `draw(ctx, t)` — один и тот же `t` всегда даёт один кадр.
- Никакого Remotion, никаких облачных генераторов картинок.

---

## 2. Что готово

| Часть | Состояние |
|---|---|
| Конвейер рендера | работает, 1080×1920 @ 30 fps |
| Дизайн-система | [DESIGN-KIT.md](DESIGN-KIT.md), версия 1.2, ~90 функций |
| Маскот «Уши» | основной, 8 поз, 4 эмоции, ходьба, реакции |
| Альтернативный кит | [design-kits/mascot-alt/](design-kits/mascot-alt/) — 5 маскотов, PICO-8 |
| Фоны | 15 процедурных + 1 из гравюры Хокусая |
| Волны | 48 кадров, 6 рядов, нарезка из шаблона |
| Звук | 13 8-bit эффектов + миксер по cue-листу |
| Озвучка | офлайн (sherpa-onnx VITS) и ElevenLabs через прокси |
| Ролики | 43 сцены в `reels/`, из них ~12 готовых |

---

## 3. Что копировать

### Обязательно (ядро)

```
tools/                    все 43 скрипта (≈300 КБ)
reels/_template-pixel/    шаблон новой сцены
reels/040-sycophancy-waves/   пример готового ролика на основном ките
reels/043-sycophancy-alt2/    пример на альтернативном ките
design-kits/mascot-alt/   lib.mjs + сцена-образец + лист маскотов
assets/fonts/             20 ttf (нужны PS, PF, DG — с кириллицей)
assets/sfx/               13 wav + index.json
assets/sprites/           23 PNG + лист
assets/waves/             48 кадров волн (row1…row6)
DESIGN-KIT.md             правила, токены, компоненты
README.md                 как устроен конвейер
TOPICS.md                 банк тем (58 тем, 21 сделана)
TEXTS.md                  тексты озвучки по роликам
package.json              зависимости
```

### По желанию

```
assets/refs/              гравюра Хокусая и её пикселизация
out/covers/               каталоги-листы (mascot-roles, mascot-designs, pixel-ui-kit)
NEXT-SESSION.md           старый лог (003–006), полезен как история решений
```

### НЕ копировать

| Что | Почему |
|---|---|
| `.env.local` | **секреты**: ключ ElevenLabs, прокси, voice id |
| `node_modules/` | ставится через `npm install` |
| `models/` | 1085 файлов, ~225 МБ; качается `tools/fetch-model.mjs` |
| `out/` | 488 файлов готовых роликов, 2+ ГБ; нужны только листы из `covers/` |
| `work/` | 2614 временных файлов |
| `remotion/` | 19998 файлов, **не используется** (Remotion запрещён) |
| `skills/` | 11991 файл, чужие наборы; см. раздел 8 |

---

## 4. Установка с нуля

```bash
# 1. Node 22+
node -v

# 2. зависимости
npm install

# 3. модель офлайн-озвучки (~225 МБ, один раз)
node tools/fetch-model.mjs

# 4. проверка окружения
node tools/env-check.mjs
```

### ffmpeg

Нужен в `PATH`. Проверка: `ffmpeg -version`.

### ElevenLabs (опционально)

Создать `.env.local` рядом с `package.json`:

```
ELEVENLABS_API_KEY=sk_...
PROXY_URL=http://ЛОГИН:ПАРОЛЬ@ХОСТ:ПОРТ
ELEVENLABS_VOICE_ID=TOpPPdZFlJSA22SJ2wt2
```

Прокси нужен, потому что ElevenLabs блокирует часть регионов.
Ключ в код и в чат не писать.

---

## 5. Как сделать ролик

### Шаг 1. Папка

```bash
node tools/new-reel.mjs 044-tema "Название темы"
```

Создаёт `reels/044-tema/` со `scene.mjs` из шаблона, `script.json` с пятью пустыми фразами и `TODO.md`.

### Шаг 2. Текст

Правь `script.json`:

```json
{
  "lines": [
    { "id": "hook",    "text": "..." },
    { "id": "problem", "text": "..." },
    { "id": "why",     "text": "..." },
    { "id": "fix",     "text": "..." },
    { "id": "cta",     "text": "..." }
  ]
}
```

### Шаг 3. Озвучка

**Вариант А — офлайн (бесплатно):**

```bash
node tools/tts.mjs --model-dir models/vits-piper-ru_RU-dmitri-medium \
  --script reels/044-tema/script.json --out-dir work/044/voice
```

**Вариант Б — ElevenLabs:**

```bash
node tools/eleven.mjs --script reels/044-tema/script.json --out-dir work/044/el
```

Кэширует по хешу текста: повторная генерация той же фразы не тратит символы.
Флаг `--force` — перегенерировать всё.

### Шаг 4. Музыка

```bash
node tools/music.mjs --out work/044/music.wav --duration 27.4 --bpm 96
```

### Шаг 5. Сцена

Правь `reels/044-tema/scene.mjs`. Контракт:

```js
export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 27.0 };
export function draw(ctx, t, env) { /* кадр для момента t */ }
```

### Шаг 6. Рендер

```bash
# черновик (быстро, только кадры для проверки)
node tools/render.mjs --scene reels/044-tema/scene.mjs --fonts assets/fonts \
  --out work/044/chk.mp4 --frames png --frames-dir work/044/chk \
  --from 0 --to 0.05 --stills 2,8,15,22

# полный
node tools/render.mjs --scene reels/044-tema/scene.mjs --fonts assets/fonts \
  --out out/044-tema.mp4 --voice work/044/voice.wav --music work/044/music.wav
```

Параметры: `--from/--to` (фрагмент), `--stills` (кадры через запятую), `--frames jpeg|png`,
`--frames-dir` (сохранить кадры), `--cover` (обложка).

---

## 6. Дизайн-система в двух экранах

### Палитра (7 цветов, больше нельзя)

```js
C.black  #000000   окна, текст, глубина
C.navy   #1D2B53   верх фона, вода
C.plum   #7E2553   низ фона, акцент
C.white  #FFF1E8   текст, рамки
C.lime   #00E436   успех, согласие
C.red    #FF004D   проблема, миф
C.yellow #FFEC27   акцент, CTA
```

### Правила

1. Логический кадр 270×480, `setTransform(4,0,0,4,0,0)`.
2. `imageSmoothingEnabled = false` на каждом трансформе.
3. Целые координаты: `Math.round()`.
4. Кегли: 3–4 микро, 5–6 основной, 7–9 заголовок, 10–12 хиро.
5. Окно с текстом — не шире 200 логических px.
6. Спрайты на 12 fps, `step(t, 12)`.
7. Ключевая поза 150–400 мс, переход 80–200 мс.

### Основные функции `tools/pixel-lib.mjs`

```js
rect, frame, txt, wrap, windowBox, hud, barHp, badge, icon, stamp
pop, popBox, popText, flashAt, punchAt, burst, stagger, idleBob, blink
robotPose, robotSit, robotReact, robotWalk, robotIdle          // маскот «Уши»
chartBars, chartRing, chartLine, chartDelta, chartTable
bgFade, ditherWipe                                             // переходы
introWave, outroWave, bgPrint                                  // волны и гравюра
frameIndex, spriteSheet                                        // спрайтовая анимация
```

15 фонов: `bgAnim, bgCity, bgTerminal, bgLab, bgCosmos, bgOffice, bgFeed, bgGrid,
bgTunnel, bgMatrix, bgDesert, bgUnderwater, bgChip, bgNeural, bgHokusai`.

Полный список и примеры — в [DESIGN-KIT.md](DESIGN-KIT.md).

---

## 7. Два кита маскотов

### Основной — «Уши» (`tools/pixel-lib.mjs`)

Круглая голова, уши-динамики, глаза 3×3 с бликом.

```js
robotPose(ctx, x, y, s, {
  eyes: 'happy' | 'open' | 'wide' | 'angry' | 'sad' | 'blink' | 'x',
  mouth: 'flat' | 'smile' | 'open' | 'sad',
  arms: 'down' | 'point-right' | 'point-left' | 'up' | 'hold' | 'present' | 'peek' | 'push',
  held: { text: 'МИФ', col: C.red },
});
robotSit(ctx, x, y, s, onY, {...});    // ноги на уровне onY
```

### Альтернативный — PICO-8 (`design-kits/mascot-alt/lib.mjs`)

Пять маскотов: Бокс, Шар, ТВ, Котобот, Дискета.

```js
import { drawMascot, MASCOTS } from '../../design-kits/mascot-alt/lib.mjs';
drawMascot(ctx, 0, x, y, 5, { eyes: 'wide', mouth: 'open', crown: true, armR: [4, -4] });
```

Подробности: [design-kits/mascot-alt/README.md](design-kits/mascot-alt/README.md).

**Не смешивать киты в одном ролике** — разная палитра (7 цветов против 12).

---

## 8. Скиллы: что переносить

В `skills/` лежат чужие наборы (11991 файл). Из них релевантны:

| Папка | Зачем | Переносить |
|---|---|---|
| `skills/remotion-skills` | **не использовать** — Remotion запрещён | нет |
| `skills/motion-skills` | идеи анимации | по желанию |
| `skills/explainer-video-skills` | структура объясняющего ролика | да, только SKILL.md |
| `skills/tiktok-video-skills` | хуки, удержание | да, только SKILL.md |
| `skills/hyperframes` | обвязка | нет |
| `skills/OpenMontage` | монтаж | нет |

Практический совет: переносить **только файлы `SKILL.md`**, не всю папку — там ассеты и примеры на сотни мегабайт.

---

## 9. Правила заказчика — нарушать нельзя

1. **Remotion запрещён.**
2. **Камера (zoom) запрещена** — пробовали, отклонено.
3. **Пиксель 16-bit**, не «современный» плоский стиль.
4. **Волна — вход и выход** ролика, тело ролика на тематическом фоне.
5. **Маскот действует** в каждом кадре: держит, показывает, толкает, сидит. Не декор.
6. **Крупный текст — жёсткое правило: минимум 8 логических px (32 экранных).** Заголовки 10–20. Если не влезает — режь текст, а не кегль. Кегль меньше 8 в окне — брак, заказчик возвращает на переделку.
7. **Шапка опущена на 140 экранных px** (35 логических) — иначе Reels перекрывает интерфейсом.
8. **Кнопка подписки не пересекается с маскотом.**
9. Публиковать под новым именем, если файл занят просмотрщиком.
10. Всегда проверять **рендер-кадры**, а не описывать словами.

---

## 10. Грабли среды (Windows)

1. **PowerShell портит кириллицу** в `node -e`, `Set-Content -Encoding utf8`, `Out-File`.
   Решение: писать `.mjs` файлы через инструмент `write` и запускать `node file.mjs`.
2. **BOM ломает JSON**: `SyntaxError: Unexpected token '﻿'`.
   Решение: `fs.writeFileSync(path, text, 'utf8')` из Node, не PowerShell.
3. **`Copy-Item` падает**, если файл открыт в просмотрщике.
   Решение: новое имя (`-v2`, `-final`).
4. **`ImageData` не определён** в Node — брать `ctx.createImageData(w, h)`.
5. **`frameIndex` и другие функции** легко потерять при замене блока в библиотеке —
   после правки `pixel-lib.mjs` всегда `node --check` и импорт-тест.
6. **`txt()` требует ctx первым аргументом.** Ошибка `ctx.save is not a function` = забыл ctx.

---

## 11. Чек-лист передачи

- [ ] Скопировать папки из раздела 3
- [ ] `npm install`
- [ ] `node tools/fetch-model.mjs` (если нужна офлайн-озвучка)
- [ ] `node tools/env-check.mjs` — окружение в порядке
- [ ] `node tools/render.mjs --scene reels/043-sycophancy-alt2/scene.mjs --fonts assets/fonts --out work/test.mp4 --stills 5` — рендер идёт
- [ ] Прочитать `DESIGN-KIT.md` раздел 2 (жёсткие правила)
- [ ] Прочитать раздел 9 этого файла (правила заказчика)
- [ ] Не копировать `.env.local` в чат

---

## 12. Первое, что стоит сделать в новой сессии

1. `node tools/env-check.mjs`
2. Открыть `reels/043-sycophancy-alt2/scene.mjs` — это самый свежий пример (вёрстка по образцу).
3. Открыть `reels/040-sycophancy-waves/scene.mjs` — пример на основном ките с волнами.
4. Сделать один тестовый рендер из шага 11.
5. Только после этого — новая тема.
