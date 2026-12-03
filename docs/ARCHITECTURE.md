# AgroNex AI – Architecture, Data Model and Data Flow

Diagrams are [Mermaid](https://mermaid.js.org/) and render directly on GitHub.

## 1. System architecture

```mermaid
flowchart TB
  subgraph Client["Presentation layer (static site – GitHub Pages or local)"]
    UI["Farmer app + Admin dashboard<br/>HTML · Tailwind · vanilla JS · Chart.js<br/>English / हिन्दी / मराठी"]
    ADP["API adapter (js/api/api.js)<br/>picks server mode or demo mode"]
    LOC["Demo mode: localStorage + sample data<br/>in-browser engines (irrigation, crop, calendar, decision)"]
    UI --> ADP
    ADP -. backend offline .-> LOC
  end

  subgraph Server["Application backend (FastAPI, Python)"]
    AUTH["Auth · JWT · bcrypt"]
    CRUD["Farms · Crops · Records"]
    ENG["Engines: irrigation (FAO-56) · crop rules · decision · calendar"]
    ML["ML services: disease CNN · crop Random Forest<br/>(real model or labelled mock)"]
    AST["Assistant: retrieval over knowledge library"]
  end

  subgraph Data["Data layer"]
    DB[("SQLite / PostgreSQL")]
    MOD[["Model files (downloaded)"]]
  end

  EXT["Open-Meteo weather API"]

  ADP -- "HTTPS / JSON envelope" --> Server
  AUTH --> DB
  CRUD --> DB
  ML --> MOD
  ENG --> EXT
  LOC -. "weather (live, with offline fallback)" .-> EXT
```

**Two run modes.** When `GET /api/health` answers, the app is in *server mode* (real accounts, database, models). Otherwise it is in *demo mode*, which behaves like the original JalTantra prototype with sample data stored in the browser. Data writes in server mode never silently fall back to local storage; compute-only calls (weather, recommendations, previews) may fall back and are labelled `local-fallback`.

## 2. Integrated decision engine (the research contribution)

```mermaid
flowchart LR
  P[Farm profile & location] --> D
  C[Crop type & growth stage] --> D
  S[Soil test / soil type] --> D
  W[Weather forecast] --> D
  I[Irrigation water balance] --> D
  X[Latest disease analysis] --> D
  K[Crop calendar] --> D
  D{{"Decision engine<br/>rules · scoring · conflict resolution"}} --> R["Ranked recommendations<br/>+ reasoning + evidence<br/>+ confidence + missing information"]
```

Each recommendation lists *why* it was produced, the evidence and its source, what was assumed, and which inputs were missing. Confidence is reduced when inputs are fallback or sample data and is never shown above 99 %.

## 3. Entity-relationship diagram (implemented tables)

```mermaid
erDiagram
  users ||--o{ farms : owns
  farms ||--o{ farm_crops : has
  users ||--o{ disease_records : creates
  users ||--o{ notifications : receives
  users ||--o{ audit_logs : "acts in"

  users {
    string id PK
    string name
    string phone UK
    string password_hash
    string role "farmer | admin"
    string preferred_lang "en | hi | mr"
    datetime created_at
  }
  farms {
    string id PK
    string owner_id FK
    string name
    float lat
    float lon
    float area_acres
    string soil_type
    string irrigation_method
    json soil_test "N P K pH (optional)"
  }
  farm_crops {
    string id PK
    string farm_id FK
    string crop_key
    string sowing_date
    string status "planned | growing | harvested"
    string last_irrigation_date
    float soil_moisture_pct
  }
  disease_records {
    string id PK
    string user_id FK
    string farm_id
    json payload "full prediction incl. uncertainty"
    datetime created_at
  }
  notifications {
    string id PK
    string user_id FK
    string title
    boolean read
  }
  audit_logs {
    int id PK
    string user_id
    string action
    datetime created_at
  }
```

Planned (not yet implemented): crop-recommendation and irrigation record tables, crop calendar tasks, assistant chat history, ML model versions, marketplace and feedback (Level 3). Every farm-related row is reached through its owner, and another user's farm returns *404*.

## 4. Data-flow diagram (level 1)

```mermaid
flowchart LR
  F([Farmer]) -- "register / login" --> P1((1 Auth))
  P1 <--> DS1[(Users)]
  F -- "farm, crop, soil test" --> P2((2 Farm management))
  P2 <--> DS2[(Farms & crops)]
  F -- "leaf image" --> P3((3 Disease analysis))
  P3 --> DS3[(Disease records)]
  F -- "N P K pH climate" --> P4((4 Crop recommendation))
  W([Open-Meteo]) -- forecast --> P5((5 Weather & irrigation))
  DS2 --> P5
  P5 --> P6((6 Decision engine))
  DS2 --> P6
  DS3 --> P6
  P4 --> P6
  P6 -- "explained recommendations" --> F
  A([Admin]) -- "monitor" --> P7((7 Admin analytics))
  DS1 --> P7
  DS3 --> P7
```

## 5. Farmer workflow

```mermaid
sequenceDiagram
  actor F as Farmer
  participant UI as Web app
  participant API as FastAPI
  participant WX as Open-Meteo
  F->>UI: register / login
  UI->>API: POST /api/auth/login
  API-->>UI: JWT + profile
  F->>UI: add farm and crop
  UI->>API: POST /api/farms, /api/farms/{id}/crops
  F->>UI: upload leaf photo
  UI->>API: POST /api/disease/predict
  API-->>UI: top-3 classes, uncertainty, advice (labelled real or sample)
  F->>UI: open Advisor
  UI->>API: POST /api/decision
  API->>WX: forecast
  API-->>UI: ranked recommendations, reasoning, missing information
```

## 6. Security and honesty by design

- bcrypt password hashing, signed JWTs, role checks, per-user data scoping, server-side validation, HTML-escaped output.
- AI results show uncertainty and a disclaimer, never claim a diagnosis or guaranteed accuracy, and are labelled when they come from a sample or mock model.
- Irrigation figures are *simulated estimates*; no real water savings are claimed without a field experiment.
