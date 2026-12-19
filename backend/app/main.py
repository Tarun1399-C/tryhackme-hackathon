"""FastAPI application entry point for BriefReady."""

import json
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Deque, Dict, List

from fastapi import Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db, init_db
from app.models import Project, ProjectRevision
from app.schemas import (
    AnalysisResponse,
    AnalyzeRequest,
    FirewallProbeRequest,
    FirewallProbeResponse,
    ProjectApprovalRequest,
    ProjectBriefDocument,
    ProjectCreate,
    ProjectDetail,
    ProjectRevisionSummary,
    ProjectSummary,
    ProjectUpdate,
    RecalculateRequest,
)
from app.services.analyzer import extract_intelligence
from app.services.dependency_engine import build_dependency_graph
from app.services.exporter import render_brief_pdf, render_brief_txt
from app.services.firewall import run_assumption_firewall, validate_single_candidate
from app.services.preprocessor import compute_sha256, segment_statements
from app.services.priority_readiness import (
    build_prioritised_questions,
    calculate_readiness,
    generate_project_brief,
    reassess_questions_on_change,
)
from app.services.samples import DEMO_SAMPLES


# Simple in-memory sliding-window rate limiter per client IP
_RATE_BUCKETS: Dict[str, Deque[float]] = defaultdict(deque)


def _check_rate_limit(request: Request) -> None:
    if settings.APP_ENV == "test":
        return
    client_ip = request.client.host if request.client else "unknown"
    now = time.time()
    window = 60.0
    bucket = _RATE_BUCKETS[client_ip]
    while bucket and (now - bucket[0]) > window:
        bucket.popleft()
    if len(bucket) >= settings.RATE_LIMIT_REQUESTS_PER_MINUTE:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded. Please wait a moment before sending another analysis request.",
        )
    bucket.append(now)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="BriefReady — Evidence-backed project brief intelligence with independent Assumption Firewall.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_exception_handler(request: Request, exc: SQLAlchemyError):
    return JSONResponse(
        status_code=503,
        content={
            "detail": "Database operation failed. Please verify SQLite storage permissions and retry.",
            "error_type": type(exc).__name__,
        },
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={
            "detail": "An unexpected internal error occurred while processing the request.",
            "error_type": type(exc).__name__,
        },
    )


@app.get("/api/health")
def health_check():
    """Health & AI runtime capability check (never leaks API key values)."""
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "live_ai_configured": settings.has_live_ai_key,
        "default_mode": "ai_live" if settings.has_live_ai_key else "deterministic_demo",
        "max_request_chars": settings.MAX_REQUEST_CHARS,
        "setup_instructions": (
            None
            if settings.has_live_ai_key
            else "Set OPENAI_API_KEY or GEMINI_API_KEY in .env to enable Live AI Mode. Without credentials, BriefReady uses Deterministic Demo Mode."
        ),
    }


@app.get("/api/samples")
def list_demo_samples():
    """Return clearly labelled demonstration project requests."""
    return {"samples": DEMO_SAMPLES}


@app.post("/api/analyze", response_model=AnalysisResponse)
async def analyze_request(payload: AnalyzeRequest, request: Request):
    """Run full extraction, independent Assumption Firewall validation, dependency mapping, and brief generation."""
    _check_rate_limit(request)

    if payload.require_live_ai and not settings.has_live_ai_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Live AI Mode was requested, but no OPENAI_API_KEY or GEMINI_API_KEY is configured on the backend. "
                "Add a valid key to .env and restart the server, or disable 'Require Live AI' to use Deterministic Demo Mode."
            ),
        )

    original_request = payload.request_text
    request_sha256 = compute_sha256(original_request)

    extracted, analysis_mode, mode_notice = await extract_intelligence(
        original_request=original_request,
        prefer_ai=payload.prefer_ai,
    )

    # Independent Assumption Firewall runs on ALL candidates regardless of AI or demo mode
    validated_requirements, firewall_report = run_assumption_firewall(
        original_request=original_request,
        raw_candidates=extracted["raw_candidates"],
    )

    questions = build_prioritised_questions(
        requirements=validated_requirements,
        ambiguities=extracted["ambiguities"],
        conflicts=extracted["conflicts"],
        missing_decisions_meta=extracted.get("missing_decisions_meta", []),
    )

    dependency_graph = build_dependency_graph(
        requirements=validated_requirements,
        conflicts=extracted["conflicts"],
        questions=questions,
    )

    readiness = calculate_readiness(
        requirements=validated_requirements,
        conflicts=extracted["conflicts"],
        questions=questions,
        firewall=firewall_report,
    )

    project_title = (payload.project_title or "").strip()
    if not project_title:
        first_line = original_request.strip().splitlines()[0][:55].strip()
        project_title = f"{extracted['domain_label'].split('&')[0].strip()} — {first_line}" if first_line else extracted["domain_label"]
        if len(project_title) > 80:
            project_title = project_title[:77].rstrip() + "..."

    brief = generate_project_brief(
        project_title=project_title,
        domain_label=extracted["domain_label"],
        original_request=original_request,
        requirements=validated_requirements,
        conflicts=extracted["conflicts"],
        questions=questions,
        readiness=readiness,
    )

    return AnalysisResponse(
        project_title=project_title,
        domain_type=extracted["domain_type"],
        domain_label=extracted["domain_label"],
        analysis_mode=analysis_mode,  # type: ignore[arg-type]
        analysis_mode_notice=mode_notice,
        original_request=original_request,
        request_sha256=request_sha256,
        analyzed_at=datetime.now(timezone.utc).isoformat(),
        statements=extracted["statements"],
        requirements=validated_requirements,
        ambiguities=extracted["ambiguities"],
        conflicts=extracted["conflicts"],
        dependency_graph=dependency_graph,
        questions=questions,
        firewall=firewall_report,
        readiness=readiness,
        brief=brief,
    )


@app.post("/api/recalculate", response_model=AnalysisResponse)
def recalculate_analysis(payload: RecalculateRequest):
    """
    Integrated closed-loop recalculation when requirements, classifications, or answers change.
    Preserves original evidence, re-runs Assumption Firewall, updates Dependency Graph,
    reassesses Question Priorities, recalculates Readiness, and updates the Project Brief
    while maintaining human approval status.
    """
    original_request = payload.original_request
    request_sha256 = compute_sha256(original_request)
    statements = payload.statements or segment_statements(original_request)

    raw_candidates = [
        {
            "id": r.id,
            "category": r.category,
            "title": r.title,
            "description": r.description,
            "source_phrase": r.source_phrase,
            "classification": r.classification,
            "explanation": r.explanation,
            "confidence": r.confidence,
            "is_ai_suggestion": r.is_ai_suggestion,
            "impact_areas": r.impact_areas,
        }
        for r in payload.requirements
    ]

    validated_requirements, firewall_report = run_assumption_firewall(
        original_request=original_request,
        raw_candidates=raw_candidates,
    )
    override_notes = {r.id: r.human_override_note for r in payload.requirements if r.human_override_note}
    for req in validated_requirements:
        if req.id in override_notes:
            req.human_override_note = override_notes[req.id]
            req.requires_human_review = False

    reassessed_questions = reassess_questions_on_change(
        requirements=validated_requirements,
        ambiguities=payload.ambiguities,
        conflicts=payload.conflicts,
        existing_questions=payload.questions,
    )

    dependency_graph = build_dependency_graph(
        requirements=validated_requirements,
        conflicts=payload.conflicts,
        questions=reassessed_questions,
    )

    readiness = calculate_readiness(
        requirements=validated_requirements,
        conflicts=payload.conflicts,
        questions=reassessed_questions,
        firewall=firewall_report,
    )

    brief = generate_project_brief(
        project_title=payload.project_title,
        domain_label=payload.domain_label,
        original_request=original_request,
        requirements=validated_requirements,
        conflicts=payload.conflicts,
        questions=reassessed_questions,
        readiness=readiness,
        approval_status=payload.approval_status,
        existing_deliverables=payload.existing_deliverables,
    )

    return AnalysisResponse(
        project_title=payload.project_title,
        domain_type=payload.domain_type,
        domain_label=payload.domain_label,
        analysis_mode=payload.analysis_mode,
        analysis_mode_notice=payload.analysis_mode_notice
        or "Recalculated via Integrated Assumption Firewall, Dependency Intelligence & Decision Priority Engine",
        original_request=original_request,
        request_sha256=request_sha256,
        analyzed_at=datetime.now(timezone.utc).isoformat(),
        statements=statements,
        requirements=validated_requirements,
        ambiguities=payload.ambiguities,
        conflicts=payload.conflicts,
        dependency_graph=dependency_graph,
        questions=reassessed_questions,
        firewall=firewall_report,
        readiness=readiness,
        brief=brief,
    )


@app.post("/api/firewall/verify", response_model=FirewallProbeResponse)
def verify_candidate_with_firewall(payload: FirewallProbeRequest):
    """
    Independently verify any candidate requirement claim against the original request.
    Used for live Assumption Firewall probes and human verification checks.
    """
    req, audit = validate_single_candidate(
        original_request=payload.original_request,
        item_id="PROBE-01",
        category="functional",
        title=payload.candidate_title,
        description=payload.candidate_description,
        claimed_classification=payload.claimed_classification,
        claimed_source_phrase=payload.claimed_source_phrase,
        explanation="Evaluated via Assumption Firewall verification endpoint.",
        confidence=payload.claimed_confidence,
        is_ai_suggestion=payload.is_ai_suggestion,
    )
    firewall_blocked = req.classification in ("blocked_assumption", "ai_suggestion") or (
        payload.claimed_classification == "confirmed" and req.classification != "confirmed"
    )
    return FirewallProbeResponse(
        requirement=req,
        audit=audit,
        firewall_blocked=firewall_blocked,
    )


def _to_project_summary(project: Project) -> ProjectSummary:
    analysis_data = json.loads(project.analysis_json)
    readiness = analysis_data.get("readiness", {})
    return ProjectSummary(
        id=project.id,
        title=project.title,
        domain_type=project.domain_type,
        analysis_mode=project.analysis_mode,
        readiness_score=project.readiness_score,
        readiness_status=project.readiness_status,
        approval_status=project.approval_status,
        approved_by=project.approved_by,
        confirmed_count=readiness.get("confirmed_count", 0),
        unclear_count=readiness.get("unclear_count", 0),
        missing_count=readiness.get("missing_count", 0),
        conflicts_count=readiness.get("conflicts_count", 0),
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


def _to_project_detail(project: Project) -> ProjectDetail:
    analysis_obj = AnalysisResponse.model_validate(json.loads(project.analysis_json))
    brief_obj = ProjectBriefDocument.model_validate(json.loads(project.brief_json))
    revisions = [
        ProjectRevisionSummary(
            id=rev.id,
            version_number=rev.version_number,
            request_text=rev.request_text,
            request_sha256=rev.request_sha256,
            readiness_score=rev.readiness_score,
            confirmed_count=rev.confirmed_count,
            unclear_count=rev.unclear_count,
            missing_count=rev.missing_count,
            conflicts_count=rev.conflicts_count,
            created_at=rev.created_at,
        )
        for rev in project.revisions
    ]
    return ProjectDetail(
        id=project.id,
        title=project.title,
        domain_type=project.domain_type,
        original_request=project.original_request,
        updated_request=project.updated_request,
        request_sha256=project.request_sha256,
        analysis_mode=project.analysis_mode,
        readiness_score=project.readiness_score,
        readiness_status=project.readiness_status,
        approval_status=project.approval_status,
        approved_by=project.approved_by,
        approved_at=project.approved_at,
        approval_notes=project.approval_notes,
        analysis=analysis_obj,
        brief=brief_obj,
        revisions=revisions,
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


@app.get("/api/projects", response_model=List[ProjectSummary])
def list_projects(db: Session = Depends(get_db)):
    """List saved user projects ordered by most recently updated. Never returns fake records."""
    projects = db.query(Project).order_by(Project.updated_at.desc()).all()
    return [_to_project_summary(p) for p in projects]


@app.post("/api/projects", response_model=ProjectDetail, status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)):
    """Persist an analyzed project, editable brief, and initial revision snapshot in SQLite."""
    if payload.idempotency_key:
        existing = (
            db.query(Project)
            .filter(Project.idempotency_key == payload.idempotency_key)
            .first()
        )
        if existing:
            return _to_project_detail(existing)

    sha = compute_sha256(payload.original_request)
    project = Project(
        title=payload.title.strip(),
        domain_type=payload.domain_type,
        original_request=payload.original_request,
        updated_request=payload.original_request,
        request_sha256=sha,
        analysis_mode=payload.analysis.analysis_mode,
        analysis_json=payload.analysis.model_dump_json(),
        brief_json=payload.brief.model_dump_json(),
        readiness_score=payload.analysis.readiness.score,
        readiness_status=payload.analysis.readiness.status,
        approval_status=payload.brief.approval_status,
        idempotency_key=payload.idempotency_key,
    )
    db.add(project)
    db.flush()

    rev = ProjectRevision(
        project_id=project.id,
        version_number=1,
        request_text=payload.original_request,
        request_sha256=sha,
        readiness_score=payload.analysis.readiness.score,
        confirmed_count=payload.analysis.readiness.confirmed_count,
        unclear_count=payload.analysis.readiness.unclear_count,
        missing_count=payload.analysis.readiness.missing_count,
        conflicts_count=payload.analysis.readiness.conflicts_count,
    )
    db.add(rev)
    db.commit()
    db.refresh(project)
    return _to_project_detail(project)


@app.get("/api/projects/{project_id}", response_model=ProjectDetail)
def get_project(project_id: str, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")
    return _to_project_detail(project)


@app.put("/api/projects/{project_id}", response_model=ProjectDetail)
def update_project(project_id: str, payload: ProjectUpdate, db: Session = Depends(get_db)):
    """Update a saved project's brief, analysis overrides, or add a new request revision."""
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    if payload.title:
        project.title = payload.title.strip()
    if payload.brief:
        project.brief_json = payload.brief.model_dump_json()
        project.approval_status = payload.brief.approval_status
    if payload.analysis:
        project.analysis_json = payload.analysis.model_dump_json()
        project.analysis_mode = payload.analysis.analysis_mode
        project.readiness_score = payload.analysis.readiness.score
        project.readiness_status = payload.analysis.readiness.status

    if payload.updated_request and payload.updated_request != project.updated_request:
        project.updated_request = payload.updated_request
        next_ver = (max((r.version_number for r in project.revisions), default=1)) + 1
        r_data = payload.analysis.readiness if payload.analysis else AnalysisResponse.model_validate(json.loads(project.analysis_json)).readiness
        rev = ProjectRevision(
            project_id=project.id,
            version_number=next_ver,
            request_text=payload.updated_request,
            request_sha256=compute_sha256(payload.updated_request),
            readiness_score=r_data.score,
            confirmed_count=r_data.confirmed_count,
            unclear_count=r_data.unclear_count,
            missing_count=r_data.missing_count,
            conflicts_count=r_data.conflicts_count,
        )
        db.add(rev)

    db.commit()
    db.refresh(project)
    return _to_project_detail(project)


@app.post("/api/projects/{project_id}/approve", response_model=ProjectDetail)
def approve_project(project_id: str, payload: ProjectApprovalRequest, db: Session = Depends(get_db)):
    """Record explicit human review and approval status on a saved brief."""
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    brief_obj = ProjectBriefDocument.model_validate(json.loads(project.brief_json))
    brief_obj.approval_status = payload.approval_status

    approved_stamp = datetime.now(timezone.utc).isoformat()
    brief_obj.pending_approvals = [
        p for p in brief_obj.pending_approvals if "Pending Reviewer Approval" not in p
    ]
    brief_obj.pending_approvals.append(
        f"Human Review Status: {payload.approval_status} by {payload.reviewer_name} ({approved_stamp})"
    )

    project.approval_status = payload.approval_status
    project.approved_by = payload.reviewer_name.strip()
    project.approved_at = datetime.now(timezone.utc)
    project.approval_notes = payload.notes
    project.brief_json = brief_obj.model_dump_json()

    db.commit()
    db.refresh(project)
    return _to_project_detail(project)


@app.delete("/api/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: str, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")
    db.delete(project)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.post("/api/export/txt")
def export_brief_txt_direct(brief: ProjectBriefDocument):
    """Export any current (saved or guest) edited brief directly as .txt."""
    txt_content = render_brief_txt(brief)
    safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in brief.project_title)[:50] or "briefready_brief"
    return Response(
        content=txt_content,
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.txt"'},
    )


@app.post("/api/export/pdf")
def export_brief_pdf_direct(brief: ProjectBriefDocument):
    """Export any current (saved or guest) edited brief directly as .pdf."""
    pdf_bytes = render_brief_pdf(brief)
    safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in brief.project_title)[:50] or "briefready_brief"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.pdf"'},
    )
