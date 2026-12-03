"""Normalise model labels to PlantVillage class keys such as 'Tomato___Late_blight'.

Pipeline: exact key -> token-set match (case/separator/word-order insensitive, filler words dropped)
-> explicit aliases -> difflib fuzzy match (cutoff 0.85, crop must agree) -> 'unknown:<raw>'.
"""
from __future__ import annotations

import difflib
import json
import re
from functools import lru_cache
from pathlib import Path

CUTOFF = 0.85
_DATA = Path(__file__).resolve().parent.parent / "data" / "diseases.json"

# The 38 PlantVillage classes (order = the public PlantVillage / HF dataset class order).
PLANTVILLAGE_38 = [
    "Apple___Apple_scab", "Apple___Black_rot", "Apple___Cedar_apple_rust", "Apple___healthy",
    "Blueberry___healthy", "Cherry_(including_sour)___Powdery_mildew", "Cherry_(including_sour)___healthy",
    "Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot", "Corn_(maize)___Common_rust_",
    "Corn_(maize)___Northern_Leaf_Blight", "Corn_(maize)___healthy", "Grape___Black_rot",
    "Grape___Esca_(Black_Measles)", "Grape___Leaf_blight_(Isariopsis_Leaf_Spot)", "Grape___healthy",
    "Orange___Haunglongbing_(Citrus_greening)", "Peach___Bacterial_spot", "Peach___healthy",
    "Pepper,_bell___Bacterial_spot", "Pepper,_bell___healthy", "Potato___Early_blight", "Potato___Late_blight",
    "Potato___healthy", "Raspberry___healthy", "Soybean___healthy", "Squash___Powdery_mildew",
    "Strawberry___Leaf_scorch", "Strawberry___healthy", "Tomato___Bacterial_spot", "Tomato___Early_blight",
    "Tomato___Late_blight", "Tomato___Leaf_Mold", "Tomato___Septoria_leaf_spot",
    "Tomato___Spider_mites Two-spotted_spider_mite", "Tomato___Target_Spot",
    "Tomato___Tomato_Yellow_Leaf_Curl_Virus", "Tomato___Tomato_mosaic_virus", "Tomato___healthy",
]

# PlantVillage crop prefix -> AgroNex cropKey (crops-catalog uses maize/grapes).
CROP_KEYS = {"Corn_(maize)": "maize", "Grape": "grapes", "Pepper,_bell": "pepper", "Cherry_(including_sour)": "cherry"}

_FILLER = {"with", "plant", "or", "and", "the", "a", "of", "including", "sour"}

# Labels whose wording differs from the canonical key beyond token order (e.g. the MobileNetV2 checkpoint).
_ALIASES_RAW = {
    "Grape with Isariopsis Leaf Spot": "Grape___Leaf_blight_(Isariopsis_Leaf_Spot)",
    "Orange with Citrus Greening": "Orange___Haunglongbing_(Citrus_greening)",
    "Orange Haunglongbing": "Orange___Haunglongbing_(Citrus_greening)",
}


def _tokens(s: str) -> frozenset[str]:
    return frozenset(t for t in re.split(r"[^a-z0-9]+", s.lower()) if t and t not in _FILLER)


@lru_cache(maxsize=1)
def canonical_keys() -> tuple[str, ...]:
    keys = list(PLANTVILLAGE_38)
    try:
        for k in json.loads(_DATA.read_text(encoding="utf8")):
            if k not in keys:
                keys.append(k)
    except (OSError, ValueError):
        pass
    return tuple(keys)


@lru_cache(maxsize=1)
def _index() -> dict:
    keys = canonical_keys()
    return {
        "by_tokens": {_tokens(k): k for k in keys},
        "aliases": {_tokens(a): c for a, c in _ALIASES_RAW.items()},
        "crop_tokens": {k: _tokens(k.split("___")[0]) for k in keys},
        "joined": {k: " ".join(sorted(_tokens(k))) for k in keys},
    }


def normalize_label(raw) -> str:
    """Return the canonical class key, or 'unknown:<raw>' when nothing matches confidently."""
    text = "" if raw is None else str(raw).strip()
    keys = canonical_keys()
    if text in keys:
        return text
    tk = _tokens(text)
    if not tk:
        return f"unknown:{text}"
    idx = _index()
    if tk in idx["by_tokens"]:
        return idx["by_tokens"][tk]
    if tk in idx["aliases"]:
        return idx["aliases"][tk]
    q = " ".join(sorted(tk))
    cands = [k for k in keys if idx["crop_tokens"][k] and idx["crop_tokens"][k] <= tk]
    best = difflib.get_close_matches(q, [idx["joined"][k] for k in cands], n=1, cutoff=CUTOFF)
    if best:
        for k in cands:
            if idx["joined"][k] == best[0]:
                return k
    return f"unknown:{text}"


def is_known(label: str) -> bool:
    return not str(label).startswith("unknown:")


@lru_cache(maxsize=1)
def _data() -> dict:
    try:
        return json.loads(_DATA.read_text(encoding="utf8"))
    except (OSError, ValueError):
        return {}


def describe(label: str) -> dict:
    """{classLabel, cropKey, diseaseKey, isHealthy} for a canonical (or unknown:) label."""
    data = _data().get(label)
    if data:
        return {k: data[k] for k in ("classLabel", "cropKey", "diseaseKey", "isHealthy")}
    if "___" not in label or label.startswith("unknown:"):
        return {"classLabel": label, "cropKey": None, "diseaseKey": None, "isHealthy": False}
    crop, disease = label.split("___", 1)
    slug = re.sub(r"[^a-z0-9]+", "_", disease.lower()).strip("_")
    return {"classLabel": label, "cropKey": CROP_KEYS.get(crop, re.sub(r"[^a-z0-9]+", "", crop.lower())),
            "diseaseKey": slug, "isHealthy": slug == "healthy"}
