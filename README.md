# BriefReady — Evidence-Backed Project Brief Intelligence

**Team HACK-JACK | TryHackMe Hackathon Round 3 Final**

> *"Don't build on what you assume. Build on what you can prove."*  
> *"BriefReady doesn't just generate a project brief. It protects projects from misunderstandings before development even begins."*

BriefReady converts unstructured client emails, messages, and informal notes into an **editable, evidence-backed project brief** protected by an **independent backend Assumption Firewall**, **Requirement Dependency Intelligence**, and a **Decision Priority Engine**.

---

## Core Problem Statement

Clients frequently omit payment gateways, authentication models, deadlines, and ownership details while using subjective terms like *"modern"*, *"fast"*, or *"simple"*. Standard AI tools guess the missing details and hide uncertainty inside polished prose—causing scope creep, rework, and disputes. BriefReady enforces a **No-Guess Protocol** across every extracted requirement.

---

## Key Features

1. **Assumption Firewall (Round 2 Commitment #1)**
   - Preserves the exact original client request with an immutable SHA-256 checksum and clickable character-span highlighting.
   - Independently validates every extracted requirement in Python (`firewall.py`) against 6 strict rules—never trusting LLM classification claims blindly.
   - Blocks ungrounded `confirmed` claims (`BLOCKED_NO_EVIDENCE`), downgrades subjective buzzwords to `unclear`, keeps `missing` gaps free of fabricated quotes, and quarantines AI suggestions (`BLOCKED_AI_SUGGESTION`).
   - Supports manual classification/finding edits while preserving original evidence and human approval status.

2. **Requirement Dependency Intelligence (Round 2 Commitment #2)**
   - Dynamically constructs an interactive `@xyflow/react` dependency graph from real analysis findings.
   - Distinguishes Confirmed Requirements from Missing Decisions, Contradictions, and Potentially Affected Components.
   - Highlights connected nodes and edges on selection and recalculates dependencies automatically when decisions change (`POST /api/recalculate`).

3. **Decision Priority Engine (Round 2 Commitment #3)**
   - Scores unanswered questions across four transparent dimensions (**Scope**, **Design**, **Development**, **Delivery**, 1–10 each, total `/40`) into `CRITICAL`, `IMPORTANT`, and `OPTIONAL`.
   - Supports filtering, sorting (by tier, impact score, or category), inline editing, custom questions, one-click copying, and automatic reassessment when requirements change.

4. **Editable Project Brief, SQLite Persistence & Exports**
   - Generates a complete editable brief covering Overview, Original Request, Objectives, Confirmed Requirements, Functional Requirements, Non-Functional Requirements, Deliverables Checklist, Constraints, Deadlines, Responsibilities, Unclear Requirements, Missing Decisions, Unresolved Contradictions, Prioritised Questions, and Pending Human Approvals.
   - Persists projects and request revisions in SQLite (`projects` and `project_revisions`), protects against duplicate saves via idempotency keys, and exports structured `.txt` and Emerald/Teal table-formatted `.pdf` documents.

5. **Official Round 3 Visual Identity**
   - Persistent **Dark Emerald Navigation Shell** (`#004E40`, `#00796B`, `#009688`, `#4DB6AC`, `#B2DFDB`) paired with a clean **Light Content Workspace** (`#F7FAF9`, `#FFFFFF`, `#EEF4F1`, `#DCE7E1`, `#172923`, `#64756E`), including collapsible mobile drawer navigation.

---

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS 3, `@xyflow/react`, Lucide Icons, Vitest + Testing Library
- **Backend:** Python 3.14, FastAPI, Pydantic v2, SQLAlchemy 2, `httpx`, `fpdf2`, `pytest`
- **Database:** SQLite (`backend/data/briefready.db`)
- **AI Integration:** OpenAI-compatible & Google Gemini structured JSON clients (optional; falls back to clearly labelled **Deterministic Demo Mode** when credentials are absent)

---

## Prerequisites

- **Python** 3.11+ (tested on Python 3.14.1)
- **Node.js** 20+ (tested on Node v24.22.1 / npm 11.19.1)

---

## Installation & Setup

### 1. Environment Variables
Copy the environment template to `.env` at the repository root:
```bash
cp .env.example .env
```

| Variable | Purpose | Default |
|---|---|---|
| `APP_ENV` | Runtime environment (`development` / `production` / `test`) | `development` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:5173,http://127.0.0.1:5173` |
| `DATABASE_URL` | SQLAlchemy database URL | `sqlite:///./data/briefready.db` |
| `LLM_PROVIDER` | `auto`, `openai`, or `gemini` | `auto` |
| `OPENAI_API_KEY` | Optional OpenAI-compatible API key (server-side only) | *(empty → Demo Mode)* |
| `GEMINI_API_KEY` | Optional Google Gemini API key (server-side only) | *(empty → Demo Mode)* |
| `MAX_REQUEST_CHARS` | Maximum client request character limit | `25000` |
| `RATE_LIMIT_REQUESTS_PER_MINUTE` | Per-IP sliding-window limit on `/api/analyze` | `30` |

### 2. Backend Setup (FastAPI + SQLite)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
SQLite tables are initialized automatically on startup via `init_db()` in `backend/app/database.py`.

### 3. Frontend Setup (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:5173` in your browser.

---

## Testing Instructions

### Backend Automated Tests (`pytest`)
```bash
cd backend
.\.venv\Scripts\python.exe -m pytest -v tests
```

### Frontend Automated Tests & Production Build (`vitest` + `vite`)
```bash
cd frontend
npm test
npm run build
```

---

## Deployment

- **Backend (Render / Docker):** Configured in [render.yaml](render.yaml) and [backend/Dockerfile](backend/Dockerfile).
- **Frontend (Vercel):** Configured in [frontend/vercel.json](frontend/vercel.json).
- **Full Stack Local Compose:** `docker-compose up --build` using [docker-compose.yml](docker-compose.yml).

---

## Troubleshooting

- **PowerShell `npm.ps1 cannot be loaded` on Windows:** Use `npm.cmd` (e.g., `npm.cmd run dev`, `npm.cmd test`, `npm.cmd run build`).
- **`Live AI Mode was requested, but no OPENAI_API_KEY or GEMINI_API_KEY is configured`:** Add a valid key to `.env` and restart the backend, or leave **"Require Live AI"** unchecked to run in Deterministic Demo Mode.
- **Port 8000 or 5173 already in use:** Stop existing background servers or pass `--port 8001` and update `VITE_API_BASE_URL`.
- **PDF export error:** Ensure the backend FastAPI server is running on port `8000` (Vite proxies `/api/*` to `http://127.0.0.1:8000`).

---

## Documentation & Deliverables

- [Round 3 Implementation & Traceability Report](docs/ROUND_3_IMPLEMENTATION_REPORT.md)
- [Technical Architecture Document](docs/TECHNICAL_ARCHITECTURE.md)
- [Final Product Report PDF](docs/BriefReady_Round3_Product_Report.pdf)
- [Round 2 Demonstration Guide](docs/ROUND_2_DEMO_GUIDE.md)
- [Round 3+ Future Roadmap](docs/ROUND_3_ROADMAP.md)
