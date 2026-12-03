# Disease model evaluation

- Model: `linkanjarad/mobilenet_v2_1.0_224-plant-disease-identification` @ `c1861579a670fb6232258805b801cd4137cb7176` (MobileNetV2, CPU)
- Data: `BrandonFors/Plant-Diseases-PlantVillage-Dataset` test split (pool 10849); **stratified sample of 988 images** (26 per class, seed 42)
- **Top-1 accuracy: 0.9484** (937/988); top-3 0.9939; macro F1 0.9484
- Mean top-1 confidence: correct 0.9617, wrong 0.7233
- Uncertainty levels on this sample: high 897, medium 75, inconclusive 16
- CPU speed: 0.035 s/image (batched, includes preprocessing)

> **Caveats.** The checkpoint was fine-tuned on the Kaggle 'New Plant Diseases Dataset', an augmented copy of PlantVillage, so these images are not guaranteed to be unseen; this is an optimistic in-distribution check. PlantVillage photos are lab-style single leaves on plain backgrounds: expect much lower accuracy on real field photos. Sample is small, so per-class figures rest on ~26 images each.

## Per-class precision / recall / F1

| class | precision | recall | F1 | support |
|---|---|---|---|---|
| Apple___Apple_scab | 1.000 | 0.808 | 0.894 | 26 |
| Apple___Black_rot | 0.957 | 0.846 | 0.898 | 26 |
| Apple___Cedar_apple_rust | 1.000 | 0.846 | 0.917 | 26 |
| Apple___healthy | 0.923 | 0.923 | 0.923 | 26 |
| Blueberry___healthy | 1.000 | 1.000 | 1.000 | 26 |
| Cherry_(including_sour)___Powdery_mildew | 0.929 | 1.000 | 0.963 | 26 |
| Cherry_(including_sour)___healthy | 1.000 | 1.000 | 1.000 | 26 |
| Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot | 0.952 | 0.769 | 0.851 | 26 |
| Corn_(maize)___Common_rust_ | 1.000 | 1.000 | 1.000 | 26 |
| Corn_(maize)___Northern_Leaf_Blight | 0.806 | 0.962 | 0.877 | 26 |
| Corn_(maize)___healthy | 1.000 | 1.000 | 1.000 | 26 |
| Grape___Black_rot | 1.000 | 1.000 | 1.000 | 26 |
| Grape___Esca_(Black_Measles) | 1.000 | 1.000 | 1.000 | 26 |
| Grape___Leaf_blight_(Isariopsis_Leaf_Spot) | 1.000 | 0.923 | 0.960 | 26 |
| Grape___healthy | 1.000 | 1.000 | 1.000 | 26 |
| Orange___Haunglongbing_(Citrus_greening) | 1.000 | 1.000 | 1.000 | 26 |
| Peach___Bacterial_spot | 0.929 | 1.000 | 0.963 | 26 |
| Peach___healthy | 0.929 | 1.000 | 0.963 | 26 |
| Pepper,_bell___Bacterial_spot | 0.722 | 1.000 | 0.839 | 26 |
| Pepper,_bell___healthy | 0.929 | 1.000 | 0.963 | 26 |
| Potato___Early_blight | 1.000 | 0.885 | 0.939 | 26 |
| Potato___Late_blight | 1.000 | 0.808 | 0.894 | 26 |
| Potato___healthy | 1.000 | 0.846 | 0.917 | 26 |
| Raspberry___healthy | 1.000 | 1.000 | 1.000 | 26 |
| Soybean___healthy | 0.867 | 1.000 | 0.929 | 26 |
| Squash___Powdery_mildew | 1.000 | 1.000 | 1.000 | 26 |
| Strawberry___Leaf_scorch | 0.962 | 0.962 | 0.962 | 26 |
| Strawberry___healthy | 1.000 | 0.962 | 0.980 | 26 |
| Tomato___Bacterial_spot | 0.897 | 1.000 | 0.946 | 26 |
| Tomato___Early_blight | 0.957 | 0.846 | 0.898 | 26 |
| Tomato___Late_blight | 0.867 | 1.000 | 0.929 | 26 |
| Tomato___Leaf_Mold | 1.000 | 0.962 | 0.980 | 26 |
| Tomato___Septoria_leaf_spot | 0.923 | 0.923 | 0.923 | 26 |
| Tomato___Spider_mites Two-spotted_spider_mite | 0.929 | 1.000 | 0.963 | 26 |
| Tomato___Target_Spot | 0.885 | 0.885 | 0.885 | 26 |
| Tomato___Tomato_Yellow_Leaf_Curl_Virus | 1.000 | 0.923 | 0.960 | 26 |
| Tomato___Tomato_mosaic_virus | 1.000 | 0.962 | 0.980 | 26 |
| Tomato___healthy | 0.897 | 1.000 | 0.946 | 26 |

## Confusion matrix

Full matrix in `disease_eval.json`. Misclassified pairs (true -> predicted: count):

- Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot -> Corn_(maize)___Northern_Leaf_Blight: 6
- Apple___Black_rot -> Pepper,_bell___Bacterial_spot: 4
- Potato___healthy -> Soybean___healthy: 4
- Potato___Early_blight -> Pepper,_bell___Bacterial_spot: 3
- Tomato___Target_Spot -> Tomato___healthy: 3
- Apple___Apple_scab -> Apple___healthy: 2
- Apple___Apple_scab -> Cherry_(including_sour)___Powdery_mildew: 2
- Apple___Cedar_apple_rust -> Peach___Bacterial_spot: 2
- Apple___healthy -> Peach___healthy: 2
- Potato___Late_blight -> Pepper,_bell___Bacterial_spot: 2
- Potato___Late_blight -> Tomato___Late_blight: 2
- Tomato___Early_blight -> Tomato___Late_blight: 2
- Apple___Apple_scab -> Pepper,_bell___Bacterial_spot: 1
- Apple___Cedar_apple_rust -> Apple___Black_rot: 1
- Apple___Cedar_apple_rust -> Tomato___Septoria_leaf_spot: 1
- Corn_(maize)___Northern_Leaf_Blight -> Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot: 1
- Grape___Leaf_blight_(Isariopsis_Leaf_Spot) -> Strawberry___Leaf_scorch: 1
- Grape___Leaf_blight_(Isariopsis_Leaf_Spot) -> Tomato___Septoria_leaf_spot: 1
- Potato___Late_blight -> Pepper,_bell___healthy: 1
- Strawberry___Leaf_scorch -> Tomato___Target_Spot: 1
- Strawberry___healthy -> Pepper,_bell___healthy: 1
- Tomato___Early_blight -> Tomato___Bacterial_spot: 1
- Tomato___Early_blight -> Tomato___Target_Spot: 1
- Tomato___Leaf_Mold -> Tomato___Bacterial_spot: 1
- Tomato___Septoria_leaf_spot -> Tomato___Early_blight: 1
- Tomato___Septoria_leaf_spot -> Tomato___Target_Spot: 1
- Tomato___Tomato_Yellow_Leaf_Curl_Virus -> Tomato___Bacterial_spot: 1
- Tomato___Tomato_Yellow_Leaf_Curl_Virus -> Tomato___Spider_mites Two-spotted_spider_mite: 1
- Tomato___Tomato_mosaic_virus -> Tomato___Spider_mites Two-spotted_spider_mite: 1
