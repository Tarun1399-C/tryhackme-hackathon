# BriefReady — Technical Architecture Document (Round 3)

**Team:** HACK-JACK | **Product:** BriefReady  
**Philosophy:** *"BriefReady doesn't just generate a project brief. It protects projects from misunderstandings before development even begins."*

---

## 1. System Architecture

BriefReady follows a decoupled client-server architecture designed for strict backend validation, clear separation of concerns, and zero client-side credential exposure.

```
┌────────────────────────────────────────────────────────────────────┐
│                   REACT + VITE FRONTEND (SPA)                      │
│  Dark Emerald Nav Shell (#004E40) + Light Content Workspace        │
│  Overview · Request/Readiness · Requirements · Firewall · Graph    │
│  Decision Priority · Editable Brief · History Drawer               │
└───────────────────────────────┬────────────────────────────────────┘
                                │ HTTP/JSON (Vite proxy /api -> :8000)
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│                    FASTAPI BACKEND (Python 3.14)                   │
│  Rate Limiter · Pydantic v2 Validation · SQLAlchemy Error Handler  │
├────────────────────────────────────────────────────────────────────┤
│  1. Preprocessor: SHA-256 Fingerprint & Statement Span Segmenter   │
│  2. Extractor: Live LLM (OpenAI/Gemini JSON) OR Deterministic NLP  │
│  3. Assumption Firewall: Independent 6-Rule Grounding Verifier     │
│  4. Dependency Engine: React Flow Node/Edge Impact Mapper          │
│  5. Decision Priority Engine: 4-Axis Impact Scorer (/40)           │
│  6. Readiness & Brief Generator + Emerald FPDF2 Table Exporter     │
└───────────────────────────────┬────────────────────────────────────┘
                                │ SQLAlchemy ORM
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│                 SQLITE DATABASE (briefready.db)                    │
│  projects (briefs, approvals, idempotency_key)                     │
│  project_revisions (request version history & readiness snapshots) │
└────────────────────────────────────────────────────────────────────┘
```

---

## 2. Frontend Architecture (`frontend/src/`)

- **Design System:** Official 5-color Dark Emerald shell (`#004E40`, `#00796B`, `#009688`, `#4DB6AC`, `#B2DFDB`) paired with Light Workspace surfaces (`#F7FAF9`, `#FFFFFF`, `#EEF4F1`, `#DCE7E1`, `#172923`, `#64756E`).
- **Responsive Shell ([Workspace.tsx](file:///c:/Users/user/OneDrive/Documents/hackathon_tryhackme/frontend/src/components/Workspace.tsx)):** Persistent sidebar on desktop/tablet (`md:w-56 lg:w-64`), collapsible navigation drawer on mobile (`< 768px`), and `sessionStorage` state persistence across browser reloads.
- **Closed-Loop State Updates:** Requirement reclassification, finding edits, and question updates invoke `POST /api/recalculate` so Firewall telemetry, Dependency Graph, Question Priorities, Readiness Score, and Brief stay synchronized.
- **Interactive Modules:** `LandingPage`, `SourceHighlighter`, `ReadinessOverview`, `RequirementsPanel`, `FirewallPanel`, `DependencyGraphPanel` (`@xyflow/react` with connected-node highlighting), `QuestionsPanel`, `BriefEditorPanel`, and `HistoryDrawer`.

---

## 3. Backend Architecture & API Endpoints (`backend/app/main.py`)

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Runtime capability check, AI key boolean status, setup instructions |
| `GET` | `/api/samples` | Returns 3 clearly labelled Demonstration Samples |
| `POST` | `/api/analyze` | Input validation, extraction, Assumption Firewall, graph, priority, readiness, brief |
| `POST` | `/api/recalculate` | Closed-loop recalculation after manual edits/reclassifications preserving original evidence & approval status |
| `POST` | `/api/firewall/verify` | Independent single-candidate verification probe against original request |
| `GET/POST` | `/api/projects` | List saved projects / create project with `idempotency_key` duplicate guard |
| `GET/PUT/DELETE` | `/api/projects/{id}` | Retrieve full project + revisions / update brief & revisions / delete |
| `POST` | `/api/projects/{id}/approve` | Record explicit human review status, reviewer name, timestamp, and notes |
| `POST` | `/api/export/txt` | Export complete 14-section brief as `.txt` |
| `POST` | `/api/export/pdf` | Export Emerald/Teal table-formatted `.pdf` via `fpdf2` |

---

## 4. Database Schema (`backend/app/models.py`)

- **`projects`**: `id` (UUID PK), `title`, `domain_type`, `original_request`, `updated_request`, `request_sha256`, `analysis_mode`, `analysis_json`, `brief_json`, `readiness_score`, `readiness_status`, `approval_status`, `approved_by`, `approved_at`, `approval_notes`, `idempotency_key` (indexed), `created_at`, `updated_at`.
- **`project_revisions`**: `id` (UUID PK), `project_id` (FK → `projects.id` ON DELETE CASCADE), `version_number`, `request_text`, `request_sha256`, `readiness_score`, `confirmed_count`, `unclear_count`, `missing_count`, `conflicts_count`, `created_at`.

---

## 5. AI Pipeline & Independent Evidence Validation (`analyzer.py`, `firewall.py`)

1. **Extraction:** Uses OpenAI-compatible or Google Gemini structured JSON endpoints when credentials exist (with retry + timeout); otherwise activates clearly disclosed **Deterministic Demo Mode** (`_heuristic_extract_candidates`). If `require_live_ai=True` and keys are absent, returns HTTP `503` with `.env` setup instructions.
2. **Untrusted Output Quarantine:** `run_assumption_firewall()` verifies every item independently via `find_evidence_span()`:
   - **Rule 1:** `confirmed` must match a verified span in `original_request` and not rely purely on subjective buzzwords.
   - **Rule 2:** `unclear` must reference a verified phrase in `original_request`.
   - **Rule 3:** `missing` must not fabricate supporting quotes.
   - **Rule 4:** `is_ai_suggestion` items are blocked from `confirmed` (`BLOCKED_AI_SUGGESTION`).
   - **Rule 5:** Confidence `< 0.70` or partial span alignment (`< 0.85`) flags `requires_human_review = True`.
   - **Rule 6:** `original_request` and `request_sha256` remain immutable.

---

## 6. Dependency Intelligence & Decision Priority Engine

- **Dependency Intelligence ([dependency_engine.py](file:///c:/Users/user/OneDrive/Documents/hackathon_tryhackme/backend/app/services/dependency_engine.py)):** Maps unresolved decisions (`missing`, `unclear`, `blocked_assumption`) and conflicts to potentially affected architectural components, linking related confirmed items via keyword overlap.
- **Decision Priority Engine ([priority_readiness.py](file:///c:/Users/user/OneDrive/Documents/hackathon_tryhackme/backend/app/services/priority_readiness.py)):** Computes `QuestionImpactScore` across Scope (`1–10`), Design (`1–10`), Development (`1–10`), and Delivery (`1–10`) (`total_score` `/40`): `CRITICAL` (`>= 28` or any axis `>= 9`), `IMPORTANT` (`>= 18`), `OPTIONAL` (`< 18`).

---

## 7. Security Implementation & Deployment

- **Input Bounds:** 15–25,000 char validation, whitespace/empty rejection, null-byte stripping, React auto-escaped text rendering (no `dangerouslySetInnerHTML`, no code execution of user strings).
- **Rate Limiting & CORS:** Sliding-window per-IP rate limiting on `/api/analyze`; explicit `CORS_ORIGINS` list.
- **Secrets Isolation:** `OPENAI_API_KEY` / `GEMINI_API_KEY` never leave the backend process.
- **Deployment Targets:** Render (`render.yaml`), Docker (`backend/Dockerfile`, `docker-compose.yml`), and Vercel (`frontend/vercel.json`).
