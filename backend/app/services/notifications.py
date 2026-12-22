"""Creates the farmer's notifications from the advice engine and the crop calendar when the list is opened.

Each event has a dedupe key, so it is announced once: daily for water and spraying advice, weekly for slower risks,
once per leaf scan and once per calendar task. Advice based on the offline sample weather is never announced.
"""
import time
from datetime import date

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models import Farm, Notification, PriceAlert, User
from . import advice, decision, mandi, weather

REFRESH_S = 60
DAILY = {"R_IRRIGATE", "R_DELAY_RAIN", "R_NO_SPRAY", "R_HEAT_STRESS"}
TYPE = {"irrigation": "irrigation", "weather": "weather", "fertilizer": "weather", "disease": "disease"}
_USES_WEATHER = {r[0]: r[3] for r in decision.RULES}
_checked: dict[str, float] = {}


def notification_out(n: Notification) -> dict:
    return {"id": n.id, "type": n.type or "system", "title": n.title, "body": n.body, "read": n.read, "payload": n.payload,
            "link": (n.payload or {}).get("link"), "createdAt": n.created_at.isoformat() if n.created_at else None}


def _advice(db: Session, user: User, farm: Farm, wx: dict):
    """Yields unsaved notifications for the growing crops of one farm."""
    today = date.fromisoformat(wx["daily"][0]["date"])
    week = "{0}-W{1:02}".format(*today.isocalendar())
    for planting in (c for c in farm.crops if c.status == "growing"):
        report = advice.report(db, farm, planting, wx)
        where = {"farm": farm.name, "cropKey": planting.crop_key}
        crop = planting.crop_key.capitalize()
        for r in report["recommendations"]:
            rule = r["ruleId"]
            if r["priority"] == "low" or rule == "R_TASKS_DUE" or (_USES_WEATHER[rule] and report["flags"]["fallbackWeather"]):
                continue
            when = today.isoformat() if rule in DAILY else week
            if rule == "R_DISEASE_CONF":
                when = advice.latest_scan(db, farm)["id"]
            first = r["reasoning"][0]
            yield Notification(user_id=user.id, type=TYPE.get(r["category"], "system"), dedupe_key=f"{rule}:{planting.id}:{when}",
                               title=f"{r['category'].capitalize()} advice for {crop} ({farm.name})"[:200], body=first["text"],
                               payload={"kind": "advice", "titleKey": r["titleKey"], "params": r["params"], "item": first,
                                        "link": f"#/advisor?farm={farm.id}&crop={planting.id}", **where})
        try:
            tasks = advice.crop_calendar(db, planting, today.isoformat())["tasks"]
        except advice.calendar.CalendarError:
            continue
        for t in tasks:
            if t["status"] in ("due", "overdue"):
                yield Notification(user_id=user.id, type="task", dedupe_key=f"task:{planting.id}:{t['id']}:{t['date']}",
                                   title=f"{t['title']['en']}: {crop} ({farm.name})"[:200], body=t["notes"]["en"],
                                   payload={"kind": "task", "taskTitle": t["title"], "taskNotes": t["notes"], "date": t["date"],
                                            "link": f"#/calendar?planting={planting.id}", **where})


def _price_alerts(db: Session, user: User):
    """One notification per alert per day, from live prices only (never from the saved ones)."""
    for a in db.scalars(select(PriceAlert).where(PriceAlert.user_id == user.id)):
        prices = mandi.get_prices(db, a.commodity, a.state)
        row = prices["source"] == "live" and mandi.alert_hit(a.direction, a.price, a.market, prices["rows"])
        if not row:
            continue
        crop = mandi.commodity(a.commodity)["name"]["en"]
        yield Notification(user_id=user.id, type="market", dedupe_key=f"price:{a.id}:{row['date']}",
                           title=f"{crop}: Rs {row['modal']:.0f} at {row['market']}"[:200],
                           body=f"Your alert for Rs {a.price:.0f} or {'more' if a.direction == 'above' else 'less'} was met.",
                           payload={"kind": "price", "commodity": a.commodity, "market": row["market"], "price": row["modal"],
                                    "target": a.price, "direction": a.direction, "date": row["date"],
                                    "link": f"#/mandi?commodity={a.commodity}"})


def _generate(db: Session, user: User):
    yield from _price_alerts(db, user)
    for farm in db.scalars(select(Farm).where(Farm.owner_id == user.id)):
        if any(c.status == "growing" for c in farm.crops):
            yield from _advice(db, user, farm, weather.get_weather(farm.lat, farm.lon))


def refresh(db: Session, user: User) -> None:
    """Adds what is new since the last look (checked at most once a minute per user)."""
    if time.monotonic() - _checked.get(user.id, -REFRESH_S) < REFRESH_S:
        return
    _checked[user.id] = time.monotonic()
    known = set(db.scalars(select(Notification.dedupe_key).where(Notification.user_id == user.id)))
    for n in list(_generate(db, user)):
        if n.dedupe_key not in known:
            known.add(n.dedupe_key)
            db.add(n)
    try:
        db.commit()
    except IntegrityError:  # another request saved the same events a moment ago
        db.rollback()


def clear_cache() -> None:
    _checked.clear()
