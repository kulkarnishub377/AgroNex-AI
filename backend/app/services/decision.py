"""Rule-based decision engine (see docs/PLAN.md "Decision engine").

evaluate(ctx) is a pure function over a plain-dict context:
  ctx = {today?, farm:{soilType, soilTest?, lat, lon}, crop:{cropKey, status, sowingDate, soilMoisturePct?, ...},
         stage?, weather:{daily[], current{}, source, fetchedAt}, irrigation?:IrrigationResult,
         latestDisease?:{topK:[{probability,...}], model:{isMock}}, calendarTasks?:[{status,...}]}

Each rule declares required and optional context paths:
  * a missing required path -> entry in missingInfo and the rule is skipped (unless the rule is `silent`);
  * an absent optional path -> confidence x0.85 plus a caveat;
  * fallback (sample) weather -> confidence x0.6 for rules that use weather;
  * sample/mock model output -> confidence capped at 0.5.
score = severity(3/2/1) * urgency(1.0/0.7/0.4) * confidence; priority high >= 2, medium >= 1, else low.
Conflicting rules: higher score wins; the loser goes into the winner's alternativesConsidered.
"""
from datetime import date, datetime, timezone

from . import agronomy, croprec

BASE_CONF = 0.9
OPTIONAL_FACTOR = 0.85
FALLBACK_WEATHER_FACTOR = 0.6
MOCK_MODEL_CAP = 0.5

MISSING = {
    "weather.daily": ("weather", "Rules for irrigation, spraying, heat and fungal risk depend on the forecast.",
                      "Add the farm location (latitude/longitude) so the forecast can be fetched."),
    "irrigation": ("irrigation", "Irrigation timing needs crop, sowing date, soil type and weather.",
                   "Check that the crop, sowing date and farm soil type are filled in."),
    "stage": ("crop.stage", "Heat stress matters most at flowering, which depends on the growth stage.",
              "Check the crop type and sowing date."),
    "farm.soilTest": ("farm.soilTest", "Crop suggestions and fertiliser advice depend on nutrient levels and pH.",
                      "Add the latest soil test result (N, P, K, pH) on the farm page."),
}
OPTIONAL_CAVEAT = {
    "crop.soilMoisturePct": "No soil moisture reading: the starting soil water level is an assumption.",
    "weather.current.humidity": "Current humidity is not available, so only the forecast was used.",
}


def _get(ctx: dict, path: str):
    cur = ctx
    for p in path.split("."):
        if isinstance(cur, dict) and p in cur and cur[p] is not None:
            cur = cur[p]
        else:
            return None
    if cur in ([], {}, ""):
        return None
    return cur


def _is_fallback(ctx: dict) -> bool:
    return (ctx.get("weather") or {}).get("source") == "fallback"


def _sum_eff_rain(days) -> float:
    return sum((d.get("rainMm") or 0) for d in days)


# ----------------------------------------------------------------------------- rules
# Each rule fn(ctx) -> dict(titleKey, params, reasoning[], reasonCodes[], evidence[], actions[], severity, urgency,
#                           caveats[]) or None when it does not apply.

def _r_irrigate(ctx):
    irr = ctx["irrigation"]
    t = irr["today"]
    if t["decision"] != "irrigate" or ctx["crop"].get("status") != "growing":
        return None
    return {
        "titleKey": "decision.irrigate.title", "params": {"depthMm": t["depthMm"], "litres": t["litres"]},
        "reasoning": [
            f"The soil water balance estimates {t['depletionMm']} mm already used from the root zone; the point where "
            f"the crop starts to feel stress is {t['rawMm']} mm, and today's crop water use is about {t['etcMmDay']} mm.",
            f"A simulated estimate suggests about {t['depthMm']} mm (about {t['litres']} litres for this planting) "
            "could refill the root zone, after allowing for forecast rain.",
        ],
        "reasonCodes": ["depletion_reaches_raw", "refill"],
        "evidence": [
            {"label": "Depletion (mm)", "value": t["depletionMm"], "source": "irrigation engine (simulated)"},
            {"label": "Readily available water (mm)", "value": t["rawMm"], "source": "irrigation engine (simulated)"},
            {"label": "ETc today (mm)", "value": t["etcMmDay"], "source": "weather ET0 x crop coefficient"},
        ],
        "actions": [f"Consider applying about {t['depthMm']} mm today, then re-check on {t['nextCheckDate']}."],
        "severity": 2, "urgency": 1.0, "caveats": [],
    }


def _r_delay_rain(ctx):
    irr, daily = ctx["irrigation"], ctx["weather"]["daily"]
    t = irr["today"]
    if ctx["crop"].get("status") != "growing":
        return None
    thr_today = irr["strategies"][1]["series"][0]["irrigationMm"]
    nxt = daily[1:3]
    exp = sum(irrigation_eff(d.get("rainMm")) * ((100 if d.get("rainProbPct") is None else d["rainProbPct"]) / 100)
              for d in nxt)
    if t["decision"] == "delay_for_rain":
        sev, urg = 3, 1.0
    elif thr_today > 0 and exp >= 5:
        sev, urg = 2, 0.7
    else:
        return None
    return {
        "titleKey": "decision.delay_rain.title", "params": {"expectedRainMm": round(exp, 1)},
        "reasoning": [
            "Irrigation would normally be due, but rain is forecast over the next 2 days "
            f"(about {round(exp, 1)} mm expected after weighting by chance of rain).",
            "Waiting and re-checking after the rain can avoid applying water the rain would have supplied.",
        ],
        "reasonCodes": ["rain_expected"],
        "evidence": [{"label": "Expected effective rain, next 2 days (mm)", "value": round(exp, 1),
                      "source": "weather forecast"}],
        "actions": [f"Consider waiting; re-check on {t['nextCheckDate']}."],
        "severity": sev, "urgency": urg, "caveats": ["Forecast rain can change or miss the field."],
    }


def irrigation_eff(p) -> float:
    p = float(p or 0)
    return 0.0 if p < 5 else 0.8 * p


def _r_heat(ctx):
    if ctx.get("stage") != "mid" or ctx["crop"].get("status") != "growing":
        return None
    hot = [d for d in ctx["weather"]["daily"][:3] if (d.get("tmax") or 0) >= 38]
    if not hot:
        return None
    tmax = max(d["tmax"] for d in hot)
    return {
        "titleKey": "decision.heat_stress.title", "params": {"tmax": tmax},
        "reasoning": [f"Highs of {tmax} C are forecast within 3 days while the crop is in its mid (flowering/fruiting) stage.",
                      "Flowering crops can drop flowers or set less fruit in extreme heat."],
        "reasonCodes": ["tmax_ge_38_mid_stage"],
        "evidence": [{"label": "Max temperature next 3 days (C)", "value": tmax, "source": "weather forecast"}],
        "actions": ["Consider irrigating in the cooler part of the day and avoid spraying in midday heat."],
        "severity": 2, "urgency": 0.7, "caveats": [],
    }


def _r_disease(ctx):
    dis = ctx["latestDisease"]
    top = (dis.get("topK") or [{}])[0]
    p = top.get("probability")
    if p is None:
        return None
    label = top.get("classLabel") or top.get("diseaseKey") or "unknown"
    if top.get("isHealthy"):
        return None
    if p >= 0.70:
        code, text, sev, urg = "disease_likely", "A possible match was found with fairly high model confidence; inspect and confirm.", 2, 1.0
        act = ["Inspect affected plants and confirm with your KVK or a local agronomist before treating."]
    elif p >= 0.40:
        code, text, sev, urg = "disease_uncertain", "The result is uncertain; take a clearer photo and compare with the plant.", 1, 0.7
        act = ["Retake the photo (single leaf, good light) and scout the field."]
    else:
        code, text, sev, urg = "disease_inconclusive", "The result is inconclusive and should not be acted on.", 1, 0.4
        act = ["Retake the photo and ask a local expert if symptoms continue."]
    return {
        "titleKey": f"decision.{code}.title", "params": {"classLabel": label, "probability": p},
        "reasoning": [f"The latest leaf-photo result lists '{label}' as the top possibility at {round(p * 100)}%.", text],
        "reasonCodes": [code],
        "evidence": [{"label": "Top-1 probability", "value": p, "source": "disease model"}],
        "actions": act, "severity": sev, "urgency": urg,
        "caveats": ["A photo result is a hint, not a diagnosis."],
        "_mock": bool((dis.get("model") or {}).get("isMock")),
    }


def _r_fungal(ctx):
    d3 = ctx["weather"]["daily"][:3]
    wet = [d for d in d3 if (d.get("rainMm") or 0) >= 2 and 18 <= (d.get("tmax") or 0) <= 32]
    hum = _get(ctx, "weather.current.humidity")
    humid = hum is not None and hum >= 85
    if len(wet) < 2 and not (humid and wet):
        return None
    reasoning = [f"{len(wet)} of the next 3 days bring rain with mild temperatures, which favours fungal leaf diseases."]
    if humid:
        reasoning.append(f"Current humidity is high ({hum}%).")
    return {
        "titleKey": "decision.fungal_risk.title", "params": {"wetDays": len(wet)},
        "reasoning": reasoning, "reasonCodes": ["wet_mild_days"],
        "evidence": [{"label": "Wet mild days in next 3", "value": len(wet), "source": "weather forecast"}],
        "actions": ["Consider scouting lower leaves and improving airflow; confirm any symptoms before spraying."],
        "severity": 1, "urgency": 0.7, "caveats": ["This is a weather-based risk hint, not a sign that disease is present."],
    }


def _r_no_spray(ctx):
    d0 = ctx["weather"]["daily"][0]
    rain, wind = d0.get("rainMm") or 0, d0.get("windMaxKmh") or 0
    if rain < 2 and wind < 15:
        return None
    why = []
    if rain >= 2:
        why.append(f"{rain} mm of rain is forecast within 24 hours, which can wash spray off.")
    if wind >= 15:
        why.append(f"Wind up to {wind} km/h can carry spray away from the crop.")
    return {
        "titleKey": "decision.no_spray.title", "params": {"rainMm": rain, "windKmh": wind},
        "reasoning": why, "reasonCodes": (["rain_24h"] if rain >= 2 else []) + (["wind_high"] if wind >= 15 else []),
        "evidence": [{"label": "Rain next 24h (mm)", "value": rain, "source": "weather forecast"},
                     {"label": "Max wind (km/h)", "value": wind, "source": "weather forecast"}],
        "actions": ["Consider postponing any spraying to a calmer, dry window."],
        "severity": 2, "urgency": 0.7, "caveats": [],
    }


def _r_fert(ctx):
    rain3 = _sum_eff_rain(ctx["weather"]["daily"][:3])
    if rain3 < 20:
        return None
    return {
        "titleKey": "decision.fert_timing.title", "params": {"rainMm": round(rain3, 1)},
        "reasoning": [f"About {round(rain3, 1)} mm of rain is forecast over 3 days; fertiliser applied now can be washed away.",
                      "Applying after the heavy rain wastes less."],
        "reasonCodes": ["rain_ge_20mm"],
        "evidence": [{"label": "Rain next 3 days (mm)", "value": round(rain3, 1), "source": "weather forecast"}],
        "actions": ["Consider postponing fertiliser until the rain has passed."],
        "severity": 2, "urgency": 0.7, "caveats": [],
    }


def _r_tasks(ctx):
    tasks = [t for t in ctx["calendarTasks"] if t.get("status") in ("due", "overdue")]
    if not tasks:
        return None
    overdue = [t for t in tasks if t["status"] == "overdue"]
    return {
        "titleKey": "decision.tasks_due.title", "params": {"due": len(tasks), "overdue": len(overdue)},
        "reasoning": [f"{len(tasks)} calendar task(s) are due or overdue, {len(overdue)} of them overdue."],
        "reasonCodes": ["tasks_due"],
        "evidence": [{"label": "Due or overdue tasks", "value": len(tasks), "source": "crop calendar"}],
        "actions": ["Open the calendar and review the due tasks."],
        "severity": 2 if overdue else 1, "urgency": 1.0 if overdue else 0.7, "caveats": [],
    }


def _r_soil_test(ctx):
    st = (ctx.get("farm") or {}).get("soilTest")
    today = date.fromisoformat(ctx["today"])
    if not st:
        why, code = "No soil test is recorded for this farm.", "soil_test_missing"
    else:
        tested = st.get("testedOn")
        try:
            age = (today - date.fromisoformat(str(tested)[:10])).days
        except (ValueError, TypeError):
            why, code = "The soil test has no valid date, so its age is unknown.", "soil_test_undated"
        else:
            if age <= 730:
                return None
            why, code = f"The soil test is about {age // 365} years old.", "soil_test_old"
    return {
        "titleKey": "decision.soil_test.title", "params": {"code": code},
        "reasoning": [why, "Fertiliser and crop choices are more reliable with a recent soil test (every 2-3 years)."],
        "reasonCodes": [code], "evidence": [{"label": "Soil test", "value": code, "source": "farm record"}],
        "actions": ["Consider getting a soil test at a nearby soil-testing lab or KVK."],
        "severity": 1, "urgency": 0.7, "caveats": [],
    }


def _r_next_crop(ctx):
    crop = ctx["crop"]
    cat = agronomy.crops().get(crop.get("cropKey"))
    total = sum(cat["stageDays"]) if cat else None
    try:
        age = (date.fromisoformat(ctx["today"]) - date.fromisoformat(crop["sowingDate"])).days
    except (ValueError, TypeError, KeyError):
        return None
    near_end = crop.get("status") == "harvested" or (total is not None and age >= total - 20)
    if not near_end:
        return None
    st = ctx["farm"]["soilTest"]
    rec = croprec.recommend({k: st.get(k) for k in ("N", "P", "K", "ph")})
    ranked = [r for r in rec["ranked"] if r["cropKey"] != crop.get("cropKey")] or rec["ranked"]
    top = ranked[0]
    return {
        "titleKey": "decision.next_crop.title", "params": {"cropKey": top["cropKey"]},
        "reasoning": [f"The crop is near the end of its cycle. Using only soil nutrients and pH, '{top['cropKey']}' "
                      f"fits best (score {top['score']}); climate was not considered.",
                      "Rotating to a different crop family helps break pest and disease cycles."],
        "reasonCodes": ["crop_cycle_ending"],
        "evidence": [{"label": "Suggested crop score", "value": top["score"], "source": "rule-based stand-in (sample)"}],
        "actions": [f"Consider '{top['cropKey']}' for the next season and compare with local advice."],
        "severity": 1, "urgency": 0.4,
        "caveats": ["Sample result from a rule-based stand-in, not a trained model."],
        "_mock": True,
    }


# id, category, fn, required paths, optional paths, uses weather, conflicts, silent
RULES = [
    ("R_IRRIGATE", "irrigation", _r_irrigate, ["irrigation", "weather.daily"], ["crop.soilMoisturePct"], True,
     ["R_DELAY_RAIN"], False),
    ("R_DELAY_RAIN", "irrigation", _r_delay_rain, ["irrigation", "weather.daily"], ["crop.soilMoisturePct"], True,
     ["R_IRRIGATE"], False),
    ("R_HEAT_STRESS", "weather", _r_heat, ["weather.daily", "stage"], [], True, [], False),
    ("R_DISEASE_CONF", "disease", _r_disease, ["latestDisease"], [], False, [], True),
    ("R_FUNGAL_RISK", "disease", _r_fungal, ["weather.daily"], ["weather.current.humidity"], True, [], False),
    ("R_NO_SPRAY", "spray", _r_no_spray, ["weather.daily"], [], True, [], False),
    ("R_FERT_TIMING", "fertiliser", _r_fert, ["weather.daily"], [], True, [], False),
    ("R_TASKS_DUE", "calendar", _r_tasks, ["calendarTasks"], [], False, [], True),
    ("R_SOIL_TEST", "soil", _r_soil_test, [], [], False, [], False),
    ("R_NEXT_CROP", "planning", _r_next_crop, ["farm.soilTest"], [], False, [], False),
]


GROWING_ONLY = {"R_IRRIGATE", "R_DELAY_RAIN", "R_HEAT_STRESS"}


def _priority(score: float) -> str:
    return "high" if score >= 2 else "medium" if score >= 1 else "low"


def evaluate(ctx: dict) -> dict:
    now = datetime.now(timezone.utc).isoformat()
    ctx = dict(ctx)
    daily = _get(ctx, "weather.daily")
    ctx.setdefault("today", (daily[0]["date"] if daily else date.today().isoformat()))
    missing_info: list[dict] = []
    seen_missing: set[str] = set()

    def add_missing(path: str):
        field, why, how = MISSING.get(path, (path, "This input is needed by at least one rule.", "Provide it in the app."))
        if field not in seen_missing:
            seen_missing.add(field)
            missing_info.append({"field": field, "whyItMatters": why, "howToProvide": how})

    recs: list[dict] = []
    growing = (ctx.get("crop") or {}).get("status", "growing") == "growing"
    for rid, cat, fn, req, opt, uses_wx, conflicts, silent in RULES:
        if rid in GROWING_ONLY and not growing:
            continue
        lacking = [p for p in req if _get(ctx, p) is None]
        if lacking:
            if not silent:
                for p in lacking:
                    add_missing(p)
            continue
        out = fn(ctx)
        if not out:
            continue
        conf = BASE_CONF
        caveats = list(out.get("caveats", []))
        for p in opt:
            if _get(ctx, p) is None:
                conf *= OPTIONAL_FACTOR
                caveats.append(OPTIONAL_CAVEAT.get(p, f"{p} is not available."))
        if uses_wx and _is_fallback(ctx):
            conf *= FALLBACK_WEATHER_FACTOR
            caveats.append("Live weather could not be fetched; sample fallback weather was used, so confidence is lowered.")
        if out.pop("_mock", False):
            conf = min(conf, MOCK_MODEL_CAP)
            caveats.append("Based on a sample/mock model output; confidence is capped.")
        conf = round(min(conf, 0.99), 3)
        score = round(out["severity"] * out["urgency"] * conf, 3)
        recs.append({
            "id": f"{rid}:{ctx.get('crop', {}).get('id', '')}", "ruleId": rid, "category": cat,
            "priority": _priority(score), "score": score, "confidence": conf, "titleKey": out["titleKey"],
            "params": out["params"], "reasoning": out["reasoning"], "reasonCodes": out.get("reasonCodes", []),
            "evidence": out["evidence"], "actions": out["actions"], "alternativesConsidered": [], "caveats": caveats,
            "_conflicts": conflicts,
        })

    # conflicts: keep the higher score, loser goes to the winner's alternativesConsidered
    by_id = {r["ruleId"]: r for r in recs}
    dropped: set[str] = set()
    for r in list(recs):
        for other_id in r["_conflicts"]:
            o = by_id.get(other_id)
            if not o or r["ruleId"] in dropped or other_id in dropped:
                continue
            win, lose = (r, o) if (r["score"], r["ruleId"]) >= (o["score"], o["ruleId"]) else (o, r)
            win["alternativesConsidered"].append({
                "ruleId": lose["ruleId"], "titleKey": lose["titleKey"], "score": lose["score"],
                "reason": f"Conflicts with {win['ruleId']}, which scored higher ({win['score']} vs {lose['score']}).",
            })
            dropped.add(lose["ruleId"])
    kept = [r for r in recs if r["ruleId"] not in dropped]
    for r in kept:
        r.pop("_conflicts", None)
    kept.sort(key=lambda r: (-r["score"], r["ruleId"]))

    top3 = [r["confidence"] for r in kept[:3]]
    completeness = max(0.4, 1 - 0.15 * len(missing_info))
    overall = round(min(0.99, (sum(top3) / len(top3)) * completeness), 3) if top3 else 0.0

    sources = []
    wx = ctx.get("weather")
    if wx:
        sources.append({"name": "weather", "source": wx.get("source", "remote"), "fetchedAt": wx.get("fetchedAt")})
    if ctx.get("irrigation"):
        sources.append({"name": "irrigation engine", "source": "simulated (FAO-56, typical crop/soil values)", "fetchedAt": now})
    if (ctx.get("farm") or {}).get("soilTest"):
        sources.append({"name": "soil test", "source": "farm record",
                        "fetchedAt": (ctx["farm"]["soilTest"] or {}).get("testedOn")})
    if ctx.get("latestDisease"):
        sources.append({"name": "disease result", "source": "model output",
                        "fetchedAt": ctx["latestDisease"].get("createdAt")})
    return {"generatedAt": now, "overallConfidence": overall, "recommendations": kept,
            "missingInfo": missing_info, "dataSources": sources}


def stage_for(crop_planting: dict, today: str) -> str | None:
    """Growth stage key (ini/dev/mid/late) for a planting, or None when crop or date is unknown."""
    from .irrigation import diff_days, parse_date, stage_at
    cat = agronomy.crops().get(crop_planting.get("cropKey"))
    if not cat or parse_date(crop_planting.get("sowingDate")) is None:
        return None
    return stage_at(cat, diff_days(today, crop_planting["sowingDate"]))
