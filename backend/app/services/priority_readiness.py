"""Decision Priority Engine, Scope Readiness Intelligence, and 12-Section Editable Brief Generator."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Set

from app.schemas import (
    AmbiguityItem,
    ApprovalStatusType,
    ClarificationQuestion,
    ConflictItem,
    DeliverableItem,
    ExtractedRequirement,
    FirewallReport,
    PriorityLevel,
    ProjectBriefDocument,
    QuestionImpactScore,
    ReadinessBreakdown,
    ReadinessReport,
)


CRITICAL_KEYWORDS = {
    "payment", "gateway", "checkout", "auth", "login", "sso", "rbac", "role",
    "permissions", "deadline", "launch date", "budget", "cost", "database",
    "hosting", "on-premise", "privacy", "compliance", "security", "attendance",
    "grading", "cms", "conflict", "delivery", "shipping",
}

IMPORTANT_KEYWORDS = {
    "responsive", "mobile", "refund", "return", "migration", "legacy",
    "content", "assets", "copywriting", "contact", "integration", "testing",
    "uat", "fast", "scalable", "seamless", "simple", "modern", "user-friendly",
}


def compute_question_impact(
    text: str,
    category: str,
    default_priority: PriorityLevel = "IMPORTANT",
) -> tuple[PriorityLevel, str, List[str], QuestionImpactScore]:
    """
    Explainable multi-factor priority scoring across Scope, Design, Development, and Delivery (each 1-10).
    CRITICAL: total >= 28 or any dimension >= 9
    IMPORTANT: total >= 18
    OPTIONAL: total < 18
    """
    lower = text.lower()
    scope_score = 4
    design_score = 4
    dev_score = 4
    delivery_score = 4
    areas: List[str] = []

    if any(k in lower for k in ("conflict", "contradict", "static", "cms", "multi-vendor", "scope", "etc")):
        scope_score += 5
        areas.append("Scope Alignment")
    if any(k in lower for k in ("payment", "gateway", "checkout", "refund", "budget", "cost")):
        scope_score += 4
        dev_score += 5
        delivery_score += 3
        areas.append("Cost & Checkout")
    if any(k in lower for k in ("auth", "login", "sso", "rbac", "role", "permissions", "security", "privacy", "database")):
        scope_score += 4
        dev_score += 5
        design_score += 3
        areas.append("Architecture & Security")
    if any(k in lower for k in ("deadline", "launch", "asap", "soon", "delivery", "shipping", "timeline")):
        delivery_score += 6
        scope_score += 3
        areas.append("Delivery Timeline")
    if any(k in lower for k in ("attendance", "grading", "cgpa", "gpa", "academic", "integration", "api", "migration")):
        dev_score += 4
        scope_score += 3
        areas.append("Core Logic & Integrations")
    if any(k in lower for k in ("modern", "simple", "clean", "user-friendly", "responsive", "mobile", "design", "ui")):
        design_score += 5
        dev_score += 2
        areas.append("Design & UX")
    if any(k in lower for k in ("training", "maintenance", "colour", "color", "font", "palette")):
        design_score = min(10, design_score + 1)
        areas.append("Preferences & Handover")

    if category in ("budget", "deadline", "security"):
        scope_score = max(scope_score, 8)
        delivery_score = max(delivery_score, 8)
    elif category in ("integration", "functional"):
        dev_score = max(dev_score, 6)

    scope_score = min(10, scope_score)
    design_score = min(10, design_score)
    dev_score = min(10, dev_score)
    delivery_score = min(10, delivery_score)
    total = scope_score + design_score + dev_score + delivery_score

    if total >= 28 or max(scope_score, dev_score, delivery_score) >= 9 or default_priority == "CRITICAL":
        priority: PriorityLevel = "CRITICAL"
        if total < 28:
            scope_score = max(scope_score, 8)
            dev_score = max(dev_score, 7)
            delivery_score = max(delivery_score, 8)
            total = scope_score + design_score + dev_score + delivery_score
        reason = (
            f"Impact Score {total}/40 (Scope {scope_score}, Design {design_score}, Dev {dev_score}, Delivery {delivery_score}): "
            "Answer significantly alters system architecture, data model, budget, or launch schedule."
        )
    elif total >= 18 or category in ("integration", "functional", "non_functional", "responsibility") or any(k in lower for k in IMPORTANT_KEYWORDS):
        priority = "IMPORTANT"
        if total < 18:
            dev_score = max(dev_score, 6)
            design_score = max(design_score, 5)
            total = scope_score + design_score + dev_score + delivery_score
        reason = (
            f"Impact Score {total}/40 (Scope {scope_score}, Design {design_score}, Dev {dev_score}, Delivery {delivery_score}): "
            "Answer shapes major workflows, UX structure, or third-party integrations."
        )
    else:
        priority = "OPTIONAL"
        reason = (
            f"Impact Score {total}/40 (Scope {scope_score}, Design {design_score}, Dev {dev_score}, Delivery {delivery_score}): "
            "Preference or lower-impact detail that does not block core architecture."
        )

    if not areas:
        areas = ["Scope", "Implementation"]

    impact_obj = QuestionImpactScore(
        scope_impact=scope_score,
        design_impact=design_score,
        development_impact=dev_score,
        delivery_impact=delivery_score,
        total_score=total,
    )
    return priority, reason, list(dict.fromkeys(areas)), impact_obj


def _classify_question_priority(
    text: str,
    category: str,
    default_priority: PriorityLevel = "IMPORTANT",
) -> tuple[PriorityLevel, str, List[str]]:
    priority, reason, areas, _ = compute_question_impact(text, category, default_priority)
    return priority, reason, areas


def build_prioritised_questions(
    requirements: List[ExtractedRequirement],
    ambiguities: List[AmbiguityItem],
    conflicts: List[ConflictItem],
    missing_decisions_meta: List[Dict[str, Any]],
) -> List[ClarificationQuestion]:
    """Generate non-technical, prioritised client questions with explicit reasoning."""
    questions: List[ClarificationQuestion] = []
    seen_texts: Set[str] = set()
    meta_by_req_id = {m["req_id"]: m for m in missing_decisions_meta if "req_id" in m}

    def add_q(
        question_text: str,
        priority: PriorityLevel,
        reason: str,
        impact_areas: List[str],
        category: str,
        linked_item_id: str | None = None,
        source_context: str | None = None,
        impact_score: QuestionImpactScore | None = None,
    ):
        norm = question_text.strip().lower()
        if norm in seen_texts:
            return
        seen_texts.add(norm)
        if impact_score is None:
            _, computed_reason, computed_areas, impact_score = compute_question_impact(
                f"{question_text} {category}", category, priority
            )
            if not reason:
                reason = computed_reason
            if not impact_areas:
                impact_areas = computed_areas
        questions.append(
            ClarificationQuestion(
                id=f"Q-{len(questions) + 1:02d}",
                question=question_text.strip(),
                priority=priority,
                priority_reason=reason,
                impact_score=impact_score,
                impact_areas=impact_areas,
                category=category,
                linked_item_id=linked_item_id,
                source_context=source_context,
            )
        )

    # 1. Conflict resolution questions (always CRITICAL)
    for conf in conflicts:
        _, _, _, impact_sc = compute_question_impact(
            f"{conf.title} {conf.resolution_question} conflict scope", "functional", "CRITICAL"
        )
        add_q(
            question_text=conf.resolution_question,
            priority="CRITICAL",
            reason=f"Resolves direct contradiction ('{conf.title}') before engineering decisions are locked. Impact Score {impact_sc.total_score}/40.",
            impact_areas=["Scope Alignment", "Architecture", "Timeline"],
            category="Conflict Resolution",
            linked_item_id=conf.id,
            source_context=f"\"{conf.statement_a}\" vs. \"{conf.statement_b}\"",
            impact_score=impact_sc,
        )

    # 2. Missing decision questions
    for req in requirements:
        if req.classification != "missing":
            continue
        meta = meta_by_req_id.get(req.id)
        if meta:
            _, _, _, impact_sc = compute_question_impact(
                f"{req.title} {meta['question']}", req.category, meta["priority"]
            )
            add_q(
                question_text=meta["question"],
                priority=meta["priority"],
                reason=f"{meta['priority_reason']} (Impact Score {impact_sc.total_score}/40)",
                impact_areas=meta.get("impact", ["Scope"]),
                category=f"Missing: {req.category.replace('_', ' ').title()}",
                linked_item_id=req.id,
                impact_score=impact_sc,
            )
        else:
            prio, reason, areas, impact_sc = compute_question_impact(
                f"{req.title} {req.description}", req.category
            )
            add_q(
                question_text=f"Could you confirm your decision regarding {req.title.lower()}?",
                priority=prio,
                reason=reason,
                impact_areas=areas,
                category=f"Missing: {req.category.replace('_', ' ').title()}",
                linked_item_id=req.id,
                impact_score=impact_sc,
            )

    # 3. Ambiguity clarification questions
    for amb in ambiguities:
        prio, reason, areas, impact_sc = compute_question_impact(
            f"{amb.phrase} {amb.context_sentence}",
            "non_functional",
        )
        add_q(
            question_text=amb.clarification_question,
            priority=prio,
            reason=f"Clarifies ambiguous term '{amb.phrase}' so client and builder share measurable criteria. {reason}",
            impact_areas=areas,
            category="Ambiguity Clarification",
            linked_item_id=amb.linked_requirement_id or amb.id,
            source_context=amb.context_sentence,
            impact_score=impact_sc,
        )

    # 4. Blocked or flagged requirements needing human/client check
    for req in requirements:
        if req.classification in ("blocked_assumption", "ai_suggestion"):
            _, _, _, impact_sc = compute_question_impact(
                f"{req.title} {req.description}", req.category, "IMPORTANT"
            )
            add_q(
                question_text=f"Please confirm whether '{req.title}' is actually required in scope.",
                priority="IMPORTANT",
                reason=f"Flagged by the Assumption Firewall because it lacked explicit evidence in the original request. (Impact Score {impact_sc.total_score}/40)",
                impact_areas=["Scope Boundary", "Assumption Firewall"],
                category="Firewall Verification",
                linked_item_id=req.id,
                impact_score=impact_sc,
            )

    order = {"CRITICAL": 0, "IMPORTANT": 1, "OPTIONAL": 2}
    questions.sort(key=lambda q: (order.get(q.priority, 3), -q.impact_score.total_score))
    for idx, q in enumerate(questions, start=1):
        q.id = f"Q-{idx:02d}"
    return questions


def reassess_questions_on_change(
    requirements: List[ExtractedRequirement],
    ambiguities: List[AmbiguityItem],
    conflicts: List[ConflictItem],
    existing_questions: List[ClarificationQuestion],
) -> List[ClarificationQuestion]:
    """
    Reassess question priorities and relevance when requirements or answers change,
    while preserving custom questions, edits, and client answer notes.
    """
    req_by_id = {r.id: r for r in requirements}
    updated: List[ClarificationQuestion] = []
    seen_linked: Set[str] = set()

    for q in existing_questions:
        linked_req = req_by_id.get(q.linked_item_id) if q.linked_item_id else None
        # If linked requirement was manually confirmed by human review with verified evidence,
        # automatically downgrade/resolve priority unless user left it open
        if linked_req and linked_req.classification == "confirmed":
            q_copy = q.model_copy(
                update={
                    "is_answered": True,
                    "priority": "OPTIONAL",
                    "priority_reason": (
                        f"Resolved: linked requirement '{linked_req.title}' was verified/confirmed. "
                        "Retained as Optional confirmation record."
                    ),
                }
            )
            updated.append(q_copy)
        else:
            # Re-evaluate impact score & priority dynamically
            prio, reason, areas, impact_sc = compute_question_impact(
                f"{q.question} {q.category}",
                linked_req.category if linked_req else "functional",
                "CRITICAL" if q.category == "Conflict Resolution" else q.priority,
            )
            # If user manually set is_answered, reduce urgency of remaining open blocker
            if q.is_answered and prio == "CRITICAL":
                prio = "IMPORTANT"
                reason = f"Answered by reviewer/client. {reason}"
            updated.append(
                q.model_copy(
                    update={
                        "priority": q.priority if q.is_custom else prio,
                        "priority_reason": q.priority_reason if q.is_custom else reason,
                        "impact_areas": q.impact_areas or areas,
                        "impact_score": impact_sc,
                    }
                )
            )
        if q.linked_item_id:
            seen_linked.add(q.linked_item_id)

    # Add questions for any newly reclassified missing/unclear/blocked requirements that don't have one yet
    for req in requirements:
        if req.id in seen_linked:
            continue
        if req.classification in ("missing", "unclear", "blocked_assumption", "ai_suggestion"):
            prio, reason, areas, impact_sc = compute_question_impact(
                f"{req.title} {req.description}", req.category
            )
            q_text = (
                f"Could you clarify measurable expectations for '{req.title}'?"
                if req.classification == "unclear"
                else f"Please confirm your decision regarding '{req.title}'."
            )
            updated.append(
                ClarificationQuestion(
                    id="Q-NEW",
                    question=q_text,
                    priority=prio,
                    priority_reason=reason,
                    impact_score=impact_sc,
                    impact_areas=areas,
                    category=f"Updated: {req.category.replace('_', ' ').title()}",
                    linked_item_id=req.id,
                    source_context=req.source_phrase,
                )
            )

    order = {"CRITICAL": 0, "IMPORTANT": 1, "OPTIONAL": 2}
    updated.sort(key=lambda q: (1 if q.is_answered else 0, order.get(q.priority, 3), -q.impact_score.total_score))
    for idx, q in enumerate(updated, start=1):
        q.id = f"Q-{idx:02d}"
    return updated


def calculate_readiness(
    requirements: List[ExtractedRequirement],
    conflicts: List[ConflictItem],
    questions: List[ClarificationQuestion],
    firewall: FirewallReport,
) -> ReadinessReport:
    """
    Transparent, deterministic Scope Readiness calculation.
    A project with unresolved critical decisions or conflicts is NEVER reported as fully ready.
    """
    confirmed_count = sum(1 for r in requirements if r.classification == "confirmed")
    unclear_count = sum(1 for r in requirements if r.classification == "unclear")
    missing_count = sum(1 for r in requirements if r.classification == "missing")
    conflicts_count = len(conflicts)
    critical_q_count = sum(1 for q in questions if q.priority == "CRITICAL" and not q.is_answered)
    pending_approvals = firewall.human_review_required_count + max(1, 0)  # +1 for brief sign-off if not yet approved

    total_reqs = max(1, confirmed_count + unclear_count + missing_count)
    confirmed_ratio_points = round((confirmed_count / total_reqs) * 75) + (15 if confirmed_count >= 3 else 5)
    confirmed_ratio_points = min(90, confirmed_ratio_points)

    critical_penalty = critical_q_count * 12
    conflict_penalty = conflicts_count * 15
    ambiguity_penalty = unclear_count * 5
    firewall_penalty = firewall.blocked_assumptions_count * 8

    raw_score = confirmed_ratio_points - critical_penalty - conflict_penalty - ambiguity_penalty - firewall_penalty
    raw_score = max(8, min(100, raw_score))

    cap_applied = None
    cap_reason = None
    if conflicts_count > 0 or critical_q_count >= 2:
        cap_applied = 54
        cap_reason = (
            "Score capped at 54% because unresolved critical decisions or requirement conflicts block architecture sign-off."
        )
        score = min(raw_score, cap_applied)
    elif critical_q_count == 1 or missing_count > 0:
        cap_applied = 72
        cap_reason = "Score capped at 72% while critical or missing client decisions remain open."
        score = min(raw_score, cap_applied)
    else:
        score = raw_score

    if conflicts_count > 0 or critical_q_count >= 2 or score < 55:
        status = "NOT_READY"
        status_label = "Not Ready to Begin"
    elif critical_q_count == 1 or unclear_count > 0 or missing_count > 0:
        status = "NEEDS_CLARIFICATION"
        status_label = "Clarification Required"
    elif firewall.human_review_required_count > 0:
        status = "READY_FOR_REVIEW"
        status_label = "Ready for Human Approval"
    else:
        status = "READY"
        status_label = "Scope Verified"

    blocking_factors: List[str] = []
    for r in requirements:
        if r.classification == "missing":
            blocking_factors.append(r.title)
    for c in conflicts:
        blocking_factors.append(f"Conflict: {c.title}")
    for r in requirements:
        if r.classification == "unclear" and len(blocking_factors) < 6:
            blocking_factors.append(f"Unclear: {r.title}")

    if status == "NOT_READY":
        top_blockers = ", ".join(blocking_factors[:4]) if blocking_factors else "critical open questions"
        summary = (
            f"Your project is not ready to begin because {top_blockers} remain unresolved "
            f"({critical_q_count} critical question(s), {conflicts_count} conflict(s), {missing_count} missing decision(s))."
        )
    elif status == "NEEDS_CLARIFICATION":
        top_blockers = ", ".join(blocking_factors[:3]) if blocking_factors else "minor ambiguities"
        summary = (
            f"Core scope is emerging ({confirmed_count} confirmed), but clarification is needed on {top_blockers} "
            "before committing a fixed timeline or quote."
        )
    else:
        summary = (
            f"All {confirmed_count} extracted requirements are verified with original evidence and no critical blockers remain."
        )

    return ReadinessReport(
        score=score,
        status=status,
        status_label=status_label,
        confirmed_count=confirmed_count,
        unclear_count=unclear_count,
        missing_count=missing_count,
        conflicts_count=conflicts_count,
        critical_questions_count=critical_q_count,
        pending_human_approvals_count=pending_approvals,
        summary_explanation=summary,
        blocking_factors=blocking_factors,
        breakdown=ReadinessBreakdown(
            confirmed_ratio_points=confirmed_ratio_points,
            critical_blocker_penalty=critical_penalty,
            conflict_penalty=conflict_penalty,
            ambiguity_penalty=ambiguity_penalty,
            firewall_unverified_penalty=firewall_penalty,
            score_cap_applied=cap_applied,
            cap_reason=cap_reason,
        ),
    )


def generate_project_brief(
    project_title: str,
    domain_label: str,
    original_request: str,
    requirements: List[ExtractedRequirement],
    conflicts: List[ConflictItem],
    questions: List[ClarificationQuestion],
    readiness: ReadinessReport,
    approval_status: ApprovalStatusType = "Draft",
    existing_deliverables: List[DeliverableItem] | None = None,
) -> ProjectBriefDocument:
    """
    Generate the editable project brief covering confirmed scope, functional/non-functional specs,
    deadlines, deliverables checklist, and open gaps.
    NEVER silently fills missing details; explicitly marks unconfirmed items 'Pending Client Confirmation'.
    """
    confirmed = [r for r in requirements if r.classification == "confirmed"]
    unclear = [r for r in requirements if r.classification == "unclear"]
    missing = [r for r in requirements if r.classification == "missing"]
    blocked = [r for r in requirements if r.classification in ("blocked_assumption", "ai_suggestion")]

    functional_reqs = [
        f"[{r.id}] ({'CONFIRMED' if r.classification == 'confirmed' else 'PENDING CLARIFICATION'}) {r.description}"
        + (f" — Evidence: \"{r.source_phrase}\"" if r.source_phrase else " — Pending Client Confirmation")
        for r in requirements
        if r.category in ("feature", "page", "functional", "integration") and r.classification != "blocked_assumption"
    ] or ["No functional requirements confirmed yet — Pending Client Confirmation."]

    non_functional_reqs = [
        f"[{r.id}] ({'CONFIRMED' if r.classification == 'confirmed' else 'PENDING CLARIFICATION'}) {r.description}"
        + (f" — Evidence: \"{r.source_phrase}\"" if r.source_phrase else " — Pending Client Confirmation")
        for r in requirements
        if r.category in ("non_functional", "security") and r.classification != "blocked_assumption"
    ] or ["Performance, scalability, and security criteria: Pending Client Confirmation."]

    deadline_reqs = [
        f"[{r.id}] ({'CONFIRMED' if r.classification == 'confirmed' else 'UNCLEAR / PENDING'}) {r.description}"
        + (f" — Evidence: \"{r.source_phrase}\"" if r.source_phrase else " — Pending Client Confirmation")
        for r in requirements
        if r.category == "deadline"
    ] or ["Exact Project Launch Date & Milestones: Pending Client Confirmation."]

    if existing_deliverables is not None and len(existing_deliverables) > 0:
        deliverables = existing_deliverables
    else:
        deliverable_reqs = [
            r for r in requirements
            if r.category in ("deliverable", "page", "feature", "functional") and r.classification in ("confirmed", "unclear")
        ]
        deliverables = []
        for idx, r in enumerate(deliverable_reqs, start=1):
            deliverables.append(
                DeliverableItem(
                    id=f"DEL-{idx:02d}",
                    title=r.title,
                    status="Confirmed" if r.classification == "confirmed" else "Unclear",
                    source_phrase=r.source_phrase,
                    checked=(r.classification == "confirmed"),
                    notes=None if r.classification == "confirmed" else "Requires measurable clarification before build.",
                )
            )
        if not deliverables:
            deliverables.append(
                DeliverableItem(
                    id="DEL-01",
                    title="Final Deliverables Scope",
                    status="Pending Client Confirmation",
                    checked=False,
                    notes="Pending Client Confirmation — no concrete deliverables verified yet.",
                )
            )

    constraints = [
        f"[{r.id}] {r.description} (Source: \"{r.source_phrase}\")"
        for r in requirements
        if r.category in ("budget", "constraint") and r.classification == "confirmed"
    ]
    if not constraints:
        constraints = ["Budget ceiling and technical/hosting constraints: Pending Client Confirmation"]

    responsibilities = [
        f"[{r.id}] {r.description} (Source: \"{r.source_phrase}\")"
        for r in requirements
        if r.category == "responsibility" and r.classification == "confirmed"
    ]
    if not responsibilities:
        responsibilities = [
            "Content & Media Asset Ownership: Pending Client Confirmation",
            "Hosting, Domain & Post-Launch Maintenance: Pending Client Confirmation",
            "User Acceptance Testing (UAT) Sign-off: Pending Client Confirmation",
        ]

    objectives = [
        f"Deliver verified scope for {project_title} ({domain_label}) grounded strictly in confirmed client statements.",
        "Resolve all critical missing decisions and conflicting expectations prior to development sprint kickoff.",
    ]

    pending_approvals = [
        f"[{r.id}] {r.title} — {r.evidence_validation}" for r in blocked
    ]
    pending_approvals.append(
        "Human Brief Review & Sign-Off: Pending Reviewer Approval"
        if approval_status == "Draft"
        else f"Human Brief Review Status: {approval_status}"
    )

    overview = (
        f"Evidence-backed project brief for '{project_title}' ({domain_label}). "
        f"Current Readiness: {readiness.score}% ({readiness.status_label}). "
        f"Contains {len(confirmed)} confirmed requirement(s), {len(unclear)} unclear statement(s), "
        f"{len(missing)} missing decision(s), and {len(conflicts)} potential conflict(s)."
    )

    return ProjectBriefDocument(
        project_title=project_title,
        domain_type=domain_label,
        generated_at=datetime.now(timezone.utc).isoformat(),
        approval_status=approval_status,
        overview=overview,
        original_client_request=original_request,
        objectives=objectives,
        confirmed_requirements=[
            f"[{r.id}] ({r.category.upper()}) {r.description} — Evidence: \"{r.source_phrase}\""
            for r in confirmed
        ] or ["No requirements have met strict evidence confirmation yet."],
        functional_requirements=functional_reqs,
        non_functional_requirements=non_functional_reqs,
        deliverables=deliverables,
        constraints=constraints,
        deadlines=deadline_reqs,
        responsibilities=responsibilities,
        unclear_requirements=[
            f"[{r.id}] {r.description} — Ambiguity: {r.explanation} (Source: \"{r.source_phrase}\")"
            for r in unclear
        ] or ["No unclear statements detected."],
        missing_decisions=[
            f"[{r.id}] {r.title}: Pending Client Confirmation — {r.description}"
            for r in missing
        ] or ["No major missing decisions detected."],
        clarification_questions=[
            f"[{q.id} | {q.priority} | Impact {q.impact_score.total_score}/40] {q.question}"
            for q in questions
        ] or ["No open clarification questions."],
        unresolved_conflicts=[
            f"[{c.id}] {c.title}: \"{c.statement_a}\" vs. \"{c.statement_b}\" — Pending Client Confirmation"
            for c in conflicts
        ] or ["No conflicting statements detected."],
        pending_approvals=pending_approvals,
    )
