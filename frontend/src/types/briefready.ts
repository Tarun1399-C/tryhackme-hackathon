export type ClassificationType =
  | "confirmed"
  | "unclear"
  | "missing"
  | "blocked_assumption"
  | "ai_suggestion";

export type ValidationStatusType =
  | "VERIFIED_EXPLICIT"
  | "VERIFIED_AMBIGUOUS"
  | "VERIFIED_MISSING_GAP"
  | "BLOCKED_NO_EVIDENCE"
  | "BLOCKED_AI_SUGGESTION"
  | "FLAGGED_LOW_CONFIDENCE";

export type PriorityLevel = "CRITICAL" | "IMPORTANT" | "OPTIONAL";

export type ApprovalStatusType =
  | "Draft"
  | "In Review"
  | "Approved with Open Questions"
  | "Ready for Kickoff";

export interface DemoSample {
  id: string;
  title: string;
  domain: string;
  badge: string;
  summary: string;
  request_text: string;
}

export interface StatementSpan {
  id: string;
  index: number;
  text: string;
  span_start: number;
  span_end: number;
}

export interface ExtractedRequirement {
  id: string;
  category: string;
  title: string;
  description: string;
  source_phrase: string | null;
  span_start: number | null;
  span_end: number | null;
  classification: ClassificationType;
  claimed_classification?: ClassificationType | null;
  evidence_validation: ValidationStatusType;
  explanation: string;
  confidence: number;
  requires_human_review: boolean;
  is_ai_suggestion: boolean;
  human_override_note?: string | null;
  impact_areas: string[];
}

export interface AmbiguityItem {
  id: string;
  phrase: string;
  context_sentence: string;
  span_start: number | null;
  span_end: number | null;
  reason: string;
  interpretations: string[];
  clarification_question: string;
  linked_requirement_id?: string | null;
}

export interface ConflictItem {
  id: string;
  title: string;
  statement_a: string;
  statement_a_span?: number[] | null;
  statement_b: string;
  statement_b_span?: number[] | null;
  conflict_explanation: string;
  severity: "HIGH" | "MEDIUM";
  resolution_question: string;
}

export interface DependencyNodeData {
  id: string;
  label: string;
  node_type: "decision" | "component" | "confirmed" | "conflict";
  status: "confirmed" | "unclear" | "missing" | "potential_impact" | "conflict";
  priority?: PriorityLevel | null;
  description: string;
  affected_by: string[];
  affects: string[];
  source_phrase?: string | null;
  linked_question_id?: string | null;
  position: { x: number; y: number };
}

export interface DependencyEdgeData {
  id: string;
  source: string;
  target: string;
  label: string;
  edge_type: "blocks" | "impacts" | "supports" | "conflicts";
  animated: boolean;
}

export interface DependencyGraphData {
  nodes: DependencyNodeData[];
  edges: DependencyEdgeData[];
  summary: string;
}

export interface QuestionImpactScore {
  scope_impact: number;
  design_impact: number;
  development_impact: number;
  delivery_impact: number;
  total_score: number;
}

export interface ClarificationQuestion {
  id: string;
  question: string;
  priority: PriorityLevel;
  priority_reason: string;
  impact_score?: QuestionImpactScore;
  impact_areas: string[];
  category: string;
  linked_item_id?: string | null;
  source_context?: string | null;
  is_custom: boolean;
  is_answered: boolean;
  answer_note?: string | null;
}

export interface FirewallAuditEntry {
  item_id: string;
  title: string;
  claimed_classification: string;
  final_classification: string;
  validation_status: ValidationStatusType;
  source_phrase_checked?: string | null;
  grounding_score: number;
  span_found: boolean;
  rule_triggered: string;
  explanation: string;
}

export interface FirewallReport {
  validation_status: "STRICT_ENFORCED" | "REVIEW_REQUIRED";
  request_sha256: string;
  total_extracted_items: number;
  evidence_supported_count: number;
  confirmed_verified_count: number;
  unclear_verified_count: number;
  missing_decisions_count: number;
  unverified_requirements_count: number;
  blocked_assumptions_count: number;
  human_review_required_count: number;
  rules_enforced: string[];
  audit_log: FirewallAuditEntry[];
}

export interface ReadinessBreakdown {
  confirmed_ratio_points: number;
  critical_blocker_penalty: number;
  conflict_penalty: number;
  ambiguity_penalty: number;
  firewall_unverified_penalty: number;
  score_cap_applied?: number | null;
  cap_reason?: string | null;
}

export interface ReadinessReport {
  score: number;
  status: "NOT_READY" | "NEEDS_CLARIFICATION" | "READY_FOR_REVIEW" | "READY";
  status_label: string;
  confirmed_count: number;
  unclear_count: number;
  missing_count: number;
  conflicts_count: number;
  critical_questions_count: number;
  pending_human_approvals_count: number;
  summary_explanation: string;
  blocking_factors: string[];
  breakdown: ReadinessBreakdown;
}

export interface DeliverableItem {
  id: string;
  title: string;
  status: "Confirmed" | "Pending Client Confirmation" | "Unclear";
  source_phrase?: string | null;
  checked: boolean;
  notes?: string | null;
}

export interface ProjectBriefDocument {
  project_title: string;
  domain_type: string;
  generated_at: string;
  approval_status: ApprovalStatusType;
  overview: string;
  original_client_request: string;
  objectives: string[];
  confirmed_requirements: string[];
  functional_requirements?: string[];
  non_functional_requirements?: string[];
  deliverables: DeliverableItem[];
  constraints: string[];
  deadlines?: string[];
  responsibilities: string[];
  unclear_requirements: string[];
  missing_decisions: string[];
  clarification_questions: string[];
  unresolved_conflicts: string[];
  pending_approvals: string[];
}

export interface AnalysisResponse {
  project_title: string;
  domain_type: string;
  domain_label: string;
  analysis_mode: "ai_live" | "deterministic_demo";
  analysis_mode_notice: string;
  original_request: string;
  request_sha256: string;
  analyzed_at: string;
  statements: StatementSpan[];
  requirements: ExtractedRequirement[];
  ambiguities: AmbiguityItem[];
  conflicts: ConflictItem[];
  dependency_graph: DependencyGraphData;
  questions: ClarificationQuestion[];
  firewall: FirewallReport;
  readiness: ReadinessReport;
  brief: ProjectBriefDocument;
}

export interface ProjectSummary {
  id: string;
  title: string;
  domain_type: string;
  analysis_mode: string;
  readiness_score: number;
  readiness_status: string;
  approval_status: string;
  approved_by?: string | null;
  confirmed_count: number;
  unclear_count: number;
  missing_count: number;
  conflicts_count: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectRevisionSummary {
  id: string;
  version_number: number;
  request_text: string;
  request_sha256: string;
  readiness_score: number;
  confirmed_count: number;
  unclear_count: number;
  missing_count: number;
  conflicts_count: number;
  created_at: string;
}

export interface ProjectDetail {
  id: string;
  title: string;
  domain_type: string;
  original_request: string;
  updated_request?: string | null;
  request_sha256: string;
  analysis_mode: string;
  readiness_score: number;
  readiness_status: string;
  approval_status: ApprovalStatusType;
  approved_by?: string | null;
  approved_at?: string | null;
  approval_notes?: string | null;
  analysis: AnalysisResponse;
  brief: ProjectBriefDocument;
  revisions: ProjectRevisionSummary[];
  created_at: string;
  updated_at: string;
}

export interface FirewallProbeResponse {
  requirement: ExtractedRequirement;
  audit: FirewallAuditEntry;
  firewall_blocked: boolean;
}
