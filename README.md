# AgroNex AI

**Intelligent Agriculture. Smarter Decisions.**

**Live demo:** <https://shubhamkulkarni.me/AgroNex-AI/> (demo mode, sample results) · **Slides:** [docs/presentation/AgroNex_AI_Presentation_v4.pptx](docs/presentation/AgroNex_AI_Presentation_v4.pptx)

A software-only, AI-assisted smart-agriculture and farmer decision-support platform (English / हिन्दी / मराठी). Built as a research project on top of the earlier [JalTantra](reference/JalTantra) prototype.

> **Prototype notice.** Results from the disease and crop models are decision-support estimates, not diagnoses or guarantees. Irrigation figures are *simulated estimates*, not measured water savings. While a model is not installed the app shows clearly labelled **sample** results.

---

## Two ways to run it

| Mode | How | What you get |
|---|---|---|
| **Demo mode** (no install) | Open `index.html` by double-click, or visit the GitHub Pages site | Full UI with sample data held in the browser (localStorage), live weather from Open-Meteo. Works offline, with fallback weather. |
| **Full mode** (with backend) | Run the FastAPI backend (below), then open the app | Real login, SQLite database, model inference, irrigation / decision engines on the server. |

The front end auto-detects the backend (`/api/health`). If it is unreachable it silently falls back to demo mode and shows an "Offline demo – sample results" badge in the top bar. No code change is needed to switch.

### Hosted on GitHub Pages (like JalTantra)

The site is plain static files (`index.html` at the repo root, relative paths, no build step), so it deploys directly:

1. Push this repo to GitHub.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. The workflow in [.github/workflows/pages.yml](.github/workflows/pages.yml) publishes the front end on every push to `main`. It leaves out `backend/`, `reference/` and `docs/`.

On Pages there is no backend, so it runs in demo mode. (A browser on the hosted https page *can* still talk to a backend you run on your own machine at `http://127.0.0.1:8000`; Chrome may ask permission.)

## Run the backend

**One command:** `python run.py` (any OS) opens the whole app - website and API - at <http://127.0.0.1:8000/>. Or double-click [run.bat](run.bat) (Windows) / run `./run.sh`. It creates a JWT secret on first run, starts the backend on <http://127.0.0.1:8000> and opens the app. Needs Python 3.10+ and `pip install -r backend/requirements.txt` once.

**Manually** (the server must be started from the `backend` folder, otherwise Python cannot find the `app` package):

```bash
cd backend
pip install -r requirements.txt
export AGRONEX_JWT_SECRET="change-me-to-a-long-random-string"   # PowerShell: $env:AGRONEX_JWT_SECRET="..."
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

From the repo root you can instead run `python -m uvicorn app.main:app --app-dir backend --port 8000`.

- API docs (Swagger): <http://127.0.0.1:8000/docs>
- Health check: <http://127.0.0.1:8000/api/health>
- On first start a SQLite database `backend/agronex.db` is created and two **demo accounts** are seeded (set `AGRONEX_SEED_DEMO=0` to disable):

| Role | Phone | Password |
|---|---|---|
| Farmer | `9999900001` | `demo123` |
| Admin | `9999900000` | `admin123` |

Change or remove these before any real deployment.

### Backend environment variables

| Variable | Default | Purpose |
|---|---|---|
| `AGRONEX_JWT_SECRET` | random per run (dev only) | Signs login tokens. **Set it** for stable sessions. |
| `AGRONEX_DATABASE_URL` | `sqlite:///backend/agronex.db` | SQLAlchemy URL (PostgreSQL/MySQL work too). |
| `AGRONEX_JWT_EXPIRE_MINUTES` | `720` | Token lifetime. |
| `AGRONEX_SEED_DEMO` | `1` | Seed demo accounts on an empty DB. |
| `AGRONEX_MODELS_DIR` | `backend/models` | Where downloaded ML models are loaded from. |

## What is in the project

```
index.html            App shell (single page, hash routes)
assets/ js/           Front end: core, i18n (en/hi/mr), data, engine, api, views
js/engine/            Irrigation (FAO-56), crop-recommendation scorer, calendar, decision engine
js/api/               Adapter: backend when reachable, in-browser mock otherwise
tests/                Browser test pages (engine tests, i18n audit)
backend/              FastAPI service: auth, farms/crops DB, model + engine endpoints
docs/PLAN.md         Architecture, API contract, engine design, task list
reference/JalTantra  Original prototype (read-only reference, not deployed)
```

### Modules

| # | Module | Level | Approach |
|---|---|---|---|
| 1 | Farmer dashboard, farms & crops | 1 | Local DB (demo) / SQLite (full) |
| 2 | Crop disease detection | 1 | MobileNetV2 transfer learning on PlantVillage (downloaded model); sample fallback |
| 3 | Smart irrigation | 1 | ETc = Kc·ETo and soil-water balance; compares fixed vs soil-moisture-threshold vs weather-aware in simulation |
| 4 | Weather intelligence | 1 | Open-Meteo (live) with offline fallback |
| 5 | Crop recommendation | 1 | Random Forest on the Kaggle crop-recommendation dataset; rule-based stand-in until trained |
| 6 | Crop calendar | 1 | Rule-based, per crop and sowing date |
| 7 | Integrated decision engine | 1 | Explainable rules + scoring; shows reasoning, evidence, missing inputs |
| 8 | Admin dashboard | 1 | Role-protected stats |
| 9 | Kisan Sahayak assistant, health history, notifications, knowledge | 2 | Previews / retrieval-based |
| – | Marketplace, schemes, expert role, IoT | 3 | Future work |

## Honesty rules built into the product

- AI results show uncertainty (top-3 classes, margin, confidence level) and never display more than 99%.
- Wording is "possible / likely / consider" – never "diagnosed" or "guaranteed".
- Recommendations list their reasoning and **what information was missing**.
- Mock or fallback data is always labelled; confidence is capped when inputs are samples.
- No claim of real water savings: irrigation comparisons are simulations.

## Digital mandi, farm report and offline use

- **Digital Mandi** shows market prices from data.gov.in, compares them with the minimum support price, works out what you take home after costs, sends price alerts and lets farmers list produce. No payments are handled. When the feed cannot be reached, saved prices are shown with their date.
- The public sample key allows only a few requests. For real use get a free key at data.gov.in and set `AGRONEX_DATAGOV_KEY` before starting the server. The demo site without a server always uses the sample key.
- MSP values are stored in `js/data/mandi.js` and need updating each season. After editing data files run `node backend/scripts/export_agronomy.js`.
- **Farm Report** is a printable page (or PDF through the browser's print dialog).
- **Offline:** on https or localhost the site can be opened without internet after one visit. Live weather, prices and server records need a connection.

## Project status

This is an active build. See [docs/PLAN.md](docs/PLAN.md) for the task list. Update this table as modules land.

| Area | Status |
|---|---|
| Backend: auth, farms, crops (SQLite) | Built, tested |
| Backend: weather, irrigation, crop rules, decision, assistant, notifications, admin | Built, 90 backend tests pass |
| Backend: disease CNN + crop Random Forest | Built; real models downloaded and evaluated (below) |
| Front end: shell, i18n (en/hi/mr), demo mode, all 17 pages | Built; live on GitHub Pages in demo mode, checked in the browser (screenshots in `assets/img/screens/`) |
| Marketplace, schemes, expert role, IoT | Future work |

### Measured model results

Reports and per-class numbers are in [docs/evaluation/](docs/evaluation/). These are measurements on benchmark data, **not field accuracy**.

| Model | Data | Result |
|---|---|---|
| Crop Random Forest (300 trees) | Kaggle Crop Recommendation, 2,200 rows, stratified 80/20, 440 held-out | accuracy 0.993, macro F1 0.993 (clean dataset; field accuracy will be lower) |
| Disease MobileNetV2 (downloaded checkpoint, 38 PlantVillage classes) | 988-image stratified sample of the PlantVillage test split | top-1 0.948, top-3 0.994. The checkpoint was trained on an augmented copy of the same images, so images are not guaranteed unseen; field photos will do worse. |
| Irrigation (simulation) | 20 scenarios, fixed vs threshold vs weather-aware | A simulation, not a field measurement; see the report for what it does and does not show. |

Download the models yourself: `python backend/scripts/download_models.py --all --verify` (needs `pip install -r backend/requirements-ml.txt`). The disease checkpoint's licence is "other"; check the terms before commercial use.

## Security notes

Passwords are hashed with bcrypt; sessions use signed JWTs; farm data is scoped per user (another user's farm returns 404); inputs are validated server-side; user text is HTML-escaped in the UI. The demo-mode login is localStorage-only and **not secure** – it exists so the hosted demo works without a server.

## Licence

MIT for original code. Datasets and pretrained models keep their own licences (PlantVillage, Kaggle Crop Recommendation, Open-Meteo terms). Check each before redistribution.
