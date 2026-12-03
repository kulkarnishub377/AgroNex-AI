# AgroNex AI – Architecture & Build Plan (front-end prototype; backend added later in /backend)

Reference prototype: `reference/JalTantra` (read-only; reuse look, en/hi/mr translations, weathercode map; do NOT copy the Gemini key code or the unescaped `innerHTML += txt` chat pattern).

## Rules
- Classic `<script>` tags only, attached to `window.AgroNex` (no ES modules, no fetch of local files) so it works by double-click on `file://`. Mock data is JS, not JSON.
- All user/data text rendered via `escapeHtml`. Events via delegated `data-action`.
- AI output is always labelled "sample result, not a real prediction" while mocked; confidence display capped at 99%; wording "possible/likely/consider"; never "diagnosed"/"guaranteed"; water figures are "simulated estimate, not measured savings".
- Theme: Tailwind CDN `darkMode:'class'`, dark default ("Midnight Emerald": bg #022c22/slate-950, primary #059669, secondary #047857, accent #F59E0B), light toggle. Fonts Inter, Outfit, Noto Sans Devanagari (also for lang=hi).
- Languages en/hi/mr. Reference translation bugs to fix when porting: Marathi `calc_results_title` has Arabic letters; Hindi `alt_mascot/alt_controller/alt_avatar` are Marathi; Hindi `sol_irrig_desc` odd.

## Folder structure
```
index.html                single shell, scripts in fixed order
assets/css/theme.css
assets/img/
js/core/    namespace.js config.js util.js store.js i18n.js router.js ui.js charts.js
js/i18n/    en.js hi.js mr.js          (AgroNex.i18n.register('xx', {flat.dotted.keys}))
js/data/    users.js farms.js crops-catalog.js soils.js diseases.js disease-history.js weather-fallback.js calendars.js notifications.js knowledge.js admin-stats.js chat-canned.js
js/api/     http.js api.js mock/{auth,farms,disease,crop,irrigation,weather,calendar,assistant,admin,misc}.js
js/engine/  irrigation.js croprec.js calendar.js decision.js
js/layout/  shell.js
js/views/   login register dashboard farms farm-detail disease croprec weather irrigation calendar advisor admin chat health notifications knowledge notfound
js/app.js
tests/engine-tests.html  tests/i18n-audit.html
backend/    (FastAPI, later)
```
Script order: CDN libs → namespace → config → util → store → i18n core → i18n/* → data/* → engine/* → api/http → api/mock/* → api/api → core/ui → core/charts → layout/shell → views/* → app.js.

## Shared approach
- **store**: `get/set/update/subscribe`, localStorage prefix `agronex_`; keys session, lang, theme, activeFarmId, db.users, db.farms, db.diseaseHistory, db.chat, cache.weather.<lat>,<lon>. `seedIfEmpty`, `resetDemo`. Disease image thumbs ≤160px JPEG q0.6.
- **i18n**: `t(key,params)` (current lang → en → key, warn once), `tName(obj)` for `{en,hi,mr}` records, `setLang`, `applyDom(root)` (`data-i18n`, `-placeholder`, `-alt`, `-title`), Intl locales en-IN/hi-IN/mr-IN.
- **router**: hash routes with `:param`, `register(path,{view,auth,roles,titleKey})`, guards (redirect `#/login?next=`), lifecycle: destroy previous → charts.destroyAll → clear → render → applyDom → focus h1. `reload()`.
- **view contract**: `AgroNex.views.x = { render(el, params, query), destroy?() }`.
- **ui helpers** (return HTML strings): card, statTile, badge, table, formField, loading, emptyState, errorBox, toast, modal, sampleBanner(meta), confidenceMeter(p,level), reasoningList, missingInfoList, assumptionsList, sourceTag.
- **shell**: sidebar/drawer; groups Farm (Dashboard, Farms), AI Tools (Disease, Crop Rec, Irrigation, Advisor), Planning (Weather, Calendar), More (Chat, Health, Notifications, Knowledge – "Preview" badge), Admin (role admin). Topbar: farm selector, EN/HI/MR, theme toggle, user menu. Footer: "Prototype – sample data – not for real agronomic decisions". Offline/demo-mode indicator.

## API adapter contract (`js/api/api.js`) – every fn returns Promise<Envelope>, never throws
```
Envelope = {ok:true,data,meta} | {ok:false,error:{code:'VALIDATION'|'AUTH'|'NOT_FOUND'|'NETWORK'|'SERVER',message,field?},meta}
Meta = {source:'mock'|'live'|'remote'|'fallback', isSample, generatedAt, latencyMs?}
```
Config: `API.baseUrl='http://localhost:8000'`; per-module mode `mock|remote|live|local`. **Auto mode**: at boot ping `/api/health`; if backend reachable use `remote`, else fall back to `mock` (localStorage seed data) and show "demo mode / backend offline" badge. Mocks sleep 150–400ms.

| fn | endpoint | req → data |
|---|---|---|
| auth.login/register/me/logout | /api/auth/* | {phone,password} / {name,phone,password,village,district,state,preferredLang} → {token,user} |
| farms.list/get/create/update/remove, addCrop/updateCrop/removeCrop | /api/farms[/id][/crops] | Farm / CropPlanting |
| disease.predict / history | POST /api/disease/predict (multipart) | {image,cropHint?,farmId?} → DiseasePrediction |
| crop.recommend | POST /api/crop/recommend | {N,P,K,ph,temperature,humidity,rainfall} → CropRecommendation |
| irrigation.recommend | POST /api/irrigation/recommend | IrrigationRequest → IrrigationResult |
| weather.get | GET /api/weather?lat&lon | Weather |
| calendar.get | GET /api/calendar | CropCalendar |
| assistant.chat | POST /api/assistant/chat | {messages,lang,farmId?} → {reply,suggestions,isStub} |
| decision.evaluate | POST /api/decision/evaluate | {farmId,cropPlantingId} → DecisionReport |
| admin.stats; notifications.list; knowledge.list; health.timeline | /api/admin/stats etc. | |

Shapes (camelCase):
```
User={id,name,phone,role:'farmer'|'admin',village,district,state,preferredLang,createdAt}
Farm={id,ownerId,name,village,district,lat,lon,areaAcres,soilType:'black|red|alluvial|sandy|loam|clay_loam',irrigationMethod:'drip|sprinkler|flood',waterSource,soilTest?:{N,P,K,ph,testedOn},crops:CropPlanting[]}
CropPlanting={id,farmId,cropKey,variety?,areaAcres,sowingDate,status:'growing|harvested|planned',lastIrrigationDate?,soilMoisturePct?}
DiseasePrediction={id,createdAt,cropHint,imageThumb,model:{name,version,isMock},topK:[{classLabel,cropKey,diseaseKey,isHealthy,probability}x3],uncertainty:{level,margin,note},explanation[],advice:{confirmSteps[],organic[],chemical[],prevention[]},disclaimer}
CropRecommendation={model:{name,version,isMock},ranked:[{cropKey,score,suitability:'good|fair|poor',reasons:[{feature,value,idealRange,fit}],warnings[]}x5],inputWarnings[],disclaimer}
IrrigationRequest={farmId?,cropPlantingId?,cropKey,sowingDate,soilType,areaAcres,method,lat,lon,soilMoisturePct?,lastIrrigationDate?,horizonDays=7,fixedIntervalDays=4,fixedDepthMm=40}
IrrigationResult={today:{date,stage,kc,etoMmDay,etcMmDay,depletionMm,tawMm,rawMm,decision:'irrigate|wait|delay_for_rain',depthMm,litres,nextCheckDate,reasons[]},strategies:[{id:'fixed|threshold|weather_aware',totalIrrigationMm,litres,events,stressDays,deepPercolationMm,series:[{date,depletionMm,irrigationMm,rainMm,etcMm}]}],comparison:{vsFixedMm,vsFixedPct,label:'simulated estimate, not measured savings'},assumptions[],missingInputs[],weatherSource}
Weather={location:{lat,lon,tz},current:{temp,humidity,windKmh,code,isDay},daily:[{date,tmax,tmin,rainMm,rainProbPct,et0Mm,windMaxKmh,code}],fetchedAt,source}
CropCalendar={cropKey,sowingDate,stages:[{key,start,end,kc}],tasks:[{id,date,type:'fertilizer|irrigation|scouting|spray|harvest',titleKey,notesKey,status:'due|upcoming|done|overdue'}]}
DecisionReport={generatedAt,overallConfidence,recommendations:Recommendation[],missingInfo:[{field,whyItMatters,howToProvide}],dataSources:[{name,source,fetchedAt}]}
Recommendation={id,ruleId,category,priority:'high|medium|low',score,confidence,titleKey,params,reasoning[],evidence:[{label,value,source}],actions[],alternativesConsidered[],caveats[]}
AdminStats={users,farms,predictionsByDay[],topDiseases[],cropsByArea[],languages{},sampleOnly}
```
Weather live: Open-Meteo `forecast?latitude&longitude&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,et0_fao_evapotranspiration,wind_speed_10m_max,weather_code&timezone=auto&forecast_days=7`; 60-min cache, 5s timeout, fallback to data/weather-fallback.js (meta.source='fallback').
Model keys: diseases keyed by PlantVillage class labels (`Tomato___Late_blight`, …`___healthy`); crops catalog uses the 22 Kaggle crop-recommendation labels + tomato, potato, wheat, sugarcane, soybean.
Mock behaviour: disease.predict deterministic from hash(file name+size+cropHint), top-1 0.45–0.80; crop.recommend uses engine/croprec.js; irrigation uses real engine arithmetic on sample assumptions; assistant = keyword canned replies + "Preview" note.

## Engines (pure functions)
**Irrigation (FAO-56 ETc=Kc·ETo, soil-water balance).** SOILS fc/wp: black .40/.22, clay_loam .32/.17, loam .27/.12, alluvial .30/.14, red .22/.10, sandy .10/.05. CROP: kcIni/kcMid/kcEnd, stageDays[ini,dev,mid,late], rootDepthM[min,max], p. TAW=1000(fc−wp)Zr; RAW=p·TAW; effectiveRain(P)=P<5?0:0.8P; initial depletion from soilMoisturePct else 0.5·RAW + missingInput. step: Dr'=Dr−effRain−irr+etc; deepPerc=max(0,−Dr'); clamp 0..TAW. Strategies over 7-day forecast: fixed (every N days, fixed depth); threshold (if Dr+etc ≥ RAW refill); weather_aware (as threshold but delay if expected rain over next 2 days (effRain·prob) covers need, else irrigate need−expRain). litres = mm·acres·4046.86. Report stressDays honestly; label comparison "simulated".
**Crop rec stand-in (RandomForest later).** Per crop idealRanges; fit=1 inside range else max(0,1−dist/(hi−lo)); weights rainfall .2, temp .2, humidity .15, ph .15, N/P/K .1 each; top-5; good ≥.75, fair ≥.5. Domain warnings: N 0–140, P 5–145, K 5–205, ph 3.5–9.9, temp 8–44, hum 14–100, rain 20–300.
**Decision engine.** Rules: R_IRRIGATE, R_DELAY_RAIN (conflicts R_IRRIGATE), R_HEAT_STRESS (tmax≥38 within 3d at flowering), R_DISEASE_CONF (top1≥.70 inspect/confirm; .40–.70 uncertain; <.40 inconclusive), R_FUNGAL_RISK, R_NO_SPRAY (rain≥2mm/24h or wind≥15km/h), R_FERT_TIMING (rain≥20mm → postpone), R_TASKS_DUE, R_SOIL_TEST (missing/>2y), R_NEXT_CROP. Each rule has requires/optional ctx paths; missing required → missingInfo & skip; absent optional → conf×0.85 + caveat; fallback weather → conf×0.6; sample model output → conf≤0.5. score=severity(3/2/1)·urgency(1.0/.7/.4)·conf; priority high ≥2, medium ≥1. Conflicts: keep higher score, loser into alternativesConsidered. overallConfidence=mean(top3 conf)·completeness. Every rec has plain-language reasoning[] + evidence[] with sources.

## Tasks (small, ordered)
1 Shell page+theme · 2 namespace/config/util · 3 store · 4 i18n core · 5 dictionaries en/hi/mr · 6 router · 7 ui helpers+charts · 8 layout shell+app boot · 9 seed data A (users, farms, crops-catalog, soils) · 10 seed data B (diseases ≥15 classes, history, weather fallback, calendars, notifications, knowledge, admin stats, chat canned) · 11 api facade+http+mock auth/farms · 12 login/register views · 13 farms+farm-detail views · 14 weather (live+fallback)+view · 15 irrigation engine+tests · 16 irrigation mock+view · 17 croprec engine+mock · 18 croprec view · 19 disease mock · 20 disease view · 21 calendar engine+mock+view · 22 decision engine+tests · 23 advisor view · 24 dashboard · 25 admin · 26 Level-2 stubs (chat, health, notifications, knowledge) · 27 i18n audit page · 28 README · 29 QA pass.
Demo accounts: farmer 9999900001/demo123, admin 9999900000/admin123.
