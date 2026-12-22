"""Digital mandi: price sums (same as the browser), the price feed and its fallbacks, alerts and listings."""
import random

import httpx
import pytest

from app.services import mandi

from js_engines import run_js

RECORD = {"state": "Maharashtra", "district": "Nashik", "market": "APMC Sinner ", "commodity": "Onion", "variety": "Red",
          "arrival_date": "22/12/2026", "min_price": "500", "max_price": "1700", "modal_price": "1600"}


def rows(*modals, date="2026-12-22"):
    return [{"state": "Maharashtra", "district": "D", "market": f"M{i}", "variety": "", "date": date, "min": m, "max": m, "modal": m}
            for i, m in enumerate(modals)]


def feed(monkeypatch, records, calls=None, status=200):
    def get(url, params=None, **kw):
        if calls is not None:
            calls.append(params)
        o = params["offset"]
        return httpx.Response(status, json={"total": len(records), "records": records[o:o + 10]}, request=httpx.Request("GET", url))
    monkeypatch.setattr(mandi.httpx, "get", get)


def test_sums_match_the_browser():
    rnd = random.Random(7)
    cases = []
    for _ in range(150):
        data = rows(*[rnd.choice([10, 900, 1000, 1500, 1501, 2200, 40000]) for _ in range(rnd.randint(1, 9))])
        for r in data:
            r["date"] = rnd.choice(["2026-12-21", "2026-12-22"])
        cases.append((data, {"direction": rnd.choice(["above", "below"]), "price": rnd.choice([10, 1000, 1500, 3000]),
                             "market": rnd.choice(["", "M0", "M3"])}))
    js = run_js([("mandiSummary", d) for d, _ in cases] + [("mandiAlert", a, d) for d, a in cases])
    assert js[:len(cases)] == [mandi.summarize(d) for d, _ in cases]
    assert js[len(cases):] == [mandi.alert_hit(a["direction"], a["price"], a["market"], d) for d, a in cases]


def test_net_income():
    full, none = run_js([("mandiNet", {"quantity": 10, "price": 2000, "transport": 1500, "commissionPct": 6, "other": 100}),
                         ("mandiNet", {"quantity": "", "price": 2000})])
    assert full == {"gross": 20000, "commission": 1200, "transport": 1500, "other": 100, "net": 17200, "perQuintal": 1720}
    assert none is None


def test_typing_mistakes_are_not_trusted():
    data = rows(10, 1500, 1600, 1700)
    assert mandi.summarize(data)["low"] == 1500
    assert mandi.alert_hit("below", 1000, "", data) is None


def test_live_prices_are_paged_cached_and_remembered(client, farmer, monkeypatch):
    calls = []
    feed(monkeypatch, [dict(RECORD, market=f"Market {i}", modal_price=str(1000 + i)) for i in range(23)], calls)
    r = client.get("/api/mandi/prices?commodity=onion", headers=farmer.headers).json()
    assert r["data"]["source"] == "live" and len(r["data"]["rows"]) == 23 and not r["data"]["partial"]
    assert r["meta"]["isSample"] is False
    assert [c["offset"] for c in calls] == [0, 10, 20]
    assert calls[0]["filters[commodity]"] == "Onion"
    client.get("/api/mandi/prices?commodity=onion", headers=farmer.headers)
    assert len(calls) == 3
    trend = client.get("/api/mandi/trend?commodity=onion", headers=farmer.headers).json()["data"]
    assert trend == [{"date": "2026-12-22", "modal": 1011, "low": 1000, "high": 1022, "markets": 23}]


def test_saved_prices_are_labelled_when_the_feed_fails(client, farmer):
    r = client.get("/api/mandi/prices?commodity=onion", headers=farmer.headers).json()
    assert r["data"]["source"] == "saved" and r["data"]["date"] == "2026-12-22" and r["data"]["rows"]
    assert r["meta"]["isSample"] is True
    other = client.get("/api/mandi/prices?commodity=onion&state=Punjab", headers=farmer.headers).json()["data"]
    assert other == {"rows": [], "source": "none", "date": None, "partial": False}


def test_unknown_crop_or_no_login(client, farmer):
    assert client.get("/api/mandi/prices?commodity=gold", headers=farmer.headers).status_code == 422
    assert client.get("/api/mandi/prices?commodity=onion&state=Mars", headers=farmer.headers).status_code == 422
    assert client.get("/api/mandi/prices?commodity=onion").status_code == 401


def test_price_alert_becomes_one_notification(client, farmer, other, monkeypatch):
    body = {"commodity": "onion", "direction": "above", "price": 1500}
    alert = client.post("/api/mandi/alerts", json=body, headers=farmer.headers).json()["data"]
    assert client.post("/api/mandi/alerts", json=dict(body, price=-1), headers=farmer.headers).status_code == 422
    assert client.delete(f"/api/mandi/alerts/{alert['id']}", headers=other.headers).status_code == 404
    feed(monkeypatch, [RECORD])
    for _ in range(2):
        from app.services import notifications
        notifications.clear_cache()
        notes = client.get("/api/notifications", headers=farmer.headers).json()["data"]
    assert len(notes) == 1 and notes[0]["payload"]["price"] == 1600 and notes[0]["type"] == "market"
    assert client.delete(f"/api/mandi/alerts/{alert['id']}", headers=farmer.headers).json()["ok"]


def test_saved_prices_never_trigger_an_alert(client, farmer):
    client.post("/api/mandi/alerts", json={"commodity": "onion", "direction": "above", "price": 1}, headers=farmer.headers)
    assert client.get("/api/notifications", headers=farmer.headers).json()["data"] == []


@pytest.mark.parametrize("show", [True, False])
def test_listing_interest_and_privacy(client, farmer, other, show):
    body = {"commodity": "onion", "quantity": 30, "price": 1900, "village": "V", "showPhone": show}
    made = client.post("/api/mandi/listings", json=body, headers=farmer.headers).json()["data"]
    assert made["mine"]
    url = f"/api/mandi/listings/{made['id']}"
    seen = client.get("/api/mandi/listings", headers=other.headers).json()["data"][0]
    assert seen["phone"] == (farmer.user.phone if show else "") and "interests" not in seen
    assert client.post(url + "/interest", headers=farmer.headers).status_code == 422
    assert client.post(url + "/close", headers=other.headers).status_code == 404
    for _ in range(2):
        assert client.post(url + "/interest", headers=other.headers).json()["data"]["interested"]
    mine = client.get("/api/mandi/listings", headers=farmer.headers).json()["data"][0]
    assert [i["phone"] for i in mine["interests"]] == [other.user.phone]
    notes = client.get("/api/notifications", headers=farmer.headers).json()["data"]
    assert [n["payload"]["kind"] for n in notes] == ["interest"]
    client.post(url + "/close", headers=farmer.headers)
    assert client.get("/api/mandi/listings", headers=other.headers).json()["data"] == []
    assert client.post(url + "/interest", headers=other.headers).status_code == 422
