import React, { useState } from "react";
import {
  CheckCircle2,
  FlaskConical,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { briefReadyApi } from "../api/client";
import type {
  ExtractedRequirement,
  FirewallProbeResponse,
  FirewallReport,
} from "../types/briefready";

interface FirewallPanelProps {
  originalRequest: string;
  firewall: FirewallReport;
  requirements: ExtractedRequirement[];
  onSelectRequirement: (req: ExtractedRequirement) => void;
}

export const FirewallPanel: React.FC<FirewallPanelProps> = ({
  originalRequest,
  firewall,
  requirements,
  onSelectRequirement,
}) => {
  const [probeTitle, setProbeTitle] = useState("Stripe Payment Gateway & Apple Pay");
  const [probePhrase, setProbePhrase] = useState(
    "Customers must pay using Stripe and Apple Pay"
  );
  const [probeAsSuggestion, setProbeAsSuggestion] = useState(false);
  const [probeLoading, setProbeLoading] = useState(false);
  const [probeResult, setProbeResult] = useState<FirewallProbeResponse | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);

  const reqById = new Map(requirements.map((r) => [r.id, r]));

  const runProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    setProbeLoading(true);
    setProbeError(null);
    try {
      const res = await briefReadyApi.probeFirewall({
        original_request: originalRequest,
        candidate_title: probeTitle,
        candidate_description: probeTitle,
        claimed_classification: "confirmed",
        claimed_source_phrase: probePhrase.trim() || null,
        claimed_confidence: 0.94,
        is_ai_suggestion: probeAsSuggestion,
      });
      setProbeResult(res);
    } catch (err) {
      setProbeError(err instanceof Error ? err.message : "Firewall probe failed");
    } finally {
      setProbeLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4">
          <div className="text-[11px] font-mono text-[#64756E]">TOTAL EXTRACTED</div>
          <div className="text-2xl font-bold font-mono text-[#172923] mt-1">
            {firewall.total_extracted_items}
          </div>
        </div>
        <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4">
          <div className="text-[11px] font-mono text-[#00796B]">EVIDENCE-SUPPORTED</div>
          <div className="text-2xl font-bold font-mono text-[#00796B] mt-1">
            {firewall.evidence_supported_count}
          </div>
        </div>
        <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4">
          <div className="text-[11px] font-mono text-[#B45309]">UNVERIFIED / FLAGGED</div>
          <div className="text-2xl font-bold font-mono text-[#B45309] mt-1">
            {firewall.unverified_requirements_count}
          </div>
        </div>
        <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4">
          <div className="text-[11px] font-mono text-[#BE123C]">BLOCKED ASSUMPTIONS</div>
          <div className="text-2xl font-bold font-mono text-[#BE123C] mt-1">
            {firewall.blocked_assumptions_count}
          </div>
        </div>
        <div className="rounded-lg bg-[#EEF4F1] border border-[#B2DFDB] p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-mono text-[#004E40]">VALIDATION STATUS</div>
          <div className="text-[11px] font-bold font-mono text-[#172923] mt-2 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#00796B] shrink-0" />
            <span className="truncate" title={firewall.validation_status}>
              {firewall.validation_status === "REVIEW_REQUIRED"
                ? "REVIEW REQ."
                : "ENFORCED"}
            </span>
          </div>
        </div>
      </div>

      {/* 6 Strict Rules Enforced */}
      <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-[#172923] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00796B]" />
            Independent Backend Assumption Firewall Rules
          </h3>
          <span className="text-[11px] font-mono text-[#64756E]">
            SHA-256: {firewall.request_sha256.slice(0, 16)}…
          </span>
        </div>
        <div className="grid md:grid-cols-2 gap-2.5">
          {firewall.rules_enforced.map((rule, idx) => (
            <div
              key={idx}
              className="rounded-md bg-[#F7FAF9] border border-[#DCE7E1] px-3 py-2 text-xs text-[#172923] flex items-start gap-2"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#00796B] shrink-0 mt-0.5" />
              <span>{rule}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Live Firewall Integrity Probe */}
      <div className="rounded-lg bg-[#FFFFFF] border border-[#00796B]/40 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#172923] flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#00796B]" />
              Live Assumption Firewall Probe
            </h3>
            <p className="text-xs text-[#64756E] mt-0.5">
              Test backend validation directly: inject an unsupported claim or an
              AI-suggested requirement marked &ldquo;Confirmed&rdquo; to verify it gets blocked.
            </p>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-[#EEF4F1] text-[#004E40] border border-[#DCE7E1]">
            POST /api/firewall/verify
          </span>
        </div>

        <form onSubmit={runProbe} className="grid md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="block text-[11px] font-mono text-[#64756E] mb-1">
              Simulated Claimed Requirement
            </label>
            <input
              type="text"
              value={probeTitle}
              onChange={(e) => setProbeTitle(e.target.value)}
              className="w-full rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-2 text-xs text-[#172923] focus:outline-none focus:border-[#00796B]"
              required
            />
          </div>
          <div className="md:col-span-5">
            <label className="block text-[11px] font-mono text-[#64756E] mb-1">
              Claimed Source Phrase (leave fake or test real quote)
            </label>
            <input
              type="text"
              value={probePhrase}
              onChange={(e) => setProbePhrase(e.target.value)}
              className="w-full rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-2 text-xs text-[#172923] focus:outline-none focus:border-[#00796B]"
            />
          </div>
          <div className="md:col-span-3 flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-[#64756E] cursor-pointer">
              <input
                type="checkbox"
                checked={probeAsSuggestion}
                onChange={(e) => setProbeAsSuggestion(e.target.checked)}
                className="rounded border-[#DCE7E1] text-[#00796B]"
              />
              AI Suggestion
            </label>
            <button
              type="submit"
              disabled={probeLoading}
              className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap shrink-0 bg-[#00796B] hover:bg-[#004E40] text-white transition-colors disabled:opacity-50"
            >
              {probeLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              Run Probe
            </button>
          </div>
        </form>

        {probeError && (
          <div className="text-xs text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-md p-3">
            {probeError}
          </div>
        )}

        {probeResult && (
          <div
            className={`rounded-md border p-3.5 text-xs space-y-1.5 ${
              probeResult.firewall_blocked
                ? "bg-[#FFF1F2] border-[#FECDD3]"
                : "bg-[#E6F4F1] border-[#B2DFDB]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono font-semibold">
              <span
                className={
                  probeResult.firewall_blocked ? "text-[#BE123C]" : "text-[#00796B]"
                }
              >
                {probeResult.firewall_blocked
                  ? "BLOCKED BY ASSUMPTION FIREWALL"
                  : "VERIFIED AGAINST ORIGINAL REQUEST"}
              </span>
              <span className="text-[#64756E]">
                Rule: {probeResult.audit.rule_triggered} · Grounding:{" "}
                {Math.round(probeResult.audit.grounding_score * 100)}%
              </span>
            </div>
            <p className="text-[#172923]">{probeResult.audit.explanation}</p>
          </div>
        )}
      </div>

      {/* Audit Log Table */}
      <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#DCE7E1] bg-[#EEF4F1] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#172923]">
            Requirement Evidence Validation Audit Log
          </h3>
          <span className="text-[11px] font-mono text-[#64756E]">
            Click a row to inspect original evidence
          </span>
        </div>

        <div className="overflow-x-auto max-w-full">
          <table className="w-full text-left text-xs table-auto">
            <thead className="bg-[#F7FAF9] text-[#64756E] font-mono uppercase text-[11px] border-b border-[#DCE7E1]">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Requirement</th>
                <th className="px-4 py-3">Final Status</th>
                <th className="px-4 py-3">Grounding</th>
                <th className="px-4 py-3">Rule Applied</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE7E1]">
              {firewall.audit_log.map((entry) => {
                const linkedReq = reqById.get(entry.item_id);
                const isVerified = entry.validation_status === "VERIFIED_EXPLICIT";
                const isBlocked =
                  entry.validation_status === "BLOCKED_NO_EVIDENCE" ||
                  entry.validation_status === "BLOCKED_AI_SUGGESTION";
                return (
                  <tr
                    key={entry.item_id}
                    onClick={() => linkedReq && onSelectRequirement(linkedReq)}
                    className="hover:bg-[#EEF4F1]/70 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 font-mono text-[#004E40] font-semibold">
                      {entry.item_id}
                    </td>
                    <td className="px-4 py-3 text-[#172923] max-w-xs">
                      <div className="font-medium truncate">{entry.title}</div>
                      <div className="text-[11px] text-[#64756E] mt-0.5 line-clamp-2">
                        {entry.explanation}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border ${
                          isVerified
                            ? "bg-[#E6F4F1] text-[#00796B] border-[#B2DFDB]"
                            : isBlocked
                            ? "bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]"
                            : entry.final_classification === "missing"
                            ? "bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]"
                            : "bg-[#FEF3C7] text-[#B45309] border-[#F59E0B]/40"
                        }`}
                      >
                        {isVerified ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : isBlocked ? (
                          <XCircle className="w-3 h-3" />
                        ) : (
                          <ShieldAlert className="w-3 h-3" />
                        )}
                        {entry.validation_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#172923]">
                      {entry.span_found
                        ? `${Math.round(entry.grounding_score * 100)}% match`
                        : entry.final_classification === "missing"
                        ? "N/A (Gap)"
                        : "0% (No Span)"}
                    </td>
                    <td className="px-4 py-3 text-[#64756E]">{entry.rule_triggered}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
