#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""AI-Media intake collector.

Собирает сырьё для редакционного пайплайна из трёх типов источников:

  1. RSS / Atom  — только стандартная библиотека, ничего не нужно ставить.
  2. X (Twitter) — опционально, через twscrape и твой собственный аккаунт.
                   Нужен отдельный технический аккаунт, см. pipeline/README.md
  3. Ручной экспорт — sources/x_export.json, если X собирался где-то ещё
                   (Apify, расширение браузера, копипаст). Формат описан в README.

Выход:  output/raw/YYYY-MM-DD.json   — нормализованные записи, свежие сверху
Состояние: .state/seen_ids.json      — что уже отдавали раньше (чтобы не дублировать)

Примеры:
    python collect.py --only rss
    python collect.py --only x --limit 8
    python collect.py                      # всё сразу, X пропустится, если нет twscrape
    python collect.py --only rss --include-seen --since-days 7
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

ROOT = Path(__file__).resolve().parent.parent
SOURCES_DIR = ROOT / "sources"
OUT_DIR = ROOT / "output" / "raw"
STATE_DIR = ROOT / ".state"
UA = "Mozilla/5.0 (compatible; AIMediaIntake/1.0; +https://t.me/)"
HTTP_TIMEOUT = 15

# Прокси берётся из AI_MEDIA_PROXY или --proxy. Нужен, потому что часть источников
# (Anthropic, Meta, VentureBeat, Ars) из сети РФ недоступна.
PROXY = os.environ.get("AI_MEDIA_PROXY", "")


# ---------------------------------------------------------------- утилиты

def load_json(path: Path, default):
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except Exception as exc:
        print(f"  ! не смог прочитать {path.name}: {exc}")
        return default


def save_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"[ \t\r\f\v]+")
URL_RE = re.compile(r"https?://\S+")


def strip_html(value: str) -> str:
    if not value:
        return ""
    text = re.sub(r"(?is)<(script|style).*?</\1>", " ", value)
    text = re.sub(r"(?i)<br\s*/?>|</p>", "\n", text)
    text = TAG_RE.sub(" ", text)
    text = html.unescape(text)
    text = WS_RE.sub(" ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def clip(text: str, limit: int = 1200) -> str:
    text = (text or "").strip()
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def parse_date(value: str | None):
    if not value:
        return None
    value = value.strip()
    try:
        dt = parsedate_to_datetime(value)
    except Exception:
        dt = None
    if dt is None:
        cleaned = value.replace("Z", "+00:00")
        try:
            dt = datetime.fromisoformat(cleaned)
        except Exception:
            for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d", "%d.%m.%Y"):
                try:
                    dt = datetime.strptime(value, fmt)
                    break
                except Exception:
                    continue
    if not dt:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def http_get(url: str, retries: int = 1) -> bytes:
    last = None
    for attempt in range(retries + 1):
        try:
            if PROXY:
                # requests умеет socks5h (с резолвом DNS на стороне прокси), urllib — нет
                import requests

                resp = requests.get(
                    url,
                    timeout=HTTP_TIMEOUT,
                    headers={"User-Agent": UA, "Accept": "application/rss+xml, application/xml, text/xml, */*"},
                    proxies={"http": PROXY, "https": PROXY},
                )
                if resp.status_code >= 400:
                    last = f"HTTP {resp.status_code}"
                    if resp.status_code in (403, 404, 410):
                        break
                else:
                    return resp.content
            else:
                req = urllib.request.Request(
                    url,
                    headers={"User-Agent": UA, "Accept": "application/rss+xml, application/xml, text/xml, */*"},
                )
                with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT) as resp:
                    return resp.read()
        except Exception as exc:  # таймауты, DNS, TLS, ошибки прокси
            last = f"{type(exc).__name__}: {str(exc)[:80]}"
        time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(last or "unknown error")


def localname(tag: str) -> str:
    return tag.rsplit("}", 1)[-1].lower()


def make_id(*parts: str) -> str:
    raw = "|".join(p for p in parts if p)
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:16]


def make_item(**kwargs) -> dict:
    return {
        "id": kwargs.get("id") or make_id(kwargs.get("url", ""), kwargs.get("title", "")),
        "source_type": kwargs.get("source_type", ""),
        "source": kwargs.get("source", ""),
        "handle": kwargs.get("handle"),
        "title": clip(kwargs.get("title", ""), 300),
        "text": clip(kwargs.get("text", "")),
        "url": kwargs.get("url", ""),
        "primary_url": kwargs.get("primary_url") or kwargs.get("url", ""),
        "author": kwargs.get("author", ""),
        "published_at": kwargs.get("published_at"),
        "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "category": kwargs.get("category", ""),
        "priority": kwargs.get("priority", 0),
    }


# ---------------------------------------------------------------- RSS

import xml.etree.ElementTree as ET


def read_field(item, names: tuple[str, ...]) -> str:
    """Достаёт первое непустое значение среди дочерних элементов с подходящим именем."""
    for child in item:
        if localname(child.tag) in names:
            text = "".join(child.itertext())
            if text and text.strip():
                return text.strip()
    return ""


def first_link(item) -> str:
    for child in item:
        if localname(child.tag) != "link":
            continue
        href = child.get("href")
        if href:
            return href.strip()
        if child.text and child.text.strip():
            return child.text.strip()
    guid = read_field(item, ("guid", "id"))
    return guid if guid.startswith("http") else ""


def parse_feed(payload: bytes, label: str, category: str) -> list[dict]:
    try:
        root = ET.fromstring(payload)
    except ET.ParseError as exc:
        raise RuntimeError(f"не разобрал XML: {exc}")

    nodes = [el for el in root.iter() if localname(el.tag) in ("item", "entry")]
    items = []
    for node in nodes:
        title = strip_html(read_field(node, ("title",)))
        link = first_link(node)
        body = read_field(node, ("description", "summary", "content", "encoded"))
        body = strip_html(body)
        published = parse_date(read_field(node, ("pubdate", "published", "updated", "date", "created")))
        author = strip_html(read_field(node, ("author", "creator")))
        if not (title or body):
            continue
        items.append(
            make_item(
                source_type="rss",
                source=label,
                title=title or body[:120],
                text=body,
                url=link,
                author=author,
                published_at=published.isoformat(timespec="seconds") if published else None,
                category=category,
            )
        )
    return items


def fetch_one_feed(feed: dict, cutoff, default_limit: int = 20) -> tuple[str, list[dict], str | None]:
    url = feed.get("url", "")
    label = feed.get("label") or url
    if not url:
        return label, [], "нет url"
    try:
        parsed = parse_feed(http_get(url), label, feed.get("category", ""))
    except Exception as exc:
        return label, [], str(exc)

    fresh = []
    for it in parsed:
        if cutoff and it["published_at"]:
            dt = parse_date(it["published_at"])
            if dt and dt < cutoff:
                continue
        fresh.append(it)

    # свежие сверху, лишнее отрезаем: один фид не должен забивать весь дайджест
    fresh.sort(key=lambda x: parse_date(x["published_at"]) or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
    limit = int(feed.get("limit") or default_limit)
    return label, fresh[:limit], None


def collect_rss(feeds_cfg: dict, since_days: int | None) -> tuple[list[dict], list[tuple[str, str]]]:
    """Параллельный обход фидов: последовательно 24 фида с таймаутами — это минуты ожидания."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=since_days) if since_days else None
    feeds = [f for f in feeds_cfg.get("feeds", []) if f.get("active", True) and f.get("url")]
    if not PROXY:
        skipped = [f.get("label") or f.get("url") for f in feeds if f.get("needs_proxy")]
        feeds = [f for f in feeds if not f.get("needs_proxy")]
        if skipped:
            print(f"  – пропущено без прокси: {', '.join(skipped)}")
    items, failures = [], []

    with ThreadPoolExecutor(max_workers=min(10, max(1, len(feeds)))) as pool:
        futures = [pool.submit(fetch_one_feed, feed, cutoff) for feed in feeds]
        for future in as_completed(futures):
            label, fresh, error = future.result()
            if error:
                failures.append((label, error))
                print(f"  ✗ {label:<26} {error[:70]}")
            else:
                items.extend(fresh)
                print(f"  ✓ {label:<26} {len(fresh):>4}")

    # второй проход по упавшим: часть отказов — таймауты и rate limit, они проходят со второй попытки
    if failures:
        by_label = {f.get("label") or f.get("url"): f for f in feeds}
        still_failed = []
        time.sleep(2)
        for label, error in failures:
            feed = by_label.get(label)
            if not feed:
                still_failed.append((label, error))
                continue
            _, fresh, error2 = fetch_one_feed(feed, cutoff)
            if error2:
                still_failed.append((label, error2))
            else:
                items.extend(fresh)
                print(f"  ↻ {label:<26} {len(fresh):>4}   (со второй попытки)")
        failures = still_failed
    return items, failures


# ---------------------------------------------------------------- X

def collect_x_twscrape(cfg: dict, limit: int, pause: float, db_path: Path) -> tuple[list[dict], list[tuple[str, str]]]:
    import asyncio

    from twscrape import API, gather  # noqa: WPS433  (ленивый импорт — без twscrape всё остальное работает)

    async def run():
        api = API(str(db_path))
        pool = await api.pool.get_accounts()
        if not pool:
            user, password = os.environ.get("X_USER"), os.environ.get("X_PASS")
            if not (user and password):
                raise RuntimeError(
                    "нет аккаунта в пуле и не заданы X_USER / X_PASS. "
                    "Создай отдельный технический аккаунт, см. pipeline/README.md"
                )
            await api.pool.add_account(
                user, password, os.environ.get("X_EMAIL", ""), os.environ.get("X_EMAIL_PASS", "")
            )
            await api.pool.login_all()

        items, failures = [], []
        for acc in cfg.get("accounts", []):
            handle = acc.get("handle", "").lstrip("@")
            if not handle:
                continue
            query = f"from:{handle} -filter:replies"
            try:
                tweets = await gather(api.search(query, limit=limit))
            except Exception as exc:
                failures.append((handle, str(exc)))
                print(f"  ✗ @{handle:<22} {exc}")
                await asyncio.sleep(pause)
                continue

            for tw in tweets:
                text = getattr(tw, "rawContent", None) or getattr(tw, "content", "") or ""
                links = []
                for ln in getattr(tw, "links", None) or []:
                    href = ln.get("url") if isinstance(ln, dict) else None
                    if href:
                        links.append(href)
                links += [u for u in URL_RE.findall(text) if u not in links]
                primary = next(
                    (u for u in links if "twitter.com" not in u and "x.com" not in u and "t.co" not in u),
                    f"https://x.com/{handle}/status/{getattr(tw, 'id', '')}",
                )
                dt = getattr(tw, "date", None)
                items.append(
                    make_item(
                        id=f"x{getattr(tw, 'id', '')}",
                        source_type="x",
                        source=acc.get("label", handle),
                        handle=handle,
                        title=strip_html(text.split("\n", 1)[0])[:140],
                        text=text,
                        url=f"https://x.com/{handle}/status/{getattr(tw, 'id', '')}",
                        primary_url=primary,
                        author=getattr(getattr(tw, "user", None), "username", handle),
                        published_at=dt.isoformat(timespec="seconds") if dt else None,
                        category=acc.get("group", ""),
                        priority=acc.get("priority", 0),
                    )
                )
            print(f"  ✓ @{handle:<22} {len(tweets):>4}")
            await asyncio.sleep(pause)
        return items, failures

    return asyncio.run(run())


def collect_x_export(path: Path) -> list[dict]:
    """Ручной экспорт: [{"handle": "...", "text": "...", "url": "...", "date": "..."}]"""
    data = load_json(path, [])
    if isinstance(data, dict):
        data = data.get("items", [])
    items = []
    for row in data:
        if not isinstance(row, dict):
            continue
        dt = parse_date(row.get("date") or row.get("published_at"))
        items.append(
            make_item(
                source_type="x",
                source=row.get("label") or row.get("handle", "x"),
                handle=(row.get("handle") or "").lstrip("@"),
                title=strip_html((row.get("text") or "").split("\n", 1)[0])[:140],
                text=row.get("text", ""),
                url=row.get("url", ""),
                primary_url=row.get("primary_url") or row.get("url", ""),
                published_at=dt.isoformat(timespec="seconds") if dt else None,
                category="x-export",
            )
        )
    return items


# ---------------------------------------------------------------- main

def sort_key(item: dict):
    dt = parse_date(item.get("published_at"))
    return dt or datetime.min.replace(tzinfo=timezone.utc)


def main() -> int:
    global PROXY
    ap = argparse.ArgumentParser(description="AI-Media intake collector")
    ap.add_argument("--only", choices=("all", "rss", "x"), default="all")
    ap.add_argument("--proxy", default=os.environ.get("AI_MEDIA_PROXY", ""),
                    help="http://user:pass@host:port или socks5h://... для источников, закрытых из РФ")
    ap.add_argument("--limit", type=int, default=10, help="сколько твитов на аккаунт")
    ap.add_argument("--pause", type=float, default=2.0, help="пауза между аккаунтами X, сек")
    ap.add_argument("--since-days", type=int, default=3, help="не брать RSS старше N дней (0 = без ограничения)")
    ap.add_argument("--include-seen", action="store_true", help="не фильтровать уже отданное раньше")
    ap.add_argument("--no-state", action="store_true", help="не писать состояние")
    ap.add_argument("--out", default=None, help="имя выходного файла")
    args = ap.parse_args()

    if args.proxy:
        PROXY = args.proxy if "://" in args.proxy else "http://" + args.proxy
        print(f"прокси: {PROXY.split('@')[-1]}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    state_path = STATE_DIR / "seen_ids.json"
    seen = {} if args.no_state else load_json(state_path, {})

    all_items: list[dict] = []
    failures: list[tuple[str, str]] = []

    if args.only in ("all", "rss"):
        print("\nRSS:")
        feeds = load_json(SOURCES_DIR / "blogs.json", {"feeds": []})
        got, fail = collect_rss(feeds, args.since_days or None)
        all_items += got
        failures += fail

    if args.only in ("all", "x"):
        print("\nX:")
        cfg = load_json(SOURCES_DIR / "x_accounts.json", {"accounts": []})
        export_path = SOURCES_DIR / "x_export.json"
        try:
            got, fail = collect_x_twscrape(cfg, args.limit, args.pause, STATE_DIR / "twscrape.db")
            all_items += got
            failures += fail
        except ImportError:
            if export_path.exists():
                got = collect_x_export(export_path)
                all_items += got
                print(f"  ✓ ручной экспорт {export_path.name:<20} {len(got):>4}")
            else:
                print("  – twscrape не установлен, x_export.json нет — X пропущен")
                print("    pip install twscrape   (и см. pipeline/README.md про технический аккаунт)")
        except Exception as exc:
            failures.append(("X", str(exc)))
            print(f"  ✗ X: {exc}")

    uniq: dict[str, dict] = {}
    for item in sorted(all_items, key=sort_key, reverse=True):
        uniq.setdefault(item["id"], item)

    fresh = {iid: it for iid, it in uniq.items() if iid not in seen}
    payload = fresh if not args.include_seen else uniq

    stamp = datetime.now().strftime("%Y-%m-%d")
    out_path = OUT_DIR / (args.out or f"{stamp}.json")
    save_json(out_path, {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                         "count": len(payload),
                         "items": list(payload.values())})

    if not args.no_state:
        now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
        for iid in payload:
            seen[iid] = now_iso
        keep = [k for k, v in seen.items() if (parse_date(v) or datetime.now(timezone.utc)) > datetime.now(timezone.utc) - timedelta(days=45)]
        save_json(state_path, {k: seen[k] for k in keep})

    by_source: dict[str, int] = {}
    for it in payload.values():
        by_source[it["source"]] = by_source.get(it["source"], 0) + 1
    print(f"\nИтого новых: {len(payload)}  (всего собрано: {len(uniq)}, уже было: {len(uniq) - len(fresh)})")
    print(f"Файл: {out_path.relative_to(ROOT)}")
    if failures:
        print(f"Проблемные источники ({len(failures)}): " + ", ".join(label for label, _ in failures))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
