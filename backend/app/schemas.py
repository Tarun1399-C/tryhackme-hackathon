"""Strict Pydantic v2 schemas for BriefReady analysis, Assumption Firewall, and Brief persistence."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator


RequirementCategory = Literal[
    "feature",
    "page",
    "deliverable",
    "functional",
    "non_functional",
    "deadline",
    "budget",
    "responsibility",
    "constraint",
    "integration",
    "security",
]

ClassificationType = Literal[
    "confirmed",
    "unclear",
    "missing",
    "blocked_assumption",
    "ai_suggestion",
]

ValidationStatusType = Literal[
    "VERIFIED_EXPLICIT",
    "VERIFIED_AMBIGUOUS",
    "VERIFIED_MISSING_GAP",
    "BLOCKED_NO_EVIDENCE",
    "BLOCKED_AI_SUGGESTION",
    "FLAGGED_LOW_CONFIDENCE",
]

PriorityLevel = Literal["CRITICAL", "IMPORTANT", "OPTIONAL"]

ApprovalStatusType = Literal[
    "Draft",
    "In Review",
    "Approved with Open Questions",
    "Ready for Kickoff",
]


class AnalyzeRequest(BaseModel):
    """Input payload for analyzing a raw client project request."""

    request_text: str = Field(..., description="Raw unstructured client message or email")
    project_title: Optional[str] = Field(default=None, max_length=180)
    prefer_ai: bool = Field(default=True, description="Use live LLM if configured; otherwise deterministic demo mode")
    require_live_ai: bool = Field(default=False, description="If true and no LLM key is configured, return an explicit setup error instead of demo mode")

    @field_validator("request_text")
    @classmethod
    def validate_request_text(cls, v: str) -> str:
        # Preserve original text formatting while stripping null bytes
        cleaned = v.replace("\x00", "")
        if len(cleaned.strip()) < 15:
            raise ValueError("Client request must be at least 15 characters long to analyze.")
        if len(cleaned) > 25000:
            raise ValueError("Client request exceeds the maximum limit of 25,000 characters.")
        return cleaned


class StatementSpan(BaseModel):
    """Segmented statement from the original request with exact character offsets."""

    id: str
    index: int
    text: str
    span_start: int
    span_end: int


class ExtractedRequirement(BaseModel):
    """Requirement or gap traced to original text and validated by the Assumption Firewall."""

    id: str
    category: RequirementCategory
    title: str
    description: str
    source_phrase: Optional[str] = None
    span_start: Optional[int] = None
    span_end: Optional[int] = None
    classification: ClassificationType
    claimed_classification: Optional[ClassificationType] = None
    evidence_validation: ValidationStatusType
    explanation: str
    confidence: float = Field(ge=0.0, le=1.0)
    requires_human_review: bool = False
    is_ai_suggestion: bool = False
    human_override_note: Optional[str] = None
    impact_areas: List[str] = Field(default_factory=list)


class AmbiguityItem(BaseModel):
    """Vague or subjective phrase detected in the client request."""

    id: str
    phrase: str
    context_sentence: str
    span_start: Optional[int] = None
    span_end: Optional[int] = None
    reason: str
    interpretations: List[str] = Field(default_factory=list)
    clarification_question: str
    linked_requirement_id: Optional[str] = None


class ConflictItem(BaseModel):
    """Two potentially contradictory statements preserved side-by-side without guessing."""

    id: str
    title: str
    statement_a: str
    statement_a_span: Optional[List[int]] = None
    statement_b: str
    statement_b_span: Optional[List[int]] = None
    conflict_explanation: str
    severity: Literal["HIGH", "MEDIUM"] = "HIGH"
    resolution_question: str


class DependencyNode(BaseModel):
    """Node in the interactive React Flow dependency graph."""

    id: str
    label: str
    node_type: Literal["decision", "component", "confirmed", "conflict"]
    status: Literal["confirmed", "unclear", "missing", "potential_impact", "conflict"]
    priority: Optional[PriorityLevel] = None
    description: str
    affected_by: List[str] = Field(default_factory=list)
    affects: List[str] = Field(default_factory=list)
    source_phrase: Optional[str] = None
    linked_question_id: Optional[str] = None
    position: Dict[str, float] = Field(default_factory=dict)


class DependencyEdge(BaseModel):
    """Directed relationship connecting an unresolved decision or conflict to impacted components."""

    id: str
    source: str
    target: str
    label: str
    edge_type: Literal["blocks", "impacts", "supports", "conflicts"]
    animated: bool = False


class DependencyGraphData(BaseModel):
    """Complete graph payload derived dynamically from analysis findings."""

    nodes: List[DependencyNode] = Field(default_factory=list)
    edges: List[DependencyEdge] = Field(default_factory=list)
    summary: str


class QuestionImpactScore(BaseModel):
    """Explainable multi-factor scoring behind a clarification question's priority."""

    scope_impact: int = Field(ge=1, le=10, default=5)
    design_impact: int = Field(ge=1, le=10, default=5)
    development_impact: int = Field(ge=1, le=10, default=5)
    delivery_impact: int = Field(ge=1, le=10, default=5)
    total_score: int = Field(ge=4, le=40, default=20)


class ClarificationQuestion(BaseModel):
    """Prioritised non-technical question ready to send to the client."""

    id: str
    question: str
    priority: PriorityLevel
    priority_reason: str
    impact_score: QuestionImpactScore = Field(default_factory=QuestionImpactScore)
    impact_areas: List[str] = Field(default_factory=list)
    category: str
    linked_item_id: Optional[str] = None
    source_context: Optional[str] = None
    is_custom: bool = False
    is_answered: bool = False
    answer_note: Optional[str] = None


class FirewallAuditEntry(BaseModel):
    """Audit record showing how the independent Assumption Firewall evaluated a candidate."""

    item_id: str
    title: str
    claimed_classification: str
    final_classification: str
    validation_status: ValidationStatusType
    source_phrase_checked: Optional[str] = None
    grounding_score: float = Field(ge=0.0, le=1.0)
    span_found: bool
    rule_triggered: str
    explanation: str


class FirewallReport(BaseModel):
    """Telemetry and independent verification summary from the Assumption Firewall."""

    validation_status: Literal["STRICT_ENFORCED", "REVIEW_REQUIRED"]
    request_sha256: str
    total_extracted_items: int
    evidence_supported_count: int
    confirmed_verified_count: int
    unclear_verified_count: int
    missing_decisions_count: int
    unverified_requirements_count: int
    blocked_assumptions_count: int
    human_review_required_count: int
    rules_enforced: List[str] = Field(default_factory=list)
    audit_log: List[FirewallAuditEntry] = Field(default_factory=list)


class ReadinessBreakdown(BaseModel):
    """Transparent calculation components behind the Scope Readiness score."""

    confirmed_ratio_points: int
    critical_blocker_penalty: int
    conflict_penalty: int
    ambiguity_penalty: int
    firewall_unverified_penalty: int
    score_cap_applied: Optional[int] = None
    cap_reason: Optional[str] = None


class ReadinessReport(BaseModel):
    """Scope Readiness Intelligence summary and dynamic blocker explanation."""

    score: int = Field(ge=0, le=100)
    status: Literal["NOT_READY", "NEEDS_CLARIFICATION", "READY_FOR_REVIEW", "READY"]
    status_label: str
    confirmed_count: int
    unclear_count: int
    missing_count: int
    conflicts_count: int
    critical_questions_count: int
    pending_human_approvals_count: int
    summary_explanation: str
    blocking_factors: List[str] = Field(default_factory=list)
    breakdown: ReadinessBreakdown


class DeliverableItem(BaseModel):
    """Interactive deliverable checklist item in the generated project brief."""

    id: str
    title: str
    status: Literal["Confirmed", "Pending Client Confirmation", "Unclear"]
    source_phrase: Optional[str] = None
    checked: bool = False
    notes: Optional[str] = None


class ProjectBriefDocument(BaseModel):
    """Complete editable project brief covering confirmed scope, functional/non-functional specs, deadlines, and open gaps."""

    project_title: str
    domain_type: str
    generated_at: str
    approval_status: ApprovalStatusType = "Draft"
    overview: str
    original_client_request: str
    objectives: List[str] = Field(default_factory=list)
    confirmed_requirements: List[str] = Field(default_factory=list)
    functional_requirements: List[str] = Field(default_factory=list)
    non_functional_requirements: List[str] = Field(default_factory=list)
    deliverables: List[DeliverableItem] = Field(default_factory=list)
    constraints: List[str] = Field(default_factory=list)
    deadlines: List[str] = Field(default_factory=list)
    responsibilities: List[str] = Field(default_factory=list)
    unclear_requirements: List[str] = Field(default_factory=list)
    missing_decisions: List[str] = Field(default_factory=list)
    clarification_questions: List[str] = Field(default_factory=list)
    unresolved_conflicts: List[str] = Field(default_factory=list)
    pending_approvals: List[str] = Field(default_factory=list)


class RecalculateRequest(BaseModel):
    """Payload to recalculate dependencies, priorities, readiness, firewall, and brief after human edits."""

    project_title: str = Field(..., min_length=2, max_length=200)
    domain_type: str = Field(default="general_software", max_length=80)
    domain_label: str = Field(default="Custom Web / Software Application", max_length=160)
    analysis_mode: Literal["ai_live", "deterministic_demo"] = "deterministic_demo"
    analysis_mode_notice: str = ""
    original_request: str = Field(..., min_length=15, max_length=25000)
    statements: List[StatementSpan] = Field(default_factory=list)
    requirements: List[ExtractedRequirement]
    ambiguities: List[AmbiguityItem] = Field(default_factory=list)
    conflicts: List[ConflictItem] = Field(default_factory=list)
    questions: List[ClarificationQuestion] = Field(default_factory=list)
    approval_status: ApprovalStatusType = "Draft"
    existing_deliverables: Optional[List[DeliverableItem]] = None


class AnalysisResponse(BaseModel):
    """Complete structured response returned by /api/analyze."""

    project_title: str
    domain_type: str
    domain_label: str
    analysis_mode: Literal["ai_live", "deterministic_demo"]
    analysis_mode_notice: str
    original_request: str
    request_sha256: str
    analyzed_at: str
    statements: List[StatementSpan]
    requirements: List[ExtractedRequirement]
    ambiguities: List[AmbiguityItem]
    conflicts: List[ConflictItem]
    dependency_graph: DependencyGraphData
    questions: List[ClarificationQuestion]
    firewall: FirewallReport
    readiness: ReadinessReport
    brief: ProjectBriefDocument


class FirewallProbeRequest(BaseModel):
    """Payload to test the independent backend Assumption Firewall against an unverified claim."""

    original_request: str = Field(..., min_length=15, max_length=25000)
    candidate_title: str = Field(..., min_length=3, max_length=200)
    candidate_description: str = Field(..., min_length=3, max_length=500)
    claimed_classification: ClassificationType = "confirmed"
    claimed_source_phrase: Optional[str] = None
    claimed_confidence: float = Field(default=0.92, ge=0.0, le=1.0)
    is_ai_suggestion: bool = False


class FirewallProbeResponse(BaseModel):
    """Result of running the Assumption Firewall on a single candidate requirement."""

    requirement: ExtractedRequirement
    audit: FirewallAuditEntry
    firewall_blocked: bool


class ProjectCreate(BaseModel):
    """Payload to persist an analyzed project and brief in SQLite."""

    title: str = Field(..., min_length=2, max_length=200)
    domain_type: str = Field(default="general_software", max_length=80)
    original_request: str = Field(..., min_length=15, max_length=25000)
    analysis: AnalysisResponse
    brief: ProjectBriefDocument
    idempotency_key: Optional[str] = Field(default=None, max_length=80)


class ProjectUpdate(BaseModel):
    """Payload to update an existing saved project (edited brief, requirements, questions, or re-analyzed request)."""

    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    updated_request: Optional[str] = Field(default=None, min_length=15, max_length=25000)
    analysis: Optional[AnalysisResponse] = None
    brief: Optional[ProjectBriefDocument] = None


class ProjectApprovalRequest(BaseModel):
    """Human review and approval action payload."""

    approval_status: ApprovalStatusType
    reviewer_name: str = Field(..., min_length=2, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=1000)


class ProjectRevisionSummary(BaseModel):
    """Summary of a saved request revision for comparison."""

    id: str
    version_number: int
    request_text: str
    request_sha256: str
    readiness_score: int
    confirmed_count: int
    unclear_count: int
    missing_count: int
    conflicts_count: int
    created_at: datetime


class ProjectSummary(BaseModel):
    """Lightweight project listing record for the History view."""

    id: str
    title: str
    domain_type: str
    analysis_mode: str
    readiness_score: int
    readiness_status: str
    approval_status: str
    approved_by: Optional[str] = None
    confirmed_count: int
    unclear_count: int
    missing_count: int
    conflicts_count: int
    created_at: datetime
    updated_at: datetime


class ProjectDetail(BaseModel):
    """Full persisted project record with analysis, brief, and revisions."""

    id: str
    title: str
    domain_type: str
    original_request: str
    updated_request: Optional[str] = None
    request_sha256: str
    analysis_mode: str
    readiness_score: int
    readiness_status: str
    approval_status: str
    approved_by: Optional[str] = None
    approved_at: Optional[datetime] = None
    approval_notes: Optional[str] = None
    analysis: AnalysisResponse
    brief: ProjectBriefDocument
    revisions: List[ProjectRevisionSummary] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
