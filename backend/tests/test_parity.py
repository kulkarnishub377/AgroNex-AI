"""The Python calendar and decision engines must give the same answer as the browser engines."""
import random
from datetime import date, timedelta

import pytest

from app.services import agronomy, calendar, decision, irrigation

from js_engines import run_js

TODAY = date(2026, 7, 10)
LEAVES = ["Tomato___Late_blight", "Tomato___healthy", "Potato___Late_blight", "Something___Not_known"]


def iso(days):
    return (TODAY + timedelta(days=days)).isoformat()


def test_calendar_parity():
    cases = []
    for crop in agronomy.crops():
        for sown in (-3, -40, -100):
            ids = [f"{crop}:basal_fert", f"{crop}:scouting:2"]
            cases.append((crop, iso(sown), ids, sown != -40))
    js = run_js([("calendar", c, s, {"today": iso(0), "completedIds": ids, "assumePastDone": past}) for c, s, ids, past in cases])
    for (c, s, ids, past), expected in zip(cases, js):
        assert calendar.generate(c, s, completed_ids=ids, today=iso(0), assume_past_done=past) == expected, (c, s)


def _context(rnd: random.Random) -> dict:
    crop = rnd.choice(list(agronomy.crops()))
    sown = iso(-rnd.randint(0, 200))
    dry = rnd.random() < 0.5
    daily = [{"date": iso(i), "rainMm": 0 if dry else rnd.choice([0, 1.5, 6, 14.2, 30]), "rainProbPct": rnd.choice([None, 10, 65, 100]),
              "tmax": rnd.choice([26, 31.5, 39, 41.2]), "tmin": rnd.choice([14, 21.3]), "et0Mm": rnd.choice([3.1, 5.5]),
              "windMaxKmh": rnd.choice([None, 6, 14.5, 22])} for i in range(7)]
    weather = {"daily": daily, "source": rnd.choice(["remote", "fallback"]), "fetchedAt": None,
               "current": rnd.choice([{"humidity": 85, "windKmh": 9}, {"humidity": 50.5, "windKmh": 18.4}, {}])}
    planting = {"id": "c1", "cropKey": crop, "status": rnd.choice(["growing", "growing", "harvested"]), "sowingDate": sown,
                "areaAcres": rnd.choice([1, 2.5]), "soilMoisturePct": rnd.choice([None, 12, 24.5]), "lastIrrigationDate": rnd.choice([None, iso(-6)])}
    farm = {"id": "f 1", "soilType": rnd.choice(list(agronomy.soils())),
            "soilTest": rnd.choice([None, {"N": 80, "P": 40, "K": 40, "ph": 6.5, "testedOn": iso(-90)},
                                    {"N": 1, "P": 1, "K": 1, "ph": 7, "testedOn": iso(-900)}])}
    ctx = {"today": iso(0), "farm": farm, "planting": planting, "cropDef": agronomy.crops()[crop],
           "weather": weather if rnd.random() < 0.95 else None,
           "calendar": calendar.generate(crop, sown, today=iso(0), assume_past_done=True) if rnd.random() < 0.95 else None}
    if rnd.random() < 0.95:
        ctx["irrigation"] = irrigation.recommend({**planting, "soilType": farm["soilType"], "weather": weather,
                                                  "method": rnd.choice([None, "drip", "flood"])})
    if rnd.random() < 0.7:
        p = rnd.choice([0.93, 0.7, 0.55, 0.31])
        ctx["latestDisease"] = {
            "createdAt": iso(-rnd.choice([0, 5, 20])) + "T08:00:00+00:00", "uncertainty": {"level": "medium"},
            "model": {"name": "m", "isMock": rnd.random() < 0.4},
            "topK": [{"classLabel": rnd.choice(LEAVES), "cropKey": rnd.choice(["tomato", crop]), "isHealthy": rnd.random() < 0.3, "probability": p},
                     {"classLabel": "Tomato___Early_blight", "cropKey": "tomato", "isHealthy": False, "probability": 1 - p}]}
    return ctx


def _strip(report):
    return {k: v for k, v in report.items() if k != "generatedAt"}


def test_decision_parity():
    rnd = random.Random(7)
    ctxs = [_context(rnd) for _ in range(800)]
    fired = set()
    for i, (ctx, expected) in enumerate(zip(ctxs, run_js([("decision", c) for c in ctxs]))):
        report = decision.evaluate(ctx)
        fired |= {r["ruleId"] for r in report["recommendations"]}
        assert _strip(report) == _strip(expected), f"case {i}"
    assert fired == {r[0] for r in decision.RULES}  # every rule was exercised


@pytest.mark.parametrize("crop", ["tomato", "banana"])
def test_calendar_rejects_bad_input(crop):
    with pytest.raises(calendar.CalendarError):
        calendar.generate(crop, "not-a-date")
    with pytest.raises(calendar.CalendarError):
        calendar.generate("nope", iso(0))
