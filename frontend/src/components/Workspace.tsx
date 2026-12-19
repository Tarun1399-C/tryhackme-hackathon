import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  Clock,
  FileText,
  GitBranch,
  HelpCircle,
  Home,
  Layers,
  Loader2,
  Menu,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { briefReadyApi } from "../api/client";
import type {
  AnalysisResponse,
  ApprovalStatusType,
  ClarificationQuestion,
  ClassificationType,
  DemoSample,
  ExtractedRequirement,
  ProjectBriefDocument,
  ProjectDetail,
  ProjectSummary,
} from "../types/briefready";
import { BriefEditorPanel } from "./BriefEditorPanel";
import { DependencyGraphPanel } from "./DependencyGraphPanel";
import { FirewallPanel } from "./FirewallPanel";
import { HistoryDrawer } from "./HistoryDrawer";
import { LandingPage } from "./LandingPage";
import { QuestionsPanel } from "./QuestionsPanel";
import { ReadinessOverview } from "./ReadinessOverview";
import { RequirementsPanel } from "./RequirementsPanel";
import { SourceHighlighter } from "./SourceHighlighter";

export type NavSection =
  | "overview"
  | "readiness"
  | "requirements"
  | "firewall"
  | "graph"
  | "questions"
  | "brief";

const STORAGE_KEY = "briefready_workspace_state_v3";

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `br-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface WorkspaceProps {
  initialSection?: NavSection;
}

export const Workspace: React.FC<WorkspaceProps> = ({
  initialSection = "overview",
}) => {
  const [samples, setSamples] = useState<DemoSample[]>([]);
  const [healthInfo, setHealthInfo] = useState<{
    live_ai_configured: boolean;
    setup_instructions?: string | null;
  } | null>(null);

  const [activeNav, setActiveNav] = useState<NavSection>(initialSection);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [projectTitle, setProjectTitle] = useState("");
  const [requestText, setRequestText] = useState("");
  const [requireLiveAi, setRequireLiveAi] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [selectedReq, setSelectedReq] = useState<ExtractedRequirement | null>(null);
  const [highlightedQuestionId, setHighlightedQuestionId] = useState<string | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [savedProjects, setSavedProjects] = useState<ProjectSummary[]>([]);
  const [activeProjectDetail, setActiveProjectDetail] = useState<ProjectDetail | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(makeIdempotencyKey);

  const inFlightAnalyzeRef = useRef(false);
  const inFlightSaveRef = useRef(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const refreshHistory = async () => {
    try {
      const list = await briefReadyApi.listProjects();
      setSavedProjects(list);
    } catch {
      // backend may be offline during isolated unit tests
    }
  };

  // Hydrate persisted session state on mount so page refresh never wipes active work
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.projectTitle) setProjectTitle(parsed.projectTitle);
        if (parsed.requestText) setRequestText(parsed.requestText);
        if (parsed.analysis) {
          setAnalysis(parsed.analysis);
          setSelectedReq(parsed.analysis.requirements?.[0] || null);
        }
        if (parsed.activeNav) setActiveNav(parsed.activeNav);
        if (parsed.activeProjectDetail) setActiveProjectDetail(parsed.activeProjectDetail);
        if (parsed.idempotencyKey) setIdempotencyKey(parsed.idempotencyKey);
      }
    } catch {
      // ignore storage errors
    }

    briefReadyApi
      .getSamples()
      .then((res) => setSamples(res.samples))
      .catch(() => {});

    briefReadyApi
      .health()
      .then((h) => setHealthInfo(h))
      .catch(() => {});

    refreshHistory();
  }, []);

  // Persist active state on every meaningful change
  useEffect(() => {
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          projectTitle,
          requestText,
          analysis,
          activeNav,
          activeProjectDetail,
          idempotencyKey,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [projectTitle, requestText, analysis, activeNav, activeProjectDetail, idempotencyKey]);

  const runAnalysis = async (
    textToAnalyze = requestText,
    titleToUse = projectTitle
  ) => {
    if (inFlightAnalyzeRef.current) return;
    setErrorMsg(null);
    if (textToAnalyze.trim().length < 15) {
      setErrorMsg("Please enter at least 15 characters describing the client request.");
      return;
    }

    inFlightAnalyzeRef.current = true;
    setAnalyzing(true);
    try {
      const result = await briefReadyApi.analyze(
        textToAnalyze,
        titleToUse.trim() || undefined,
        true,
        requireLiveAi
      );
      setAnalysis(result);
      setProjectTitle(result.project_title);
      setSelectedReq(result.requirements[0] || null);
      setIdempotencyKey(makeIdempotencyKey());
      setActiveNav("readiness");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      inFlightAnalyzeRef.current = false;
      setAnalyzing(false);
    }
  };

  const handleLoadSample = async (sample: DemoSample) => {
    setActiveProjectDetail(null);
    setProjectTitle(sample.title);
    setRequestText(sample.request_text);
    await runAnalysis(sample.request_text, sample.title);
  };

  // Closed-loop recalculation across Firewall, Dependency Graph, Priority Engine, Readiness & Brief
  const runClosedLoopRecalculation = async (
    nextReqs: ExtractedRequirement[],
    nextQuestions: ClarificationQuestion[],
    toastNotice?: string
  ) => {
    if (!analysis) return;
    setRecalculating(true);
    try {
      const recalculated = await briefReadyApi.recalculate({
        project_title: analysis.brief.project_title,
        domain_type: analysis.domain_type,
        domain_label: analysis.domain_label,
        analysis_mode: analysis.analysis_mode,
        analysis_mode_notice: analysis.analysis_mode_notice,
        original_request: analysis.original_request,
        statements: analysis.statements,
        requirements: nextReqs,
        ambiguities: analysis.ambiguities,
        conflicts: analysis.conflicts,
        questions: nextQuestions,
        approval_status: analysis.brief.approval_status,
        existing_deliverables: analysis.brief.deliverables,
      });
      setAnalysis(recalculated);
      const stillSelected = recalculated.requirements.find(
        (r) => r.id === selectedReq?.id
      );
      setSelectedReq(stillSelected || recalculated.requirements[0] || null);
      if (toastNotice) showToast(toastNotice);
    } catch {
      // Fallback local sync if backend recalculate is unavailable (e.g., mocked tests)
      setAnalysis({
        ...analysis,
        requirements: nextReqs,
        questions: nextQuestions,
        brief: {
          ...analysis.brief,
          clarification_questions: nextQuestions.map(
            (q) => `[${q.id} | ${q.priority}] ${q.question}`
          ),
        },
      });
      if (toastNotice) showToast(toastNotice);
    } finally {
      setRecalculating(false);
    }
  };

  const handleReclassifyRequirement = async (
    reqId: string,
    newClass: ClassificationType,
    note: string
  ) => {
    if (!analysis) return;
    const updatedReqs = analysis.requirements.map((r) => {
      if (r.id !== reqId) return r;
      if (newClass === "confirmed" && !r.source_phrase) {
        return r;
      }
      return {
        ...r,
        classification: newClass,
        requires_human_review: false,
        human_override_note: note,
      };
    });

    setRecalculating(true);
    try {
      const recalculated = await briefReadyApi.recalculate({
        project_title: analysis.brief.project_title,
        domain_type: analysis.domain_type,
        domain_label: analysis.domain_label,
        analysis_mode: analysis.analysis_mode,
        analysis_mode_notice: analysis.analysis_mode_notice,
        original_request: analysis.original_request,
        statements: analysis.statements,
        requirements: updatedReqs,
        ambiguities: analysis.ambiguities,
        conflicts: analysis.conflicts,
        questions: analysis.questions,
        approval_status: analysis.brief.approval_status,
        existing_deliverables: analysis.brief.deliverables,
      });
      setAnalysis(recalculated);
      const resultReq = recalculated.requirements.find((r) => r.id === reqId);
      setSelectedReq(resultReq || recalculated.requirements[0] || null);
      if (resultReq && resultReq.classification !== newClass) {
        showToast(
          `Assumption Firewall kept ${reqId} as ${resultReq.classification.toUpperCase()} (ambiguous or ungrounded phrase)`
        );
      } else {
        showToast(
          `${reqId} updated to ${newClass.toUpperCase()} — dependencies, priorities & brief recalculated`
        );
      }
    } catch {
      await runClosedLoopRecalculation(
        updatedReqs,
        analysis.questions,
        `${reqId} updated to ${newClass.toUpperCase()}`
      );
    } finally {
      setRecalculating(false);
    }
  };

  const handleEditRequirementText = async (
    reqId: string,
    title: string,
    description: string
  ) => {
    if (!analysis) return;
    const updatedReqs = analysis.requirements.map((r) =>
      r.id === reqId
        ? {
            ...r,
            title: title.trim() || r.title,
            description: description.trim() || r.description,
            human_override_note: "Edited by human reviewer (original evidence preserved)",
          }
        : r
    );
    await runClosedLoopRecalculation(
      updatedReqs,
      analysis.questions,
      `${reqId} updated with original evidence preserved`
    );
  };

  const handleUpdateQuestions = async (updatedQuestions: ClarificationQuestion[]) => {
    if (!analysis) return;
    await runClosedLoopRecalculation(analysis.requirements, updatedQuestions);
  };

  const handleUpdateBrief = (updatedBrief: ProjectBriefDocument) => {
    if (!analysis) return;
    setAnalysis({
      ...analysis,
      project_title: updatedBrief.project_title,
      brief: updatedBrief,
    });
  };

  const handleSaveProject = async () => {
    if (!analysis || inFlightSaveRef.current) return;
    inFlightSaveRef.current = true;
    setSaving(true);
    setErrorMsg(null);
    try {
      if (activeProjectDetail) {
        const updated = await briefReadyApi.updateProject(activeProjectDetail.id, {
          title: analysis.brief.project_title,
          updated_request: requestText,
          analysis,
          brief: analysis.brief,
        });
        setActiveProjectDetail(updated);
        showToast("Project changes & revision saved to SQLite");
      } else {
        const created = await briefReadyApi.saveProject({
          title: analysis.brief.project_title,
          domain_type: analysis.domain_type,
          original_request: analysis.original_request,
          analysis,
          brief: analysis.brief,
          idempotency_key: idempotencyKey,
        });
        setActiveProjectDetail(created);
        showToast("Project saved to SQLite history");
      }
      await refreshHistory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save project");
    } finally {
      inFlightSaveRef.current = false;
      setSaving(false);
    }
  };

  const handleApproveProject = async (
    status: ApprovalStatusType,
    reviewer: string,
    notes: string
  ) => {
    if (!analysis || inFlightSaveRef.current) return;
    inFlightSaveRef.current = true;
    setSaving(true);
    setErrorMsg(null);
    try {
      let targetId = activeProjectDetail?.id;
      if (!targetId) {
        const created = await briefReadyApi.saveProject({
          title: analysis.brief.project_title,
          domain_type: analysis.domain_type,
          original_request: analysis.original_request,
          analysis,
          brief: analysis.brief,
          idempotency_key: idempotencyKey,
        });
        targetId = created.id;
      }
      const approved = await briefReadyApi.approveProject(targetId, {
        approval_status: status,
        reviewer_name: reviewer,
        notes,
      });
      setActiveProjectDetail(approved);
      setAnalysis({ ...approved.analysis, brief: approved.brief });
      await refreshHistory();
      showToast(`Brief marked '${status}' by ${reviewer}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Approval failed");
    } finally {
      inFlightSaveRef.current = false;
      setSaving(false);
    }
  };

  const handleOpenProject = async (id: string) => {
    try {
      const detail = await briefReadyApi.getProject(id);
      setActiveProjectDetail(detail);
      setProjectTitle(detail.title);
      setRequestText(detail.updated_request || detail.original_request);
      setAnalysis({ ...detail.analysis, brief: detail.brief });
      setSelectedReq(detail.analysis.requirements[0] || null);
      setHistoryOpen(false);
      setActiveNav("readiness");
      showToast(`Loaded '${detail.title}'`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not open project");
    }
  };

  const handleDeleteProject = async (id: string) => {
    try {
      await briefReadyApi.deleteProject(id);
      if (activeProjectDetail?.id === id) {
        setActiveProjectDetail(null);
      }
      await refreshHistory();
      showToast("Project deleted");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not delete project");
    }
  };

  const navItems: {
    id: NavSection;
    label: string;
    icon: React.ReactNode;
    requiresAnalysis?: boolean;
  }[] = [
    { id: "overview", label: "Overview", icon: <Home className="w-4 h-4" /> },
    {
      id: "readiness",
      label: "Request & Readiness",
      icon: <Activity className="w-4 h-4" />,
    },
    {
      id: "requirements",
      label: "Requirements & Conflicts",
      icon: <Layers className="w-4 h-4" />,
      requiresAnalysis: true,
    },
    {
      id: "firewall",
      label: "Assumption Firewall",
      icon: <ShieldCheck className="w-4 h-4" />,
      requiresAnalysis: true,
    },
    {
      id: "graph",
      label: "Dependency Graph",
      icon: <GitBranch className="w-4 h-4" />,
      requiresAnalysis: true,
    },
    {
      id: "questions",
      label: "Decision Priority",
      icon: <HelpCircle className="w-4 h-4" />,
      requiresAnalysis: true,
    },
    {
      id: "brief",
      label: "Project Brief & Export",
      icon: <FileText className="w-4 h-4" />,
      requiresAnalysis: true,
    },
  ];

  const handleNavSelect = (id: NavSection, requiresAnalysis?: boolean) => {
    if (requiresAnalysis && !analysis) {
      setActiveNav("readiness");
      showToast("Analyze a request or load a sample first");
    } else {
      setActiveNav(id);
    }
    setMobileNavOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#004E40] text-white">
      {/* Brand Identity */}
      <div className="px-5 py-5 border-b border-[#00796B]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[#00796B] border border-[#4DB6AC]/40 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-[#B2DFDB]" />
          </div>
          <div>
            <div className="font-semibold text-base tracking-tight text-white">
              BriefReady
            </div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#B2DFDB]">
              Team HACK-JACK
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Main Navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = activeNav === item.id;
          const disabled = Boolean(item.requiresAnalysis && !analysis);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavSelect(item.id, item.requiresAnalysis)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors text-left ${
                isActive
                  ? "bg-[#009688] text-white border-l-2 border-[#B2DFDB]"
                  : disabled
                  ? "text-[#B2DFDB]/50 hover:bg-[#00796B]/50"
                  : "text-[#B2DFDB] hover:bg-[#00796B] hover:text-white"
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}

        <div className="pt-3 mt-3 border-t border-[#00796B]">
          <button
            type="button"
            onClick={() => {
              refreshHistory();
              setHistoryOpen(true);
              setMobileNavOpen(false);
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-md text-xs font-medium text-[#B2DFDB] hover:bg-[#00796B] hover:text-white transition-colors"
          >
            <span className="flex items-center gap-3">
              <Clock className="w-4 h-4" />
              Project History
            </span>
            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#00796B] text-white">
              {savedProjects.length}
            </span>
          </button>
        </div>
      </nav>

      {/* Sidebar Footer */}
      <div className="p-4 border-t border-[#00796B] bg-[#004E40] space-y-2">
        <div className="text-[11px] font-mono text-[#B2DFDB]">
          {analysis ? (
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#B2DFDB]" />
              {analysis.analysis_mode === "ai_live"
                ? "LIVE AI + FIREWALL"
                : "DEMO MODE + FIREWALL"}
            </span>
          ) : (
            <span>GUEST WORKSPACE READY</span>
          )}
        </div>
        <p className="text-[11px] text-[#B2DFDB]/80 leading-snug">
          Evidence-backed scope before development begins.
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7FAF9] text-[#172923] flex flex-col md:flex-row">
      {/* Persistent Dark Emerald Sidebar (Desktop & Tablet) */}
      <aside className="hidden md:block md:w-56 lg:w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Header + Collapsible Drawer */}
      <div className="md:hidden bg-[#004E40] text-white px-4 h-14 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#B2DFDB]" />
          <span className="font-semibold text-base">BriefReady</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen((prev) => !prev)}
          className="p-2 rounded-md bg-[#00796B] text-white"
          aria-label="Toggle navigation menu"
        >
          {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>
      </div>

      {mobileNavOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="w-64 h-full">{renderSidebarContent()}</div>
          <div
            className="flex-1 bg-[#172923]/40"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Light Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Workspace Subheader */}
        <header className="bg-[#FFFFFF] border-b border-[#DCE7E1] px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-2 text-xs text-[#64756E] min-w-0">
            <span className="font-semibold text-[#172923] whitespace-nowrap">
              {navItems.find((n) => n.id === activeNav)?.label}
            </span>
            {analysis && (
              <>
                <span className="shrink-0">/</span>
                <span className="truncate font-medium text-[#00796B]">
                  {analysis.brief.project_title}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {analysis && (
              <span className="hidden sm:inline-block whitespace-nowrap text-[11px] font-mono px-2.5 py-1 rounded bg-[#EEF4F1] border border-[#DCE7E1] text-[#004E40]">
                Readiness: {analysis.readiness.score}%
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                refreshHistory();
                setHistoryOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap bg-[#FFFFFF] hover:bg-[#EEF4F1] text-[#00796B] border border-[#00796B]"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              Saved ({savedProjects.length})
            </button>
          </div>
        </header>

        {/* Toast Notification */}
        {toastMsg && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md bg-[#004E40] text-white border border-[#4DB6AC] text-xs font-medium shadow-lg">
            {toastMsg}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {activeNav === "overview" && (
            <LandingPage
              onStartAnalysing={() => setActiveNav("readiness")}
              onTrySample={() => {
                setActiveNav("readiness");
                if (samples.length > 0 && !requestText) {
                  handleLoadSample(samples[0]);
                }
              }}
            />
          )}

          {activeNav === "readiness" && (
            <>
              {/* Request Input Panel */}
              <section className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-base font-semibold text-[#172923] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#00796B]" />
                      Client Request Input &amp; Evidence Capture
                    </h1>
                    <p className="text-xs text-[#64756E] mt-0.5">
                      Paste an unstructured client message below or load a clearly
                      labelled demonstration sample.
                    </p>
                  </div>
                  {activeProjectDetail && (
                    <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-[#E6F4F1] border border-[#B2DFDB] text-[#00796B]">
                      Saved Project · Rev {activeProjectDetail.revisions.length}
                    </span>
                  )}
                </div>

                {/* Sample Project Buttons */}
                {samples.length > 0 && (
                  <div className="grid md:grid-cols-3 gap-3">
                    {samples.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => handleLoadSample(sample)}
                        disabled={analyzing}
                        className="text-left rounded-md bg-[#F7FAF9] hover:bg-[#EEF4F1] border border-[#DCE7E1] hover:border-[#00796B] p-3.5 transition-colors group"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#E6F4F1] text-[#00796B] border border-[#B2DFDB] whitespace-nowrap">
                            {sample.badge}
                          </span>
                          <span className="text-[11px] text-[#00796B] font-medium whitespace-nowrap">
                            Load &amp; Analyse →
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-[#172923]">
                          {sample.title}
                        </div>
                        <p className="text-[11px] text-[#64756E] mt-1 line-clamp-2">
                          {sample.summary}
                        </p>
                      </button>
                    ))}
                  </div>
                )}

                {/* Honest AI Credential Status / Toggle */}
                {healthInfo && !healthInfo.live_ai_configured && (
                  <div className="rounded-md bg-[#EEF4F1] border border-[#DCE7E1] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#64756E]">
                      <strong>AI Mode Status:</strong> No external{" "}
                      <code className="font-mono text-[#004E40]">OPENAI_API_KEY</code> or{" "}
                      <code className="font-mono text-[#004E40]">GEMINI_API_KEY</code>{" "}
                      detected in backend <code className="font-mono">.env</code>. Running
                      in transparent <strong>Deterministic Demo Mode</strong>.
                    </span>
                    <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#172923] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={requireLiveAi}
                        onChange={(e) => setRequireLiveAi(e.target.checked)}
                        className="rounded border-[#DCE7E1] text-[#00796B]"
                      />
                      Require Live AI (strict error check)
                    </label>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="grid md:grid-cols-12 gap-3">
                    <div className="md:col-span-5">
                      <label className="block text-[11px] font-mono text-[#64756E] mb-1">
                        Project Title (Optional)
                      </label>
                      <input
                        type="text"
                        value={projectTitle}
                        onChange={(e) => setProjectTitle(e.target.value)}
                        placeholder="e.g., Client Mobile App Redesign"
                        className="w-full rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-2 text-xs text-[#172923] placeholder-[#64756E]/60 focus:outline-none focus:border-[#00796B]"
                      />
                    </div>
                    <div className="md:col-span-7 flex items-end justify-end gap-2">
                      <span className="text-[11px] font-mono text-[#64756E] mr-auto pb-2">
                        {requestText.length} / 25,000 chars
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveProjectDetail(null);
                          setProjectTitle("");
                          setRequestText("");
                          setAnalysis(null);
                          setErrorMsg(null);
                          setIdempotencyKey(makeIdempotencyKey());
                        }}
                        className="px-3 py-2 rounded-md text-xs font-medium bg-[#FFFFFF] border border-[#00796B] text-[#00796B] hover:bg-[#EEF4F1]"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => runAnalysis()}
                        disabled={analyzing}
                        className="inline-flex items-center gap-2 px-5 py-2 rounded-md text-xs font-medium whitespace-nowrap shrink-0 bg-[#00796B] hover:bg-[#004E40] text-white transition-colors disabled:opacity-60"
                      >
                        {analyzing ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Analysing Request...
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-4 h-4" />
                            Analyse Request
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={5}
                    value={requestText}
                    onChange={(e) => setRequestText(e.target.value)}
                    placeholder="Paste the raw client email, WhatsApp/Slack message, or project notes here..."
                    className="w-full rounded-md bg-[#FFFFFF] border border-[#DCE7E1] p-3.5 text-sm text-[#172923] placeholder-[#64756E]/60 leading-relaxed focus:outline-none focus:border-[#00796B]"
                  />

                  {errorMsg && (
                    <div className="flex items-center gap-2 text-xs text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-md px-3.5 py-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}
                </div>
              </section>

              {!analysis && !analyzing && (
                <section className="rounded-lg bg-[#FFFFFF] border border-dashed border-[#DCE7E1] p-10 text-center space-y-2.5">
                  <ShieldAlert className="w-9 h-9 text-[#00796B] mx-auto opacity-80" />
                  <h2 className="text-base font-semibold text-[#172923]">
                    Ready to intercept hidden assumptions
                  </h2>
                  <p className="text-xs text-[#64756E] max-w-md mx-auto leading-relaxed">
                    Select a demonstration sample above or paste a real client message
                    and click <strong>Analyse Request</strong> to inspect confirmed
                    evidence, ambiguities, missing decisions, and dependency impacts.
                  </p>
                </section>
              )}

              {analysis && (
                <div className="grid xl:grid-cols-12 gap-6 items-start">
                  <div className="xl:col-span-4 min-w-0 xl:sticky xl:top-20">
                    <SourceHighlighter
                      originalRequest={analysis.original_request}
                      requestSha256={analysis.request_sha256}
                      requirements={analysis.requirements}
                      selectedRequirement={selectedReq}
                      onSelectRequirement={(req) => {
                        setSelectedReq(req);
                        setActiveNav("requirements");
                      }}
                    />
                  </div>
                  <div className="xl:col-span-8 min-w-0">
                    <ReadinessOverview
                      analysis={analysis}
                      onNavigateTab={(t) => setActiveNav(t as NavSection)}
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {analysis && activeNav !== "overview" && activeNav !== "readiness" && (
            <div className="grid xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-4 min-w-0 xl:sticky xl:top-20">
                <SourceHighlighter
                  originalRequest={analysis.original_request}
                  requestSha256={analysis.request_sha256}
                  requirements={analysis.requirements}
                  selectedRequirement={selectedReq}
                  onSelectRequirement={(req) => setSelectedReq(req)}
                />
              </div>

              <div className="xl:col-span-8 min-w-0">
                {activeNav === "requirements" && (
                  <RequirementsPanel
                    requirements={analysis.requirements}
                    ambiguities={analysis.ambiguities}
                    conflicts={analysis.conflicts}
                    selectedRequirement={selectedReq}
                    recalculating={recalculating}
                    onSelectRequirement={setSelectedReq}
                    onReclassifyRequirement={handleReclassifyRequirement}
                    onEditRequirementText={handleEditRequirementText}
                  />
                )}

                {activeNav === "firewall" && (
                  <FirewallPanel
                    originalRequest={analysis.original_request}
                    firewall={analysis.firewall}
                    requirements={analysis.requirements}
                    onSelectRequirement={(req) => {
                      setSelectedReq(req);
                    }}
                  />
                )}

                {activeNav === "graph" && (
                  <DependencyGraphPanel
                    graph={analysis.dependency_graph}
                    onJumpToQuestion={(qId) => {
                      setHighlightedQuestionId(qId || null);
                      setActiveNav("questions");
                    }}
                  />
                )}

                {activeNav === "questions" && (
                  <QuestionsPanel
                    questions={analysis.questions}
                    highlightedQuestionId={highlightedQuestionId}
                    onUpdateQuestions={handleUpdateQuestions}
                  />
                )}

                {activeNav === "brief" && (
                  <BriefEditorPanel
                    brief={analysis.brief}
                    savedProjectId={activeProjectDetail?.id || null}
                    initialReviewer={activeProjectDetail?.approved_by}
                    initialApprovalNotes={activeProjectDetail?.approval_notes}
                    onUpdateBrief={handleUpdateBrief}
                    onSaveProject={handleSaveProject}
                    onApproveProject={handleApproveProject}
                    saving={saving}
                  />
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      <HistoryDrawer
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        projects={savedProjects}
        activeProjectDetail={activeProjectDetail}
        onOpenProject={handleOpenProject}
        onDeleteProject={handleDeleteProject}
      />
    </div>
  );
};
