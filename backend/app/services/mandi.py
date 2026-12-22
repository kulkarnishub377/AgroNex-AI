"""Market prices from data.gov.in, with a 30-minute cache and bundled saved prices when the feed cannot be reached.

normalize, plausible, summarize and alert_hit repeat js/engine/mandi.js.
"""
import json
import re
import time
from functools import lru_cache

import httpx
from sqlalchemy.orm import Session

from ..config import BASE_DIR, DATAGOV_KEY
from ..models import PriceSnapshot

CACHE_TTL = 30 * 60
RETRY_AFTER = 60
PAGE = 10  # what the sample key returns; an own key may return more
MAX_PAGES = 20
# The service times out on the default library user agent, so a plain client name is sent.
HEADERS = {"User-Agent": "mandi-client/1.0"}
_cache: dict[tuple[str, str], tuple[float, dict]] = {}
_failed: dict[tuple[str, str], float] = {}


@lru_cache
def catalog() -> dict:
    return json.loads((BASE_DIR / "app" / "data" / "mandi.json").read_text(encoding="utf-8"))


def commodity(key: str) -> dict | None:
    return next((c for c in catalog()["commodities"] if c["key"] == key), None)


def _num(v) -> float | None:
    try:
        n = float(v)
    except (TypeError, ValueError):
        return None
    return n if 0 <= n < float("inf") else None


def normalize(record: dict) -> dict | None:
    m = re.fullmatch(r"(\d{2})/(\d{2})/(\d{4})", str(record.get("arrival_date") or "").strip())
    modal = _num(record.get("modal_price"))
    text = {k: str(record.get(k) or "").strip() for k in ("state", "district", "market", "variety")}
    if not m or not modal or not text["market"]:
        return None
    return {**text, "date": f"{m[3]}-{m[2]}-{m[1]}", "min": _num(record.get("min_price")),
            "max": _num(record.get("max_price")), "modal": modal}


def _median(values: list[float]) -> float:
    s, h = sorted(values), len(values) // 2
    return s[h] if len(s) % 2 else int((s[h - 1] + s[h]) / 2 + 0.5)


def plausible(rows: list[dict]) -> list[dict]:
    """The feed has typing mistakes (onion at Rs 10 a quintal). A price ten times away from the middle is not trusted."""
    if not rows:
        return []
    mid = _median([r["modal"] for r in rows])
    return [r for r in rows if mid / 10 <= r["modal"] <= mid * 10]


def summarize(rows: list[dict]) -> dict | None:
    if not rows:
        return None
    date = max(r["date"] for r in rows)
    modals = [r["modal"] for r in plausible([r for r in rows if r["date"] == date])]
    return {"date": date, "modal": _median(modals), "low": min(modals), "high": max(modals), "markets": len(modals)}


def alert_hit(direction: str, price: float, market: str, rows: list[dict]) -> dict | None:
    above = direction == "above"
    hits = [r for r in plausible(rows) if (not market or r["market"] == market)
            and (r["modal"] >= price if above else r["modal"] <= price)]
    return (max if above else min)(hits, key=lambda r: r["modal"]) if hits else None


def _live(feed: str, state: str) -> tuple[list[dict], bool]:
    """(rows, partial). Raises when not even the first page arrives."""
    url = "https://api.data.gov.in/resource/" + catalog()["resource"]
    params = {"api-key": DATAGOV_KEY or catalog()["sampleKey"], "format": "json", "limit": 500 if DATAGOV_KEY else PAGE,
              "filters[state.keyword]": state, "filters[commodity]": feed}
    rows, offset = [], 0
    for page in range(MAX_PAGES):
        try:
            r = httpx.get(url, params={**params, "offset": offset}, headers=HEADERS, timeout=8.0)
            r.raise_for_status()
            js = r.json()
            records = js["records"]
        except Exception:
            if page == 0:
                raise
            return rows, True
        rows += [n for n in map(normalize, records) if n]
        offset += len(records)
        if not records or offset >= int(js.get("total") or 0):
            return rows, False
    return rows, True


def _saved(feed: str, state: str) -> list[dict]:
    s = catalog().get("saved") or {}
    if s.get("state") != state:
        return []
    return [{"state": state, "district": r[0], "market": r[1], "variety": r[3], "date": r[4], "min": r[5], "max": r[6], "modal": r[7]}
            for r in s["rows"] if r[2] == feed]


def _remember(db: Session, key: str, state: str, rows: list[dict]) -> None:
    s = summarize(rows)
    if s:
        date = s.pop("date")
        db.merge(PriceSnapshot(commodity=key, state=state, date=date, **s))
        db.commit()


def get_prices(db: Session, key: str, state: str) -> dict:
    """{rows, source: 'live'|'saved'|'none', date, partial}. `key` must be a catalog commodity. Never raises for the feed."""
    k = (key, state)
    hit = _cache.get(k)
    if hit and time.time() - hit[0] < CACHE_TTL:
        return hit[1]
    feed = commodity(key)["feed"]
    if time.time() - _failed.get(k, 0) >= RETRY_AFTER:
        try:
            rows, partial = _live(feed, state)
        except Exception:
            _failed[k] = time.time()
        else:
            s = summarize(rows)
            data = {"rows": rows, "source": "live", "date": s["date"] if s else None, "partial": partial}
            _cache[k] = (time.time(), data)
            _remember(db, key, state, rows)
            return data
    rows = _saved(feed, state)
    s = summarize(rows)
    return {"rows": rows, "source": "saved" if rows else "none", "date": s["date"] if s else None, "partial": bool(rows)}


def clear_cache() -> None:
    _cache.clear()
    _failed.clear()
