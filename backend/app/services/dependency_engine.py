"""Dynamic Requirement Dependency Intelligence Engine generating React Flow graphs from real analysis data."""

import re
from typing import Dict, List, Set

from app.schemas import (
    ClarificationQuestion,
    ConflictItem,
    DependencyEdge,
    DependencyGraphData,
    DependencyNode,
    ExtractedRequirement,
)


COMPONENT_IMPACT_RULES: List[Dict] = [
    {
        "match_keywords": ["customer account", "guest checkout", "authentication", "login", "sso", "rbac", "user roles", "access control"],
        "components": [
            ("Registration & Onboarding", "User signup/provisioning flow depends on whether accounts or SSO are required."),
            ("Login & Session Auth", "JWT/OAuth/SSO session architecture cannot be designed until login rules are confirmed."),
            ("User Profiles", "Profile schema and editable account settings depend on authentication decisions."),
            ("Access Control (RBAC)", "Endpoint permissions and role boundaries depend on confirmed user role definitions."),
            ("Database Architecture", "User/Role foreign keys across core tables depend on identity model."),
        ],
    },
    {
        "match_keywords": ["payment", "stripe", "razorpay", "paypal", "checkout", "fee", "refund", "return"],
        "components": [
            ("Checkout & Billing UI", "Payment form steps, currency display, and coupon/tax fields depend on payment rules."),
            ("Payment Gateway Webhook", "Server-side payment verification and idempotency depend on chosen gateway API."),
            ("Order / Fee Confirmation", "Receipt generation and status transitions depend on online vs. offline payment."),
            ("Security & PCI Compliance", "Tokenization and sensitive payment handling scope depend on gateway integration."),
        ],
    },
    {
        "match_keywords": ["delivery", "shipping", "courier", "tracking"],
        "components": [
            ("Order Tracking View", "Live carrier status vs. manual tracking updates depend on delivery partner choice."),
            ("Shipping Rate Calculator", "Checkout total calculation depends on flat-rate vs. carrier API shipping."),
            ("Admin Fulfillment Flow", "Label printing and dispatch workflows depend on logistics integration."),
        ],
    },
    {
        "match_keywords": ["cms", "content", "catalog", "product data", "case studies", "copywriting"],
        "components": [
            ("Admin Content CMS", "Whether to build CRUD editors or static templates depends on self-edit requirements."),
            ("Media Storage & CDN", "Image upload pipeline and optimization depend on asset ownership."),
            ("UI Layout & Templates", "Card density and text limits depend on actual client copy/assets."),
        ],
    },
    {
        "match_keywords": ["attendance", "grading", "cgpa", "gpa", "academic", "legacy", "migration"],
        "components": [
            ("Attendance Engine", "Manual vs. QR/biometric capture alters API and frontend hardware integrations."),
            ("Grading & Transcripts", "GPA/CGPA calculation logic cannot be coded without exact institutional formula."),
            ("Data Migration Pipeline", "CSV/legacy DB import scripts depend on existing data formats."),
        ],
    },
    {
        "match_keywords": ["hosting", "on-premise", "cloud", "scalable", "deployment", "fast", "performance", "mobile", "responsive"],
        "components": [
            ("Deployment Infrastructure", "Cloud vs. campus hosting dictates containerization, CI/CD, and DB hosting."),
            ("Caching & CDN Layer", "Performance SLAs determine caching, indexing, and asset delivery strategy."),
            ("Responsive UI & QA Matrix", "Mobile/tablet breakpoint engineering depends on confirmed device support."),
        ],
    },
    {
        "match_keywords": ["budget", "deadline", "timeline", "asap", "soon"],
        "components": [
            ("MVP Feature Scope", "Timeline and budget boundaries dictate which modules ship in Phase 1 vs. Phase 2."),
            ("Sprint & QA Schedule", "Testing depth and launch milestones depend on confirmed target dates."),
        ],
    },
]


def _match_components(req: ExtractedRequirement) -> List[tuple[str, str]]:
    text = f"{req.title} {req.description} {' '.join(req.impact_areas)}".lower()
    matched: List[tuple[str, str]] = []
    seen: Set[str] = set()
    for rule in COMPONENT_IMPACT_RULES:
        if any(kw in text for kw in rule["match_keywords"]):
            for comp_name, comp_desc in rule["components"]:
                if comp_name not in seen:
                    seen.add(comp_name)
                    matched.append((comp_name, comp_desc))
    if not matched and req.impact_areas:
        for area in req.impact_areas[:3]:
            comp_name = f"{area} Module"
            if comp_name not in seen:
                seen.add(comp_name)
                matched.append((comp_name, f"Implementation details in {area} depend on resolving '{req.title}'."))
    if not matched:
        matched.append(("Core System Architecture", f"Requires clarification on '{req.title}' before locking design."))
    return matched[:5]


def build_dependency_graph(
    requirements: List[ExtractedRequirement],
    conflicts: List[ConflictItem],
    questions: List[ClarificationQuestion],
) -> DependencyGraphData:
    """
    Build an interactive dependency graph directly from actual analysis results.
    Clearly separates Confirmed Requirements from Critical Missing/Unclear Decisions and Potentially Affected Components.
    """
    nodes: List[DependencyNode] = []
    edges: List[DependencyEdge] = []

    q_by_item: Dict[str, ClarificationQuestion] = {
        q.linked_item_id: q for q in questions if q.linked_item_id
    }

    unresolved = [
        r for r in requirements
        if r.classification in ("missing", "unclear", "blocked_assumption")
    ][:7]
    confirmed = [
        r for r in requirements
        if r.classification == "confirmed"
    ][:5]

    component_nodes: Dict[str, DependencyNode] = {}
    decision_nodes: List[DependencyNode] = []

    # Column 1 (x=60): Confirmed Requirements
    for i, req in enumerate(confirmed):
        node_id = f"node-{req.id}"
        nodes.append(
            DependencyNode(
                id=node_id,
                label=req.title[:38] + ("..." if len(req.title) > 38 else ""),
                node_type="confirmed",
                status="confirmed",
                description=req.description,
                source_phrase=req.source_phrase,
                position={"x": 40, "y": 50 + i * 125},
            )
        )

    # Column 2 (x=400): Unresolved Decisions & Conflicts
    y_cursor = 40
    for req in unresolved:
        q = q_by_item.get(req.id)
        priority = q.priority if q else ("CRITICAL" if req.classification == "missing" else "IMPORTANT")
        node_id = f"node-{req.id}"
        matched_comps = _match_components(req)
        affects_names = [c[0] for c in matched_comps]

        d_node = DependencyNode(
            id=node_id,
            label=req.title[:40] + ("..." if len(req.title) > 40 else ""),
            node_type="decision",
            status=req.classification if req.classification in ("unclear", "missing") else "unclear",
            priority=priority,
            description=req.explanation or req.description,
            affects=affects_names,
            source_phrase=req.source_phrase,
            linked_question_id=q.id if q else None,
            position={"x": 380, "y": y_cursor},
        )
        decision_nodes.append(d_node)
        nodes.append(d_node)

        for comp_name, comp_desc in matched_comps:
            comp_id = "comp-" + re.sub(r"[^a-z0-9]+", "-", comp_name.lower()).strip("-")
            if comp_id not in component_nodes:
                component_nodes[comp_id] = DependencyNode(
                    id=comp_id,
                    label=comp_name,
                    node_type="component",
                    status="potential_impact",
                    priority=priority,
                    description=f"Potentially affected component (not yet confirmed in scope): {comp_desc}",
                    affected_by=[req.title],
                    position={"x": 760, "y": 0},
                )
            else:
                if req.title not in component_nodes[comp_id].affected_by:
                    component_nodes[comp_id].affected_by.append(req.title)
                if priority == "CRITICAL":
                    component_nodes[comp_id].priority = "CRITICAL"

            edges.append(
                DependencyEdge(
                    id=f"edge-{node_id}-{comp_id}",
                    source=node_id,
                    target=comp_id,
                    label="blocks design" if priority == "CRITICAL" else "may affect",
                    edge_type="blocks" if priority == "CRITICAL" else "impacts",
                    animated=(priority == "CRITICAL"),
                )
            )

        # Link related confirmed requirements to unresolved decisions when keywords overlap
        req_tokens = set(re.findall(r"[a-z]{4,}", f"{req.title} {req.description}".lower()))
        for c_req in confirmed:
            c_tokens = set(re.findall(r"[a-z]{4,}", f"{c_req.title} {c_req.description}".lower()))
            if req_tokens & c_tokens:
                edges.append(
                    DependencyEdge(
                        id=f"edge-conf-{c_req.id}-{req.id}",
                        source=f"node-{c_req.id}",
                        target=node_id,
                        label="depends on",
                        edge_type="supports",
                        animated=False,
                    )
                )

        y_cursor += 125

    for conf in conflicts[:3]:
        c_id = f"node-{conf.id}"
        c_node = DependencyNode(
            id=c_id,
            label=f"Conflict: {conf.title[:32]}",
            node_type="conflict",
            status="conflict",
            priority="CRITICAL",
            description=conf.conflict_explanation,
            affects=["Scope Alignment", "Architecture Sign-off"],
            source_phrase=f"\"{conf.statement_a}\" vs \"{conf.statement_b}\"",
            position={"x": 380, "y": y_cursor},
        )
        nodes.append(c_node)
        y_cursor += 125

        comp_id = "comp-scope-alignment"
        if comp_id not in component_nodes:
            component_nodes[comp_id] = DependencyNode(
                id=comp_id,
                label="Architecture & Scope Sign-off",
                node_type="component",
                status="potential_impact",
                priority="CRITICAL",
                description="Blocked until contradictory client statements are resolved.",
                affected_by=[conf.title],
                position={"x": 760, "y": 0},
            )
        edges.append(
            DependencyEdge(
                id=f"edge-{c_id}-{comp_id}",
                source=c_id,
                target=comp_id,
                label="conflict blocks",
                edge_type="conflicts",
                animated=True,
            )
        )

    # Position Column 3 (x=760): Potentially Affected Components
    for idx, comp_node in enumerate(component_nodes.values()):
        comp_node.position = {"x": 760, "y": 40 + idx * 110}
        nodes.append(comp_node)

    summary = (
        f"Mapped {len(decision_nodes)} unresolved decision(s) and {len(conflicts)} conflict(s) "
        f"to {len(component_nodes)} potentially affected system component(s), alongside {len(confirmed)} confirmed requirement(s)."
    )
    return DependencyGraphData(nodes=nodes, edges=edges, summary=summary)
