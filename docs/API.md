# AgroNex AI – API reference

Base URL (local): `http://127.0.0.1:8000`. Interactive docs: `/docs` (Swagger). JSON field names are camelCase.
Protected endpoints need `Authorization: Bearer <token>` from `/api/auth/login` or `/register`.

## Response envelope

```json
{ "ok": true,  "data": { }, "meta": { "source": "remote", "isSample": false, "generatedAt": "2026-12-03T10:00:00+00:00" } }
{ "ok": false, "error": { "code": "VALIDATION", "message": "…", "field": "areaAcres" }, "meta": { } }
```

`error.code`: `VALIDATION` (422/409) · `AUTH` (401/403) · `NOT_FOUND` (404) · `SERVER` (500) · `NETWORK` (client side only).
`meta.isSample` is `true` whenever the result came from a sample/mock model or sample data.

## Implemented and smoke-tested

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /api/health` | – | Service status |
| `POST /api/auth/register` | – | `{name, phone(10 digits), password(≥6), village?, district?, state?, preferredLang?}` → `{token, user}`. Always creates a farmer. |
| `POST /api/auth/login` | – | `{phone, password}` → `{token, user}` |
| `GET /api/auth/me` | ✔ | Current user |
| `POST /api/auth/logout` | ✔ | Stateless; the client discards the token |
| `GET /api/farms` | ✔ | The caller's farms (with crops) |
| `POST /api/farms` | ✔ | `{name, lat, lon, areaAcres, soilType?, irrigationMethod?, village?, district?, waterSource?, soilTest?}` |
| `GET/PATCH/DELETE /api/farms/{farmId}` | ✔ | Another user's farm returns 404 |
| `POST /api/farms/{farmId}/crops` | ✔ | `{cropKey, areaAcres, sowingDate(ISO), status?, variety?, lastIrrigationDate?, soilMoisturePct?}` |
| `PATCH/DELETE /api/farms/{farmId}/crops/{cropId}` | ✔ | |

Allowed values: `soilType` black · red · alluvial · sandy · loam · clay_loam; `irrigationMethod` drip · sprinkler · flood; crop `status` planned · growing · harvested.

## In progress (contract fixed in [PLAN.md](PLAN.md); status in the README)

| Method & path | Purpose |
|---|---|
| `GET /api/weather/forecast?lat&lon` | 7-day forecast incl. ET₀ (Open-Meteo, cached, offline fallback) |
| `POST /api/irrigation/recommend` | FAO-56 water balance; compares fixed vs soil-moisture-threshold vs weather-aware (simulation) |
| `POST /api/crop/recommend` | `{N,P,K,temperature,humidity,ph,rainfall}` → ranked crops with probabilities and warnings |
| `POST /api/disease/predict` | multipart `image` (+`cropHint`) → top-3 classes, uncertainty, advice |
| `GET /api/disease/history` | The caller's previous analyses |
| `POST /api/decision` | `{farmId, cropPlantingId}` → ranked, explained recommendations + missing information |
| `POST /api/assistant/chat` | Retrieval-based answers from the knowledge library (not a free-form LLM) |
| `GET/PATCH /api/notifications`, `GET /api/admin/stats`, `GET /api/admin/users` | Notifications and admin analytics (admin only) |

## Example

```bash
curl -s -X POST http://127.0.0.1:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"phone":"9999900001","password":"demo123"}'
```
