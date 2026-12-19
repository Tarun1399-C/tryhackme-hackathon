import React, { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Eye,
  HelpCircle,
  Quote,
  Save,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import type {
  AmbiguityItem,
  ClassificationType,
  ConflictItem,
  ExtractedRequirement,
} from "../types/briefready";

interface RequirementsPanelProps {
  requirements: ExtractedRequirement[];
  ambiguities: AmbiguityItem[];
  conflicts: ConflictItem[];
  selectedRequirement: ExtractedRequirement | null;
  recalculating?: boolean;
  onSelectRequirement: (req: ExtractedRequirement) => void;
  onReclassifyRequirement: (reqId: string, newClass: ClassificationType, note: string) => void;
  onEditRequirementText: (reqId: string, title: string, description: string) => void;
}

type FilterMode = "all" | "confirmed" | "unclear" | "missing" | "conflicts" | "ambiguities";

export const RequirementsPanel: React.FC<RequirementsPanelProps> = ({
  requirements,
  ambiguities,
  conflicts,
  selectedRequirement,
  recalculating = false,
  onSelectRequirement,
  onReclassifyRequirement,
  onEditRequirementText,
}) => {
  const [filter, setFilter] = useState<FilterMode>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const filteredReqs = requirements.filter((r) => {
    if (filter === "all") return true;
    if (filter === "confirmed") return r.classification === "confirmed";
    if (filter === "unclear") return r.classification === "unclear";
    if (filter === "missing") return r.classification === "missing";
    return false;
  });

  const badgeFor = (cls: ClassificationType) => {
    switch (cls) {
      case "confirmed":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-[#E6F4F1] text-[#00796B] border border-[#B2DFDB]">
            <CheckCircle2 className="w-3 h-3" /> CONFIRMED
          </span>
        );
      case "unclear":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-[#FEF3C7] text-[#B45309] border border-[#F59E0B]/40">
            <AlertTriangle className="w-3 h-3" /> UNCLEAR
          </span>
        );
      case "missing":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]">
            <XCircle className="w-3 h-3" /> MISSING DECISION
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-[#EEF4F1] text-[#004E40] border border-[#DCE7E1]">
            <ShieldAlert className="w-3 h-3" /> {cls.toUpperCase()}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["all", `All Items (${requirements.length})`],
              [
                "confirmed",
                `Confirmed (${requirements.filter((r) => r.classification === "confirmed").length})`,
              ],
              [
                "unclear",
                `Unclear (${requirements.filter((r) => r.classification === "unclear").length})`,
              ],
              [
                "missing",
                `Missing Decisions (${requirements.filter((r) => r.classification === "missing").length})`,
              ],
              ["ambiguities", `Ambiguous Phrases (${ambiguities.length})`],
              ["conflicts", `Conflicts (${conflicts.length})`],
            ] as [FilterMode, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                filter === key
                  ? "bg-[#00796B] text-white border-[#00796B]"
                  : "bg-[#FFFFFF] text-[#64756E] border-[#DCE7E1] hover:text-[#172923] hover:bg-[#EEF4F1]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {recalculating && (
          <span className="text-xs font-mono text-[#00796B]">
            Recalculating dependencies &amp; priorities…
          </span>
        )}
      </div>

      {/* Requirement Cards */}
      {filter !== "conflicts" && filter !== "ambiguities" && (
        <div className="space-y-3">
          {filteredReqs.map((req) => {
            const isSelected = selectedRequirement?.id === req.id;
            const isEditing = editingId === req.id;

            return (
              <div
                key={req.id}
                onClick={() => onSelectRequirement(req)}
                className={`rounded-lg p-4 border transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-[#FFFFFF] border-[#00796B] ring-1 ring-[#00796B]/30"
                    : "bg-[#FFFFFF] border-[#DCE7E1] hover:border-[#4DB6AC]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono text-[#004E40] font-semibold">
                      {req.id}
                    </span>
                    {badgeFor(req.classification)}
                    <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-[#EEF4F1] border border-[#DCE7E1] text-[#64756E]">
                      {req.category.replace("_", " ")}
                    </span>
                    {req.requires_human_review && (
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#FEF3C7] text-[#B45309] border border-[#F59E0B]/40">
                        Needs Human Review
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-mono text-[#64756E]">
                    <span>Confidence: {Math.round(req.confidence * 100)}%</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingId(req.id);
                        setEditTitle(req.title);
                        setEditDescription(req.description);
                      }}
                      title="Edit finding (preserves original evidence)"
                      className="p-1 rounded border border-[#DCE7E1] bg-[#F7FAF9] text-[#64756E] hover:text-[#00796B]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <Eye className="w-3.5 h-3.5 text-[#00796B]" />
                  </div>
                </div>

                {isEditing ? (
                  <div
                    className="space-y-2 my-2 bg-[#F7FAF9] border border-[#DCE7E1] rounded-md p-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded border border-[#DCE7E1] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#172923] focus:outline-none focus:border-[#00796B]"
                    />
                    <textarea
                      rows={2}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full rounded border border-[#DCE7E1] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#172923] focus:outline-none focus:border-[#00796B]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2.5 py-1 rounded text-xs border border-[#DCE7E1] bg-[#FFFFFF] text-[#64756E]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onEditRequirementText(req.id, editTitle, editDescription);
                          setEditingId(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-[#00796B] text-white"
                      >
                        <Save className="w-3 h-3" /> Save Finding
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h4 className="text-sm font-semibold text-[#172923]">{req.title}</h4>
                    <p className="text-xs text-[#64756E] mt-1 leading-relaxed">
                      {req.explanation}
                    </p>
                  </>
                )}

                {req.human_override_note && (
                  <p className="text-[11px] font-mono text-[#00796B] mt-1.5">
                    Audit note: {req.human_override_note}
                  </p>
                )}

                {req.source_phrase ? (
                  <div className="mt-3 flex items-start gap-2 rounded-md bg-[#F7FAF9] border border-[#DCE7E1] px-3 py-2 text-xs">
                    <Quote className="w-3.5 h-3.5 text-[#00796B] shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[10px] font-mono uppercase text-[#64756E] block">
                        Exact Supporting Evidence (Preserved)
                      </span>
                      <span className="text-[#172923] italic">
                        &ldquo;{req.source_phrase}&rdquo;
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 rounded-md bg-[#FFF1F2] border border-[#FECDD3] px-3 py-2 text-xs text-[#BE123C]">
                    No evidence in client request — cannot be treated as confirmed.
                  </div>
                )}

                {/* Human Review Override Controls */}
                <div
                  className="mt-3 pt-2.5 border-t border-[#DCE7E1] flex flex-wrap items-center justify-between gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-[11px] text-[#64756E]">
                    Manual Classification (triggers live recalculation):
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(["confirmed", "unclear", "missing"] as ClassificationType[]).map(
                      (targetCls) => (
                        <button
                          key={targetCls}
                          type="button"
                          disabled={
                            recalculating ||
                            req.classification === targetCls ||
                            (targetCls === "confirmed" && !req.source_phrase)
                          }
                          title={
                            targetCls === "confirmed" && !req.source_phrase
                              ? "Assumption Firewall: cannot promote to Confirmed without original source evidence"
                              : `Reclassify as ${targetCls}`
                          }
                          onClick={() =>
                            onReclassifyRequirement(
                              req.id,
                              targetCls,
                              `Human reviewer reclassified from ${req.classification} to ${targetCls}`
                            )
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                            req.classification === targetCls
                              ? "bg-[#00796B] text-white border-[#00796B]"
                              : targetCls === "confirmed" && !req.source_phrase
                              ? "opacity-40 cursor-not-allowed bg-[#F7FAF9] text-[#64756E] border-[#DCE7E1]"
                              : "bg-[#FFFFFF] text-[#172923] border-[#DCE7E1] hover:border-[#00796B] hover:text-[#00796B]"
                          }`}
                        >
                          {targetCls}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Ambiguity Intelligence Section */}
      {(filter === "all" || filter === "ambiguities") && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#172923] flex items-center gap-2 pt-2">
            <AlertTriangle className="w-4 h-4 text-[#B45309]" />
            Ambiguity Intelligence ({ambiguities.length})
          </h3>
          {ambiguities.length === 0 ? (
            <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4 text-xs text-[#64756E]">
              No subjective buzzwords detected in this request.
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-3">
              {ambiguities.map((amb) => (
                <div
                  key={amb.id}
                  className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-[#B45309] font-semibold">
                      {amb.id} · &ldquo;{amb.phrase}&rdquo;
                    </span>
                  </div>
                  <p className="text-xs text-[#172923]">{amb.reason}</p>
                  {amb.interpretations.length > 0 && (
                    <div className="bg-[#F7FAF9] border border-[#DCE7E1] rounded-md p-2.5 space-y-1">
                      <div className="text-[10px] font-mono uppercase text-[#64756E]">
                        Possible Divergent Interpretations
                      </div>
                      {amb.interpretations.map((interp, idx) => (
                        <div key={idx} className="text-xs text-[#64756E]">
                          • {interp}
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex items-start gap-2 text-xs text-[#00796B]">
                    <HelpCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{amb.clarification_question}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Conflict Detection Section */}
      {(filter === "all" || filter === "conflicts") && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#172923] flex items-center gap-2 pt-2">
            <AlertOctagon className="w-4 h-4 text-[#BE123C]" />
            Conflict Detection Engine ({conflicts.length})
          </h3>
          {conflicts.length === 0 ? (
            <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4 text-xs text-[#64756E]">
              No contradictory statements detected in the client request.
            </div>
          ) : (
            <div className="space-y-3">
              {conflicts.map((conf) => (
                <div
                  key={conf.id}
                  className="rounded-lg bg-[#FFFFFF] border border-[#FECDD3] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#172923]">
                      {conf.id}: {conf.title}
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]">
                      {conf.severity} CONFLICT · NEVER AUTO-RESOLVED
                    </span>
                  </div>
                  <div className="grid md:grid-cols-2 gap-3">
                    <div className="rounded-md bg-[#F7FAF9] border border-[#DCE7E1] p-3">
                      <span className="text-[10px] font-mono uppercase text-[#64756E]">
                        Statement A
                      </span>
                      <p className="text-xs text-[#172923] italic mt-1">
                        &ldquo;{conf.statement_a}&rdquo;
                      </p>
                    </div>
                    <div className="rounded-md bg-[#F7FAF9] border border-[#DCE7E1] p-3">
                      <span className="text-[10px] font-mono uppercase text-[#64756E]">
                        Statement B
                      </span>
                      <p className="text-xs text-[#172923] italic mt-1">
                        &ldquo;{conf.statement_b}&rdquo;
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#64756E]">{conf.conflict_explanation}</p>
                  <div className="rounded-md bg-[#EEF4F1] border border-[#B2DFDB] px-3 py-2 text-xs text-[#004E40]">
                    <strong>Client Resolution Question:</strong> {conf.resolution_question}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
