"""Fetch / verify the ML artefacts. Idempotent: existing, complete downloads are not repeated.

  python scripts/download_models.py --disease          # HF checkpoint -> models/disease (+ MODEL_INFO.json)
  python scripts/download_models.py --crop             # Kaggle CSV mirror -> data/crop, then train models/crop/crop_rf.joblib
  python scripts/download_models.py --all --verify
  python scripts/download_models.py --verify           # load both models and run a smoke prediction

Env: AGRONEX_DISEASE_MODEL_ID (default linkanjarad/mobilenet_v2_1.0_224-plant-disease-identification),
     AGRONEX_MODELS_DIR (default backend/models), HF_TOKEN (optional).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(Path(__file__).resolve().parent))
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

MODELS_DIR = Path(os.getenv("AGRONEX_MODELS_DIR", str(BACKEND / "models")))
DEFAULT_DISEASE_ID = "linkanjarad/mobilenet_v2_1.0_224-plant-disease-identification"
DISEASE_ID = os.getenv("AGRONEX_DISEASE_MODEL_ID", DEFAULT_DISEASE_ID)
CROP_CSV_MIRROR = ("jason1966/aksahaha_crop-recommendation", "Crop_recommendation.csv")
CROP_CSV = BACKEND / "data" / "crop" / "Crop_recommendation.csv"
WEIGHT_FILES = ("pytorch_model.bin", "model.safetensors")


def _sha256(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def disease_complete(d: Path) -> bool:
    return (d / "config.json").exists() and any((d / w).exists() for w in WEIGHT_FILES) and (d / "MODEL_INFO.json").exists()


def download_disease() -> bool:
    from huggingface_hub import HfApi, snapshot_download

    out = MODELS_DIR / "disease"
    if disease_complete(out):
        info = json.loads((out / "MODEL_INFO.json").read_text(encoding="utf8"))
        if info.get("repo_id") == DISEASE_ID:
            print(f"[disease] already present ({info.get('repo_id')} @ {str(info.get('commit_sha'))[:8]}); skipping")
            return True
        print(f"[disease] present but for {info.get('repo_id')}, requested {DISEASE_ID}; re-downloading")
    out.mkdir(parents=True, exist_ok=True)
    api = HfApi()
    mi = api.model_info(DISEASE_ID)
    lic = None
    if mi.card_data is not None:
        lic = getattr(mi.card_data, "license", None)
    snapshot_download(repo_id=DISEASE_ID, revision=mi.sha, local_dir=str(out),
                      allow_patterns=["config.json", "preprocessor_config.json", "*.safetensors", "pytorch_model.bin",
                                      "README.md", "*.json"],
                      ignore_patterns=["runs/*", "training_args.bin", "trainer_state.json", "all_results.json",
                                       "eval_results.json", "train_results.json"])
    cfg = json.loads((out / "config.json").read_text(encoding="utf8"))
    id2label = cfg.get("id2label", {})
    files = {p.name: {"bytes": p.stat().st_size, "sha256": _sha256(p)} for p in sorted(out.iterdir())
             if p.is_file() and p.name != "MODEL_INFO.json"}
    info = {
        "repo_id": DISEASE_ID, "commit_sha": mi.sha, "url": f"https://huggingface.co/{DISEASE_ID}",
        "license": lic, "license_note": ("Model card declares 'license: other' with no licence text; it is a fine-tune of "
                                          "google/mobilenet_v2_1.0_224 on the Kaggle 'New Plant Diseases Dataset' "
                                          "(augmented PlantVillage). Check terms before any commercial use.") if lic == "other" else None,
        "num_labels": len(id2label), "id2label": id2label,
        "downloaded_at": datetime.now(timezone.utc).isoformat(), "files": files,
    }
    (out / "MODEL_INFO.json").write_text(json.dumps(info, indent=1, ensure_ascii=False), encoding="utf8")
    print(f"[disease] downloaded {DISEASE_ID} @ {mi.sha[:8]} ({len(id2label)} labels) -> {out}")
    return True


def download_crop_csv() -> bool:
    if CROP_CSV.exists():
        print(f"[crop] dataset already present: {CROP_CSV}")
        return True
    from huggingface_hub import hf_hub_download

    CROP_CSV.parent.mkdir(parents=True, exist_ok=True)
    p = hf_hub_download(CROP_CSV_MIRROR[0], CROP_CSV_MIRROR[1], repo_type="dataset")
    shutil.copy(p, CROP_CSV)
    print(f"[crop] downloaded {CROP_CSV_MIRROR[0]}/{CROP_CSV_MIRROR[1]} -> {CROP_CSV}")
    return True


def train_crop() -> bool:
    if (MODELS_DIR / "crop" / "crop_rf.joblib").exists() and (MODELS_DIR / "crop" / "crop_rf_meta.json").exists():
        print("[crop] trained model already present; skipping training")
        return True
    import train_crop_model

    if not download_crop_csv():
        return False
    train_crop_model.main(["--csv", str(CROP_CSV), "--out", str(MODELS_DIR / "crop")])
    return True


def verify() -> bool:
    os.environ["AGRONEX_MODELS_DIR"] = str(MODELS_DIR)
    from PIL import Image

    from app.services import model_registry

    model_registry.load_all(force=True)
    st = model_registry.status()
    print(json.dumps(st, indent=1))
    good = True
    d = model_registry.get_disease()
    labels, probs = d.predict_proba(Image.new("RGB", (224, 224), (60, 140, 60)), None, b"verify")
    print(f"[verify] disease smoke prediction ({'MOCK' if d.is_mock else 'real'}): "
          f"{labels[max(range(len(probs)), key=probs.__getitem__)]} p={max(probs):.3f}")
    good &= not d.is_mock
    c = model_registry.get_crop()
    ranked = c.rank({"N": 90, "P": 42, "K": 43, "temperature": 21, "humidity": 82, "ph": 6.5, "rainfall": 203}, 3)
    print(f"[verify] crop smoke prediction ({'MOCK' if c.is_mock else 'real'}): {ranked}")
    good &= not c.is_mock
    print("[verify] OK: both models are real" if good else "[verify] at least one model is a MOCK (see status above)")
    return good


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--disease", action="store_true")
    ap.add_argument("--crop", action="store_true")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--verify", action="store_true")
    a = ap.parse_args(argv)
    if not (a.disease or a.crop or a.all or a.verify):
        ap.print_help()
        return 2
    ok = True
    try:
        if a.disease or a.all:
            ok &= download_disease()
        if a.crop or a.all:
            ok &= train_crop()
        if a.verify:
            ok &= verify()
    except Exception as e:  # noqa: BLE001  (CLI: report and exit non-zero)
        print(f"ERROR: {type(e).__name__}: {e}")
        return 1
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
