"""Evaluate the trained crop RandomForest on its held-out 20% split. Writes docs/evaluation/crop_eval.{md,json}.

  python scripts/evaluate_crop_model.py [--csv data/crop/Crop_recommendation.csv] [--model-dir models/crop]

Only measured numbers are written. If the model or dataset is missing a stub report ("not run") is written instead.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
EVAL_DIR = BACKEND.parent / "docs" / "evaluation"


def write_stub(reason: str) -> None:
    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    (EVAL_DIR / "crop_eval.json").write_text(json.dumps({"status": "not_run", "reason": reason,
                                                         "at": datetime.now(timezone.utc).isoformat()}, indent=1), encoding="utf8")
    (EVAL_DIR / "crop_eval.md").write_text(f"# Crop model evaluation\n\n**Not run.** {reason}\n\nNo numbers are reported because none were measured.\n",
                                           encoding="utf8")
    print("NOT RUN:", reason)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--csv", type=Path, default=BACKEND / "data" / "crop" / "Crop_recommendation.csv")
    ap.add_argument("--model-dir", type=Path, default=Path(os.getenv("AGRONEX_MODELS_DIR", str(BACKEND / "models"))) / "crop")
    a = ap.parse_args(argv)
    if not a.csv.exists():
        write_stub(f"Dataset not found at {a.csv}. See scripts/train_crop_model.py for download steps.")
        return 2
    if not (a.model_dir / "crop_rf.joblib").exists():
        write_stub(f"No trained model in {a.model_dir}. Run scripts/train_crop_model.py first.")
        return 2
    import joblib
    import numpy as np
    from sklearn.metrics import accuracy_score, classification_report, confusion_matrix

    import train_crop_model as t

    meta = json.loads((a.model_dir / "crop_rf_meta.json").read_text(encoding="utf8"))
    sha = hashlib.sha256(a.csv.read_bytes()).hexdigest()
    if meta.get("dataset", {}).get("sha256") != sha:
        write_stub("Dataset file differs from the one the model was trained on (sha256 mismatch); retrain before evaluating.")
        return 2
    df = t.load_dataset(a.csv)
    _, X_te, _, y_te = t.split(df)
    model = joblib.load(a.model_dir / "crop_rf.joblib")
    pred = model.predict(X_te)
    classes = list(model.classes_)
    acc = float(accuracy_score(y_te, pred))
    rep = classification_report(y_te, pred, labels=classes, output_dict=True, zero_division=0)
    cm = confusion_matrix(y_te, pred, labels=classes)
    wrong = [(classes[i], classes[j], int(cm[i, j])) for i in range(len(classes)) for j in range(len(classes)) if i != j and cm[i, j]]
    result = {
        "status": "ok", "at": datetime.now(timezone.utc).isoformat(), "model": meta["name"], "version": meta["version"],
        "dataset": meta["dataset"], "n_rows": meta["n_rows"], "n_train": meta["n_train"], "n_test": int(len(y_te)),
        "split": {"test_size": t.TEST_SIZE, "random_state": t.SEED, "stratified": True},
        "accuracy": round(acc, 6), "macro_f1": round(rep["macro avg"]["f1-score"], 6),
        "cv": {"scope": meta["cv_scope"], "folds": meta["cv_folds"], "mean": meta["cv_mean"], "std": meta["cv_std"]},
        "per_class": {c: {k: round(rep[c][k], 4) for k in ("precision", "recall", "f1-score")} | {"support": int(rep[c]["support"])}
                      for c in classes},
        "confusion_matrix": {"labels": classes, "matrix": cm.tolist()},
        "misclassifications": [{"true": x, "predicted": y, "count": n} for x, y, n in wrong],
        "feature_importances": meta["feature_importances"],
        "caveat": "Clean public dataset (22 crops x 100 rows); not field accuracy.",
    }
    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    (EVAL_DIR / "crop_eval.json").write_text(json.dumps(result, indent=1), encoding="utf8")
    lines = ["# Crop model evaluation", "",
             f"- Model: {meta['name']} ({meta['version']}), sklearn {meta['sklearn_version']}, 300 trees, random_state 42",
             f"- Dataset: Kaggle Crop Recommendation, {meta['n_rows']} rows, 22 crops (file `{meta['dataset']['file']}`, sha256 `{sha[:12]}...`)",
             f"- Split: stratified 80/20, random_state 42 -> {meta['n_train']} train / {len(y_te)} held-out test",
             f"- **Held-out accuracy: {acc:.4f}** ({int(round(acc * len(y_te)))}/{len(y_te)}), macro F1 {result['macro_f1']:.4f}",
             f"- 5-fold CV (training split only): {meta['cv_mean']:.4f} +/- {meta['cv_std']:.4f}",
             "", "> The dataset is clean and near-separable (each crop has its own tight parameter ranges). "
             "This accuracy says nothing about performance on real farms.", "",
             "## Per-class precision / recall / F1 (held-out)", "", "| crop | precision | recall | F1 | support |", "|---|---|---|---|---|"]
    for c in classes:
        r = result["per_class"][c]
        lines.append(f"| {c} | {r['precision']:.3f} | {r['recall']:.3f} | {r['f1-score']:.3f} | {r['support']} |")
    lines += ["", "## Confusion matrix", "",
              "Full 22x22 matrix: `crop_eval.json` (`confusion_matrix`). Off-diagonal cells (true -> predicted: count):", ""]
    lines += [f"- {x} -> {y}: {n}" for x, y, n in wrong] or ["- none (all held-out rows classified correctly)"]
    lines += ["", "## Feature importances (impurity-based, from the fitted forest)", "", "| feature | importance |", "|---|---|"]
    lines += [f"| {f} | {v:.3f} |" for f, v in sorted(meta["feature_importances"].items(), key=lambda kv: -kv[1])]
    (EVAL_DIR / "crop_eval.md").write_text("\n".join(lines) + "\n", encoding="utf8")
    print(f"accuracy={acc:.4f} n_test={len(y_te)} -> {EVAL_DIR / 'crop_eval.md'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
