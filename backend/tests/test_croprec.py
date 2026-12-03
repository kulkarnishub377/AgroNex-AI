from app.services import croprec


def test_ranked_and_warnings():
    r = croprec.recommend({"N": 90, "P": 42, "K": 43, "ph": 6.5, "temperature": 21, "humidity": 82, "rainfall": 200})
    assert r["ranked"][0]["cropKey"] == "rice" and len(r["ranked"]) == 5 and r["model"]["isMock"]
    assert "Sample result" in r["disclaimer"]
    bad = croprec.recommend({"N": 999, "ph": "x"})
    codes = {(w["feature"], w["code"]) for w in bad["inputWarnings"]}
    assert ("N", "out_of_domain") in codes and ("ph", "missing") in codes
