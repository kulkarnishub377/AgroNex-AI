"""Train the crop-recommendation RandomForest on the Kaggle 'Crop Recommendation' dataset.

  python scripts/train_crop_model.py --csv data/crop/Crop_recommendation.csv

Dataset (2200 rows, 22 crops x 100): columns N,P,K,temperature,humidity,ph,rainfall,label. Common mirrors name the
first three columns Nitrogen/phosphorus/potassium and may carry empty 'Unnamed' columns; these are normalised here.
Manual download: https://www.kaggle.com/datasets/atharvaingle/crop-recommendation-dataset  (or the mirror used by
scripts/download_models.py --crop), then pass the CSV with --csv.

Protocol: stratified 80/20 split (random_state=42); 5-fold stratified CV on the 80% training part only; the saved
model is fitted on the 80% part so the 20% hold-out stays unseen (see evaluate_crop_model.py).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split

BACKEND = Path(__file__).resolve().parents[1]
FEATURES = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
SEED = 42
TEST_SIZE = 0.2
ALIASES = {"nitrogen": "N", "n": "N", "phosphorus": "P", "phosphorous": "P", "p": "P", "potassium": "K", "k": "K",
           "temperature": "temperature", "temp": "temperature", "humidity": "humidity", "ph": "ph",
           "rainfall": "rainfall", "rain": "rainfall", "label": "label", "crop": "label"}
MODEL_NAME = "crop_rf.joblib"
META_NAME = "crop_rf_meta.json"


def load_dataset(csv: Path) -> pd.DataFrame:
    df = pd.read_csv(csv)
    df = df.loc[:, [c for c in df.columns if not str(c).startswith("Unnamed")]]
    df = df.rename(columns={c: ALIASES.get(str(c).strip().lower(), c) for c in df.columns})
    missing = [c for c in FEATURES + ["label"] if c not in df.columns]
    if missing:
        raise SystemExit(f"CSV is missing columns {missing}; found {list(df.columns)}")
    df = df[FEATURES + ["label"]].dropna()
    df["label"] = df["label"].astype(str).str.strip().str.lower()
    return df.reset_index(drop=True)


def split(df: pd.DataFrame):
    """Deterministic stratified split shared with evaluate_crop_model.py."""
    return train_test_split(df[FEATURES], df["label"], test_size=TEST_SIZE, stratify=df["label"], random_state=SEED)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--csv", type=Path, default=BACKEND / "data" / "crop" / "Crop_recommendation.csv")
    ap.add_argument("--out", type=Path, default=Path(os.getenv("AGRONEX_MODELS_DIR", str(BACKEND / "models"))) / "crop")
    ap.add_argument("--force", action="store_true", help="accept a dataset that is not 22 classes / ~2200 rows")
    a = ap.parse_args(argv)
    if not a.csv.exists():
        print(f"Dataset not found: {a.csv}\nDownload it manually (see this file's docstring) or run "
              f"`python scripts/download_models.py --crop`. No model was trained.", file=sys.stderr)
        return 2
    df = load_dataset(a.csv)
    n_classes = df["label"].nunique()
    if not a.force and (n_classes != 22 or not 2000 <= len(df) <= 2400):
        print(f"Unexpected dataset: {len(df)} rows, {n_classes} classes (expected ~2200 rows, 22 classes). "
              f"Use --force to train anyway.", file=sys.stderr)
        return 2
    X_tr, X_te, y_tr, y_te = split(df)
    rf = RandomForestClassifier(n_estimators=300, random_state=SEED, n_jobs=-1)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    cv_scores = cross_val_score(RandomForestClassifier(n_estimators=300, random_state=SEED, n_jobs=-1), X_tr, y_tr, cv=cv)
    rf.fit(X_tr, y_tr)
    test_acc = float(rf.score(X_te, y_te))
    a.out.mkdir(parents=True, exist_ok=True)
    joblib.dump(rf, a.out / MODEL_NAME)
    meta = {
        "name": "RandomForest", "version": "rf300-seed42", "features": FEATURES, "classes": [str(c) for c in rf.classes_],
        "sklearn_version": sklearn.__version__, "numpy_version": np.__version__,
        "n_estimators": 300, "random_state": SEED, "test_size": TEST_SIZE,
        "n_rows": int(len(df)), "n_train": int(len(X_tr)), "n_test": int(len(X_te)),
        "test_accuracy": round(test_acc, 6),
        "cv_folds": 5, "cv_scope": "5-fold stratified CV on the 80% training split only",
        "cv_mean": round(float(cv_scores.mean()), 6), "cv_std": round(float(cv_scores.std()), 6),
        "cv_scores": [round(float(s), 6) for s in cv_scores],
        "feature_min": {f: float(df[f].min()) for f in FEATURES}, "feature_max": {f: float(df[f].max()) for f in FEATURES},
        "feature_importances": {f: round(float(i), 6) for f, i in zip(FEATURES, rf.feature_importances_)},
        "dataset": {"file": a.csv.name, "sha256": hashlib.sha256(a.csv.read_bytes()).hexdigest()},
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "caveat": "Dataset is clean/synthetic-like (22 crops x 100 rows); hold-out accuracy is NOT field accuracy.",
    }
    (a.out / META_NAME).write_text(json.dumps(meta, indent=1), encoding="utf8")
    print(f"rows={len(df)} classes={n_classes} test_acc={test_acc:.4f} cv={cv_scores.mean():.4f}+/-{cv_scores.std():.4f}")
    print(f"saved {a.out / MODEL_NAME} and {a.out / META_NAME}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
