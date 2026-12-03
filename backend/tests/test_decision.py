from datetime import date, timedelta

from app.services import decision


def day(i, rain=0.0, prob=5, tmax=30, wind=8):
    return {"date": (date(2026, 3, 1) + timedelta(days=i)).isoformat(), "rainMm": rain, "rainProbPct": prob,
            "tmax": tmax, "tmin": 20, "et0Mm": 5.0, "windMaxKmh": wind, "code": 1}


def irr_stub(decision_="irrigate", thr0=15.0):
    return {"today": {"decision": decision_, "depthMm": 12, "litres": 48000, "depletionMm": 30, "rawMm": 28,
                      "etcMmDay": 5.5, "nextCheckDate": "2026-03-02"},
            "strategies": [{"series": [{"irrigationMm": 40}]}, {"series": [{"irrigationMm": thr0}]},
                           {"series": [{"irrigationMm": 12}]}]}


def ctx(days, source="remote", soil_test=True, irrigation=None, **extra):
    c = {"today": days[0]["date"],
         "farm": {"soilType": "black", "soilTest": ({"N": 80, "P": 40, "K": 40, "ph": 6.5, "testedOn": "2026-01-01"}
                                                    if soil_test else None)},
         "crop": {"id": "c1", "cropKey": "tomato", "status": "growing", "sowingDate": "2026-01-10",
                  "soilMoisturePct": 30},
         "stage": "ini", "weather": {"daily": days, "current": {"humidity": 60}, "source": source}}
    if irrigation:
        c["irrigation"] = irrigation
    c.update(extra)
    return c


def by_rule(report):
    return {r["ruleId"]: r for r in report["recommendations"]}


def test_rain_conflict_keeps_higher_score_and_records_alternative():
    days = [day(0), day(1, rain=10, prob=100), day(2), day(3), day(4), day(5), day(6)]
    rep = decision.evaluate(ctx(days, irrigation=irr_stub("irrigate")))
    recs = by_rule(rep)
    assert "R_IRRIGATE" in recs and "R_DELAY_RAIN" not in recs  # 2*1.0 beats 2*0.7
    alts = recs["R_IRRIGATE"]["alternativesConsidered"]
    assert alts and alts[0]["ruleId"] == "R_DELAY_RAIN"


def test_delay_for_rain_decision_wins_over_irrigate():
    days = [day(0), day(1, rain=12, prob=90), day(2, rain=8, prob=80)] + [day(i) for i in range(3, 7)]
    rep = decision.evaluate(ctx(days, irrigation=irr_stub("delay_for_rain")))
    recs = by_rule(rep)
    assert "R_DELAY_RAIN" in recs and "R_IRRIGATE" not in recs
    assert recs["R_DELAY_RAIN"]["reasoning"] and recs["R_DELAY_RAIN"]["evidence"]


def test_missing_soil_test_flagged_and_skips_next_crop():
    rep = decision.evaluate(ctx([day(i) for i in range(7)], soil_test=False))
    recs = by_rule(rep)
    assert "R_SOIL_TEST" in recs and "R_NEXT_CROP" not in recs
    assert any(m["field"] == "farm.soilTest" for m in rep["missingInfo"])
    assert all(m["whyItMatters"] and m["howToProvide"] for m in rep["missingInfo"])


def test_fallback_weather_lowers_confidence():
    days = [day(0, rain=5, wind=20)] + [day(i) for i in range(1, 7)]
    live = by_rule(decision.evaluate(ctx(days, "remote")))["R_NO_SPRAY"]
    fb_rep = decision.evaluate(ctx(days, "fallback"))
    fb = by_rule(fb_rep)["R_NO_SPRAY"]
    assert fb["confidence"] == round(live["confidence"] * 0.6, 3)
    assert any("fallback" in c for c in fb["caveats"])
    assert fb_rep["dataSources"][0]["source"] == "fallback"


def test_optional_missing_reduces_confidence():
    days = [day(0, rain=5)] + [day(i) for i in range(1, 7)]
    c = ctx(days, irrigation=irr_stub("irrigate"))
    base = by_rule(decision.evaluate(c))["R_IRRIGATE"]["confidence"]
    c["crop"]["soilMoisturePct"] = None
    r = by_rule(decision.evaluate(c))["R_IRRIGATE"]
    assert r["confidence"] == round(base * 0.85, 3) and any("moisture" in x for x in r["caveats"])


def test_mock_disease_confidence_capped_and_tiers():
    days = [day(i) for i in range(7)]
    for p, code in ((0.8, "disease_likely"), (0.5, "disease_uncertain"), (0.2, "disease_inconclusive")):
        d = {"topK": [{"classLabel": "Tomato___Late_blight", "probability": p}], "model": {"isMock": True}}
        r = by_rule(decision.evaluate(ctx(days, latestDisease=d)))["R_DISEASE_CONF"]
        assert r["confidence"] <= 0.5 and r["reasonCodes"] == [code]


def test_heat_fert_tasks_rules():
    days = [day(0, tmax=40), day(1, rain=12, prob=90), day(2, rain=12, prob=90)] + [day(i) for i in range(3, 7)]
    c = ctx(days, calendarTasks=[{"status": "overdue"}, {"status": "upcoming"}])
    c["stage"] = "mid"
    recs = by_rule(decision.evaluate(c))
    assert {"R_HEAT_STRESS", "R_FERT_TIMING", "R_TASKS_DUE"} <= set(recs)


def test_missing_required_weather_listed():
    c = ctx([day(0)])
    c["weather"] = {"daily": [], "source": "remote"}
    rep = decision.evaluate(c)
    assert any(m["field"] == "weather" for m in rep["missingInfo"])
    assert "R_NO_SPRAY" not in by_rule(rep)


def test_overall_confidence_and_priority():
    rep = decision.evaluate(ctx([day(0, rain=5, wind=20)] + [day(i) for i in range(1, 7)], irrigation=irr_stub()))
    assert 0 < rep["overallConfidence"] <= 0.99
    assert all(r["priority"] in ("high", "medium", "low") for r in rep["recommendations"])
    scores = [r["score"] for r in rep["recommendations"]]
    assert scores == sorted(scores, reverse=True)


# ---- endpoint
def test_endpoint_auth_and_ownership(client, farmer, other, make_farm):
    fid, cid = make_farm(farmer)
    body = {"farmId": fid, "cropPlantingId": cid}
    assert client.post("/api/decision", json=body).status_code == 401
    assert client.post("/api/decision", json=body, headers=other.headers).status_code == 404
    assert client.post("/api/decision", json={"farmId": fid, "cropPlantingId": "nope"},
                       headers=farmer.headers).status_code == 404
    assert client.post("/api/decision", json={"farmId": fid}, headers=farmer.headers).status_code == 422


def test_endpoint_report_uses_fallback_weather(client, farmer, make_farm):
    fid, cid = make_farm(farmer)
    r = client.post("/api/decision", json={"farmId": fid, "cropPlantingId": cid}, headers=farmer.headers)
    assert r.status_code == 200, r.text
    d = r.json()["data"]
    assert any(s["name"] == "weather" and s["source"] == "fallback" for s in d["dataSources"])
    assert any(m["field"] == "farm.soilTest" for m in d["missingInfo"])
    assert r.json()["meta"]["source"] == "fallback"
    for rec in d["recommendations"]:
        assert rec["reasoning"] and rec["evidence"] and rec["confidence"] <= 0.99
