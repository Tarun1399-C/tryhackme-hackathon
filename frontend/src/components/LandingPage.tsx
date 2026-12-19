import React from "react";
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  GitBranch,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
  XCircle,
} from "lucide-react";

interface LandingPageProps {
  onStartAnalysing: () => void;
  onTrySample: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onStartAnalysing,
  onTrySample,
}) => {
  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="bg-[#FFFFFF] border border-[#DCE7E1] rounded-lg p-6 sm:p-8 shadow-sm">
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-[#EEF4F1] border border-[#DCE7E1] text-xs font-medium text-[#00796B]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#009688]" />
              Assumption Firewall · Guest Workspace Ready
            </div>

            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight text-[#172923]">
              Don&apos;t build on what you assume.{" "}
              <span className="text-[#00796B]">Build on what you can prove.</span>
            </h1>

            <p className="text-base text-[#64756E] leading-relaxed max-w-2xl">
              Transform unclear client requests into evidence-backed project briefs.
              Discover missing decisions, detect ambiguity and establish project
              clarity before development begins.
            </p>

            <div className="bg-[#EEF4F1] border-l-4 border-[#00796B] rounded-r-md px-4 py-3 max-w-2xl">
              <p className="text-xs font-mono uppercase tracking-wider text-[#00796B] mb-1">
                Core Philosophy
              </p>
              <p className="text-sm text-[#172923]">
                &ldquo;BriefReady doesn&apos;t just generate a project brief. It protects
                projects from misunderstandings before development even begins.&rdquo;
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStartAnalysing}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md text-sm font-medium bg-[#00796B] hover:bg-[#004E40] text-white transition-colors"
              >
                Start Analysing
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onTrySample}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-sm font-medium bg-[#FFFFFF] hover:bg-[#EEF4F1] text-[#00796B] border border-[#00796B] transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                Try a Sample Project
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1 text-xs text-[#64756E]">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#00796B]" />
                No registration required
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#00796B]" />
                Independent backend evidence validation
              </span>
              <span className="flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-[#00796B]" />
                Editable brief + PDF &amp; TXT export
              </span>
            </div>
          </div>

          {/* Evidence Traceability Illustration */}
          <div className="lg:col-span-5 bg-[#F7FAF9] border border-[#DCE7E1] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#DCE7E1] pb-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#172923]">
                How BriefReady Intercepts Assumptions
              </span>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#E6F4F1] text-[#00796B] border border-[#B2DFDB]">
                NO-GUESS PROTOCOL
              </span>
            </div>

            <div className="bg-[#FFFFFF] border border-[#DCE7E1] rounded-md p-3.5">
              <div className="text-[11px] font-mono uppercase text-[#64756E] mb-1">
                Preserved Client Statement
              </div>
              <p className="text-sm text-[#172923] leading-relaxed">
                &ldquo;Build an{" "}
                <span className="px-1 py-0.5 rounded bg-[#E6F4F1] text-[#00796B] border border-[#B2DFDB] font-medium">
                  online shopping website
                </span>{" "}
                with a{" "}
                <span className="px-1 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40 font-medium">
                  modern and fast
                </span>{" "}
                checkout.&rdquo;
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-[#FFFFFF] border border-[#DCE7E1] rounded-md p-3">
                <div className="flex items-center gap-1 text-xs font-semibold text-[#00796B]">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
                </div>
                <p className="text-xs text-[#172923] mt-1">Online shopping website</p>
              </div>
              <div className="bg-[#FFFFFF] border border-[#DCE7E1] rounded-md p-3">
                <div className="flex items-center gap-1 text-xs font-semibold text-[#B45309]">
                  <AlertTriangle className="w-3.5 h-3.5" /> Unclear
                </div>
                <p className="text-xs text-[#172923] mt-1">&ldquo;modern &amp; fast&rdquo;</p>
              </div>
              <div className="bg-[#FFFFFF] border border-[#DCE7E1] rounded-md p-3">
                <div className="flex items-center gap-1 text-xs font-semibold text-[#BE123C]">
                  <XCircle className="w-3.5 h-3.5" /> Missing
                </div>
                <p className="text-xs text-[#172923] mt-1">Gateway &amp; delivery</p>
              </div>
            </div>

            <div className="bg-[#FFF1F2] border border-[#FECDD3] rounded-md p-3 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-[#BE123C] shrink-0 mt-0.5" />
              <div className="text-xs text-[#172923]">
                <strong className="text-[#BE123C]">Firewall Block:</strong> Unsupported
                AI assumptions (e.g., &ldquo;Stripe integration&rdquo;) are quarantined
                until verified by original client text or human sign-off.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Mandatory Intelligence Pillars */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-[#172923]">
            Integrated Requirement Intelligence System
          </h2>
          <p className="text-sm text-[#64756E]">
            Three connected engines work together so changes in one decision update
            dependencies, priorities, readiness, and the final project brief.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="bg-[#FFFFFF] border border-[#DCE7E1] rounded-lg p-5 space-y-2">
            <div className="w-9 h-9 rounded-md bg-[#EEF4F1] border border-[#DCE7E1] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-[#00796B]" />
            </div>
            <h3 className="text-sm font-semibold text-[#172923]">
              1. Assumption Firewall
            </h3>
            <p className="text-xs text-[#64756E] leading-relaxed">
              Independent backend validator checks every claim against verbatim spans in
              the SHA-256 original request. Prevents AI guesses from entering confirmed
              scope.
            </p>
          </div>

          <div className="bg-[#FFFFFF] border border-[#DCE7E1] rounded-lg p-5 space-y-2">
            <div className="w-9 h-9 rounded-md bg-[#EEF4F1] border border-[#DCE7E1] flex items-center justify-center">
              <GitBranch className="w-5 h-5 text-[#00796B]" />
            </div>
            <h3 className="text-sm font-semibold text-[#172923]">
              2. Requirement Dependency Intelligence
            </h3>
            <p className="text-xs text-[#64756E] leading-relaxed">
              Interactive graph maps unresolved decisions and contradictions to affected
              downstream components—highlighting connected nodes when inspected.
            </p>
          </div>

          <div className="bg-[#FFFFFF] border border-[#DCE7E1] rounded-lg p-5 space-y-2">
            <div className="w-9 h-9 rounded-md bg-[#EEF4F1] border border-[#DCE7E1] flex items-center justify-center">
              <FileCheck2 className="w-5 h-5 text-[#00796B]" />
            </div>
            <h3 className="text-sm font-semibold text-[#172923]">
              3. Decision Priority Engine
            </h3>
            <p className="text-xs text-[#64756E] leading-relaxed">
              Scores open questions across Scope, Design, Development, and Delivery into
              Critical, Important, and Optional tiers—recalculating automatically on edits.
            </p>
          </div>
        </div>
      </section>

      {/* Workflow Strip */}
      <section className="bg-[#FFFFFF] border border-[#DCE7E1] rounded-lg p-5">
        <h2 className="text-sm font-semibold text-[#172923] mb-3">
          End-to-End BriefReady Workflow
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-xs">
          {[
            "1. Client Request",
            "2. Extraction",
            "3. Assumption Firewall",
            "4. Dependency Graph",
            "5. Priority Scoring",
            "6. Client Questions",
            "7. Human Review",
            "8. Editable Brief & PDF",
          ].map((step) => (
            <div
              key={step}
              className="bg-[#EEF4F1] border border-[#DCE7E1] rounded px-2.5 py-2 font-medium text-[#172923] text-center"
            >
              {step}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
