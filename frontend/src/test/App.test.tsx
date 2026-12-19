import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";

const mockSamples = [
  {
    id: "sample-ecommerce",
    title: "UrbanCraft E-Commerce Store",
    domain: "E-Commerce Website",
    badge: "Demonstration Sample",
    summary: "Showcases missing payment/shipping decisions and auth conflict.",
    request_text:
      "We need an online shopping website with a Product Catalog, Shopping Cart, and Order History. We don't need login. Make it modern and fast.",
  },
];

const mockAnalysisResponse = {
  project_title: "UrbanCraft E-Commerce Store",
  domain_type: "ecommerce",
  domain_label: "E-Commerce & Retail Web Application",
  analysis_mode: "deterministic_demo",
  analysis_mode_notice:
    "Deterministic Demo Mode (No external LLM API key configured; running local NLP extraction + Independent Assumption Firewall)",
  original_request: mockSamples[0].request_text,
  request_sha256: "abc123def4567890abc123def4567890abc123def4567890abc123def4567890",
  analyzed_at: "2026-12-16T18:00:00Z",
  statements: [
    {
      id: "STMT-01",
      index: 1,
      text: "We need an online shopping website with a Product Catalog, Shopping Cart, and Order History.",
      span_start: 0,
      span_end: 90,
    },
  ],
  requirements: [
    {
      id: "REQ-01",
      category: "feature",
      title: "Product Catalog & Shopping Cart",
      description:
        "We need an online shopping website with a Product Catalog, Shopping Cart, and Order History.",
      source_phrase:
        "We need an online shopping website with a Product Catalog, Shopping Cart, and Order History.",
      span_start: 0,
      span_end: 90,
      classification: "confirmed",
      claimed_classification: "confirmed",
      evidence_validation: "VERIFIED_EXPLICIT",
      explanation: "Explicitly stated by the client in statement STMT-01.",
      confidence: 0.88,
      requires_human_review: false,
      is_ai_suggestion: false,
      impact_areas: ["Feature"],
    },
    {
      id: "REQ-02",
      category: "integration",
      title: "Payment Gateway & Supported Methods",
      description: "No specific payment provider is confirmed.",
      source_phrase: null,
      span_start: null,
      span_end: null,
      classification: "missing",
      claimed_classification: "missing",
      evidence_validation: "VERIFIED_MISSING_GAP",
      explanation: "Missing decision detected: payment gateway is unconfirmed.",
      confidence: 0.92,
      requires_human_review: false,
      is_ai_suggestion: false,
      impact_areas: ["Checkout Design", "Payment Integration"],
    },
  ],
  ambiguities: [
    {
      id: "AMB-01",
      phrase: "modern",
      context_sentence: "Make it modern and fast.",
      span_start: 118,
      span_end: 124,
      reason: "'Modern' is a subjective aesthetic term.",
      interpretations: ["Minimal design", "Dark mode"],
      clarification_question: "What visual references define 'modern' for you?",
      linked_requirement_id: "REQ-01",
    },
  ],
  conflicts: [
    {
      id: "CONF-01",
      title: "Authentication vs. User-Specific Features Conflict",
      statement_a: "We don't need login.",
      statement_b: "Order History.",
      conflict_explanation: "Order history requires knowing which user is logged in.",
      severity: "HIGH",
      resolution_question: "Do customers need accounts to view order history?",
    },
  ],
  dependency_graph: {
    nodes: [
      {
        id: "node-REQ-02",
        label: "Payment Gateway & Supported Methods",
        node_type: "decision",
        status: "missing",
        priority: "CRITICAL",
        description: "Payment provider unconfirmed.",
        affected_by: [],
        affects: ["Checkout & Billing UI"],
        linked_question_id: "Q-01",
        position: { x: 380, y: 40 },
      },
    ],
    edges: [],
    summary: "Mapped 1 unresolved decision.",
  },
  questions: [
    {
      id: "Q-01",
      question: "Which payment gateway must be supported?",
      priority: "CRITICAL",
      priority_reason: "Dictates checkout architecture and PCI compliance.",
      impact_score: {
        scope_impact: 8,
        design_impact: 6,
        development_impact: 9,
        delivery_impact: 8,
        total_score: 31,
      },
      impact_areas: ["Architecture & Security"],
      category: "Missing: Integration",
      linked_item_id: "REQ-02",
      is_custom: false,
      is_answered: false,
    },
  ],
  firewall: {
    validation_status: "STRICT_ENFORCED",
    request_sha256: "abc123def4567890",
    total_extracted_items: 2,
    evidence_supported_count: 1,
    confirmed_verified_count: 1,
    unclear_verified_count: 0,
    missing_decisions_count: 1,
    unverified_requirements_count: 0,
    blocked_assumptions_count: 0,
    human_review_required_count: 0,
    rules_enforced: ["RULE 1: Confirmed requirements must be explicitly grounded."],
    audit_log: [
      {
        item_id: "REQ-01",
        title: "Product Catalog & Shopping Cart",
        claimed_classification: "confirmed",
        final_classification: "confirmed",
        validation_status: "VERIFIED_EXPLICIT",
        source_phrase_checked: "Product Catalog",
        grounding_score: 1.0,
        span_found: true,
        rule_triggered: "RULE 1 (Verified Explicit Evidence)",
        explanation: "Verified explicitly.",
      },
    ],
  },
  readiness: {
    score: 38,
    status: "NOT_READY",
    status_label: "Not Ready to Begin",
    confirmed_count: 1,
    unclear_count: 0,
    missing_count: 1,
    conflicts_count: 1,
    critical_questions_count: 1,
    pending_human_approvals_count: 1,
    summary_explanation:
      "Your project is not ready to begin because Payment Gateway & Supported Methods remain unresolved.",
    blocking_factors: ["Payment Gateway & Supported Methods"],
    breakdown: {
      confirmed_ratio_points: 42,
      critical_blocker_penalty: 12,
      conflict_penalty: 15,
      ambiguity_penalty: 0,
      firewall_unverified_penalty: 0,
      score_cap_applied: 54,
      cap_reason: "Critical decisions remain open.",
    },
  },
  brief: {
    project_title: "UrbanCraft E-Commerce Store",
    domain_type: "E-Commerce & Retail Web Application",
    generated_at: "2026-12-16T18:00:00Z",
    approval_status: "Draft",
    overview: "Evidence-backed project brief for UrbanCraft.",
    original_client_request: mockSamples[0].request_text,
    objectives: ["Deliver verified e-commerce scope."],
    confirmed_requirements: ["[REQ-01] Product Catalog & Shopping Cart"],
    functional_requirements: ["[REQ-01] Product Catalog & Shopping Cart"],
    non_functional_requirements: ["Performance & security: Pending Client Confirmation."],
    deliverables: [
      {
        id: "DEL-01",
        title: "Product Catalog & Shopping Cart",
        status: "Confirmed",
        checked: true,
      },
    ],
    constraints: ["Pending Client Confirmation"],
    deadlines: ["Exact Project Launch Date: Pending Client Confirmation."],
    responsibilities: ["Pending Client Confirmation"],
    unclear_requirements: ["None"],
    missing_decisions: ["[REQ-02] Payment Gateway: Pending Client Confirmation"],
    clarification_questions: ["[Q-01 | CRITICAL] Which payment gateway must be supported?"],
    unresolved_conflicts: ["[CONF-01] Auth vs Order History"],
    pending_approvals: ["Human Brief Review & Sign-Off: Pending Reviewer Approval"],
  },
};

describe("BriefReady Round 3 Emerald Workspace", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/samples")) {
        return new Response(JSON.stringify({ samples: mockSamples }), { status: 200 });
      }
      if (url.includes("/api/health")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            live_ai_configured: false,
            default_mode: "deterministic_demo",
            max_request_chars: 25000,
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/projects")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.includes("/api/recalculate") && init?.body) {
        const body = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({
            ...mockAnalysisResponse,
            requirements: body.requirements || mockAnalysisResponse.requirements,
            questions: body.questions || mockAnalysisResponse.questions,
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/analyze")) {
        return new Response(JSON.stringify(mockAnalysisResponse), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    }) as typeof fetch;
  });

  it("renders overview in dark-emerald/light shell and navigates to workspace", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      screen.getByText(/Don't build on what you assume\./i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Start Analysing/i }));
    expect(
      screen.getByPlaceholderText(/Paste the raw client email/i)
    ).toBeInTheDocument();

    // Mobile drawer toggle button exists & works
    await user.click(screen.getByRole("button", { name: /Toggle navigation menu/i }));
    expect(screen.getAllByText("Decision Priority").length).toBeGreaterThanOrEqual(2);
  });

  it("validates empty input, runs analysis, navigates all modules, and preserves state on refresh", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    await user.click(screen.getByRole("button", { name: /Start Analysing/i }));

    // Empty input validation
    await user.click(screen.getByRole("button", { name: /Analyse Request/i }));
    expect(
      screen.getByText(/Please enter at least 15 characters/i)
    ).toBeInTheDocument();

    // Load sample and run analysis
    await waitFor(() => {
      expect(screen.getByText("UrbanCraft E-Commerce Store")).toBeInTheDocument();
    });
    await user.click(screen.getByText("UrbanCraft E-Commerce Store"));

    await waitFor(() => {
      expect(screen.getByText("38%")).toBeInTheDocument();
      expect(screen.getAllByText(/Not Ready to Begin/i).length).toBeGreaterThanOrEqual(1);
    });

    // Navigate to Assumption Firewall via dark emerald sidebar
    await user.click(screen.getAllByRole("button", { name: /Assumption Firewall/i })[0]);
    expect(screen.getByText(/Live Assumption Firewall Probe/i)).toBeInTheDocument();

    // Navigate to Decision Priority & verify explainable scoring + add custom question
    await user.click(screen.getAllByRole("button", { name: /Decision Priority/i })[0]);
    expect(screen.getByText(/Impact: 31\/40/i)).toBeInTheDocument();

    const customInput = screen.getByPlaceholderText(/Add a custom client clarification question/i);
    await user.type(customInput, "Do you need multi-currency checkout?");
    await user.click(screen.getByRole("button", { name: /Add Question/i }));
    await waitFor(() => {
      expect(screen.getByText("Do you need multi-currency checkout?")).toBeInTheDocument();
    });

    // Navigate to Project Brief & Export and verify Functional/Non-Functional/Deadlines
    await user.click(screen.getAllByRole("button", { name: /Project Brief & Export/i })[0]);
    expect(screen.getByText(/5\. Functional Requirements/i)).toBeInTheDocument();
    expect(screen.getByText(/6\. Non-Functional Requirements/i)).toBeInTheDocument();
    expect(screen.getByText(/9\. Deadlines/i)).toBeInTheDocument();

    // Simulate page refresh (unmount & remount) -> sessionStorage preserves active analysis!
    unmount();
    render(<App />);
    expect(screen.getByText(/5\. Functional Requirements/i)).toBeInTheDocument();
  });
});
