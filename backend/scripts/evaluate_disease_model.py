"""Evaluate the downloaded disease checkpoint on a stratified sample of PlantVillage. Writes docs/evaluation/disease_eval.{md,json}.

  python scripts/evaluate_disease_model.py [--per-class 26] [--seed 42]

Data: Hub dataset BrandonFors/Plant-Diseases-PlantVillage-Dataset, `test` split (20% of PlantVillage colour images, CC0),
fetched to backend/data/eval/. LEAKAGE CAVEAT: the checkpoint was fine-tuned on the Kaggle "New Plant Diseases Dataset"
(an augmented copy of the same PlantVillage images), so these test images are NOT guaranteed unseen; the numbers are an
optimistic, in-distribution sanity check, not field accuracy. Only measured numbers are written; a stub is written
if the model or data is unavailable.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
EVAL_DIR = BACKEND.parent / "docs" / "evaluation"
DATASET = "BrandonFors/Plant-Diseases-PlantVillage-Dataset"
PARQUET = "data/test-00000-of-00001.parquet"
LOCAL = BACKEND / "data" / "eval" / "plantvillage"


def write_stub(reason: str) -> None:
    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    (EVAL_DIR / "disease_eval.json").write_text(json.dumps({"status": "not_run", "reason": reason,
                                                            "at": datetime.now(timezone.utc).isoformat()}, indent=1), encoding="utf8")
    (EVAL_DIR / "disease_eval.md").write_text(f"# Disease model evaluation\n\n**Not run.** {reason}\n\nNo numbers are reported because none were measured.\n",
                                              encoding="utf8")
    print("NOT RUN:", reason)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--per-class", type=int, default=26)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--batch", type=int, default=32)
    a = ap.parse_args(argv)

    from app.config import MODELS_DIR
    from app.services import disease_model, label_map, uncertainty

    try:
        model = disease_model.load_real(MODELS_DIR)
    except disease_model.DiseaseModelUnavailable as e:
        write_stub(f"Real disease model unavailable ({e.reason}: {e.detail}). Run scripts/download_models.py --disease.")
        return 2
    path = LOCAL / PARQUET
    if not path.exists():
        try:
            from huggingface_hub import hf_hub_download

            path = Path(hf_hub_download(DATASET, PARQUET, repo_type="dataset", local_dir=str(LOCAL)))
        except Exception as e:  # noqa: BLE001
            write_stub(f"Could not obtain the evaluation dataset {DATASET}: {type(e).__name__}: {e}")
            return 2
    import numpy as np
    import pandas as pd
    from PIL import Image
    from sklearn.metrics import accuracy_score, classification_report, confusion_matrix

    df = pd.read_parquet(path)
    names = list(label_map.PLANTVILLAGE_38)  # the dataset's class order (verified against its README)
    df["cls"] = df["label"].map(lambda i: names[int(i)])
    total_pool = len(df)
    sample = pd.concat([g.sample(min(len(g), a.per_class), random_state=a.seed)
                        for _, g in df.groupby("cls")]).reset_index(drop=True)
    classes = sorted(set(model.labels) | set(sample["cls"]))
    y_true, y_pred, top3_hits, conf, levels = [], [], 0, [], []
    t0 = time.time()
    for s in range(0, len(sample), a.batch):
        chunk = sample.iloc[s:s + a.batch]
        imgs = [Image.open(io.BytesIO(r["bytes"])).convert("RGB") for r in chunk["image"]]
        for truth, probs in zip(chunk["cls"], model.predict_proba_batch(imgs)):
            order = uncertainty.top_k(probs, 3)
            pred = model.labels[order[0][0]]
            y_true.append(truth)
            y_pred.append(pred)
            top3_hits += truth in [model.labels[i] for i, _ in order]
            conf.append(order[0][1])
            levels.append(uncertainty.assess(probs)["level"])
    elapsed = time.time() - t0
    n = len(y_true)
    acc = float(accuracy_score(y_true, y_pred))
    rep = classification_report(y_true, y_pred, labels=classes, output_dict=True, zero_division=0)
    cm = confusion_matrix(y_true, y_pred, labels=classes)
    correct = np.array([t == p for t, p in zip(y_true, y_pred)])
    conf = np.array(conf)
    lv = {k: levels.count(k) for k in ("high", "medium", "inconclusive")}
    wrong = sorted(((classes[i], classes[j], int(cm[i, j])) for i in range(len(classes)) for j in range(len(classes))
                    if i != j and cm[i, j]), key=lambda x: -x[2])
    result = {
        "status": "ok", "at": datetime.now(timezone.utc).isoformat(), "model": model.name, "commit": model.info.get("commit_sha"),
        "dataset": {"repo": DATASET, "split": "test", "pool_size": total_pool, "sample_size": n, "per_class": a.per_class,
                    "seed": a.seed, "sampling": "stratified, equal per class where available"},
        "leakage_caveat": "Checkpoint was trained on the Kaggle augmented PlantVillage; these images may overlap its training data.",
        "accuracy": round(acc, 6), "top3_accuracy": round(top3_hits / n, 6), "macro_f1": round(rep["macro avg"]["f1-score"], 6),
        "mean_confidence_correct": round(float(conf[correct].mean()), 4) if correct.any() else None,
        "mean_confidence_wrong": round(float(conf[~correct].mean()), 4) if (~correct).any() else None,
        "uncertainty_levels": lv, "seconds_per_image_cpu": round(elapsed / n, 4),
        "unmapped_checkpoint_labels": model.unmapped,
        "per_class": {c: {k: round(rep[c][k], 4) for k in ("precision", "recall", "f1-score")} | {"support": int(rep[c]["support"])}
                      for c in classes if c in rep and rep[c]["support"] > 0},
        "confusion_matrix": {"labels": classes, "matrix": cm.tolist()},
        "misclassifications": [{"true": x, "predicted": y, "count": k} for x, y, k in wrong],
    }
    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    (EVAL_DIR / "disease_eval.json").write_text(json.dumps(result, indent=1), encoding="utf8")
    L = ["# Disease model evaluation", "",
         f"- Model: `{model.name}` @ `{result['commit']}` (MobileNetV2, CPU)",
         f"- Data: `{DATASET}` test split (pool {total_pool}); **stratified sample of {n} images** ({a.per_class} per class, seed {a.seed})",
         f"- **Top-1 accuracy: {acc:.4f}** ({int(correct.sum())}/{n}); top-3 {result['top3_accuracy']:.4f}; macro F1 {result['macro_f1']:.4f}",
         f"- Mean top-1 confidence: correct {result['mean_confidence_correct']}, wrong {result['mean_confidence_wrong']}",
         f"- Uncertainty levels on this sample: high {lv['high']}, medium {lv['medium']}, inconclusive {lv['inconclusive']}",
         f"- CPU speed: {result['seconds_per_image_cpu']:.3f} s/image (batched, includes preprocessing)", "",
         "> **Caveats.** The checkpoint was fine-tuned on the Kaggle 'New Plant Diseases Dataset', an augmented copy of PlantVillage, "
         "so these images are not guaranteed to be unseen; this is an optimistic in-distribution check. PlantVillage photos are "
         "lab-style single leaves on plain backgrounds: expect much lower accuracy on real field photos. Sample is small, so "
         "per-class figures rest on ~26 images each.", "",
         "## Per-class precision / recall / F1", "", "| class | precision | recall | F1 | support |", "|---|---|---|---|---|"]
    for c, r in result["per_class"].items():
        L.append(f"| {c} | {r['precision']:.3f} | {r['recall']:.3f} | {r['f1-score']:.3f} | {r['support']} |")
    L += ["", "## Confusion matrix", "", "Full matrix in `disease_eval.json`. Misclassified pairs (true -> predicted: count):", ""]
    L += [f"- {x} -> {y}: {k}" for x, y, k in wrong] or ["- none"]
    (EVAL_DIR / "disease_eval.md").write_text("\n".join(L) + "\n", encoding="utf8")
    print(f"accuracy={acc:.4f} top3={top3_hits / n:.4f} n={n} s/img={elapsed / n:.3f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
