"""Decision engine: faithful port of js/engine/decision.js (deterministic rules, NOT machine learning).

evaluate(ctx) -> DecisionReport. ctx keys: farm, planting, cropDef, weather, irrigation, latestDisease, calendar,
soilTest (defaults to farm.soilTest), today. The JS file documents the rules; backend/tests/test_parity.py runs both
engines on the same inputs, so change the two files together.
"""
from datetime import date, datetime, timezone
from urllib.parse import quote

from . import agronomy
from .jsnum import add_days, diff_days, is_num, num, r1, r3, rnd

OPT_FACTOR, FALLBACK_WX_FACTOR, SAMPLE_MODEL_CAP, MAX_CONF = 0.85, 0.6, 0.5, 0.99
SOIL_TEST_MAX_AGE_DAYS, DISEASE_MAX_AGE_DAYS = 730, 14
LEGUMES = ("chickpea", "kidneybeans", "pigeonpeas", "mothbeans", "mungbean", "blackgram", "lentil", "soybean")
IRR_SRC = "Irrigation water-balance estimate"

MISSING = {
    "weather": ("Weather forecast", "Rain, heat and wind drive most timing decisions.",
                "Set the farm latitude and longitude, then open the Weather page once while online.", "#/weather"),
    "irrigation": ("Irrigation estimate", "The irrigation advice needs the water-balance estimate, which needs crop, soil and sowing date.",
                   "Complete the crop planting (crop, sowing date) and farm soil type.", "#/irrigation"),
    "calendar": ("Crop calendar", "Task timing and growth stage come from the crop calendar.",
                 "Add a crop planting with its sowing date.", "#/calendar"),
    "soilTest": ("Soil test", "Without a soil test, nutrient and crop-choice advice stays generic.",
                 "Get the soil tested at a lab or KVK and enter N, P, K and pH on the farm page.", "#/farms"),
    "soilTestStale": ("Soil test (older than 2 years)", "Nutrient levels change over time, so an old test may no longer match the field.",
                      "Repeat the soil test and update the values on the farm page.", "#/farms"),
    "soilMoisture": ("Soil moisture reading", "A real moisture reading is more accurate than the water-balance estimate alone.",
                     "Enter today's soil moisture (%) on the crop planting.", "#/farms"),
    "humidity": ("Current humidity", "High humidity favours fungal disease; without it the risk estimate is rougher.",
                 "Refresh the Weather page while online.", "#/weather"),
}
PATH_CODE = {
    "weather.daily": "weather", "irrigation.today": "irrigation", "calendar.tasks": "calendar", "calendar.stages": "calendar",
    "calendar": "calendar", "soilTest": "soilTest", "planting.soilMoisturePct": "soilMoisture",
    "weather.current.humidity": "humidity",
}


# ---------- helpers ----------
def _eff_rain(p) -> float:
    p = float(p or 0)
    return 0.0 if p < 5 else 0.8 * p


def _path(o, path: str):
    for k in path.split("."):
        if o is None:
            return None
        o = o.get(k)
    return o


def _present(v) -> bool:
    return v is not None and v != "" and v != []


def item(code: str, text: str, link: str | None = None, /, **params) -> dict:
    o = {"code": code, "text": text, "params": params}
    if link:
        o["link"] = link
    return o


def ev(label: str, value, source: str, **extra) -> dict:
    return {"label": label, "value": num(value), "source": source, **extra}


def _crop_name(c) -> str:
    return _path(c, "cropDef.name.en") or _path(c, "planting.cropKey") or "crop"


def disease_name(label) -> str:
    d = agronomy.diseases().get(label)
    if d:
        return d["name"]["en"]
    return " ".join(str(label or "unknown").replace("___", " - ").replace("_", " ").split())


def _pct(p) -> int:
    return min(99, rnd(p * 100))


def _wx_src(c) -> str:
    return f"Weather forecast ({_path(c, 'weather.source') or 'unknown'})"


def _tasks(c, kind, *statuses) -> list[dict]:
    return [t for t in c["tasks"] if t["type"] == kind and t["status"] in statuses]


def _task_title(t) -> str:
    return (t.get("title") or {}).get("en") or t.get("titleKey") or t["id"]


# ---------- context preparation ----------
def _prepare(ctx: dict) -> dict:
    c = dict(ctx)
    c["today"] = ctx.get("today") or date.today().isoformat()
    c["soilTest"] = ctx["soilTest"] if "soilTest" in ctx else _path(c, "farm.soilTest")
    days = c["days"] = _path(c, "weather.daily") or []
    c["fallbackWx"] = _path(c, "weather.source") == "fallback" or _path(c, "irrigation.weatherSource") == "fallback"
    c["tasks"] = _path(c, "calendar.tasks") or []

    d, c["diseaseAgeDays"] = ctx.get("latestDisease"), 0
    if d and d.get("createdAt"):
        age = diff_days(c["today"], d["createdAt"])
        if age is not None and age > DISEASE_MAX_AGE_DAYS:
            d = None
        elif age is not None:
            c["diseaseAgeDays"] = max(0, age)
    if d and not d.get("topK"):
        d = None
    c["disease"] = d
    c["diseaseMock"] = bool(_path(d, "model.isMock"))
    top = c["disTop"] = d["topK"][0] if d else None
    c["disProb"] = float(top.get("probability") or 0) if top else 0.0
    c["diseaseActionable"] = bool(top and not top.get("isHealthy") and c["disProb"] >= 0.4)

    c["stage"] = None
    st = _path(c, "calendar.stages") or []
    for s in st:
        if s["start"] <= c["today"] <= s["end"]:
            c["stage"] = s["key"]
    if not c["stage"] and st and c["today"] > st[-1]["end"]:
        c["stage"] = "done"
    if not c["stage"]:
        c["stage"] = _path(c, "irrigation.today.stage")

    c["irr"] = None
    it = _path(c, "irrigation.today")
    if it and is_num(it.get("depletionMm")) and is_num(it.get("rawMm")):
        dep, raw = it["depletionMm"], it["rawMm"]
        need = max(0, dep - (_eff_rain(days[0].get("rainMm")) if days else 0))
        exp = 0.0
        for x in days[1:3]:
            prob = x.get("rainProbPct")
            exp += _eff_rain(x.get("rainMm")) * ((100 if prob is None else prob) / 100)
        cov = exp / need if need > 0 else 1
        if it["decision"] == "delay_for_rain":
            cov = max(cov, 1)
        c["irr"] = {"due": it["decision"] in ("irrigate", "delay_for_rain") or dep >= raw, "depletion": dep, "raw": raw,
                    "stressed": dep >= raw, "need": need, "expRain": exp, "coverage": cov, "it": it}
    return c


# ---------- rules ----------
def _irrigate(c, _):
    x = c["irr"]
    if not x or not x["due"]:
        return None
    it, dep, raw, rain, etc = x["it"], r1(x["depletion"]), r1(x["raw"]), r1(x["expRain"]), r1(x["it"]["etcMmDay"])
    # water to pump (includes losses of the irrigation method) when known, otherwise the net need
    pumped = (it.get("grossDepthMm") or 0) > 0
    depth = r1(it["grossDepthMm"] if pumped else it["depthMm"] if (it.get("depthMm") or 0) > 0 else x["need"])
    litres = it.get("grossLitres") or it.get("litres") or None
    caveats = [item("simulated_estimate", "This is a simulated water-balance estimate, not a measurement or a guaranteed saving.")]
    if pumped:
        eff = rnd(it["efficiency"] * 100)
        caveats.append(item("includes_losses", f"The amount includes typical losses of your irrigation method: about {eff}% of the pumped water reaches the roots.", pct=eff))
    reasoning = [
        item("deficit_at_limit", f"The estimated soil water deficit ({num(dep)} mm) has reached the readily available water limit ({num(raw)} mm), the point where the crop starts to feel water stress.", depletionMm=dep, rawMm=raw)
        if x["stressed"] else
        item("deficit_near_limit", f"The estimated soil water deficit ({num(dep)} mm) is projected to reach the readily available water limit ({num(raw)} mm) by the end of today.", depletionMm=dep, rawMm=raw),
        item("etc_use", f"The crop is using about {num(etc)} mm of water per day (ETc) at its current growth stage.", etcMmDay=etc),
        item("rain_not_enough", f"Forecast rain over the next 2 days (about {num(rain)} mm effective, weighted by chance of rain) will not cover the deficit.", rainMm=rain)
        if x["coverage"] < 0.6 else
        item("rain_may_cover", f"Forecast rain over the next 2 days could cover part of the deficit (about {num(rain)} mm effective), but it is uncertain.", rainMm=rain),
    ]
    urgency = (0.7 if x["coverage"] >= 1 else 1.0) if x["stressed"] else (0.4 if x["coverage"] >= 0.6 else 0.7)
    return {
        "urgency": urgency, "conf": 0.85, "titleKey": "dec.title.irrigate", "params": {"depthMm": depth},
        "reasoning": reasoning,
        "actions": [
            item("irrigate_depth", f"Consider applying about {num(depth)} mm of water" + (f" (about {num(litres)} litres for this planting)" if litres else "") + ", preferably in the morning or evening.", "#/irrigation", depthMm=depth, litres=litres or 0),
            item("check_soil", "Check the soil by hand (about 10 cm down) before irrigating; skip if it is still clearly moist."),
        ],
        "caveats": caveats,
        "evidence": [
            ev("Soil water deficit", f"{num(dep)} mm", IRR_SRC, labelKey="irrigation.depletion"),
            ev("Readily available water (RAW)", f"{num(raw)} mm", IRR_SRC, labelKey="irrigation.raw"),
            ev("Crop water use (ETc)", f"{num(etc)} mm/day", IRR_SRC, labelKey="irrigation.etc"),
            ev("Expected effective rain, next 2 days", f"{num(rain)} mm", _wx_src(c)),
        ],
    }


def _delay_rain(c, _):
    x = c["irr"]
    if not x or not x["due"] or x["coverage"] < 0.6:
        return None
    cov, recheck, rain, need = rnd(min(1, x["coverage"]) * 100), add_days(c["today"], 2), r1(x["expRain"]), r1(x["need"])
    caveats = [item("forecast_uncertain", "Rain forecasts can change. If the rain does not arrive, irrigate.")]
    if x["stressed"]:
        caveats.append(item("already_stressed", "The crop is already at its water-stress limit, so do not wait more than about a day without checking the soil."))
    return {
        "urgency": 1.0 if x["coverage"] >= 1 else 0.7, "conf": 0.75, "titleKey": "dec.title.delay_rain", "params": {"rainMm": rain},
        "reasoning": [
            item("rain_covers", f"Forecast rain over the next 2 days is about {num(rain)} mm effective (weighted by chance of rain), which could cover about {cov}% of the current deficit ({num(need)} mm).", rainMm=rain, coveragePct=cov, deficitMm=need),
            item("delay_saves_water", "Waiting avoids watering that the rain may replace, which saves water and reduces waterlogging and nutrient loss."),
        ],
        "actions": [
            item("wait_recheck", f"Consider waiting and check the soil again on {recheck}.", "#/irrigation", date=recheck),
            item("irrigate_if_no_rain", "If the forecast rain has not fallen by then, irrigate."),
        ],
        "caveats": caveats,
        "evidence": [
            ev("Expected effective rain, next 2 days", f"{num(rain)} mm", _wx_src(c)),
            ev("Current deficit", f"{num(need)} mm", IRR_SRC, labelKey="irrigation.depletion"),
            ev("Share of deficit covered by rain", f"{cov}%", "Computed from forecast"),
        ],
    }


def _heat_stress(c, _):
    if c["stage"] != "mid":
        return None
    hot = next((i for i, d in enumerate(c["days"][:3]) if (d.get("tmax") or 0) >= 38), None)
    if hot is None:
        return None
    d = c["days"][hot]
    n, tmax = diff_days(d["date"], c["today"]), num(d["tmax"])
    when = "today" if n <= 0 else "tomorrow" if n == 1 else "on " + d["date"]
    return {
        "urgency": 1.0 if hot <= 1 else 0.7, "conf": 0.8, "titleKey": "dec.title.heat_stress", "params": {"tmax": d["tmax"]},
        "reasoning": [
            item("tmax_forecast", f"A maximum temperature of {tmax} °C is forecast {when} (38 °C or more within the next 3 days).", tmax=d["tmax"], when=when),
            item("stage_flowering", "The crop is in its mid-season stage (flowering and fruit or grain set), which is the most heat-sensitive period."),
        ],
        "actions": [
            item("keep_moist", "Keep the soil evenly moist with light irrigation in the early morning or evening.", "#/irrigation"),
            item("avoid_midday", "Avoid spraying and field work in the midday heat."),
            item("watch_flowers", "Watch for flower or fruit drop and wilting, and note it for your local agriculture officer."),
        ],
        "caveats": [item("stage_inferred", "The flowering stage is inferred from the sowing date; check the actual crop stage in the field.")],
        "evidence": [
            ev("Forecast maximum temperature", f"{tmax} °C on {d['date']}", _wx_src(c)),
            ev("Growth stage today", "mid-season", "Crop calendar", labelKey="irrigation.stage"),
        ],
    }


def _disease_conf(c, _):
    top, p = c["disTop"], c["disProb"]
    if not top:
        return None
    healthy = bool(top.get("isHealthy"))
    if healthy and p >= 0.4:
        return None
    if not healthy and p >= 0.70:
        state, sev, urg = "inspect", 3, 1.0 if c["diseaseAgeDays"] <= 3 else 0.7
    elif not healthy and p >= 0.40:
        state, sev, urg = "uncertain", 2, 0.7
    else:
        state, sev, urg = "inconclusive", 1, 0.4
    name, label, d = disease_name(top["classLabel"]), top["classLabel"], c["disease"]
    reasoning = [item("scan_top_match", f'The latest leaf scan ranked "{name}" as the closest match at about {_pct(p)}% (a possible match, not a diagnosis).', classLabel=label, pct=_pct(p))]
    reasoning.append({
        "inspect": item("scan_inspect", "The match is strong enough that it is worth inspecting the field now and confirming with an expert before any treatment."),
        "uncertain": item("scan_uncertain", "The score is in the uncertain range (40-70%), so this could easily be another problem. Treat it as a hint to look closer, not an answer."),
        "inconclusive": item("scan_inconclusive", "The score is low (under 40%) or the leaf looks healthy, so the scan is inconclusive."),
    }[state])
    second = d["topK"][1] if len(d["topK"]) > 1 else None
    if second and second["probability"] >= 0.15:
        sp = _pct(second["probability"])
        reasoning.append(item("scan_runner_up", f'The second closest match, "{disease_name(second["classLabel"])}", scored {sp}%, so the result may be confused with it.', classLabel=second["classLabel"], pct=sp))
    actions = [
        item("inspect_field", "Walk the field and check several plants (both sides of leaves, nearby plants) for the same symptoms."),
        item("confirm_expert", "Show the plant or a clear photo to your local agriculture officer or KVK before spraying anything."),
    ]
    if state != "inspect":
        actions.append(item("rescan", "Take another clear photo of a single leaf in good daylight and scan again.", "#/disease"))
    caveats = [item("not_diagnosis", "This is a possible match from a leaf photo, not a diagnosis. Confirm with an expert or KVK.")]
    plant_crop, conf = _path(c, "planting.cropKey"), min(p, 0.95)
    if plant_crop and top.get("cropKey") and top["cropKey"] != plant_crop and not healthy:
        conf *= OPT_FACTOR
        caveats.append(item("scan_crop_mismatch", "The scanned leaf looks like a different crop than the one planted here, so check which plant was photographed."))
    return {
        "urgency": urg, "severity": sev, "conf": conf, "state": state, "usesDisease": True,
        "titleKey": "dec.title.disease_" + state, "params": {"classLabel": label, "pct": _pct(p), "cropKey": plant_crop},
        "reasoning": reasoning, "actions": actions, "caveats": caveats,
        "evidence": [
            ev("Closest match", f"{name} ({_pct(p)}%)", "Leaf scan " + str(d.get("createdAt"))[:10] + (" (sample model)" if c["diseaseMock"] else ""), labelKey="dec.ev.closestMatch"),
            ev("Model certainty", _path(d, "uncertainty.level") or "n/a", "Leaf scan", labelKey="disease.uncertainty"),
            ev("Scan age", f"{c['diseaseAgeDays']} days", "Leaf scan"),
        ],
    }


def _fungal_risk(c, _):
    wet = sum(1 for d in c["days"][:3] if (d.get("rainMm") or 0) >= 2 or (d.get("rainProbPct") or 0) >= 60)
    hum = _path(c, "weather.current.humidity")
    high, d0 = is_num(hum) and hum >= 80, c["days"][0]
    if not is_num(d0.get("tmax")) or not is_num(d0.get("tmin")):
        return None
    avg = (d0["tmax"] + d0["tmin"]) / 2
    if not ((high or wet >= 2) and 18 <= avg <= 30):
        return None
    reasoning = []
    if high:
        reasoning.append(item("humidity_high", f"Air humidity is high ({num(hum)}%), which keeps leaves wet and favours fungal disease.", humidity=hum))
    if wet >= 2:
        reasoning.append(item("wet_days", f"Rain or a high chance of rain is forecast on {wet} of the next 3 days.", days=wet))
    reasoning.append(item("warm_range", f"Average temperature (about {num(r1(avg))} °C) is in the range where many leaf fungi spread quickly.", avgTemp=r1(avg)))
    scan = c["diseaseActionable"]
    if scan:
        reasoning.append(item("recent_scan_flag", "A recent leaf scan also pointed to a possible disease, which raises the concern."))
    return {
        "urgency": 1.0 if (high and wet >= 2) or scan else 0.7, "conf": 0.65, "usesDisease": scan,
        "titleKey": "dec.title.fungal_risk", "params": {"cropKey": _path(c, "planting.cropKey")}, "reasoning": reasoning,
        "actions": [
            item("scout_lower_leaves", "Scout lower and inner leaves in the next 2 days for spots, rings or fuzzy growth."),
            item("avoid_evening_water", "Avoid overhead or late-evening irrigation so leaves dry quickly."),
            item("improve_airflow", "Improve airflow where you can (pruning, spacing, removing weeds)."),
            item("confirm_before_spray", "Do not spray on weather alone; confirm a real problem with your local agriculture officer or KVK first."),
        ],
        "caveats": [item("risk_not_infection", "This shows conditions that favour disease, not that the crop is infected.")],
        "evidence": [
            ev("Rainy days in next 3 days", wet, _wx_src(c)),
            ev("Current humidity", f"{num(hum)}%" if is_num(hum) else "n/a", _wx_src(c), labelKey="weather.humidity"),
            ev("Average temperature today", f"{num(r1(avg))} °C", _wx_src(c)),
        ],
    }


def _no_spray(c, _):
    d0 = c["days"][0]
    wind = max(d0.get("windMaxKmh") or 0, _path(c, "weather.current.windKmh") or 0)
    rain = d0.get("rainMm") or 0
    rainy, windy = rain >= 2, wind >= 15
    due = _tasks(c, "spray", "due", "overdue")
    if not (rainy or windy) or not (due or c["diseaseActionable"]):
        return None
    reasoning = []
    if rainy:
        reasoning.append(item("rain_washoff", f"About {num(r1(rain))} mm of rain is forecast within the day (2 mm or more), which can wash a spray off the leaves.", rainMm=r1(rain)))
    if windy:
        reasoning.append(item("wind_drift", f"Wind of about {rnd(wind)} km/h (15 km/h or more) makes spray drift away from the crop and onto neighbours.", windKmh=rnd(wind)))
    reasoning.append(item("spray_task_due", "A crop-protection task is due on the calendar, so the spray timing matters now.") if due else
                     item("scan_suggests_problem", "A recent leaf scan pointed to a possible problem, so a spray may be on your mind."))
    return {
        "urgency": 1.0 if due else 0.7, "conf": 0.85, "usesDisease": not due and c["diseaseActionable"],
        "titleKey": "dec.title.no_spray", "params": {"rainMm": r1(rain), "windKmh": rnd(wind)}, "reasoning": reasoning,
        "actions": [
            item("postpone_spray", "If a spray is really needed, postpone it to a calm, dry spell, ideally early morning."),
            item("confirm_need", "Confirm the need with your local agriculture officer or KVK, and follow the product label."),
        ],
        "caveats": [item("timing_only", "This is timing guidance only; it does not recommend any product.")],
        "evidence": [
            ev("Rain forecast today", f"{num(r1(rain))} mm", _wx_src(c), labelKey="weather.rain"),
            ev("Wind", f"{rnd(wind)} km/h", _wx_src(c), labelKey="weather.wind"),
        ],
    }


def _fert_timing(c, _):
    rain = sum(d.get("rainMm") or 0 for d in c["days"][:3])
    if rain < 20:
        return None
    due = _tasks(c, "fertilizer", "due", "overdue")
    soon = [t for t in _tasks(c, "fertilizer", "upcoming") if diff_days(t["date"], c["today"]) <= 3]
    if not due and not soon:
        return None
    t = (due or soon)[0]
    title, mm = _task_title(t), r1(rain)
    return {
        "urgency": 1.0 if due else 0.7, "conf": 0.75, "titleKey": "dec.title.fert_timing", "params": {"rainMm": mm},
        "reasoning": [
            item("heavy_rain_ahead", f"About {num(mm)} mm of rain is forecast over the next 3 days (20 mm or more).", rainMm=mm),
            item("fert_loss", "Heavy rain can wash nutrients out of the root zone or off the field, wasting fertilizer and money."),
            item("fert_task_near", f"A fertilizer task is due or coming up within 3 days: {title}.", task=title),
        ],
        "actions": [
            item("postpone_fertilizer", "Consider postponing top-dressing until the heavy rain has passed and the field can drain.", "#/calendar"),
            item("ask_amounts", "Ask your local agriculture officer or KVK for the right amounts; this tool does not give doses."),
        ],
        "caveats": [item("forecast_uncertain", "Rain forecasts can change. If the rain does not arrive, irrigate.")],
        "evidence": [
            ev("Rain forecast, next 3 days", f"{num(mm)} mm", _wx_src(c), labelKey="weather.rain"),
            ev("Fertilizer task", f"{title} ({t['date']})", "Crop calendar", valueKey=t["titleKey"]),
        ],
    }


def _tasks_due(c, _):
    todo = [t for t in c["tasks"] if t["status"] in ("due", "overdue")]
    if not todo:
        return None
    late = sum(1 for t in todo if t["status"] == "overdue")
    return {
        "severity": 2 if late else 1, "urgency": 1.0 if late else 0.7, "conf": 0.95,
        "titleKey": "dec.title.tasks_due", "params": {"count": len(todo), "overdue": late},
        "reasoning": [
            item("tasks_due_count", f"{len(todo)} calendar task(s) are due or overdue for this crop.", count=len(todo)),
            item("tasks_overdue", f"{late} of them are already past their date.", count=late) if late else
            item("tasks_on_time", "None are overdue yet, so there is still time to do them on schedule."),
        ],
        "actions": [item("open_calendar", "Open the crop calendar, do the tasks and mark them done.", "#/calendar")],
        "caveats": [item("template_schedule", "Tasks come from a typical sample schedule; adjust to local practice and the actual crop condition.")],
        "evidence": [ev("Overdue task" if t["status"] == "overdue" else "Due task", f"{_task_title(t)} ({t['date']})", "Crop calendar",
                        valueKey=t["titleKey"], labelKey="calendar.status." + t["status"]) for t in todo[:5]],
    }


def _soil_test(c, add_missing):
    s = c["soilTest"]
    missing = not s or all(s.get(k) is None for k in ("N", "P", "K", "ph"))
    age = diff_days(c["today"], s.get("testedOn")) if not missing else None
    if not missing and not (age is not None and age > SOIL_TEST_MAX_AGE_DAYS):
        return None
    add_missing("soilTest" if missing else "soilTestStale")
    years = 0 if missing else age // 365
    return {
        "urgency": 0.7 if missing else 0.4, "conf": 0.9,
        "titleKey": "dec.title.soil_test_missing" if missing else "dec.title.soil_test_old", "params": {"years": years},
        "reasoning": [
            item("no_soil_test", "No soil test is recorded for this farm, so nutrient and crop-choice advice stays generic.") if missing else
            item("old_soil_test", f"The soil test is about {years} years old (over 2 years), so nutrient levels may have changed.", years=years),
            item("soil_test_basis", "A soil test tells you N, P, K and pH so you can avoid giving too much or too little fertilizer."),
        ],
        "actions": [
            item("collect_sample", "Collect a soil sample and have it tested at a soil-testing lab or your local KVK."),
            item("enter_results", "Enter the results (N, P, K, pH) on the farm page.", "#/farms"),
        ],
        "caveats": [],
        "evidence": [ev("Soil test on record", "none" if missing else "tested on " + s["testedOn"], "Farm record", labelKey="farms.soilTest")],
    }


def _next_crop(c, _):
    p = c.get("planting")
    if not p:
        return None
    harvested = p.get("status") == "harvested"
    soon = c["stage"] == "done" or any(t["type"] == "harvest" and t["status"] != "done" and diff_days(t["date"], c["today"]) <= 14
                                       for t in c["tasks"])
    if not harvested and not soon:
        return None
    key, legume, crop = p["cropKey"], p["cropKey"] in LEGUMES, _crop_name(c)
    return {
        "urgency": 0.7 if harvested else 0.4, "conf": 0.6,
        "titleKey": "dec.title.next_crop_after_legume" if legume else "dec.title.next_crop", "params": {"cropKey": key},
        "reasoning": [
            item("crop_harvested", f"{crop} is marked as harvested, so the plot is free for the next crop.", cropKey=key) if harvested else
            item("harvest_near", f"The harvest window for {crop} is within about 2 weeks.", cropKey=key),
            item("rotate_after_legume", "Following a legume with a cereal or vegetable crop makes use of the nitrogen the legume left in the soil.") if legume else
            item("rotate_to_legume", f"Following {crop} with a legume (for example soybean, chickpea or green gram) helps break pest and disease cycles and improves the soil."),
        ],
        "actions": [
            item("open_croprec", "Use the Crop Recommendation tool with your soil values to compare options for next season.", "#/croprec"),
            item("consider_market", "Also consider water availability, market price and local advice before deciding."),
        ],
        "caveats": [item("sample_ranges", "The crop recommendation tool uses typical ranges and is a stand-in, not a trained model.")],
        "evidence": [ev("Crop status", p.get("status") or "growing", "Farm record", labelKey="common.status"), ev("Crop", crop, "Farm record")],
    }


# (id, category, severity, usesWeather, requires, optional, run)
RULES = (
    ("R_IRRIGATE", "irrigation", 3, True, ("irrigation.today",), ("planting.soilMoisturePct",), _irrigate),
    ("R_DELAY_RAIN", "irrigation", 3, True, ("irrigation.today", "weather.daily"), ("planting.soilMoisturePct",), _delay_rain),
    ("R_HEAT_STRESS", "weather", 2, True, ("weather.daily", "calendar.stages"), (), _heat_stress),
    ("R_DISEASE_CONF", "disease", 3, False, (), (), _disease_conf),
    ("R_FUNGAL_RISK", "disease", 2, True, ("weather.daily",), ("weather.current.humidity",), _fungal_risk),
    ("R_NO_SPRAY", "weather", 2, True, ("weather.daily",), ("calendar",), _no_spray),
    ("R_FERT_TIMING", "fertilizer", 2, True, ("weather.daily", "calendar.tasks"), (), _fert_timing),
    ("R_TASKS_DUE", "tasks", 1, False, ("calendar.tasks",), (), _tasks_due),
    ("R_SOIL_TEST", "soil", 1, False, (), (), _soil_test),
    ("R_NEXT_CROP", "planning", 1, False, (), ("soilTest",), _next_crop),
)
CONFLICTS = (("R_IRRIGATE", "R_DELAY_RAIN"),)


def _alt_reason(rule_id: str, score: float) -> dict:
    if rule_id == "R_DELAY_RAIN":
        return item("alt_delay_rejected", f"Waiting for the forecast rain was considered, but it was ranked lower (score {num(score)}): the rain may not cover the deficit and the crop is already at its stress limit.", score=score)
    return item("alt_irrigate_rejected", f"Irrigating now was considered, but it was ranked lower (score {num(score)}): the forecast rain should cover most of the deficit, so watering could be wasted.", score=score)


def _sources(c) -> list[dict]:
    out = []

    def add(name, source, fetched=None):
        out.append({"name": name, "source": source, "fetchedAt": fetched})

    if c.get("weather"):
        add("Weather forecast", c["weather"].get("source") or "unknown", c["weather"].get("fetchedAt"))
    if c.get("irrigation"):
        add("Irrigation estimate", "FAO-56 water balance (simulated estimate)")
    if c.get("calendar"):
        add("Crop calendar", "sample task template")
    if c["disease"]:
        add("Latest leaf scan", (_path(c, "disease.model.name") or "model") + (" (sample model)" if c["diseaseMock"] else ""),
            c["disease"].get("createdAt"))
    if c["soilTest"]:
        add("Soil test", "farm record", c["soilTest"].get("testedOn"))
    if c.get("farm"):
        add("Farm and crop record", "farm record")
    return out


def evaluate(ctx: dict) -> dict:
    c = _prepare(ctx)
    missing, recs = {}, []

    def add_missing(code):
        if code in missing:
            return
        field, why, how, link = MISSING[code]
        if _path(c, "farm.id") and code in ("soilTest", "soilTestStale", "soilMoisture"):
            link = "#/farms/" + quote(str(c["farm"]["id"]), safe="")
        missing[code] = {"code": code, "field": field, "whyItMatters": why, "howToProvide": how, "link": link}

    planting_id = _path(c, "planting.id")
    for rule_id, category, base_severity, uses_weather, requires, optional, run in RULES:
        absent = [p for p in requires if not _present(_path(c, p))]
        for p in absent:
            add_missing(PATH_CODE[p])
        res = None if absent else run(c, add_missing)
        if not res:
            continue
        conf, caveats = res["conf"], list(res["caveats"])
        for p in optional:
            if not _present(_path(c, p)):
                code = PATH_CODE[p]
                conf *= OPT_FACTOR
                add_missing(code)
                caveats.append(item("optional_missing", f"Not available: {MISSING[code][0].lower()}. The advice is less precise without it.", code=code))
        if uses_weather and c["fallbackWx"]:
            conf *= FALLBACK_WX_FACTOR
            caveats.append(item("fallback_weather", "The weather used is an offline sample, not a real forecast, so confidence is reduced."))
        if res.get("usesDisease") and c["diseaseMock"]:
            conf = min(conf, SAMPLE_MODEL_CAP)
            caveats.append(item("sample_model", "The leaf scan came from a sample model, so its results are not real predictions. Confidence is capped at 50%."))
        conf = r3(max(0, min(MAX_CONF, conf)))
        score = r3((res.get("severity") or base_severity) * res["urgency"] * conf)
        rec = {
            "id": rule_id.lower() + (f":{planting_id}" if planting_id else ""), "ruleId": rule_id, "category": category,
            "priority": "high" if score >= 2 else "medium" if score >= 1 else "low", "score": score, "confidence": conf,
            "titleKey": res["titleKey"], "params": res["params"], "reasoning": res["reasoning"], "evidence": res["evidence"],
            "actions": res["actions"], "alternativesConsidered": [], "caveats": caveats,
        }
        if res.get("state"):
            rec["state"] = res["state"]
        recs.append(rec)

    for first, second in CONFLICTS:
        a = next((r for r in recs if r["ruleId"] == first), None)
        b = next((r for r in recs if r["ruleId"] == second), None)
        if not a or not b:
            continue
        win, lose = (b, a) if b["score"] > a["score"] else (a, b)
        win["alternativesConsidered"].append({k: lose[k] for k in ("ruleId", "titleKey", "params", "score", "confidence")}
                                             | {"whyNotChosen": _alt_reason(lose["ruleId"], lose["score"])})
        recs.remove(lose)
    recs.sort(key=lambda r: (-r["score"], r["ruleId"]))

    st = c["soilTest"]
    inputs = (bool(c["days"]), c["irr"] is not None, bool(c["tasks"]),
              bool(st and (st.get("N") is not None or st.get("ph") is not None)), is_num(_path(c, "planting.soilMoisturePct")))
    completeness = max(0.2, sum(inputs) / 5)
    top = recs[:3]
    mean = sum(r["confidence"] for r in top) / len(top) if top else 0
    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "overallConfidence": r3(min(MAX_CONF, mean * completeness)), "completeness": r3(completeness),
        "recommendations": recs, "missingInfo": list(missing.values()), "dataSources": _sources(c),
        "flags": {"fallbackWeather": c["fallbackWx"], "sampleDiseaseModel": c["diseaseMock"],
                  "isSample": c["fallbackWx"] or c["diseaseMock"]},
    }
