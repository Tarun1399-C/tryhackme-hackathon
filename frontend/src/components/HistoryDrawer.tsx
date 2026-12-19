import React, { useState } from "react";
import {
  Clock,
  FolderOpen,
  GitCompare,
  Trash2,
  X,
} from "lucide-react";
import type { ProjectDetail, ProjectSummary } from "../types/briefready";

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  projects: ProjectSummary[];
  activeProjectDetail: ProjectDetail | null;
  onOpenProject: (id: string) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  isOpen,
  onClose,
  projects,
  activeProjectDetail,
  onOpenProject,
  onDeleteProject,
}) => {
  const [compareProject, setCompareProject] = useState<ProjectDetail | null>(null);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#172923]/40 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl bg-[#F7FAF9] border-l border-[#DCE7E1] h-full flex flex-col shadow-xl">
        <div className="px-5 py-4 border-b border-[#DCE7E1] bg-[#FFFFFF] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#172923] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#00796B]" />
              Saved Project History (SQLite)
            </h2>
            <p className="text-xs text-[#64756E]">
              Reopen saved analyses, inspect approval status, or compare request revisions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md bg-[#FFFFFF] border border-[#DCE7E1] text-[#64756E] hover:text-[#172923]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeProjectDetail && activeProjectDetail.revisions.length > 0 && (
            <div className="rounded-lg bg-[#FFFFFF] border border-[#B2DFDB] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-semibold text-[#004E40] flex items-center gap-1.5">
                  <GitCompare className="w-3.5 h-3.5 text-[#00796B]" />
                  ACTIVE PROJECT REVISIONS ({activeProjectDetail.revisions.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCompareProject(
                      compareProject?.id === activeProjectDetail.id
                        ? null
                        : activeProjectDetail
                    )
                  }
                  className="text-xs text-[#00796B] font-medium hover:underline"
                >
                  {compareProject ? "Hide Comparison" : "Compare Original vs Latest"}
                </button>
              </div>

              {compareProject && (
                <div className="grid md:grid-cols-2 gap-3 pt-2">
                  <div className="rounded-md bg-[#F7FAF9] border border-[#DCE7E1] p-3">
                    <div className="text-[10px] font-mono text-[#64756E] mb-1">
                      ORIGINAL REQUEST (v1 ·{" "}
                      {compareProject.revisions[0]?.readiness_score}% ready)
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-[#64756E] max-h-40 overflow-y-auto">
                      {compareProject.original_request}
                    </pre>
                  </div>
                  <div className="rounded-md bg-[#E6F4F1] border border-[#B2DFDB] p-3">
                    <div className="text-[10px] font-mono text-[#004E40] mb-1">
                      LATEST REQUEST (v
                      {compareProject.revisions[compareProject.revisions.length - 1]
                        ?.version_number}{" "}
                      ·{" "}
                      {compareProject.revisions[compareProject.revisions.length - 1]
                        ?.readiness_score}
                      % ready)
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-[#172923] max-h-40 overflow-y-auto">
                      {compareProject.updated_request || compareProject.original_request}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          )}

          {projects.length === 0 ? (
            <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-8 text-center space-y-2">
              <FolderOpen className="w-8 h-8 text-[#64756E] mx-auto opacity-60" />
              <h3 className="text-sm font-semibold text-[#172923]">
                No saved projects yet
              </h3>
              <p className="text-xs text-[#64756E] max-w-sm mx-auto">
                Analyze a client request in the workspace and click &ldquo;Save to
                History&rdquo; to persist your brief, revisions, and human approvals.
              </p>
            </div>
          ) : (
            projects.map((p) => (
              <div
                key={p.id}
                className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] hover:border-[#00796B] p-4 transition-colors space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#172923]">{p.title}</h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-mono text-[#64756E]">
                      <span>Readiness: {p.readiness_score}%</span>
                      <span>·</span>
                      <span className="text-[#00796B] font-medium">
                        {p.approval_status}
                      </span>
                      {p.approved_by && <span>by {p.approved_by}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenProject(p.id)}
                      className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#00796B] hover:bg-[#004E40] text-white"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(p.id)}
                      className="p-1.5 rounded-md bg-[#FFFFFF] border border-[#DCE7E1] text-[#64756E] hover:text-[#BE123C]"
                      aria-label={`Delete ${p.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 text-[11px] font-mono">
                  <span className="text-[#00796B]">{p.confirmed_count} Confirmed</span>
                  <span className="text-[#B45309]">{p.unclear_count} Unclear</span>
                  <span className="text-[#BE123C]">{p.missing_count} Missing</span>
                  <span className="text-[#BE123C]">{p.conflicts_count} Conflicts</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
