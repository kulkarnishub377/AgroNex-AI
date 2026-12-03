# Irrigation strategy comparison

> **Simulation, not field measurement.** Every number below comes from the FAO-56 style soil-water balance in `backend/app/services/irrigation.py` using typical (uncalibrated) crop and soil values and synthetic or sample weather. These are simulated estimates, not measured savings; real fields will differ.

Setup: 7-day horizon, 1 acre, starting depletion = 50% of readily available water (no moisture reading), crop in mid-season, fixed strategy = 40 mm every 4 days, reference date 2026-01-15. `stress` = days with end-of-day depletion above RAW; `deep perc` = simulated water lost below the root zone (mm).

| Soil | Crop | Weather scenario | Strategy | Irrigation (mm) | Events | Stress days | Deep perc (mm) |
|---|---|---|---|---:|---:|---:|---:|
| black | tomato | bundled sample forecast (fallback) | fixed | 80.0 | 2 | 0 | 34.8 |
| black | tomato | bundled sample forecast (fallback) | threshold | 0.0 | 0 | 0 | 0.0 |
| black | tomato | bundled sample forecast (fallback) | weather-aware | 0.0 | 0 | 0 | 0.0 |
| black | tomato | dry week (no rain, ET0 5.5) | fixed | 80.0 | 2 | 0 | 12.4 |
| black | tomato | dry week (no rain, ET0 5.5) | threshold | 67.6 | 1 | 0 | 0.0 |
| black | tomato | dry week (no rain, ET0 5.5) | weather-aware | 67.6 | 1 | 0 | 0.0 |
| black | tomato | early heavy rain (20 mm day 2, 90%) | fixed | 80.0 | 2 | 0 | 33.6 |
| black | tomato | early heavy rain (20 mm day 2, 90%) | threshold | 0.0 | 0 | 0 | 0.0 |
| black | tomato | early heavy rain (20 mm day 2, 90%) | weather-aware | 0.0 | 0 | 0 | 0.0 |
| black | tomato | scattered light rain (3-4 mm, below 5 mm threshold) | fixed | 80.0 | 2 | 0 | 17.8 |
| black | tomato | scattered light rain (3-4 mm, below 5 mm threshold) | threshold | 67.7 | 1 | 0 | 0.0 |
| black | tomato | scattered light rain (3-4 mm, below 5 mm threshold) | weather-aware | 67.7 | 1 | 0 | 0.0 |
| black | tomato | forecast rain days 2-3 (12 mm, 80% each) | fixed | 80.0 | 2 | 0 | 37.0 |
| black | tomato | forecast rain days 2-3 (12 mm, 80% each) | threshold | 0.0 | 0 | 0 | 0.0 |
| black | tomato | forecast rain days 2-3 (12 mm, 80% each) | weather-aware | 0.0 | 0 | 0 | 0.0 |
| loam | wheat | bundled sample forecast (fallback) | fixed | 80.0 | 2 | 0 | 21.3 |
| loam | wheat | bundled sample forecast (fallback) | threshold | 0.0 | 0 | 0 | 0.0 |
| loam | wheat | bundled sample forecast (fallback) | weather-aware | 0.0 | 0 | 0 | 0.0 |
| loam | wheat | dry week (no rain, ET0 5.5) | fixed | 80.0 | 2 | 0 | 0.0 |
| loam | wheat | dry week (no rain, ET0 5.5) | threshold | 0.0 | 0 | 0 | 0.0 |
| loam | wheat | dry week (no rain, ET0 5.5) | weather-aware | 0.0 | 0 | 0 | 0.0 |
| loam | wheat | early heavy rain (20 mm day 2, 90%) | fixed | 80.0 | 2 | 0 | 20.0 |
| loam | wheat | early heavy rain (20 mm day 2, 90%) | threshold | 0.0 | 0 | 0 | 0.0 |
| loam | wheat | early heavy rain (20 mm day 2, 90%) | weather-aware | 0.0 | 0 | 0 | 0.0 |
| loam | wheat | scattered light rain (3-4 mm, below 5 mm threshold) | fixed | 80.0 | 2 | 0 | 4.3 |
| loam | wheat | scattered light rain (3-4 mm, below 5 mm threshold) | threshold | 0.0 | 0 | 0 | 0.0 |
| loam | wheat | scattered light rain (3-4 mm, below 5 mm threshold) | weather-aware | 0.0 | 0 | 0 | 0.0 |
| loam | wheat | forecast rain days 2-3 (12 mm, 80% each) | fixed | 80.0 | 2 | 0 | 23.5 |
| loam | wheat | forecast rain days 2-3 (12 mm, 80% each) | threshold | 0.0 | 0 | 0 | 0.0 |
| loam | wheat | forecast rain days 2-3 (12 mm, 80% each) | weather-aware | 0.0 | 0 | 0 | 0.0 |
| sandy | maize | bundled sample forecast (fallback) | fixed | 80.0 | 2 | 0 | 56.0 |
| sandy | maize | bundled sample forecast (fallback) | threshold | 25.5 | 1 | 0 | 1.5 |
| sandy | maize | bundled sample forecast (fallback) | weather-aware | 14.9 | 1 | 0 | 0.0 |
| sandy | maize | dry week (no rain, ET0 5.5) | fixed | 80.0 | 2 | 0 | 33.3 |
| sandy | maize | dry week (no rain, ET0 5.5) | threshold | 53.4 | 2 | 0 | 0.0 |
| sandy | maize | dry week (no rain, ET0 5.5) | weather-aware | 53.4 | 2 | 0 | 0.0 |
| sandy | maize | early heavy rain (20 mm day 2, 90%) | fixed | 80.0 | 2 | 0 | 54.7 |
| sandy | maize | early heavy rain (20 mm day 2, 90%) | threshold | 25.4 | 1 | 0 | 0.0 |
| sandy | maize | early heavy rain (20 mm day 2, 90%) | weather-aware | 25.4 | 1 | 0 | 0.0 |
| sandy | maize | scattered light rain (3-4 mm, below 5 mm threshold) | fixed | 80.0 | 2 | 0 | 38.9 |
| sandy | maize | scattered light rain (3-4 mm, below 5 mm threshold) | threshold | 46.9 | 2 | 0 | 0.0 |
| sandy | maize | scattered light rain (3-4 mm, below 5 mm threshold) | weather-aware | 46.9 | 2 | 0 | 0.0 |
| sandy | maize | forecast rain days 2-3 (12 mm, 80% each) | fixed | 80.0 | 2 | 0 | 58.1 |
| sandy | maize | forecast rain days 2-3 (12 mm, 80% each) | threshold | 21.9 | 1 | 0 | 0.0 |
| sandy | maize | forecast rain days 2-3 (12 mm, 80% each) | weather-aware | 21.9 | 1 | 0 | 0.0 |
| red | soybean | bundled sample forecast (fallback) | fixed | 80.0 | 2 | 0 | 40.8 |
| red | soybean | bundled sample forecast (fallback) | threshold | 0.0 | 0 | 0 | 0.0 |
| red | soybean | bundled sample forecast (fallback) | weather-aware | 0.0 | 0 | 0 | 0.0 |
| red | soybean | dry week (no rain, ET0 5.5) | fixed | 80.0 | 2 | 0 | 18.4 |
| red | soybean | dry week (no rain, ET0 5.5) | threshold | 55.3 | 1 | 0 | 0.0 |
| red | soybean | dry week (no rain, ET0 5.5) | weather-aware | 55.3 | 1 | 0 | 0.0 |
| red | soybean | early heavy rain (20 mm day 2, 90%) | fixed | 80.0 | 2 | 0 | 39.6 |
| red | soybean | early heavy rain (20 mm day 2, 90%) | threshold | 0.0 | 0 | 0 | 0.0 |
| red | soybean | early heavy rain (20 mm day 2, 90%) | weather-aware | 0.0 | 0 | 0 | 0.0 |
| red | soybean | scattered light rain (3-4 mm, below 5 mm threshold) | fixed | 80.0 | 2 | 0 | 23.8 |
| red | soybean | scattered light rain (3-4 mm, below 5 mm threshold) | threshold | 56.2 | 1 | 0 | 0.0 |
| red | soybean | scattered light rain (3-4 mm, below 5 mm threshold) | weather-aware | 56.2 | 1 | 0 | 0.0 |
| red | soybean | forecast rain days 2-3 (12 mm, 80% each) | fixed | 80.0 | 2 | 0 | 43.0 |
| red | soybean | forecast rain days 2-3 (12 mm, 80% each) | threshold | 0.0 | 0 | 0 | 0.0 |
| red | soybean | forecast rain days 2-3 (12 mm, 80% each) | weather-aware | 0.0 | 0 | 0 | 0.0 |

## Totals over all scenarios

20 scenarios (4 soil/crop pairs x 5 weather scenarios).

| Strategy | Total irrigation (mm) | Total stress days | Total deep perc (mm) |
|---|---:|---:|---:|
| fixed | 1600.0 | 0 | 611.3 |
| threshold | 419.9 | 0 | 1.5 |
| weather-aware | 409.3 | 0 | 0.0 |

Weather-aware used 1190.7 mm less than fixed over these simulated scenarios (74.4%), with 0 vs 0 stress days (simulated estimate, not measured savings).

## Caveats

- The weather-aware strategy trusts the forecast; scenarios where forecast rain does not arrive are not simulated against a different 'actual' weather, so its stress risk in that case is not measured here.
- The large gap is mostly an artefact of the setup: a fixed 40 mm every 4 days over-applies relative to crop demand on a 7-day horizon (see the deep percolation column), and no scenario ends in crop stress for any strategy, so this comparison says nothing about yield or about stress risk. It should not be quoted as a general saving.
- Fixed strategy depth/interval are generic defaults, not tuned per crop; a tuned schedule would narrow the gap.
- Depths are net crop requirement; application efficiency is not applied. Values are not calibrated to any field.
