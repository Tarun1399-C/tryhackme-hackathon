import React from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import type { AnalysisResponse } from "../types/briefready";

interface ReadinessOverviewProps {
  analysis: AnalysisResponse;
  onNavigateTab: (tab: string) => void;
}

export const ReadinessOverview: React.FC<ReadinessOverviewProps> = ({
  analysis,
  onNavigateTab,
}) => {
  const { readiness, firewall } = analysis;

  const statusConfig =
    readiness.status === "READY"
      ? { color: "#00796B", bg: "#E6F4F1", border: "#4DB6AC" }
      : readiness.status === "READY_FOR_REVIEW"
      ? { color: "#009688", bg: "#EEF4F1", border: "#B2DFDB" }
      : readiness.status === "NEEDS_CLARIFICATION"
      ? { color: "#B45309", bg: "#FEF3C7", border: "#F59E0B" }
      : { color: "#BE123C", bg: "#FFF1F2", border: "#FECDD3" };

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (readiness.score / 100) * circumference;

  const totalItems = Math.max(
    1,
    readiness.confirmed_count + readiness.unclear_count + readiness.missing_count
  );
  const confirmedPct = Math.round((readiness.confirmed_count / totalItems) * 100);
  const unclearPct = Math.round((readiness.unclear_count / totalItems) * 100);
  const missingPct = Math.max(0, 100 - confirmedPct - unclearPct);

  return (
    <div className="space-y-6">
      {/* Top Readiness Card */}
      <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-6 grid lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-3 flex flex-col items-center justify-center">
          <div className="relative w-32 h-32 flex items-center justify-center">
            <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120">
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="#EEF4F1"
                strokeWidth="10"
              />
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={statusConfig.color}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold font-mono text-[#172923]">
                {readiness.score}%
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#64756E]">
                Readiness
              </span>
            </div>
          </div>

          <span
            className="mt-2 px-3 py-1 rounded text-xs font-semibold border"
            style={{
              color: statusConfig.color,
              backgroundColor: statusConfig.bg,
              borderColor: statusConfig.border,
            }}
          >
            {readiness.status_label}
          </span>
        </div>

        <div className="lg:col-span-9 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[#172923]">
              Scope Readiness Assessment
            </h2>
            <span className="text-xs font-mono px-2.5 py-1 rounded bg-[#EEF4F1] border border-[#DCE7E1] text-[#004E40]">
              {analysis.domain_label}
            </span>
          </div>

          <p className="text-sm text-[#172923] leading-relaxed bg-[#F7FAF9] border border-[#DCE7E1] rounded-md p-3.5">
            {readiness.summary_explanation}
          </p>

          {readiness.breakdown.cap_reason && (
            <div className="flex items-start gap-2 text-xs text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B]/40 rounded-md p-3">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
              <span>
                <strong>Score Cap ({readiness.breakdown.score_cap_applied}% max):</strong>{" "}
                {readiness.breakdown.cap_reason}
              </span>
            </div>
          )}

          <div>
            <div className="flex justify-between text-xs text-[#64756E] mb-1.5">
              <span>Requirement Classification Distribution</span>
              <span className="font-mono">
                {confirmedPct}% Confirmed · {unclearPct}% Unclear · {missingPct}% Missing
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#EEF4F1] overflow-hidden flex border border-[#DCE7E1]">
              <div
                style={{ width: `${confirmedPct}%` }}
                className="bg-[#009688]"
                title={`Confirmed: ${readiness.confirmed_count}`}
              />
              <div
                style={{ width: `${unclearPct}%` }}
                className="bg-[#F59E0B]"
                title={`Unclear: ${readiness.unclear_count}`}
              />
              <div
                style={{ width: `${missingPct}%` }}
                className="bg-[#E11D48]"
                title={`Missing: ${readiness.missing_count}`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 6 Summary Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab("requirements")}
          className="text-left rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] hover:border-[#00796B] p-4 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64756E]">
              Confirmed Requirements
            </span>
            <CheckCircle2 className="w-4 h-4 text-[#00796B]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#00796B] mt-2">
            {readiness.confirmed_count}
          </div>
          <p className="text-[11px] text-[#64756E] mt-1">
            Verified against original client phrases
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("requirements")}
          className="text-left rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] hover:border-[#B45309] p-4 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64756E]">
              Unclear / Ambiguous
            </span>
            <AlertTriangle className="w-4 h-4 text-[#B45309]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#B45309] mt-2">
            {readiness.unclear_count}
          </div>
          <p className="text-[11px] text-[#64756E] mt-1">
            Source phrase exists, lacks criteria
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("requirements")}
          className="text-left rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] hover:border-[#BE123C] p-4 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64756E]">
              Missing Decisions
            </span>
            <XCircle className="w-4 h-4 text-[#BE123C]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#BE123C] mt-2">
            {readiness.missing_count}
          </div>
          <p className="text-[11px] text-[#64756E] mt-1">
            Silence is never treated as agreement
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("requirements")}
          className="text-left rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] hover:border-[#BE123C] p-4 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64756E]">
              Unresolved Conflicts
            </span>
            <AlertOctagon className="w-4 h-4 text-[#BE123C]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#BE123C] mt-2">
            {readiness.conflicts_count}
          </div>
          <p className="text-[11px] text-[#64756E] mt-1">
            Contradictory client statements
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("questions")}
          className="text-left rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] hover:border-[#00796B] p-4 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64756E]">
              Critical Open Questions
            </span>
            <HelpCircle className="w-4 h-4 text-[#00796B]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#00796B] mt-2">
            {readiness.critical_questions_count}
          </div>
          <p className="text-[11px] text-[#64756E] mt-1">
            Affect scope, architecture, or deadline
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("firewall")}
          className="text-left rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] hover:border-[#00796B] p-4 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64756E]">
              Pending Human Reviews
            </span>
            <UserCheck className="w-4 h-4 text-[#00796B]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#172923] mt-2">
            {readiness.pending_human_approvals_count}
          </div>
          <p className="text-[11px] text-[#64756E] mt-1">
            Firewall: {firewall.validation_status}
          </p>
        </button>
      </div>

      {/* Formula Breakdown & Blocking Factors */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-5">
          <h3 className="text-sm font-semibold text-[#172923] flex items-center gap-2 mb-3">
            <ShieldCheck className="w-4 h-4 text-[#00796B]" />
            Transparent Readiness Calculation
          </h3>
          <div className="space-y-2 text-xs font-mono">
            <div className="flex justify-between py-1.5 border-b border-[#DCE7E1]">
              <span className="text-[#64756E]">Confirmed Evidence Coverage</span>
              <span className="text-[#00796B] font-semibold">
                +{readiness.breakdown.confirmed_ratio_points} pts
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#DCE7E1]">
              <span className="text-[#64756E]">Critical Unanswered Blockers</span>
              <span className="text-[#BE123C]">
                -{readiness.breakdown.critical_blocker_penalty} pts
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#DCE7E1]">
              <span className="text-[#64756E]">Unresolved Conflicts Penalty</span>
              <span className="text-[#BE123C]">
                -{readiness.breakdown.conflict_penalty} pts
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#DCE7E1]">
              <span className="text-[#64756E]">Ambiguous Statements Penalty</span>
              <span className="text-[#B45309]">
                -{readiness.breakdown.ambiguity_penalty} pts
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-[#64756E]">Blocked Unsupported Assumptions</span>
              <span className="text-[#BE123C]">
                -{readiness.breakdown.firewall_unverified_penalty} pts
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-5">
          <h3 className="text-sm font-semibold text-[#172923] mb-3">
            Primary Blocking Factors
          </h3>
          {readiness.blocking_factors.length === 0 ? (
            <p className="text-xs text-[#00796B]">
              No blocking factors identified. Ready for final human brief sign-off.
            </p>
          ) : (
            <ul className="space-y-2">
              {readiness.blocking_factors.map((factor, idx) => (
                <li
                  key={idx}
                  className="text-xs text-[#172923] bg-[#F7FAF9] border border-[#DCE7E1] rounded-md px-3 py-2 flex items-center gap-2"
                >
                  <span className="w-2 h-2 rounded-full bg-[#BE123C] shrink-0" />
                  {factor}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
