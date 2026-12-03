# Crop model evaluation

- Model: RandomForest (rf300-seed42), sklearn 1.7.2, 300 trees, random_state 42
- Dataset: Kaggle Crop Recommendation, 2200 rows, 22 crops (file `Crop_recommendation.csv`, sha256 `80747d594375...`)
- Split: stratified 80/20, random_state 42 -> 1760 train / 440 held-out test
- **Held-out accuracy: 0.9932** (437/440), macro F1 0.9932
- 5-fold CV (training split only): 0.9938 +/- 0.0055

> The dataset is clean and near-separable (each crop has its own tight parameter ranges). This accuracy says nothing about performance on real farms.

## Per-class precision / recall / F1 (held-out)

| crop | precision | recall | F1 | support |
|---|---|---|---|---|
| apple | 1.000 | 1.000 | 1.000 | 20 |
| banana | 1.000 | 1.000 | 1.000 | 20 |
| blackgram | 1.000 | 0.950 | 0.974 | 20 |
| chickpea | 1.000 | 1.000 | 1.000 | 20 |
| coconut | 1.000 | 1.000 | 1.000 | 20 |
| coffee | 1.000 | 1.000 | 1.000 | 20 |
| cotton | 1.000 | 1.000 | 1.000 | 20 |
| grapes | 1.000 | 1.000 | 1.000 | 20 |
| jute | 0.952 | 1.000 | 0.976 | 20 |
| kidneybeans | 1.000 | 1.000 | 1.000 | 20 |
| lentil | 1.000 | 0.950 | 0.974 | 20 |
| maize | 0.952 | 1.000 | 0.976 | 20 |
| mango | 1.000 | 1.000 | 1.000 | 20 |
| mothbeans | 0.952 | 1.000 | 0.976 | 20 |
| mungbean | 1.000 | 1.000 | 1.000 | 20 |
| muskmelon | 1.000 | 1.000 | 1.000 | 20 |
| orange | 1.000 | 1.000 | 1.000 | 20 |
| papaya | 1.000 | 1.000 | 1.000 | 20 |
| pigeonpeas | 1.000 | 1.000 | 1.000 | 20 |
| pomegranate | 1.000 | 1.000 | 1.000 | 20 |
| rice | 1.000 | 0.950 | 0.974 | 20 |
| watermelon | 1.000 | 1.000 | 1.000 | 20 |

## Confusion matrix

Full 22x22 matrix: `crop_eval.json` (`confusion_matrix`). Off-diagonal cells (true -> predicted: count):

- blackgram -> maize: 1
- lentil -> mothbeans: 1
- rice -> jute: 1

## Feature importances (impurity-based, from the fitted forest)

| feature | importance |
|---|---|
| rainfall | 0.222 |
| humidity | 0.212 |
| K | 0.179 |
| P | 0.154 |
| N | 0.104 |
| temperature | 0.076 |
| ph | 0.054 |
