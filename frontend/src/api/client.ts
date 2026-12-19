import type {
  AnalysisResponse,
  ApprovalStatusType,
  DemoSample,
  FirewallProbeResponse,
  ProjectBriefDocument,
  ProjectDetail,
  ProjectSummary,
} from "../types/briefready";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (typeof data.detail === "string") {
        errorMessage = data.detail;
      } else if (Array.isArray(data.detail)) {
        errorMessage = data.detail.map((d: { msg?: string }) => d.msg || "Validation error").join("; ");
      }
    } catch {
      // keep default message
    }
    throw new Error(errorMessage);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

export const briefReadyApi = {
  health: () =>
    apiRequest<{
      status: string;
      live_ai_configured: boolean;
      default_mode: string;
      max_request_chars: number;
      setup_instructions?: string | null;
    }>("/api/health"),

  getSamples: () => apiRequest<{ samples: DemoSample[] }>("/api/samples"),

  analyze: (
    request_text: string,
    project_title?: string,
    prefer_ai = true,
    require_live_ai = false
  ) =>
    apiRequest<AnalysisResponse>("/api/analyze", {
      method: "POST",
      body: JSON.stringify({ request_text, project_title, prefer_ai, require_live_ai }),
    }),

  recalculate: (payload: {
    project_title: string;
    domain_type: string;
    domain_label: string;
    analysis_mode: "ai_live" | "deterministic_demo";
    analysis_mode_notice: string;
    original_request: string;
    statements: AnalysisResponse["statements"];
    requirements: AnalysisResponse["requirements"];
    ambiguities: AnalysisResponse["ambiguities"];
    conflicts: AnalysisResponse["conflicts"];
    questions: AnalysisResponse["questions"];
    approval_status: ApprovalStatusType;
    existing_deliverables?: ProjectBriefDocument["deliverables"];
  }) =>
    apiRequest<AnalysisResponse>("/api/recalculate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  probeFirewall: (payload: {
    original_request: string;
    candidate_title: string;
    candidate_description: string;
    claimed_classification: string;
    claimed_source_phrase?: string | null;
    claimed_confidence?: number;
    is_ai_suggestion?: boolean;
  }) =>
    apiRequest<FirewallProbeResponse>("/api/firewall/verify", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listProjects: () => apiRequest<ProjectSummary[]>("/api/projects"),

  saveProject: (payload: {
    title: string;
    domain_type: string;
    original_request: string;
    analysis: AnalysisResponse;
    brief: ProjectBriefDocument;
    idempotency_key?: string;
  }) =>
    apiRequest<ProjectDetail>("/api/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getProject: (id: string) => apiRequest<ProjectDetail>(`/api/projects/${id}`),

  updateProject: (
    id: string,
    payload: {
      title?: string;
      updated_request?: string;
      analysis?: AnalysisResponse;
      brief?: ProjectBriefDocument;
    }
  ) =>
    apiRequest<ProjectDetail>(`/api/projects/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  approveProject: (
    id: string,
    payload: { approval_status: ApprovalStatusType; reviewer_name: string; notes?: string }
  ) =>
    apiRequest<ProjectDetail>(`/api/projects/${id}/approve`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteProject: (id: string) =>
    apiRequest<void>(`/api/projects/${id}`, {
      method: "DELETE",
    }),

  exportTxtBlob: async (brief: ProjectBriefDocument): Promise<Blob> => {
    const response = await fetch(`${API_BASE}/api/export/txt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(brief),
    });
    if (!response.ok) throw new Error("Failed to export TXT brief");
    return response.blob();
  },

  exportPdfBlob: async (brief: ProjectBriefDocument): Promise<Blob> => {
    const response = await fetch(`${API_BASE}/api/export/pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(brief),
    });
    if (!response.ok) throw new Error("Failed to export PDF brief");
    return response.blob();
  },
};
