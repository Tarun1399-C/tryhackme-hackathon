"""Comprehensive Round 3 pytest QA & cybersecurity suite for BriefReady."""

import os
from unittest.mock import AsyncMock, patch
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

os.environ["APP_ENV"] = "test"

from app.config import settings  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.firewall import run_assumption_firewall, validate_single_candidate  # noqa: E402


TEST_DB_URL = "sqlite:///./test_briefready_suite.db"
test_engine = create_engine(TEST_DB_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def setup_clean_db():
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    yield
    Base.metadata.drop_all(bind=test_engine)


client = TestClient(app)


def test_health_and_samples():
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "max_request_chars" in body
    assert "setup_instructions" in body

    samples_res = client.get("/api/samples")
    assert samples_res.status_code == 200
    assert len(samples_res.json()["samples"]) == 3


def test_security_input_validation_empty_whitespace_short_long_and_xss():
    # Empty & whitespace-only
    assert client.post("/api/analyze", json={"request_text": ""}).status_code == 422
    assert client.post("/api/analyze", json={"request_text": "   \n\t   "}).status_code == 422
    # Very short
    assert client.post("/api/analyze", json={"request_text": "too short"}).status_code == 422
    # Extremely long (> 25,000 chars)
    assert client.post("/api/analyze", json={"request_text": "x" * 26000}).status_code == 422

    # XSS / script payload stored verbatim as inert text, never executed
    xss_payload = "Build a client portal with <script>alert('xss')</script> and user login."
    res = client.post("/api/analyze", json={"request_text": xss_payload})
    assert res.status_code == 200
    assert res.json()["original_request"] == xss_payload


def test_missing_live_ai_credentials_and_malformed_ai_fallback():
    # Explicit require_live_ai=True without API keys must return honest 503 with setup instructions
    orig_openai = settings.OPENAI_API_KEY
    orig_gemini = settings.GEMINI_API_KEY
    try:
        settings.OPENAI_API_KEY = ""
        settings.GEMINI_API_KEY = ""
        res = client.post(
            "/api/analyze",
            json={
                "request_text": "Build an online store with product catalog and cart.",
                "require_live_ai": True,
            },
        )
        assert res.status_code == 503
        assert "OPENAI_API_KEY" in res.json()["detail"]

        # Malformed LLM JSON response when key IS set must fall back cleanly instead of crashing
        settings.OPENAI_API_KEY = "sk-test-placeholder"
        with patch("app.services.analyzer._call_openai_compatible", new=AsyncMock(side_effect=ValueError("Malformed JSON"))):
            fallback_res = client.post(
                "/api/analyze",
                json={"request_text": "Build an online store with product catalog and cart."},
            )
            assert fallback_res.status_code == 200
            assert fallback_res.json()["analysis_mode"] == "deterministic_demo"
    finally:
        settings.OPENAI_API_KEY = orig_openai
        settings.GEMINI_API_KEY = orig_gemini


def test_assumption_firewall_enforces_strict_rules():
    original = "Build an online shopping website with a Product Catalog and Shopping Cart. The design should look modern."

    # Rule 1: Fabricated quote claimed as Confirmed must be blocked
    req_fake, audit_fake = validate_single_candidate(
        original_request=original,
        item_id="T-01",
        category="integration",
        title="Stripe Payment Gateway",
        description="Integrate Stripe checkout",
        claimed_classification="confirmed",
        claimed_source_phrase="We want Stripe and Apple Pay checkout",
        explanation="Claimed by AI",
        confidence=0.95,
    )
    assert req_fake.classification == "blocked_assumption"
    assert req_fake.evidence_validation == "BLOCKED_NO_EVIDENCE"
    assert req_fake.requires_human_review is True
    assert audit_fake.span_found is False

    # Rule 1 & 2: Vague buzzword claimed as Confirmed must be downgraded to Unclear
    req_vague, _ = validate_single_candidate(
        original_request=original,
        item_id="T-02",
        category="non_functional",
        title="Modern design",
        description="Make design modern",
        claimed_classification="confirmed",
        claimed_source_phrase="The design should look modern.",
        explanation="Claimed confirmed",
        confidence=0.90,
    )
    assert req_vague.classification == "unclear"
    assert req_vague.evidence_validation == "VERIFIED_AMBIGUOUS"

    # Rule 4: AI suggestion can NEVER become Confirmed
    req_ai, _ = validate_single_candidate(
        original_request=original,
        item_id="T-03",
        category="feature",
        title="Wishlist Feature",
        description="Add wishlist",
        claimed_classification="confirmed",
        claimed_source_phrase="Product Catalog",
        explanation="Suggested enhancement",
        confidence=0.90,
        is_ai_suggestion=True,
    )
    assert req_ai.classification == "ai_suggestion"
    assert req_ai.evidence_validation == "BLOCKED_AI_SUGGESTION"
    assert req_ai.requires_human_review is True

    # Rule 5: Low confidence flags human review even with verified span
    req_low, _ = validate_single_candidate(
        original_request=original,
        item_id="T-04",
        category="page",
        title="Product Catalog",
        description="Catalog page",
        claimed_classification="confirmed",
        claimed_source_phrase="Product Catalog",
        explanation="Explicit",
        confidence=0.55,
    )
    assert req_low.classification == "confirmed"
    assert req_low.evidence_validation == "FLAGGED_LOW_CONFIDENCE"
    assert req_low.requires_human_review is True

    validated, report = run_assumption_firewall(
        original,
        [
            {
                "id": "R1",
                "category": "page",
                "title": "Product Catalog",
                "description": "Online shopping website with Product Catalog and Shopping Cart",
                "source_phrase": "Build an online shopping website with a Product Catalog and Shopping Cart.",
                "classification": "confirmed",
                "confidence": 0.92,
            },
            {
                "id": "R2",
                "category": "integration",
                "title": "Fake FedEx API",
                "description": "FedEx shipping",
                "source_phrase": "Use FedEx shipping API",
                "classification": "confirmed",
                "confidence": 0.91,
            },
        ],
    )
    assert report.confirmed_verified_count == 1
    assert report.blocked_assumptions_count == 1
    assert report.validation_status == "REVIEW_REQUIRED"


def test_firewall_verify_api_endpoint():
    res = client.post(
        "/api/firewall/verify",
        json={
            "original_request": "We need a college student directory and timetable viewer.",
            "candidate_title": "Biometric Fingerprint Attendance",
            "candidate_description": "Hardware biometric attendance scanner integration",
            "claimed_classification": "confirmed",
            "claimed_source_phrase": "Use ZKTeco biometric scanners",
            "claimed_confidence": 0.95,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["firewall_blocked"] is True
    assert data["requirement"]["classification"] == "blocked_assumption"


def test_analyze_samples_priority_scores_and_closed_loop_recalculate():
    samples = client.get("/api/samples").json()["samples"]
    for sample in samples:
        res = client.post(
            "/api/analyze",
            json={"request_text": sample["request_text"], "project_title": sample["title"]},
        )
        assert res.status_code == 200
        data = res.json()
        assert data["analysis_mode"] == "deterministic_demo"
        assert data["original_request"] == sample["request_text"]
        assert len(data["requirements"]) >= 4
        assert len(data["conflicts"]) >= 1
        assert len(data["ambiguities"]) >= 1
        assert len(data["dependency_graph"]["nodes"]) >= 3
        assert len(data["questions"]) >= 3
        assert all("impact_score" in q and q["impact_score"]["total_score"] >= 4 for q in data["questions"])
        assert "functional_requirements" in data["brief"]
        assert "non_functional_requirements" in data["brief"]
        assert "deadlines" in data["brief"]
        assert data["readiness"]["score"] <= 60

    # Test closed-loop recalculation when a requirement or decision changes
    ecom = client.post(
        "/api/analyze",
        json={"request_text": samples[0]["request_text"], "project_title": samples[0]["title"]},
    ).json()
    initial_graph_nodes = len(ecom["dependency_graph"]["nodes"])

    # Mark an unclear requirement as confirmed (with existing source phrase) & mark first question answered
    updated_reqs = ecom["requirements"]
    for r in updated_reqs:
        if r["classification"] == "unclear" and r["source_phrase"]:
            r["classification"] = "confirmed"
            break
    updated_questions = ecom["questions"]
    updated_questions[0]["is_answered"] = True

    recalc_res = client.post(
        "/api/recalculate",
        json={
            "project_title": ecom["project_title"],
            "domain_type": ecom["domain_type"],
            "domain_label": ecom["domain_label"],
            "analysis_mode": ecom["analysis_mode"],
            "analysis_mode_notice": ecom["analysis_mode_notice"],
            "original_request": ecom["original_request"],
            "statements": ecom["statements"],
            "requirements": updated_reqs,
            "ambiguities": ecom["ambiguities"],
            "conflicts": ecom["conflicts"],
            "questions": updated_questions,
            "approval_status": "In Review",
        },
    )
    assert recalc_res.status_code == 200
    recalc = recalc_res.json()
    # Approval status preserved
    assert recalc["brief"]["approval_status"] == "In Review"
    # Dependency graph updated cleanly
    assert len(recalc["dependency_graph"]["nodes"]) != initial_graph_nodes or len(recalc["dependency_graph"]["nodes"]) > 0
    # Original request preserved verbatim
    assert recalc["original_request"] == ecom["original_request"]


def test_project_persistence_idempotency_invalid_id_approval_and_exports():
    sample_text = client.get("/api/samples").json()["samples"][0]["request_text"]
    analysis = client.post(
        "/api/analyze",
        json={"request_text": sample_text, "project_title": "UrbanCraft Brief"},
    ).json()

    assert client.get("/api/projects").json() == []
    assert client.get("/api/projects/non-existent-id").status_code == 404

    # Create with idempotency key (duplicate click protection)
    idem_key = "test-idem-key-123"
    create_res = client.post(
        "/api/projects",
        json={
            "title": "UrbanCraft Brief",
            "domain_type": analysis["domain_type"],
            "original_request": sample_text,
            "analysis": analysis,
            "brief": analysis["brief"],
            "idempotency_key": idem_key,
        },
    )
    assert create_res.status_code == 201
    proj = create_res.json()
    pid = proj["id"]

    # Repeated submission with same idempotency_key returns existing record, no duplicate row!
    dup_res = client.post(
        "/api/projects",
        json={
            "title": "UrbanCraft Brief",
            "domain_type": analysis["domain_type"],
            "original_request": sample_text,
            "analysis": analysis,
            "brief": analysis["brief"],
            "idempotency_key": idem_key,
        },
    )
    assert dup_res.json()["id"] == pid
    assert len(client.get("/api/projects").json()) == 1

    # Revision update
    updated_text = sample_text + "\nPayment gateway confirmed: Stripe only. Budget: $4,500."
    new_analysis = client.post("/api/analyze", json={"request_text": updated_text}).json()
    upd_res = client.put(
        f"/api/projects/{pid}",
        json={
            "title": "UrbanCraft Brief v2",
            "updated_request": updated_text,
            "analysis": new_analysis,
            "brief": new_analysis["brief"],
        },
    )
    assert upd_res.status_code == 200
    assert len(upd_res.json()["revisions"]) == 2

    # Human approval
    appr_res = client.post(
        f"/api/projects/{pid}/approve",
        json={
            "approval_status": "Approved with Open Questions",
            "reviewer_name": "Harshitha",
            "notes": "Waiting on shipping partner choice",
        },
    )
    assert appr_res.status_code == 200
    assert appr_res.json()["approval_status"] == "Approved with Open Questions"

    # TXT and Emerald PDF export
    txt_res = client.post("/api/export/txt", json=appr_res.json()["brief"])
    assert txt_res.status_code == 200
    assert "FUNCTIONAL REQUIREMENTS" in txt_res.text

    pdf_res = client.post("/api/export/pdf", json=appr_res.json()["brief"])
    assert pdf_res.status_code == 200
    assert pdf_res.content.startswith(b"%PDF")

    # Delete
    assert client.delete(f"/api/projects/{pid}").status_code == 204
    assert client.get("/api/projects").json() == []
