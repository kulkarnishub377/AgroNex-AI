"""Crop recommendation stand-in: port of js/engine/croprec.js (ideal-range fit scoring).

Pure functions, used as the mock/explanation helper. Output is a SAMPLE result, not a real prediction.
"""
import math

from . import agronomy

WEIGHTS = {"rainfall": 0.2, "temperature": 0.2, "humidity": 0.15, "ph": 0.15, "N": 0.1, "P": 0.1, "K": 0.1}
FEATURES = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
DOMAIN = {"N": [0, 140], "P": [5, 145], "K": [5, 205], "ph": [3.5, 9.9], "temperature": [8, 44],
          "humidity": [14, 100], "rainfall": [20, 300]}
DISCLAIMER = ("Sample result, not a real prediction. Rule-based stand-in using typical crop ranges; "
              "not a trained model and not agronomic advice.")


def fit(v: float, rng) -> float:
    lo, hi = rng[0], rng[1]
    if lo <= v <= hi:
        return 1.0
    dist = lo - v if v < lo else v - hi
    return max(0.0, 1 - dist / max(hi - lo, 1e-9))


def _r3(x: float) -> float:
    return math.floor(x * 1000 + 0.5) / 1000


def check_input(inp: dict | None) -> tuple[dict, list]:
    warnings, vals = [], {}
    for f in FEATURES:
        v = (inp or {}).get(f)
        ok_num = isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)
        if not ok_num:
            warnings.append({"feature": f, "value": None, "domain": DOMAIN[f], "code": "missing"})
            continue
        vals[f] = float(v)
        if v < DOMAIN[f][0] or v > DOMAIN[f][1]:
            warnings.append({"feature": f, "value": v, "domain": DOMAIN[f], "code": "out_of_domain"})
    return vals, warnings


def recommend(inp: dict, catalog: dict | None = None, top_n: int = 5) -> dict:
    catalog = catalog if catalog is not None else agronomy.crops()
    vals, warns = check_input(inp)
    present = [f for f in FEATURES if f in vals]
    wsum = sum(WEIGHTS[f] for f in present)
    scored = []
    for key, c in catalog.items():
        ranges = c.get("idealRanges")
        if not ranges:
            continue
        score, reasons, warnings = 0.0, [], []
        for f in present:
            r = ranges.get(f)
            if not r:
                continue
            fv = fit(vals[f], r)
            score += (WEIGHTS[f] / (wsum or 1)) * fv
            reasons.append({"feature": f, "value": vals[f], "idealRange": list(r), "fit": _r3(fv)})
            if fv < 0.5:
                warnings.append(f + ("_low" if vals[f] < r[0] else "_high"))
        if not present:
            score = 0.0
        scored.append({"cropKey": key, "score": _r3(score),
                       "suitability": "good" if score >= 0.75 else "fair" if score >= 0.5 else "poor",
                       "reasons": reasons, "warnings": warnings})
    scored.sort(key=lambda s: (-s["score"], s["cropKey"]))
    return {"model": {"name": "ideal-range-fit", "version": "0.1-standin", "isMock": True},
            "ranked": scored[:top_n], "inputWarnings": warns, "disclaimer": DISCLAIMER}


def explain(entry: dict) -> list[str]:
    """Plain-language reasons for one ranked entry (feature fit lines), for explanation UIs."""
    out = []
    for r in entry["reasons"]:
        lo, hi = r["idealRange"]
        if r["fit"] >= 1:
            out.append(f"{r['feature']} = {r['value']:g} is inside the typical range {lo:g}-{hi:g}.")
        else:
            side = "below" if r["value"] < lo else "above"
            out.append(f"{r['feature']} = {r['value']:g} is {side} the typical range {lo:g}-{hi:g} (fit {r['fit']:.2f}).")
    return out
