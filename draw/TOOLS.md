# Инструменты: 48 скриптов

Все в `tools/`, запуск `node tools/<имя>.mjs --флаг значение`.

---

## Рендер

| Скрипт | Что делает | Пример |
|---|---|---|
| **render.mjs** | кадры → контактный лист → mp4. Главный инструмент | `node tools/render.mjs --scene reels/044/scene.mjs --fonts assets/fonts --out out/044.mp4 --voice v.wav --music m.wav` |
| **still.mjs** | один кадр за 2 с вместо 40-секундного рендера | `node tools/still.mjs --scene reels/044/scene.mjs --at 5.5 --fonts assets/fonts --out work/chk.png` |
| **finish-reel.mjs** | финальный прогон: импорт → проверка → музыка → рендер | `node tools/finish-reel.mjs --reel 044-waves-tiktok --bpm 145` |
| **new-reel.mjs** | создать папку новой сцены из шаблона | `node tools/new-reel.mjs 052-tema "Название"` |
| **imgdiff.mjs** | числовое сравнение двух кадров: шов петли | `node tools/imgdiff.mjs a.png b.png` |

### Флаги `render.mjs`

| Флаг | Значение |
|---|---|
| `--scene` | путь к `scene.mjs` |
| `--fonts` | папка шрифтов (`assets/fonts`) |
| `--out` | выходной mp4 |
| `--voice` / `--music` | дорожки |
| `--frames` | `png` \| `jpeg` (jpeg быстрее, для черновика) |
| `--frames-dir` | куда складывать кадры |
| `--from` / `--to` | ограничить отрезок (секунды) |
| `--stills` | список кадров через запятую: `--stills 2,8,15` |
| `--sheet` | контактный лист |
| `--fps` / `--scale` / `--crf` / `--preset` | кодирование |
| `--style` | стиль-пак |
| `--timings` | `timings.json` для титров |

---

## Голос

| Скрипт | Что делает |
|---|---|
| **tts.mjs** | офлайн-озвучка (sherpa-onnx, piper) + тайминги. Флаги: `--script --out-dir --model-dir --pitch` |
| **eleven.mjs** | ElevenLabs через прокси, **кэш по фразе** |
| **tts-eleven.mjs** | старый вариант Eleven |
| **voice-import.mjs** | импорт внешней озвучки: один файл или файл на фразу |
| **voice-check.mjs** | распознавание записи (GigaAM v3) и сверка со сценарием. Флаги: `--voice --script --timings --model-dir --min --report --phrase-slack` |
| **voice-f0.mjs** | медианная основная частота — «толщина» голоса |
| **voice-cached.mjs** | кэширующая обёртка |
| **word-profile.mjs** | профиль слов для таймингов |

**Порог `voice-check`:** 85% слов должны совпасть. Код 0 — ок, 2 — не совпало, 1 — проверить не удалось.

---

## Музыка и звук

| Скрипт | Что делает |
|---|---|
| **music.mjs** | фоновая подложка, BPM 88–100 |
| **music-psy.mjs** | пси-транс 145, шесть слоёв |
| **music-dark.mjs** | дарк-пси 142, андалузский ход |
| **music-techno.mjs** | техно-дарк 142, без лида |
| **sfx.mjs** | синтез 13 эффектов в `assets/sfx/` |
| **mix-sfx.mjs** | музыка + cue-лист → общий микс |
| **ambient.mjs** | эмбиент для длинных роликов |
| **normalize-audio.mjs** | привести к −14 LUFS |
| **hear.mjs** | послушать фрагмент (диагностика) |

Подробности — [MUSIC.md](MUSIC.md).

---

## Графика

| Скрипт | Что делает |
|---|---|
| **pixel-lib.mjs** | **основной кит**: 85 функций, 7 цветов |
| **pixel-kit.mjs** | сборка спрайтов кита |
| **pixel-styles.mjs** | варианты стилей |
| **pixelize.mjs** | превратить картинку в пиксель-арт |
| **scheme.mjs** | схемы из линий |
| **chart.mjs** | графики в стиле кита |
| **codewall.mjs** | стена кода |
| **mascot-all.mjs** | лист всех маскотов |
| **mascot-designs.mjs** | варианты дизайна маскотов |
| **mascot-proto.mjs** | прототипы |
| **mascot-roles.mjs** | роли маскотов |
| **mascot-wave.mjs** | маскот с волной |
| **alt-kit-sheet.mjs** | лист PICO-8 кита |
| **slice-waves.mjs** | нарезать гравюру Хокусая на кадры |
| **sprite-export.mjs** | экспорт спрайтов в PNG |
| **canvas-test.mjs** | проверка окружения Canvas |

---

## Обложки

| Скрипт | Что делает |
|---|---|
| **covers.mjs** | обложки для соцсетей |
| **covers-sheet.mjs** | контактный лист обложек |
| **cover-vk.mjs** | VK: 1590×400, безопасная зона 1196×400, 1920×768 |
| **cover-043.mjs** | обложка конкретного ролика |

---

## Проверки

| Скрипт | Что делает |
|---|---|
| **env-check.mjs** | что заполнено в `.env.local`, без раскрытия секретов |
| **env-proof.mjs** | доказательство работы окружения |
| **proxy-check.mjs** | работает ли прокси и из какой страны |
| **accent-check.mjs** | проверка ударений в тексте |
| **gradient-report.mjs** | поиск запрещённых градиентов в сцене |
| **imgdiff.mjs** | сравнение кадров |

---

## Тексты и сборка

| Скрипт | Что делает |
|---|---|
| **texts.mjs** | собрать `TEXTS.md` из всех `script.json` |
| **pack-handoff.mjs** | собрать `handoff.zip` для передачи. Флаг `--zip` |
| **fetch-model.mjs** | скачать модель офлайн-озвучки (~225 МБ) |

---

## Типичный прогон

```bash
# 1. новая сцена
node tools/new-reel.mjs 052-tema "Название"

# 2. озвучка (кэш по фразе — только изменённое)
node tools/eleven.mjs --script reels/052-tema/script.json --out-dir work/052/el

# 3. проверка записи
node tools/voice-check.mjs --voice work/052/el/voice.wav \
  --script reels/052-tema/script.json --timings work/052/el/timings.json \
  --model-dir models/gigaam-v3 --min 0.85

# 4. музыка
node tools/music-techno.mjs --out work/052/music.wav --duration 12 --bpm 142

# 5. микс
node tools/mix-sfx.mjs --music work/052/music.wav --cues work/052/cues.json \
  --duration 12 --out work/052/mix.wav

# 6. контрольные кадры (быстро)
node tools/render.mjs --scene reels/052-tema/scene.mjs --fonts assets/fonts \
  --out work/chk.mp4 --from 0 --to 0.05 --stills 2,6,10

# 7. финальный рендер
node tools/render.mjs --scene reels/052-tema/scene.mjs --fonts assets/fonts \
  --out out/052.mp4 --voice work/052/el/voice.wav --music work/052/mix.wav

# 8. обложка
node tools/cover-vk.mjs --reel 052 --out work/052/cover
```
