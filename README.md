# Swiggy Piggyback — JIIT Noida Campus Prototype

> **Split the fee, not the food.**  
> Built for **Swiggy Food for Thought 2.0** — a campus-only shared ordering layer that turns solo orders into trusted, single-trip deliveries where every student gets their **own sealed bag** and their **own OTP**.

---

## Live Deployment

| Service | URL | Notes |
|---|---|---|
| **Web App (Vercel)** | https://swiggy-mauve-xi.vercel.app | React + Vite frontend (Student App, Delivery Partner, Impact Dashboard) |
| **Backend API (Render)** | https://swiggy-5jbv.onrender.com | FastAPI + SQLite (free tier may take ~50s to wake on cold start) |
| **API Docs (Swagger)** | https://swiggy-5jbv.onrender.com/docs | Interactive OpenAPI documentation |
| **Health Check** | https://swiggy-5jbv.onrender.com/health | Verifies API and SQLite database status |

---

## The Problem & Solution

College students face three connected ordering pain points:
1. **Affordability:** Delivery fees, platform fees, and minimum order values (MOV) discourage small solo orders.
2. **Gate Fulfilment:** Restricted campus entry causes long waits, cancellations, cold food, and wasted delivery-partner time.
3. **Unsafe Informal Splitting:** Coordinating group orders in chat groups is messy, and handing another student your food or money feels risky.

### Five Trust Promises
1. **Everyone consents:** Combined order placement is blocked server-side until every accepted member confirms their own share.
2. **Nobody pays for anyone else:** Transparent per-member fee split with live MOV and free-delivery progress bars.
3. **Your own bag, your own OTP:** One rider trip, separate sealed bags (`PB-XXXX-A/B`), and a private hashed 4-digit OTP per member. Wrong OTPs are rejected and logged.
4. **Hot food stays hot:** Outlets carry travel classes (`hot_and_fresh`, `holds_well`, `instamart`). Same-outlet hot food respects a 25-minute post-ready freshness budget.
5. **Rewards follow good behaviour:** Piggy Points (100 pts → free delivery share waiver), streaks, tiers, and Taste Passport stamps are credited only after OTP-verified collection.

---

## Architecture

```mermaid
flowchart LR
    U["Web App (Vercel)<br/>Student • Delivery Partner • Impact Dashboard"]
    A["FastAPI Backend (Render)<br/>REST API • Consent Gate • OTP & Split Services"]
    DB[("SQLite Database<br/>(Seeded JIIT Noida Demo)")]
    MCP["SwiggyMCPAdapter<br/>JSON-RPC 2.0 Client"]
    S["Swiggy Official MCP Servers<br/>/food • /im (Phase 2: /dineout, /scenes)"]
    M["Deterministic Mock Fallback<br/>(Public Demo Mode)"]

    U -- "HTTPS (CORS-restricted)" --> A
    A --> DB
    A --> MCP
    MCP -- "When OAuth token verified" --> S
    MCP -. "When unconfigured/unverified" .-> M
```

---

## 90-Second Judge Walkthrough

1. **Student App (Piggybacker — Diya):** Browse **Haldiram's** on **JIIT Noida Campus**, add an item, and tap **Piggyback on this Order** on the live group (`pb-seed-1`). *(Also check the **Cravings** tab for rule-based match explanations and craving-timing nudges.)*
2. **Switch to Host (Aarav)** using the dropdown in the top bar → open **Group** → **Accept** Diya's request → **Lock Group & Review Split**.
3. **Consent Gate:** Try tapping **Place Combined Order** before both confirm — the backend blocks it (`400 Consent gate blocked`).
4. **Points & Confirm:** Switch to **Diya** → **Apply 100 Piggy Points** (delivery share drops to `₹0`) → **Confirm My Share**. Switch back to **Aarav** → **Confirm My Share** → **Place Combined Order**.
5. **Delivery Partner Tab:** Note the empty state prior to dispatch. Now the dispatched trip appears with **separate sealed bags**. Enter the **wrong OTP** (e.g., Diya's OTP on Aarav's bag) → **blocked & logged**. Enter the **correct OTP** → verified & points credited.
6. **Impact Dashboard Tab:** View live updated session metrics (trips saved, fees saved, fill rate, wrong-OTP blocks, hostel leaderboard, and audit event log).

*(Tip: tap **Test 35-min Hot Check** inside the Group tab to preview the freshness split warning.)*

---

## Swiggy MCP & Prototype Disclosure

- **Isolated Adapter:** [piggyback/backend/adapters/swiggy_mcp.py](piggyback/backend/adapters/swiggy_mcp.py) is the only module that communicates with Swiggy's official Streamable HTTP MCP endpoints (`https://mcp.swiggy.com/food`, `/im`, plus Phase 2 `/dineout` and `/scenes`) via JSON-RPC 2.0 `tools/call`.
- **Safe Public Demo Mode (`mock_fallback`):** Swiggy MCP uses short-lived per-user OAuth 2.1 + PKCE tokens tied to a real Swiggy account. Because no `SWIGGY_MCP_TOKEN` is attached to the public deployment, it runs safely in deterministic **mock fallback** mode — **no real Swiggy orders or payment transactions occur.**
- **Simulated Prototype Flows:** College email SSO verification, individual payment confirmation, pickup OTP photo proof, and historical seeded dashboard events are prototype simulations clearly labeled in the UI.
- **Database Persistence:** The prototype uses SQLite. On Render without a persistent disk mounted at `PIGGYBACK_DB_PATH`, demo state resets on restarts/redeploys and automatically re-seeds.
- **AI / Matching Transparency:** Feed rankings and match explanations use deterministic rule-based scoring and template explanations (not an external LLM).

---

## Project Structure

```text
piggyback/
├── backend/
│   ├── main.py                  # FastAPI app, explicit CORS, /, /health
│   ├── routes/api.py            # REST endpoints & protected /api/demo/reset
│   ├── adapters/swiggy_mcp.py   # Swiggy MCP JSON-RPC 2.0 adapter + mock fallback
│   ├── db/
│   │   ├── database.py          # SQLite connection & health check
│   │   ├── schema.sql           # Relational schema
│   │   └── seed.py              # JIIT Noida demo seed (fictional @example.com users)
│   ├── services/
│   │   ├── piggyback.py         # Consent gate state machine & order lifecycle
│   │   ├── split.py             # Fee split calculator & cart optimizer
│   │   ├── freshness.py         # Hot Guarantee freshness estimator
│   │   ├── otp.py               # Sealed bag codes, SHA-256 OTP verify & no-show
│   │   ├── points.py            # Piggy Points ledger, streaks, tiers & anti-abuse
│   │   └── match.py             # Rule-based match feed & craving nudges
│   ├── tests/test_piggyback.py  # End-to-end API & safety test suite
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── api.js               # Configurable API client (VITE_API_BASE_URL)
    │   ├── App.jsx              # Multi-view shell, Promise.allSettled polling & retry
    │   ├── student/StudentApp.jsx
    │   ├── delivery-partner/DeliveryPartnerView.jsx
    │   ├── dashboard/ImpactDashboard.jsx
    │   └── components/Badges.jsx
    ├── vite.config.js           # Dev proxy (/api -> http://127.0.0.1:8000)
    ├── package.json
    └── .env.example
```

---

## Key API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/` & `/health` | Service info, MCP mode, DB health |
| `GET` | `/api/users` | Demo campus students & Piggy Points |
| `GET` | `/api/outlets` | Campus outlets & open Piggyback counts |
| `GET` | `/api/outlets/{outlet_id}/menu` | Menu via Swiggy MCP adapter (or mock fallback) |
| `GET` | `/api/outlets/{outlet_id}/piggybacks` | Live groups for an outlet (private OTP per viewer) |
| `POST` | `/api/piggybacks` | Open a new Piggyback group |
| `POST` | `/api/piggybacks/{id}/requests` | Request to join a group |
| `POST` | `/api/piggybacks/{id}/requests/{user_id}` | Host accept / reject join request |
| `POST` | `/api/piggybacks/{id}/lock` | Lock group for final share confirmation |
| `POST` | `/api/piggybacks/{id}/confirm` | Confirm member's own share |
| `POST` | `/api/piggybacks/{id}/place` | Place combined order (consent-gate enforced) |
| `POST` | `/api/points/redeem` | Apply Piggy Points for fee waiver |
| `GET` | `/api/freshness/preview` | Hot Guarantee ETA & split recommendation |
| `GET` / `POST` | `/api/cravings` | Save & list Piggyback-mode cravings |
| `GET` | `/api/feed?user_id=...` | Rule-based ranked matches & nudges |
| `GET` | `/api/partner/deliveries` | Dispatched trips & sealed bags |
| `POST` | `/api/partner/bags/{bag_code}/verify` | Verify individual 4-digit OTP (blocks mismatches) |
| `POST` | `/api/partner/bags/{bag_code}/no-show` | Mark uncollected bag without affecting others |
| `GET` | `/api/dashboard/impact` | Actual DB/event metrics + demo disclaimer |
| `GET` | `/api/mcp/status` | Honest MCP configuration & verification status |
| `GET` / `POST` | `/api/demo/status` & `/api/demo/reset` | Protected demo database reset (`X-Demo-Reset-Token` in prod) |

---

## Local Development

### 1. Backend
```bash
cd piggyback/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload --port 8000
```

Run backend tests:
```bash
pytest piggyback/backend/tests/test_piggyback.py -v
```

### 2. Frontend
```bash
cd piggyback/frontend
npm ci
npm run dev
```
By default in local development, leaving `VITE_API_BASE_URL` unset routes `/api` requests through Vite's proxy to `http://127.0.0.1:8000`.

Lint & build:
```bash
npm run lint
npm run build
```

---

## Deployment & Environment Variables

### Vercel (Frontend)
- **Root Directory:** `piggyback/frontend`
- **Framework:** `Vite` | **Install:** `npm ci` | **Build:** `npm run build` | **Output:** `dist`
- **Env var:** `VITE_API_BASE_URL=https://swiggy-5jbv.onrender.com` (app appends `/api` automatically; no trailing `/api` needed)

### Render (Backend)
- **Root Directory:** `piggyback/backend`
- **Build:** `pip install -r requirements.txt`
- **Start:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
- **Health Check:** `/health`
- **Env vars:**
  - `CORS_ALLOWED_ORIGINS=https://swiggy-mauve-xi.vercel.app,http://localhost:5173`
  - `ENVIRONMENT=production`
  - `DEMO_RESET_TOKEN=` *(optional; when omitted in production, `POST /api/demo/reset` returns `403`)*
  - `PIGGYBACK_DB_PATH=` *(optional persistent disk path for SQLite)*
  - `SWIGGY_MCP_TOKEN=` *(leave empty unless using an authorized OAuth bearer token)*
  - `SWIGGY_MCP_FOOD_URL`, `SWIGGY_MCP_IM_URL`, `SWIGGY_MCP_DINEOUT_URL`, `SWIGGY_MCP_SCENES_URL`, `SWIGGY_DEFAULT_ADDRESS_ID`
