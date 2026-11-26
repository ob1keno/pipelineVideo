#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Утренний дайджест: собирает фиды и раскладывает кандидатов по приоритету.

Смысл: к моменту, когда откроется чат, сырьё уже собрано и отсортировано. Отбор тем
(«это интересно, это нет») остаётся за редактором — скрипт только ранжирует и чистит дубли.

Запуск:
    python daily_digest.py                  # обычный прогон за сутки
    python daily_digest.py --hours 48       # окно пошире
    python daily_digest.py --no-collect     # не ходить в сеть, взять последний raw

Выход: output/digest/YYYY-MM-DD.md
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

sys.path.insert(0, str(Path(__file__).resolve().parent))
import collect as C  # noqa: E402  (переиспользуем загрузку фидов и парсеры)

ROOT = C.ROOT
DIGEST_DIR = ROOT / "output" / "digest"
RAW_DIR = ROOT / "output" / "raw"

# Вес источника: лаборатория и практик важнее пересказов, community — самый шумный слой
SOURCE_WEIGHT = {
    "lab": 3.0,
    "practitioner": 3.0,
    "newsletter": 2.0,
    "news": 2.0,
    "community": 0.8,
    "arxiv": 0.4,
}

# Что делает заголовок новостью, а не заметкой
HIT = re.compile(
    r"\b(openai|anthropic|google|deepmind|meta|microsoft|nvidia|mistral|deepseek|qwen|"
    r"apple|samsung|nothing|uber|tesla|figma|adobe|amazon|github|hugging|claude|gemini|"
    r"chatgpt|gpt|copilot|llama|модель|нейросет|агент|ии)\b",
    re.IGNORECASE,
)
NOISE = re.compile(
    r"(ask hn|show hn|who wants to be hired|who is hiring|sponsor|newsletter|podcast|"
    r"top \d+ ai news|weekly roundup|этот пост|подписывайтесь|реклама)",
    re.IGNORECASE,
)


def load_raw_latest() -> list[dict]:
    files = sorted(RAW_DIR.glob("*.json"))
    if not files:
        return []
    data = json.loads(files[-1].read_text(encoding="utf-8"))
    return data.get("items", [])


def score(item: dict) -> float:
    s = SOURCE_WEIGHT.get(item.get("category", ""), 1.0)
    title = item.get("title") or ""
    text = item.get("text") or ""

    if NOISE.search(title):
        s -= 2.5
    if HIT.search(title):
        s += 1.5
    if re.search(r"\d", title):
        s += 0.8                      # цифра в заголовке — почти всегда факт
    if 25 <= len(title) <= 110:
        s += 0.4
    if len(text) < 40:
        s -= 0.3                      # почти пустое описание (HN, Reddit)

    # свежесть: за последние 6 часов +1, старше суток штраф
    dt = C.parse_date(item.get("published_at"))
    if dt:
        age_h = (datetime.now(timezone.utc) - dt).total_seconds() / 3600
        s += 1.0 if age_h <= 6 else 0.4 if age_h <= 18 else -0.4
    return s


def dedupe(items: list[dict]) -> list[dict]:
    seen_titles, seen_urls, out = set(), set(), []
    for it in items:
        t = re.sub(r"[^a-zа-я0-9 ]", "", (it.get("title") or "").lower())[:55]
        u = (it.get("primary_url") or it.get("url") or "").split("?")[0]
        key_u = re.sub(r"https?://(www\.)?", "", u)[:80]
        if t in seen_titles or (key_u and key_u in seen_urls):
            continue
        seen_titles.add(t)
        if key_u:
            seen_urls.add(key_u)
        out.append(it)
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description="Утренний дайджест AI-Media")
    ap.add_argument("--hours", type=int, default=26, help="окно свежести")
    ap.add_argument("--since-today", action="store_true", help="только опубликованное сегодня (по локальной дате)")
    ap.add_argument("--no-collect", action="store_true", help="не ходить в сеть")
    ap.add_argument("--top", type=int, default=20)
    args = ap.parse_args()

    items: list[dict] = []
    if not args.no_collect:
        feeds = C.load_json(C.SOURCES_DIR / "blogs.json", {"feeds": []})
        got, failures = C.collect_rss(feeds, since_days=max(2, args.hours // 24 + 1))
        items = got
        if failures:
            print("не ответили:", ", ".join(label for label, _ in failures))
    if not items:
        items = load_raw_latest()
        print("взял последний сохранённый прогон:", len(items), "записей")

    cutoff = datetime.now(timezone.utc) - timedelta(hours=args.hours)
    today_local = datetime.now().date()
    fresh = []
    for it in items:
        dt = C.parse_date(it.get("published_at"))
        if not dt or dt < cutoff:
            continue
        if args.since_today and dt.astimezone().date() != today_local:
            continue
        fresh.append(it)

    ranked_all = sorted(dedupe(fresh), key=score, reverse=True)

    # Не больше трёх записей с одного источника: иначе TechCrunch вытесняет первоисточники
    # и дайджест превращается в ленту одного издания.
    per_source: dict[str, int] = {}
    ranked = []
    for it in ranked_all:
        src = it.get("source", "")
        if per_source.get(src, 0) >= 3:
            continue
        per_source[src] = per_source.get(src, 0) + 1
        ranked.append(it)
        if len(ranked) >= args.top:
            break

    today = datetime.now().strftime("%Y-%m-%d")
    out = DIGEST_DIR / f"{today}.md"
    out.parent.mkdir(parents=True, exist_ok=True)

    lines = [
        f"# Дайджест {today}",
        "",
        f"Собрано за {args.hours} ч: **{len(fresh)}** записей, показаны {len(ranked)} лучших. "
        f"Сборка: {datetime.now().strftime('%H:%M')}.",
        "",
        "Отбор тем — за редактором: ниже только кандидаты, отсортированные по источнику, свежести "
        "и наличию факта в заголовке.",
        "",
        "| # | Время | Источник | Заголовок | Оценка |",
        "|---|---|---|---|---|",
    ]
    for i, it in enumerate(ranked, 1):
        t = (it.get("published_at") or "")[11:16]
        title = (it.get("title") or "").replace("|", "/")[:110]
        url = it.get("primary_url") or it.get("url") or ""
        lines.append(f"| {i} | {t} | {it.get('source','')} | [{title}]({url}) | {score(it):.1f} |")

    lines += ["", "## Как читать", "",
              "- Источники `lab` и `practitioner` — первоисточники, с них начинать.",
              "- `community` (HN, Reddit) — датчик темы, не факт: нужен переход по ссылке.",
              "- arXiv в списке почти всегда шум для широкой аудитории.",
              ""]
    out.write_text("\n".join(lines), encoding="utf-8")
    print(f"дайджест: {out.relative_to(ROOT)} · кандидатов {len(ranked)} из {len(fresh)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
