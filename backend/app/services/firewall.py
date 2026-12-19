"""Independent Assumption Firewall engine enforcing 6 strict evidence-validation rules."""

import re
from typing import Dict, List, Optional, Tuple

from app.schemas import (
    ClassificationType,
    ExtractedRequirement,
    FirewallAuditEntry,
    FirewallReport,
    ValidationStatusType,
)
from app.services.preprocessor import compute_sha256, find_evidence_span


VAGUE_BUZZWORDS = {
    "modern",
    "simple",
    "fast",
    "quick",
    "asap",
    "soon",
    "secure",
    "user-friendly",
    "user friendly",
    "professional",
    "scalable",
    "intuitive",
    "seamless",
    "clean",
    "flexible",
    "robust",
    "attractive",
    "nice",
    "good",
    "high quality",
    "best",
    "etc",
    "everything needed",
}

FIREWALL_RULES = [
    "RULE 1: Confirmed requirements must be explicitly grounded in a verbatim/verified original phrase.",
    "RULE 2: Unclear requirements must have a verified source phrase showing ambiguity or insufficient detail.",
    "RULE 3: Missing decisions must not fabricate or attach supporting evidence from the request.",
    "RULE 4: AI-generated suggestions must never automatically become confirmed requirements.",
    "RULE 5: Insufficient evidence or low confidence (< 0.70) automatically flags the item for human review.",
    "RULE 6: The original client request is preserved immutably (SHA-256 verified) without silent edits.",
]


def _is_purely_vague_phrase(source_phrase: str, description: str) -> Optional[str]:
    """Detect if a phrase claimed as confirmed relies on unquantified subjective buzzwords."""
    lower_src = source_phrase.lower()
    matched_terms = [
        term
        for term in VAGUE_BUZZWORDS
        if re.search(rf"\b{re.escape(term)}\b", lower_src)
    ]
    if not matched_terms:
        return None
    # If the phrase has concrete numbers/specs alongside (e.g., "fast under 200ms" or "simple 3-page"), allow confirmed
    has_quantifier = bool(re.search(r"\b\d+\b|oauth|jwt|stripe|razorpay|react|pdf|csv|wcag", lower_src))
    if not has_quantifier and len(lower_src.split()) <= 14:
        return ", ".join(sorted(matched_terms))
    # Also check if description itself only describes subjective quality
    desc_lower = description.lower()
    if any(t in desc_lower for t in ("modern", "user-friendly", "scalable", "fast", "secure")) and not has_quantifier:
        return ", ".join(sorted(matched_terms))
    return None


def validate_single_candidate(
    original_request: str,
    item_id: str,
    category: str,
    title: str,
    description: str,
    claimed_classification: ClassificationType,
    claimed_source_phrase: Optional[str],
    explanation: str,
    confidence: float,
    is_ai_suggestion: bool = False,
    impact_areas: Optional[List[str]] = None,
) -> Tuple[ExtractedRequirement, FirewallAuditEntry]:
    """
    Independently validate one candidate requirement against original_request.
    Treats the candidate (whether from an LLM or heuristic) as untrusted input.
    """
    impact_areas = impact_areas or []
    span_found, span_start, span_end, grounding_score, matched_substring = find_evidence_span(
        original_request, claimed_source_phrase
    )

    final_classification: ClassificationType = claimed_classification
    validation_status: ValidationStatusType
    requires_human_review = False
    rule_triggered = "PASS"
    firewall_explanation = explanation

    # RULE 4: AI-generated suggestions can NEVER become confirmed requirements
    if is_ai_suggestion or claimed_classification == "ai_suggestion":
        final_classification = "ai_suggestion"
        validation_status = "BLOCKED_AI_SUGGESTION"
        requires_human_review = True
        rule_triggered = "RULE 4 (AI Suggestion Quarantine)"
        firewall_explanation = (
            f"Blocked from Confirmed status: '{title}' was flagged as an AI suggestion rather than an explicit client statement. "
            "Human confirmation is required before adding to scope."
        )
        matched_substring = None
        span_start = None
        span_end = None
        grounding_score = 0.0
        span_found = False

    # RULE 3: Missing decisions must not claim supporting evidence
    elif claimed_classification == "missing":
        if span_found and matched_substring:
            # Candidate claims missing, yet provided an actual phrase from the request -> flag for human review
            final_classification = "missing"
            validation_status = "FLAGGED_LOW_CONFIDENCE"
            requires_human_review = True
            rule_triggered = "RULE 3 & 5 (Missing Decision Evidence Audit)"
            firewall_explanation = (
                f"{explanation} Note: A related phrase ('{matched_substring}') exists in the request; "
                "flagged for human review to confirm whether this is missing or unclear."
            )
            # Do not treat missing decision as confirmed evidence
            matched_substring = None
            span_start = None
            span_end = None
        else:
            final_classification = "missing"
            validation_status = "VERIFIED_MISSING_GAP"
            requires_human_review = False
            rule_triggered = "RULE 3 (Verified Missing Decision)"
            matched_substring = None
            span_start = None
            span_end = None
            grounding_score = 1.0

    # RULE 1: Confirmed requirement MUST have verified evidence in original_request
    elif claimed_classification == "confirmed":
        if not span_found or not matched_substring:
            final_classification = "blocked_assumption"
            validation_status = "BLOCKED_NO_EVIDENCE"
            requires_human_review = True
            rule_triggered = "RULE 1 & 5 (Unsupported Assumption Blocked)"
            firewall_explanation = (
                f"ASSUMPTION BLOCKED: Claimed as confirmed ('{title}'), but the cited phrase "
                f"{repr(claimed_source_phrase) if claimed_source_phrase else '(none provided)'} could not be verified "
                "in the original client request. Prevented from entering Confirmed Requirements."
            )
        else:
            vague_hit = _is_purely_vague_phrase(matched_substring, description)
            if vague_hit:
                final_classification = "unclear"
                validation_status = "VERIFIED_AMBIGUOUS"
                requires_human_review = True
                rule_triggered = "RULE 1 & 2 (Vague Confirmed Claim Downgraded)"
                firewall_explanation = (
                    f"Downgraded from Confirmed to Unclear: source phrase contains subjective/unquantified term(s) "
                    f"({vague_hit}). Needs measurable client clarification."
                )
            elif confidence < 0.70 or grounding_score < 0.85:
                final_classification = "confirmed"
                validation_status = "FLAGGED_LOW_CONFIDENCE"
                requires_human_review = True
                rule_triggered = "RULE 5 (Low Confidence / Partial Span Flag)"
                firewall_explanation = (
                    f"{explanation} Flagged for human review due to moderate confidence ({confidence:.2f}) "
                    f"or partial span alignment ({grounding_score:.2f})."
                )
            else:
                final_classification = "confirmed"
                validation_status = "VERIFIED_EXPLICIT"
                requires_human_review = False
                rule_triggered = "RULE 1 (Verified Explicit Evidence)"

    # RULE 2: Unclear requirement MUST have a verified source phrase
    elif claimed_classification == "unclear":
        if not span_found or not matched_substring:
            final_classification = "blocked_assumption"
            validation_status = "BLOCKED_NO_EVIDENCE"
            requires_human_review = True
            rule_triggered = "RULE 2 & 5 (Unclear Claim Lacks Source Phrase)"
            firewall_explanation = (
                f"ASSUMPTION BLOCKED: Claimed as unclear ('{title}'), but no matching phrase exists in the "
                "original client request. Flagged for human verification."
            )
        else:
            final_classification = "unclear"
            validation_status = "VERIFIED_AMBIGUOUS"
            requires_human_review = confidence < 0.65
            rule_triggered = "RULE 2 (Verified Ambiguous Phrase)"

    else:
        # Fallback for blocked_assumption passed directly
        final_classification = "blocked_assumption"
        validation_status = "BLOCKED_NO_EVIDENCE"
        requires_human_review = True
        rule_triggered = "RULE 5 (Flagged for Review)"

    req = ExtractedRequirement(
        id=item_id,
        category=category,  # type: ignore[arg-type]
        title=title,
        description=description,
        source_phrase=matched_substring,
        span_start=span_start,
        span_end=span_end,
        classification=final_classification,
        claimed_classification=claimed_classification,
        evidence_validation=validation_status,
        explanation=firewall_explanation,
        confidence=round(float(confidence), 2),
        requires_human_review=requires_human_review,
        is_ai_suggestion=is_ai_suggestion or final_classification == "ai_suggestion",
        impact_areas=impact_areas,
    )

    audit = FirewallAuditEntry(
        item_id=item_id,
        title=title,
        claimed_classification=claimed_classification,
        final_classification=final_classification,
        validation_status=validation_status,
        source_phrase_checked=claimed_source_phrase,
        grounding_score=round(grounding_score, 2),
        span_found=span_found,
        rule_triggered=rule_triggered,
        explanation=firewall_explanation,
    )
    return req, audit


def run_assumption_firewall(
    original_request: str,
    raw_candidates: List[Dict],
) -> Tuple[List[ExtractedRequirement], FirewallReport]:
    """
    Validate all extracted candidate requirements independently of the LLM's claims.
    """
    validated: List[ExtractedRequirement] = []
    audit_log: List[FirewallAuditEntry] = []

    for idx, cand in enumerate(raw_candidates, start=1):
        item_id = cand.get("id") or f"REQ-{idx:02d}"
        req, audit = validate_single_candidate(
            original_request=original_request,
            item_id=item_id,
            category=cand.get("category", "functional"),
            title=cand.get("title", f"Requirement {idx}"),
            description=cand.get("description", ""),
            claimed_classification=cand.get("classification", "unclear"),
            claimed_source_phrase=cand.get("source_phrase"),
            explanation=cand.get("explanation", "Extracted from client request."),
            confidence=float(cand.get("confidence", 0.85)),
            is_ai_suggestion=bool(cand.get("is_ai_suggestion", False)),
            impact_areas=list(cand.get("impact_areas", [])),
        )
        validated.append(req)
        audit_log.append(audit)

    confirmed_verified = sum(
        1 for r in validated if r.classification == "confirmed" and r.evidence_validation == "VERIFIED_EXPLICIT"
    )
    unclear_verified = sum(1 for r in validated if r.classification == "unclear")
    missing_count = sum(1 for r in validated if r.classification == "missing")
    blocked_count = sum(
        1
        for r in validated
        if r.classification in ("blocked_assumption", "ai_suggestion")
        or r.evidence_validation in ("BLOCKED_NO_EVIDENCE", "BLOCKED_AI_SUGGESTION")
    )
    unverified_count = sum(
        1
        for r in validated
        if r.evidence_validation in ("BLOCKED_NO_EVIDENCE", "BLOCKED_AI_SUGGESTION", "FLAGGED_LOW_CONFIDENCE")
    )
    evidence_supported = sum(1 for r in validated if r.classification in ("confirmed", "unclear") and r.source_phrase)
    human_review_count = sum(1 for r in validated if r.requires_human_review)

    report = FirewallReport(
        validation_status="REVIEW_REQUIRED" if (blocked_count > 0 or human_review_count > 0) else "STRICT_ENFORCED",
        request_sha256=compute_sha256(original_request),
        total_extracted_items=len(validated),
        evidence_supported_count=evidence_supported,
        confirmed_verified_count=confirmed_verified,
        unclear_verified_count=unclear_verified,
        missing_decisions_count=missing_count,
        unverified_requirements_count=unverified_count,
        blocked_assumptions_count=blocked_count,
        human_review_required_count=human_review_count,
        rules_enforced=FIREWALL_RULES,
        audit_log=audit_log,
    )
    return validated, report
