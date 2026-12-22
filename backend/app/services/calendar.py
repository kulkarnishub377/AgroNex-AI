"""Crop calendar engine: port of js/engine/calendar.js. Templates come from js/data/calendars.js (data/calendars.json)."""
from datetime import date

from . import agronomy
from .jsnum import add_days, diff_days, parse_date, r2

STAGE_KEYS = ("ini", "dev", "mid", "late")


class CalendarError(Exception):
    def __init__(self, message: str, field: str):
        super().__init__(message)
        self.message, self.field = message, field


def stages(crop: dict, sowing_date: str) -> list[dict]:
    kcs = (crop["kcIni"], (crop["kcIni"] + crop["kcMid"]) / 2, crop["kcMid"], (crop["kcMid"] + crop["kcEnd"]) / 2)
    out, offset = [], 0
    for key, length, kc in zip(STAGE_KEYS, crop["stageDays"], kcs):
        out.append({"key": key, "start": add_days(sowing_date, offset),
                    "end": add_days(sowing_date, offset + length - 1), "kc": r2(kc)})
        offset += length
    return out


def _status(task_id: str, day: str, today: str, done: set, assume_past_done: bool, overdue_days: int, due_days: int) -> str:
    if task_id in done:
        return "done"
    d = diff_days(day, today)
    if d < 0:
        return "done" if assume_past_done and -d > overdue_days else "overdue"
    return "due" if d <= due_days else "upcoming"


def generate(crop_key: str, sowing_date: str, *, completed_ids=(), today: str | None = None,
             assume_past_done: bool = False, overdue_window_days: int = 3, due_window_days: int = 2) -> dict:
    crop = agronomy.crops().get(crop_key)
    if not crop:
        raise CalendarError(f"Unknown cropKey: {crop_key}", "cropKey")
    if parse_date(sowing_date) is None:
        raise CalendarError("Invalid sowingDate", "sowingDate")
    templates = agronomy.calendars()
    template = templates.get(crop_key) or templates["_default"]
    total = sum(crop["stageDays"])
    today = today or date.today().isoformat()
    done = set(completed_ids)
    tasks = []
    for t in template:
        first = total - 1 if t.get("atEnd") else t["dayOffset"]
        offsets = [first]
        if t.get("repeatEvery"):
            until = t["repeatUntil"] if t.get("repeatUntil") is not None else total - 1
            offsets += range(first + t["repeatEvery"], until + 1, t["repeatEvery"])
        for i, off in enumerate(offsets, 1):
            day = add_days(sowing_date, off)
            tid = f"{crop_key}:{t['key']}" + (f":{i}" if len(offsets) > 1 else "")
            tasks.append({"id": tid, "date": day, "type": t["type"], "titleKey": t["titleKey"], "notesKey": t["notesKey"],
                          "title": t["title"], "notes": t["notes"],
                          "status": _status(tid, day, today, done, assume_past_done, overdue_window_days, due_window_days)})
    tasks.sort(key=lambda x: (x["date"], x["id"]))
    return {"cropKey": crop_key, "sowingDate": sowing_date, "stages": stages(crop, sowing_date), "tasks": tasks}
