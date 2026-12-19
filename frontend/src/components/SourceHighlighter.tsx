import React from "react";
import { Lock, Quote, ShieldCheck } from "lucide-react";
import type { ExtractedRequirement } from "../types/briefready";

interface SourceHighlighterProps {
  originalRequest: string;
  requestSha256: string;
  requirements: ExtractedRequirement[];
  selectedRequirement: ExtractedRequirement | null;
  onSelectRequirement: (req: ExtractedRequirement) => void;
}

export const SourceHighlighter: React.FC<SourceHighlighterProps> = ({
  originalRequest,
  requestSha256,
  requirements,
  selectedRequirement,
  onSelectRequirement,
}) => {
  const spanItems = requirements
    .filter(
      (r) =>
        r.span_start !== null &&
        r.span_end !== null &&
        r.span_start >= 0 &&
        r.span_end > r.span_start &&
        r.span_end <= originalRequest.length &&
        (r.classification === "confirmed" || r.classification === "unclear")
    )
    .sort((a, b) => (a.span_start ?? 0) - (b.span_start ?? 0));

  const renderHighlightedText = () => {
    if (spanItems.length === 0) {
      return <span className="whitespace-pre-wrap text-[#172923]">{originalRequest}</span>;
    }

    const parts: React.ReactNode[] = [];
    let cursor = 0;

    for (const req of spanItems) {
      const start = req.span_start ?? 0;
      const end = req.span_end ?? 0;
      if (start < cursor) continue;

      if (start > cursor) {
        parts.push(
          <span key={`plain-${cursor}`} className="text-[#64756E]">
            {originalRequest.slice(cursor, start)}
          </span>
        );
      }

      const isSelected = selectedRequirement?.id === req.id;
      const colorClass =
        req.classification === "confirmed"
          ? isSelected
            ? "bg-[#B2DFDB] text-[#172923] ring-2 ring-[#00796B] font-medium"
            : "bg-[#E6F4F1] text-[#172923] hover:bg-[#B2DFDB]/70 border-b-2 border-[#009688]"
          : isSelected
          ? "bg-[#FDE68A] text-[#172923] ring-2 ring-[#B45309] font-medium"
          : "bg-[#FEF3C7] text-[#172923] hover:bg-[#FDE68A]/70 border-b-2 border-[#F59E0B]";

      parts.push(
        <button
          type="button"
          key={`span-${req.id}-${start}`}
          onClick={() => onSelectRequirement(req)}
          title={`${req.id} (${req.classification.toUpperCase()}): Click to inspect evidence`}
          className={`inline text-left rounded px-0.5 transition-colors cursor-pointer ${colorClass}`}
        >
          {originalRequest.slice(start, end)}
        </button>
      );
      cursor = end;
    }

    if (cursor < originalRequest.length) {
      parts.push(
        <span key={`plain-end-${cursor}`} className="text-[#64756E]">
          {originalRequest.slice(cursor)}
        </span>
      );
    }

    return <div className="whitespace-pre-wrap leading-7 text-sm">{parts}</div>;
  };

  return (
    <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] flex flex-col">
      <div className="px-4 py-3 border-b border-[#DCE7E1] flex flex-wrap items-center justify-between gap-2 bg-[#EEF4F1]">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#00796B]" />
          <h3 className="text-sm font-semibold text-[#172923]">
            Immutable Original Request
          </h3>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#64756E]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#00796B]" />
          <span title={`SHA-256: ${requestSha256}`}>
            SHA-256: {requestSha256.slice(0, 12)}…
          </span>
        </div>
      </div>

      {/* Legend */}
      <div className="px-4 py-2 bg-[#F7FAF9] border-b border-[#DCE7E1] flex flex-wrap items-center gap-4 text-[11px]">
        <span className="flex items-center gap-1.5 text-[#00796B] font-medium">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#B2DFDB] border border-[#00796B]" />
          Confirmed Evidence
        </span>
        <span className="flex items-center gap-1.5 text-[#B45309] font-medium">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#FEF3C7] border border-[#F59E0B]" />
          Unclear / Ambiguous Phrase
        </span>
        <span className="text-[#64756E] ml-auto hidden sm:inline">
          Click highlighted text to trace
        </span>
      </div>

      <div className="p-4 max-h-[360px] overflow-y-auto">{renderHighlightedText()}</div>

      {/* Active Evidence Quote Footer */}
      {selectedRequirement && (
        <div className="px-4 py-3 border-t border-[#DCE7E1] bg-[#EEF4F1] rounded-b-lg">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-mono font-semibold text-[#004E40]">
              EVIDENCE TRACE · {selectedRequirement.id} (
              {selectedRequirement.classification.toUpperCase()})
            </span>
            <span className="text-[11px] font-mono text-[#64756E]">
              {selectedRequirement.evidence_validation}
            </span>
          </div>
          {selectedRequirement.source_phrase ? (
            <div className="flex items-start gap-2 text-xs text-[#172923] bg-[#FFFFFF] border border-[#DCE7E1] rounded-md p-2.5">
              <Quote className="w-3.5 h-3.5 text-[#00796B] shrink-0 mt-0.5" />
              <span className="italic">&ldquo;{selectedRequirement.source_phrase}&rdquo;</span>
            </div>
          ) : (
            <p className="text-xs text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-md p-2.5">
              No supporting phrase exists in the original request — cannot be confirmed
              without client input.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
