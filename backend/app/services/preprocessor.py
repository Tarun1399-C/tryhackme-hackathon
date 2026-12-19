"""Input preservation, SHA-256 integrity hashing, and span-aware sentence segmentation."""

import hashlib
import re
from typing import List, Optional, Tuple

from app.schemas import StatementSpan


def compute_sha256(text: str) -> str:
    """Compute immutable SHA-256 fingerprint of the original client request."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def segment_statements(original_request: str) -> List[StatementSpan]:
    """Segment the original request into individual statements while preserving exact character offsets."""
    spans: List[StatementSpan] = []
    # Split on newlines, bullet points, or sentence boundaries (. ! ?) followed by whitespace
    pattern = re.compile(r"[^\n.!?]+(?:[.!?]+|\n|$)")
    idx = 1
    for match in pattern.finditer(original_request):
        raw_chunk = match.group(0)
        stripped = raw_chunk.strip()
        if not stripped or len(stripped) < 3:
            continue
        leading_ws = len(raw_chunk) - len(raw_chunk.lstrip())
        trailing_ws = len(raw_chunk) - len(raw_chunk.rstrip())
        start = match.start() + leading_ws
        end = match.end() - trailing_ws
        # Clean leading bullet markers only for display? Keep exact slice for traceability!
        exact_slice = original_request[start:end]
        spans.append(
            StatementSpan(
                id=f"STMT-{idx:02d}",
                index=idx,
                text=exact_slice,
                span_start=start,
                span_end=end,
            )
        )
        idx += 1

    if not spans and original_request.strip():
        stripped = original_request.strip()
        start = original_request.find(stripped)
        spans.append(
            StatementSpan(
                id="STMT-01",
                index=1,
                text=stripped,
                span_start=start,
                span_end=start + len(stripped),
            )
        )
    return spans


def _normalize_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def find_evidence_span(
    original_request: str,
    candidate_phrase: Optional[str],
) -> Tuple[bool, Optional[int], Optional[int], float, Optional[str]]:
    """
    Independently verify whether candidate_phrase is genuinely grounded in original_request.

    Returns:
        (found, span_start, span_end, grounding_score, matched_exact_substring)
    """
    if not candidate_phrase or not candidate_phrase.strip():
        return False, None, None, 0.0, None

    phrase = candidate_phrase.strip().strip('"').strip("'").strip("“”")
    if len(phrase) < 3:
        return False, None, None, 0.0, None

    # 1. Exact substring match
    idx = original_request.find(phrase)
    if idx != -1:
        return True, idx, idx + len(phrase), 1.0, original_request[idx : idx + len(phrase)]

    # 2. Case-insensitive exact match
    lower_orig = original_request.lower()
    lower_phrase = phrase.lower()
    idx_ci = lower_orig.find(lower_phrase)
    if idx_ci != -1:
        return True, idx_ci, idx_ci + len(phrase), 0.98, original_request[idx_ci : idx_ci + len(phrase)]

    # 3. Whitespace/punctuation-flexible regex match
    words = re.findall(r"[A-Za-z0-9']+", phrase)
    if len(words) >= 2:
        flexible_pattern = r"\W+".join(re.escape(w) for w in words)
        m = re.search(flexible_pattern, original_request, flags=re.IGNORECASE)
        if m:
            return True, m.start(), m.end(), 0.93, original_request[m.start() : m.end()]

    # 4. Token-overlap check against segmented statements (prevents hallucinated phrases passing)
    if len(words) >= 3:
        phrase_tokens = set(w.lower() for w in words if len(w) > 2)
        if phrase_tokens:
            best_score = 0.0
            best_stmt: Optional[StatementSpan] = None
            for stmt in segment_statements(original_request):
                stmt_tokens = set(w.lower() for w in re.findall(r"[A-Za-z0-9']+", stmt.text) if len(w) > 2)
                if not stmt_tokens:
                    continue
                overlap = len(phrase_tokens & stmt_tokens) / len(phrase_tokens)
                if overlap > best_score:
                    best_score = overlap
                    best_stmt = stmt
            if best_stmt and best_score >= 0.82:
                return True, best_stmt.span_start, best_stmt.span_end, round(best_score, 2), best_stmt.text

    return False, None, None, 0.0, None
