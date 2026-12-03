def chat(client, who, text, lang="en"):
    return client.post("/api/assistant/chat", json={"messages": [{"role": "user", "content": text}], "lang": lang},
                       headers=who.headers)


def test_auth_required(client):
    r = client.post("/api/assistant/chat", json={"messages": [{"role": "user", "content": "hi"}]})
    assert r.status_code == 401


def test_marathi_query_returns_marathi_entry(client, farmer):
    r = chat(client, farmer, "ठिबक सिंचन पाणी का वाचवते", "mr")
    d = r.json()["data"]
    assert d["mode"] == "retrieval" and d["fallbackCode"] is None
    assert d["sources"][0]["id"] == "k1"
    assert "ठिबक" in d["reply"] and "drip" not in d["reply"].lower()


def test_english_match(client, farmer):
    d = chat(client, farmer, "why does drip irrigation save water", "en").json()["data"]
    assert d["sources"][0]["id"] == "k1" and d["similarity"] >= 0.25


def test_nonsense_is_no_match(client, farmer):
    for text, lang in (("qzxv wkjh plmn", "en"), ("zzzz qqqq xxxx", "mr")):
        d = chat(client, farmer, text, lang).json()["data"]
        assert d["fallbackCode"] == "assistant.no_match" and d["sources"] == []
        assert "1800-180-1551" in d["reply"]


def test_pesticide_gets_safety_caveat(client, farmer):
    d = chat(client, farmer, "what dose of pesticide should I spray for blight", "en").json()["data"]
    assert d["safetyCaveat"] and "label" in d["reply"].lower()
    d2 = chat(client, farmer, "कीटनाशक की मात्रा कितनी रखें", "hi").json()["data"]
    assert d2["safetyCaveat"]


def test_validation(client, farmer):
    r = client.post("/api/assistant/chat", json={"messages": [], "lang": "en"}, headers=farmer.headers)
    assert r.status_code == 422 and r.json()["error"]["code"] == "VALIDATION"
    r = client.post("/api/assistant/chat", json={"messages": [{"role": "user", "content": "x"}], "lang": "fr"},
                    headers=farmer.headers)
    assert r.status_code == 422
