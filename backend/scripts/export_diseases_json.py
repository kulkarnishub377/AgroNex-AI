"""Convert js/data/diseases.js (+ crops-catalog idealRanges) to backend/app/data/*.json without node.

Usage: python scripts/export_diseases_json.py
Parses the small, regular JS data files with a string-aware tokenizer (no JS execution).
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parents[1] / "app" / "data"

_STR = re.compile(r"'(?:\\.|[^'\\])*'")


def _to_py(js: str):
    """Turn a JS literal (single-quoted strings, unquoted keys, T(...) calls) into a Python object."""
    strings: list[str] = []

    def stash(m):
        strings.append(m.group(0))
        return f"__S{len(strings) - 1}__"

    s = _STR.sub(stash, js)
    s = re.sub(r"\bT\(", "(", s)
    s = re.sub(r"([{,]\s*)([A-Za-z_]\w*)\s*:", r'\1"\2":', s)
    s = re.sub(r"__S(\d+)__", lambda m: repr(eval(strings[int(m.group(1))])), s)  # noqa: S307 (string literal only)
    return eval(s, {"__builtins__": {}}, {"true": True, "false": False})  # noqa: S307 (own repo data file)


def _between(text: str, start: str, end: str) -> str:
    a = text.index(start) + len(start)
    return text[a:text.index(end, a)]


def export_diseases():
    js = (ROOT / "js/data/diseases.js").read_text(encoding="utf8")
    chem = _to_py("(" + _between(js, "var CHEMICAL = T(", "\n  );") + ")")
    groups = _to_py(_between(js, "var GROUPS = ", "\n  };") + "\n  }")
    rows = _to_py(_between(js, "var ROWS = ", "\n  ];") + "\n  ]")
    tri = lambda t: {"en": t[0], "hi": t[1], "mr": t[2]}  # noqa: E731
    fix = lambda v: [tri(x) if isinstance(x, tuple) else x for x in v]  # noqa: E731
    out = {}
    for label, crop, dkey, grp, name, symptoms in rows:
        g = groups[grp]
        healthy = grp == "healthy"
        out[label] = {
            "classLabel": label, "cropKey": crop, "diseaseKey": dkey, "isHealthy": healthy, "group": grp,
            "name": tri(name), "symptoms": tri(symptoms),
            "advice": {
                "confirmSteps": fix(g["confirmSteps"]), "organic": fix(g["organic"]),
                "chemical": [] if healthy else [tri(chem)], "prevention": fix(g["prevention"]),
            },
        }
    return out


def export_crops():
    js = (ROOT / "js/data/crops-catalog.js").read_text(encoding="utf8")
    rows = _to_py("[" + _between(js, "var ROWS = [", "\n  ];") + "]")
    feats = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
    out = {}
    for r in rows:  # same shape as AgroNex.data.cropsCatalog
        out[r[0]] = {
            "key": r[0], "name": {"en": r[1], "hi": r[2], "mr": r[3]},
            "source": "kaggle-crop-recommendation-label" if r[4] == "kaggle" else "extra-crop",
            "kcIni": r[5][0], "kcMid": r[5][1], "kcEnd": r[5][2], "stageDays": r[6], "rootDepthM": r[7], "p": r[8],
            "idealRanges": dict(zip(feats, r[9:16])), "calibrated": False,
        }
    return out


if __name__ == "__main__":
    import sys

    OUT.mkdir(parents=True, exist_ok=True)
    d = export_diseases()
    (OUT / "diseases.json").write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf8")
    print(len(d), "diseases written")
    if "--crops" in sys.argv:  # crops.json is shared with other services; only rewrite on request
        c = export_crops()
        (OUT / "crops.json").write_text(json.dumps(c, ensure_ascii=False, indent=1), encoding="utf8")
        print(len(c), "crops written")
