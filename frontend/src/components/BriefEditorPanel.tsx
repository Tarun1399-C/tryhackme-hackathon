import React, { useState } from "react";
import {
  Check,
  CheckSquare,
  Copy,
  Download,
  FileText,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Square,
  Trash2,
} from "lucide-react";
import { briefReadyApi } from "../api/client";
import type {
  ApprovalStatusType,
  ProjectBriefDocument,
} from "../types/briefready";

interface BriefEditorPanelProps {
  brief: ProjectBriefDocument;
  savedProjectId: string | null;
  initialReviewer?: string | null;
  initialApprovalNotes?: string | null;
  onUpdateBrief: (updated: ProjectBriefDocument) => void;
  onSaveProject: () => Promise<void>;
  onApproveProject: (
    status: ApprovalStatusType,
    reviewer: string,
    notes: string
  ) => Promise<void>;
  saving: boolean;
}

type BriefListKey = keyof Pick<
  ProjectBriefDocument,
  | "objectives"
  | "confirmed_requirements"
  | "functional_requirements"
  | "non_functional_requirements"
  | "constraints"
  | "deadlines"
  | "responsibilities"
  | "unclear_requirements"
  | "missing_decisions"
  | "clarification_questions"
  | "unresolved_conflicts"
  | "pending_approvals"
>;

export const BriefEditorPanel: React.FC<BriefEditorPanelProps> = ({
  brief,
  savedProjectId,
  initialReviewer,
  initialApprovalNotes,
  onUpdateBrief,
  onSaveProject,
  onApproveProject,
  saving,
}) => {
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState<"txt" | "pdf" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [reviewerName, setReviewerName] = useState(initialReviewer || "Team Reviewer");
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatusType>(
    brief.approval_status
  );
  const [approvalNotes, setApprovalNotes] = useState(initialApprovalNotes || "");
  const [newDeliverable, setNewDeliverable] = useState("");

  const updateListSection = (key: BriefListKey, rawText: string) => {
    const items = rawText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    onUpdateBrief({ ...brief, [key]: items });
  };

  const toggleDeliverable = (id: string) => {
    onUpdateBrief({
      ...brief,
      deliverables: brief.deliverables.map((d) =>
        d.id === id ? { ...d, checked: !d.checked } : d
      ),
    });
  };

  const updateDeliverableTitle = (id: string, title: string) => {
    onUpdateBrief({
      ...brief,
      deliverables: brief.deliverables.map((d) =>
        d.id === id ? { ...d, title } : d
      ),
    });
  };

  const deleteDeliverable = (id: string) => {
    onUpdateBrief({
      ...brief,
      deliverables: brief.deliverables.filter((d) => d.id !== id),
    });
  };

  const addDeliverable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeliverable.trim()) return;
    onUpdateBrief({
      ...brief,
      deliverables: [
        ...brief.deliverables,
        {
          id: `DEL-${brief.deliverables.length + 1}`,
          title: newDeliverable.trim(),
          status: "Pending Client Confirmation",
          checked: false,
          notes: "Added manually during brief review.",
        },
      ],
    });
    setNewDeliverable("");
  };

  const buildPlainTextBrief = () => {
    return [
      `PROJECT BRIEF: ${brief.project_title}`,
      `DOMAIN: ${brief.domain_type}`,
      `APPROVAL STATUS: ${brief.approval_status}`,
      "",
      "1. PROJECT OVERVIEW",
      brief.overview,
      "",
      "2. ORIGINAL CLIENT REQUEST (IMMUTABLE)",
      brief.original_client_request,
      "",
      "3. PROJECT OBJECTIVES",
      ...brief.objectives.map((o) => `- ${o}`),
      "",
      "4. CONFIRMED REQUIREMENTS",
      ...brief.confirmed_requirements.map((r) => `- ${r}`),
      "",
      "5. FUNCTIONAL REQUIREMENTS",
      ...(brief.functional_requirements || ["Pending Client Confirmation."]).map((r) => `- ${r}`),
      "",
      "6. NON-FUNCTIONAL REQUIREMENTS",
      ...(brief.non_functional_requirements || ["Pending Client Confirmation."]).map((r) => `- ${r}`),
      "",
      "7. DELIVERABLES CHECKLIST",
      ...brief.deliverables.map(
        (d) => `[${d.checked ? "x" : " "}] ${d.title} (${d.status})`
      ),
      "",
      "8. CONSTRAINTS & DEADLINES",
      ...brief.constraints.map((c) => `- Constraint: ${c}`),
      ...(brief.deadlines || ["Pending Client Confirmation."]).map((d) => `- Deadline: ${d}`),
      "",
      "9. RESPONSIBILITIES",
      ...brief.responsibilities.map((r) => `- ${r}`),
      "",
      "10. UNCLEAR REQUIREMENTS",
      ...brief.unclear_requirements.map((u) => `- ${u}`),
      "",
      "11. MISSING DECISIONS (PENDING CLIENT CONFIRMATION)",
      ...brief.missing_decisions.map((m) => `- ${m}`),
      "",
      "12. UNRESOLVED CONTRADICTIONS",
      ...brief.unresolved_conflicts.map((c) => `- ${c}`),
      "",
      "13. CLARIFICATION QUESTIONS",
      ...brief.clarification_questions.map((q) => `- ${q}`),
      "",
      "14. PENDING APPROVALS",
      ...brief.pending_approvals.map((p) => `- ${p}`),
    ].join("\n");
  };

  const handleCopyBrief = async () => {
    await navigator.clipboard.writeText(buildPlainTextBrief());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportTxt = async () => {
    setExporting("txt");
    setExportError(null);
    try {
      const blob = await briefReadyApi.exportTxtBlob(brief);
      triggerDownload(blob, `${brief.project_title.slice(0, 40) || "brief"}.txt`);
    } catch {
      const fallbackBlob = new Blob([buildPlainTextBrief()], {
        type: "text/plain;charset=utf-8",
      });
      triggerDownload(fallbackBlob, "briefready-brief.txt");
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setExporting("pdf");
    setExportError(null);
    try {
      const blob = await briefReadyApi.exportPdfBlob(brief);
      triggerDownload(blob, `${brief.project_title.slice(0, 40) || "brief"}.pdf`);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "PDF export failed. Please verify backend is running."
      );
    } finally {
      setExporting(null);
    }
  };

  const listEditor = (
    title: string,
    key: BriefListKey,
    accent = "border-[#DCE7E1]"
  ) => {
    const listVal = brief[key] || [];
    return (
      <div className={`rounded-lg bg-[#FFFFFF] border ${accent} p-4`}>
        <label className="block text-xs font-mono uppercase tracking-wider text-[#004E40] font-semibold mb-2">
          {title}
        </label>
        <textarea
          rows={Math.max(3, Math.min(8, listVal.length + 1))}
          value={listVal.join("\n")}
          onChange={(e) => updateListSection(key, e.target.value)}
          className="w-full rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-2 text-xs text-[#172923] leading-relaxed focus:outline-none focus:border-[#00796B]"
        />
        <p className="text-[10px] text-[#64756E] mt-1">
          One item per line · Unresolved items remain clearly marked Pending Client Confirmation
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#00796B]" />
            <h3 className="text-sm font-semibold text-[#172923]">
              Editable Project Brief &amp; Scope Document
            </h3>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#E6F4F1] border border-[#B2DFDB] text-[#00796B]">
              {brief.approval_status}
            </span>
          </div>
          <p className="text-xs text-[#64756E] mt-0.5">
            Edit any section inline, manage deliverables, persist to SQLite, and export PDF/TXT.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSaveProject}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium bg-[#00796B] hover:bg-[#004E40] text-white transition-colors disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {savedProjectId ? "Save Changes" : "Save to History"}
          </button>

          <button
            type="button"
            onClick={handleCopyBrief}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-[#FFFFFF] hover:bg-[#EEF4F1] text-[#00796B] border border-[#00796B]"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied" : "Copy Brief"}
          </button>

          <button
            type="button"
            onClick={handleExportTxt}
            disabled={exporting === "txt"}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-[#FFFFFF] hover:bg-[#EEF4F1] text-[#00796B] border border-[#00796B]"
          >
            <Download className="w-3.5 h-3.5" />
            Export TXT
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exporting === "pdf"}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium bg-[#004E40] hover:bg-[#00796B] text-white"
          >
            {exporting === "pdf" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Export PDF
          </button>
        </div>
      </div>

      {exportError && (
        <div className="rounded-md bg-[#FFF1F2] border border-[#FECDD3] px-4 py-2.5 text-xs text-[#BE123C]">
          {exportError}
        </div>
      )}

      {/* 1. Title & Overview */}
      <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4 space-y-3">
        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-mono uppercase text-[#004E40] font-semibold mb-1">
              Project Title
            </label>
            <input
              type="text"
              value={brief.project_title}
              onChange={(e) =>
                onUpdateBrief({ ...brief, project_title: e.target.value })
              }
              className="w-full rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-2 text-sm text-[#172923] focus:outline-none focus:border-[#00796B]"
            />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase text-[#004E40] font-semibold mb-1">
              Domain Category
            </label>
            <input
              type="text"
              value={brief.domain_type}
              onChange={(e) =>
                onUpdateBrief({ ...brief, domain_type: e.target.value })
              }
              className="w-full rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-2 text-sm text-[#172923] focus:outline-none focus:border-[#00796B]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-mono uppercase text-[#004E40] font-semibold mb-1">
            1. Project Overview
          </label>
          <textarea
            rows={3}
            value={brief.overview}
            onChange={(e) => onUpdateBrief({ ...brief, overview: e.target.value })}
            className="w-full rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-2 text-xs text-[#172923] leading-relaxed focus:outline-none focus:border-[#00796B]"
          />
        </div>
      </div>

      {/* 2. Immutable Original Request */}
      <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4">
        <div className="text-xs font-mono uppercase text-[#64756E] font-semibold mb-2">
          2. Original Client Request (Immutable Reference)
        </div>
        <pre className="whitespace-pre-wrap font-sans text-xs text-[#172923] bg-[#F7FAF9] border border-[#DCE7E1] rounded-md p-3">
          {brief.original_client_request}
        </pre>
      </div>

      {/* 3, 4, 5, 6 */}
      <div className="grid lg:grid-cols-2 gap-4">
        {listEditor("3. Project Objectives", "objectives")}
        {listEditor(
          "4. Confirmed Requirements (Evidence-Verified)",
          "confirmed_requirements",
          "border-[#B2DFDB]"
        )}
        {listEditor("5. Functional Requirements", "functional_requirements")}
        {listEditor("6. Non-Functional Requirements", "non_functional_requirements")}
      </div>

      {/* 7. Interactive Deliverables Checklist */}
      <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono uppercase text-[#004E40] font-semibold">
            7. Interactive Deliverables Checklist
          </span>
          <span className="text-[11px] font-mono text-[#64756E]">
            {brief.deliverables.filter((d) => d.checked).length} /{" "}
            {brief.deliverables.length} verified
          </span>
        </div>

        <div className="space-y-2">
          {brief.deliverables.map((d) => (
            <div
              key={d.id}
              className="flex flex-wrap items-center gap-2 rounded-md bg-[#F7FAF9] border border-[#DCE7E1] px-3 py-2"
            >
              <button
                type="button"
                onClick={() => toggleDeliverable(d.id)}
                className="text-[#00796B]"
                aria-label={`Toggle ${d.title}`}
              >
                {d.checked ? (
                  <CheckSquare className="w-4 h-4 text-[#00796B]" />
                ) : (
                  <Square className="w-4 h-4 text-[#64756E]" />
                )}
              </button>
              <input
                type="text"
                value={d.title}
                onChange={(e) => updateDeliverableTitle(d.id, e.target.value)}
                className="flex-1 min-w-[200px] bg-transparent text-xs text-[#172923] focus:outline-none"
              />
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                  d.status === "Confirmed"
                    ? "bg-[#E6F4F1] text-[#00796B] border-[#B2DFDB]"
                    : d.status === "Unclear"
                    ? "bg-[#FEF3C7] text-[#B45309] border-[#F59E0B]/40"
                    : "bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]"
                }`}
              >
                {d.status}
              </span>
              <button
                type="button"
                onClick={() => deleteDeliverable(d.id)}
                className="text-[#64756E] hover:text-[#BE123C]"
                aria-label={`Remove ${d.title}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={addDeliverable} className="flex gap-2 pt-1">
          <input
            type="text"
            value={newDeliverable}
            onChange={(e) => setNewDeliverable(e.target.value)}
            placeholder="Add deliverable checklist item..."
            className="flex-1 rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-1.5 text-xs text-[#172923] focus:outline-none focus:border-[#00796B]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium bg-[#00796B] hover:bg-[#004E40] text-white"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </form>
      </div>

      {/* 8 - 14 */}
      <div className="grid lg:grid-cols-2 gap-4">
        {listEditor("8. Constraints", "constraints")}
        {listEditor("9. Deadlines", "deadlines")}
        {listEditor("10. Responsibilities", "responsibilities")}
        {listEditor(
          "11. Unclear Requirements",
          "unclear_requirements",
          "border-[#F59E0B]/40"
        )}
        {listEditor(
          "12. Missing Decisions (Pending Client Confirmation)",
          "missing_decisions",
          "border-[#FECDD3]"
        )}
        {listEditor(
          "13. Unresolved Contradictions",
          "unresolved_conflicts",
          "border-[#FECDD3]"
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        {listEditor("14. Prioritised Clarification Questions", "clarification_questions")}
        {listEditor("15. Pending Human Approvals", "pending_approvals")}
      </div>

      {/* Human Approval Sign-Off Box */}
      <div className="rounded-lg bg-[#EEF4F1] border border-[#B2DFDB] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#00796B]" />
          <h4 className="text-sm font-semibold text-[#172923]">
            Human Review &amp; Approval Sign-Off
          </h4>
        </div>
        <p className="text-xs text-[#64756E]">
          BriefReady requires explicit human review before treating a generated brief as
          an agreed project scope.
        </p>

        <div className="grid md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="block text-[11px] font-mono text-[#64756E] mb-1">
              Reviewer Name
            </label>
            <input
              type="text"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              className="w-full rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-2 text-xs text-[#172923]"
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-[11px] font-mono text-[#64756E] mb-1">
              Approval Status
            </label>
            <select
              value={approvalStatus}
              onChange={(e) =>
                setApprovalStatus(e.target.value as ApprovalStatusType)
              }
              className="w-full rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-2 text-xs text-[#172923]"
            >
              <option value="Draft">Draft</option>
              <option value="In Review">In Review</option>
              <option value="Approved with Open Questions">
                Approved with Open Questions
              </option>
              <option value="Ready for Kickoff">Ready for Kickoff</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-mono text-[#64756E] mb-1">
              Review Note (Optional)
            </label>
            <input
              type="text"
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              placeholder="e.g., Waiting on client payment choice"
              className="w-full rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-2 text-xs text-[#172923]"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() =>
                onApproveProject(approvalStatus, reviewerName, approvalNotes)
              }
              disabled={saving}
              className="w-full px-3 py-2 rounded-md text-xs font-medium bg-[#00796B] hover:bg-[#004E40] text-white"
            >
              Record Approval
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
