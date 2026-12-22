"""Irrigation engine: faithful port of js/engine/irrigation.js (FAO-56 ETc = Kc*ETo soil-water balance).

Results are a SIMULATED ESTIMATE, not measured savings.
"""
from . import agronomy
from .jsnum import add_days, diff_days, parse_date, r1, rnd

ACRE_M2 = 4046.86
# Typical share of pumped water that reaches the root zone (application efficiency, not calibrated).
EFFICIENCY = {"drip": 0.9, "sprinkler": 0.75, "flood": 0.6}
COMPARISON_LABEL = "simulated estimate, not measured savings"


class EngineError(Exception):
    def __init__(self, message: str, field: str | None = None):
        super().__init__(message)
        self.message, self.field = message, field


def clamp(x, lo, hi):
    return max(lo, min(hi, x))


def soil_params(soil_type):
    s = agronomy.soils().get(soil_type)
    return s if s and "fc" in s and "wp" in s else None


def taw(soil_type: str, root_depth_m: float) -> float:
    s = soil_params(soil_type)
    if not s:
        raise EngineError(f"Unknown soilType: {soil_type}", "soilType")
    return 1000 * (s["fc"] - s["wp"]) * root_depth_m


def effective_rain(p) -> float:
    p = float(p or 0)
    return 0.0 if p < 5 else 0.8 * p


def _stage_ends(crop):
    sd = crop["stageDays"]
    e1 = sd[0]
    e2 = e1 + sd[1]
    e3 = e2 + sd[2]
    return [e1, e2, e3, e3 + sd[3]]


def stage_at(crop, day):
    e = _stage_ends(crop)
    if day < e[0]:
        return "ini"
    if day < e[1]:
        return "dev"
    if day < e[2]:
        return "mid"
    return "late"


def kc_at(crop, day):
    sd, e = crop["stageDays"], _stage_ends(crop)
    if day < e[0]:
        return crop["kcIni"]
    if day < e[1]:
        return crop["kcIni"] + (crop["kcMid"] - crop["kcIni"]) * (day - e[0]) / sd[1]
    if day < e[2]:
        return crop["kcMid"]
    if day < e[3]:
        return crop["kcMid"] + (crop["kcEnd"] - crop["kcMid"]) * (day - e[2]) / sd[3]
    return crop["kcEnd"]


def root_depth_at(crop, day):
    lo, hi = crop["rootDepthM"]
    span = crop["stageDays"][0] + crop["stageDays"][1]
    if day <= 0:
        return lo
    if day >= span:
        return hi
    return lo + (hi - lo) * day / span


def simulate(strategy: str, days: list[dict], dr0: float, opts: dict | None = None) -> dict:
    opts = opts or {}
    n_int = max(1, rnd(opts.get("fixedIntervalDays") or 4))
    depth = opts["fixedDepthMm"] if opts.get("fixedDepthMm") is not None else 40
    dr, total, events, stress, deep, series = dr0, 0.0, 0, 0, 0.0, []
    for i, d in enumerate(days):
        dr = clamp(dr, 0, d["tawMm"])
        eff = effective_rain(d["rainMm"])
        irr = 0.0
        if strategy == "fixed":
            if i % n_int == 0:
                irr = depth
        elif dr + d["etcMm"] - eff >= d["rawMm"]:
            need = max(0.0, dr - eff)
            if strategy == "weather_aware":
                exp = 0.0
                for k in (1, 2):
                    if i + k < len(days):
                        nd = days[i + k]
                        prob = 100 if nd.get("rainProbPct") is None else nd["rainProbPct"]
                        exp += effective_rain(nd["rainMm"]) * (prob / 100)
                irr = 0.0 if exp >= need else need - exp
            else:
                irr = need
        if irr < 0.05:
            irr = 0.0
        nxt = dr - eff - irr + d["etcMm"]
        if nxt < 0:
            deep += -nxt
            nxt = 0.0
        nxt = min(nxt, d["tawMm"])
        if nxt > d["rawMm"] + 1e-9:
            stress += 1
        if irr > 0:
            events += 1
            total += irr
        series.append({"date": d["date"], "depletionMm": r1(nxt), "irrigationMm": r1(irr),
                       "rainMm": r1(d["rainMm"] or 0), "etcMm": r1(d["etcMm"])})
        dr = nxt
    acres = 1 if opts.get("acres") is None else opts["acres"]
    return {"id": strategy, "totalIrrigationMm": r1(total), "litres": rnd(total * acres * ACRE_M2),
            "events": events, "stressDays": stress, "deepPercolationMm": r1(deep), "series": series}


def recommend(req: dict) -> dict:
    """req keys (camelCase): cropKey, sowingDate, soilType, areaAcres, soilMoisturePct, lastIrrigationDate,
    method, horizonDays, fixedIntervalDays, fixedDepthMm, weather (Weather dict), today, crop (override)."""
    missing: list[str] = []
    assumptions: list[dict] = []
    crop = req.get("crop") or agronomy.crops().get(req.get("cropKey"))
    if not crop:
        raise EngineError(f"Unknown cropKey: {req.get('cropKey')}", "cropKey")
    soil = soil_params(req.get("soilType"))
    if not soil:
        raise EngineError(f"Unknown soilType: {req.get('soilType')}", "soilType")
    if parse_date(req.get("sowingDate")) is None:
        raise EngineError("Invalid sowingDate", "sowingDate")
    wx = req.get("weather") or agronomy.fallback_weather()
    daily = wx.get("daily")
    if not daily:
        raise EngineError("No weather data available", "weather")
    source = wx.get("source") or "remote"

    want = req.get("horizonDays") or 7
    horizon = max(1, min(want, len(daily)))
    acres = 1 if req.get("areaAcres") is None else req["areaAcres"]
    interval = req.get("fixedIntervalDays") or 4
    fixed_depth = 40 if req.get("fixedDepthMm") is None else req["fixedDepthMm"]
    today = req.get("today") or daily[0]["date"]
    soil_type = req["soilType"]
    eff = EFFICIENCY.get(req.get("method"))

    def gross(mm):
        """Water to pump so that `mm` reaches the roots; None when the irrigation method is unknown."""
        return (r1(mm / eff), rnd(mm / eff * acres * ACRE_M2)) if eff else (None, None)

    days = []
    for i in range(horizon):
        w = daily[i]
        day_no = diff_days(w["date"], req["sowingDate"])
        kc = kc_at(crop, day_no)
        eto = w.get("et0Mm")
        if not isinstance(eto, (int, float)) or isinstance(eto, bool):
            eto = 4.5
            if "et0Mm" not in missing:
                missing.append("et0Mm")
        zr = root_depth_at(crop, day_no)
        taw_mm = taw(soil_type, zr)
        prob = w.get("rainProbPct")
        days.append({"date": w["date"], "dayNo": day_no, "kc": kc, "etoMm": eto, "etcMm": kc * eto,
                     "rainMm": w.get("rainMm") or 0, "rainProbPct": 100 if prob is None else prob,
                     "tawMm": taw_mm, "rawMm": crop["p"] * taw_mm})
    if "et0Mm" in missing:
        assumptions.append({"code": "et0_default", "text": "Reference ET missing in weather data; 4.5 mm/day assumed."})
    d0 = days[0]

    sm = req.get("soilMoisturePct")
    last = req.get("lastIrrigationDate")
    if isinstance(sm, (int, float)) and not isinstance(sm, bool):
        dr0 = clamp(1000 * (soil["fc"] - sm / 100) * root_depth_at(crop, d0["dayNo"]), 0, d0["tawMm"])
        assumptions.append({"code": "moisture_volumetric",
                            "text": "soilMoisturePct is treated as volumetric water content (%)."})
    elif last and parse_date(last):
        since = max(0, diff_days(d0["date"], last))
        dr0 = clamp(since * d0["etcMm"], 0, d0["tawMm"])
        missing.append("soilMoisturePct")
        assumptions.append({"code": "depletion_from_last_irrigation",
                            "text": "No soil moisture reading; depletion estimated as days since last irrigation x "
                                    "today's ETc, assuming the root zone was full then.", "params": {"days": since}})
    else:
        dr0 = 0.5 * d0["rawMm"]
        missing.append("soilMoisturePct")
        assumptions.append({"code": "depletion_half_raw",
                            "text": "No soil moisture reading; starting depletion assumed at 50% of readily available water."})

    sopts = {"fixedIntervalDays": interval, "fixedDepthMm": fixed_depth, "acres": acres}
    fixed = simulate("fixed", days, dr0, sopts)
    thr = simulate("threshold", days, dr0, sopts)
    wa = simulate("weather_aware", days, dr0, sopts)
    for s in (fixed, thr, wa):
        s["grossIrrigationMm"], s["grossLitres"] = gross(s["totalIrrigationMm"])

    wa_today, thr_today = wa["series"][0]["irrigationMm"], thr["series"][0]["irrigationMm"]
    trigger_today = dr0 + d0["etcMm"] - effective_rain(d0["rainMm"]) >= d0["rawMm"]
    depth = 0.0
    reasons: list[dict] = []
    if wa_today > 0:
        decision, depth = "irrigate", wa_today
        reasons.append({"code": "depletion_reaches_raw",
                        "text": "Projected depletion by end of today reaches the readily available water limit.",
                        "params": {"depletionMm": r1(dr0), "rawMm": r1(d0["rawMm"])}})
        reasons.append({"code": "refill",
                        "text": "Suggested depth refills the root zone to field capacity, net of expected rain."})
    elif thr_today > 0:
        decision = "delay_for_rain"
        reasons.append({"code": "rain_expected",
                        "text": "Irrigation would normally be due, but forecast rain over the next 2 days may cover "
                                "the need. Re-check after the rain."})
    else:
        decision = "wait"
        reasons.append({"code": "enough_water", "text": "Root zone still holds enough readily available water.",
                        "params": {"depletionMm": r1(dr0), "rawMm": r1(d0["rawMm"])}})
        if not trigger_today and d0["rainMm"] >= 5:
            reasons.append({"code": "rain_today", "text": "Rain forecast for today counts toward the soil water.",
                            "params": {"rainMm": r1(d0["rainMm"])}})
    reasons.append({"code": "etc", "text": "ETc = Kc x ETo for the current growth stage.",
                    "params": {"kc": rnd(d0["kc"] * 100) / 100, "etoMmDay": r1(d0["etoMm"]),
                               "etcMmDay": r1(d0["etcMm"])}})

    if decision == "irrigate":
        next_check = add_days(today, 1)
    elif decision == "delay_for_rain":
        next_check = add_days(today, 2)
    else:
        nxt = next((s["date"] for s in wa["series"][1:] if s["irrigationMm"] > 0), None)
        next_check = nxt or add_days(today, min(3, horizon))

    vs_mm = fixed["totalIrrigationMm"] - wa["totalIrrigationMm"]
    vs_pct = vs_mm / fixed["totalIrrigationMm"] * 100 if fixed["totalIrrigationMm"] > 0 else 0

    if eff:
        pct = rnd(eff * 100)
        assumptions.append({"code": "method_efficiency",
                            "text": f"About {pct}% of the pumped water is assumed to reach the roots with {req['method']} irrigation "
                                    "(typical value). Water to pump includes this loss.", "params": {"method": req["method"], "pct": pct}})
    else:
        assumptions.append({"code": "net_depth", "text": "Depths are net crop requirement; application efficiency of the irrigation method is not applied."})
    pump_mm, pump_litres = gross(depth)
    assumptions += [
        {"code": "effective_rain", "text": "Effective rain = 0 below 5 mm/day, otherwise 80% of rainfall."},
        {"code": "rooting", "text": "Root depth grows linearly from sowing to the end of the development stage. Crop and soil values are typical, not calibrated to this field."},
    ]
    if horizon < want:
        assumptions.append({"code": "short_horizon", "text": "Weather data covers fewer days than requested.",
                            "params": {"days": horizon}})

    return {
        "today": {
            "date": d0["date"], "stage": stage_at(crop, d0["dayNo"]), "kc": rnd(d0["kc"] * 100) / 100,
            "etoMmDay": r1(d0["etoMm"]), "etcMmDay": r1(d0["etcMm"]), "depletionMm": r1(dr0),
            "tawMm": r1(d0["tawMm"]), "rawMm": r1(d0["rawMm"]), "decision": decision, "depthMm": r1(depth),
            "litres": rnd(depth * acres * ACRE_M2), "efficiency": eff, "grossDepthMm": pump_mm,
            "grossLitres": pump_litres, "nextCheckDate": next_check, "reasons": reasons,
        },
        "strategies": [fixed, thr, wa],
        "comparison": {"vsFixedMm": r1(vs_mm), "vsFixedPct": rnd(vs_pct * 10) / 10, "label": COMPARISON_LABEL},
        "assumptions": assumptions,
        "missingInputs": missing,
        "weatherSource": source,
    }
