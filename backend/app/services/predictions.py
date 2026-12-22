"""Shape of a stored leaf scan as the website expects it."""

# The model code grades its own confidence (high = sure). The website shows how UNCERTAIN a result is (high = unsure).
_UNCERTAINTY = {"high": "low", "medium": "medium", "inconclusive": "high"}


def prediction_out(payload: dict) -> dict:
    unc = payload.get("uncertainty") or {}
    return {**payload, "uncertainty": {**unc, "level": _UNCERTAINTY.get(unc.get("level"), "medium")}}
