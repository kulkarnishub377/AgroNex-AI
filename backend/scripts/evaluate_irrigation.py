"""Runs the three irrigation strategies over soil/crop/weather scenarios and writes
docs/evaluation/irrigation-comparison.md.  Simulation only - not field measurement.

Usage (from repo root):  python backend/scripts/evaluate_irrigation.py
"""
import sys
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.services import agronomy, irrigation  # noqa: E402

BASE = date(2026, 1, 15)  # fixed so the report is reproducible
HORIZON = 7


def weather_from_rows(rows, label):
    daily = [{"date": (BASE + timedelta(days=i)).isoformat(), "rainMm": r[0], "rainProbPct": r[1], "et0Mm": r[2],
              "tmax": 30, "tmin": 20, "windMaxKmh": 10, "code": 1} for i, r in enumerate(rows)]
    return {"daily": daily, "source": label}


def scenarios():
    fb = agronomy.fallback_weather()["daily"]
    return {
        "bundled sample forecast (fallback)": weather_from_rows([(d["rainMm"], d["rainProbPct"], d["et0Mm"]) for d in fb], "fallback"),
        "dry week (no rain, ET0 5.5)": weather_from_rows([(0, 0, 5.5)] * 7, "synthetic"),
        "early heavy rain (20 mm day 2, 90%)": weather_from_rows([(0, 5, 5.0), (20, 90, 3.0), (0, 10, 4.8), (0, 5, 5.0), (0, 5, 5.2), (0, 5, 5.2), (0, 5, 5.0)], "synthetic"),
        "scattered light rain (3-4 mm, below 5 mm threshold)": weather_from_rows([(3, 60, 4.5), (0, 20, 4.8), (4, 60, 4.2), (0, 20, 4.8), (3, 50, 4.5), (0, 20, 4.8), (0, 10, 5.0)], "synthetic"),
        "forecast rain days 2-3 (12 mm, 80% each)": weather_from_rows([(0, 5, 5.0), (12, 80, 4.0), (12, 80, 4.0), (0, 10, 4.8), (0, 5, 5.0), (0, 5, 5.0), (0, 5, 5.0)], "synthetic"),
    }


CASES = [("black", "tomato"), ("loam", "wheat"), ("sandy", "maize"), ("red", "soybean")]


def main():
    rows, notes = [], []
    for soil, crop in CASES:
        cat = agronomy.crops()[crop]
        # sow so the first forecast day falls in the middle of the mid-season stage
        sd = cat["stageDays"]
        day_no = sd[0] + sd[1] + sd[2] // 2
        sowing = (BASE - timedelta(days=day_no)).isoformat()
        for wname, wx in scenarios().items():
            res = irrigation.recommend({"cropKey": crop, "sowingDate": sowing, "soilType": soil, "areaAcres": 1,
                                        "weather": wx, "horizonDays": HORIZON})
            s = {x["id"]: x for x in res["strategies"]}
            rows.append((soil, crop, wname, s, res))
    out = ["# Irrigation strategy comparison", "",
           "> **Simulation, not field measurement.** Every number below comes from the FAO-56 style soil-water "
           "balance in `backend/app/services/irrigation.py` using typical (uncalibrated) crop and soil values and "
           "synthetic or sample weather. These are simulated estimates, not measured savings; real fields will differ.", "",
           f"Setup: 7-day horizon, 1 acre, starting depletion = 50% of readily available water (no moisture reading), "
           f"crop in mid-season, fixed strategy = 40 mm every 4 days, reference date {BASE}. "
           "`stress` = days with end-of-day depletion above RAW; `deep perc` = simulated water lost below the root zone (mm).", "",
           "| Soil | Crop | Weather scenario | Strategy | Irrigation (mm) | Events | Stress days | Deep perc (mm) |",
           "|---|---|---|---|---:|---:|---:|---:|"]
    labels = {"fixed": "fixed", "threshold": "threshold", "weather_aware": "weather-aware"}
    for soil, crop, wname, s, _ in rows:
        for sid in ("fixed", "threshold", "weather_aware"):
            x = s[sid]
            out.append(f"| {soil} | {crop} | {wname} | {labels[sid]} | {x['totalIrrigationMm']} | {x['events']} | "
                       f"{x['stressDays']} | {x['deepPercolationMm']} |")
    # aggregate
    n = len(rows)
    agg = {sid: [sum(r[3][sid][k] for r in rows) for k in ("totalIrrigationMm", "stressDays", "deepPercolationMm")]
           for sid in ("fixed", "threshold", "weather_aware")}
    out += ["", "## Totals over all scenarios", "",
            f"{n} scenarios ({len(CASES)} soil/crop pairs x {n // len(CASES)} weather scenarios).", "",
            "| Strategy | Total irrigation (mm) | Total stress days | Total deep perc (mm) |", "|---|---:|---:|---:|"]
    for sid in ("fixed", "threshold", "weather_aware"):
        t = agg[sid]
        out.append(f"| {labels[sid]} | {round(t[0], 1)} | {t[1]} | {round(t[2], 1)} |")
    fx, wa = agg["fixed"][0], agg["weather_aware"][0]
    pct = (fx - wa) / fx * 100 if fx else 0
    out += ["", f"Weather-aware used {round(fx - wa, 1)} mm less than fixed over these simulated scenarios "
                f"({round(pct, 1)}%), with {agg['weather_aware'][1]} vs {agg['fixed'][1]} stress days "
                "(simulated estimate, not measured savings).", "",
            "## Caveats", "",
            "- The weather-aware strategy trusts the forecast; scenarios where forecast rain does not arrive are "
            "not simulated against a different 'actual' weather, so its stress risk in that case is not measured here.",
            "- The large gap is mostly an artefact of the setup: a fixed 40 mm every 4 days over-applies relative to "
            "crop demand on a 7-day horizon (see the deep percolation column), and no scenario ends in crop stress for any strategy, "
            "so this comparison says nothing about yield or about stress risk. It should not be quoted as a general saving.",
            "- Fixed strategy depth/interval are generic defaults, not tuned per crop; a tuned schedule would narrow the gap.",
            "- Depths are net crop requirement; application efficiency is not applied. Values are not calibrated to any field.", ""]
    path = ROOT / "docs" / "evaluation" / "irrigation-comparison.md"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(out), encoding="utf-8")
    print("wrote", path, "|", {k: [round(v, 1) for v in t] for k, t in agg.items()})


if __name__ == "__main__":
    main()
