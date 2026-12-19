# BriefReady — Round 3 Product Roadmap

To evolve BriefReady from a Round 2 hackathon SaaS into an enterprise scope-governance platform, here are three substantial architectural and product advancements planned for Round 3:

---

## 1. Collaborative Client Verification Links & Signed Scope Ledger

- **What it solves:** Currently, freelancers copy or export clarification questions to send via email/chat and manually update the brief after the client replies.
- **How it works:** Generate cryptographically scoped, zero-login **Client Verification Links** (`GET /review/{token}`). Clients see only the prioritised open questions, conflicting statements, and `Pending Client Confirmation` items in plain non-technical language. When the client submits their answers in the portal, BriefReady automatically:
  - Appends immutable client confirmation timestamps and answer signatures to the audit ledger.
  - Re-runs the Assumption Firewall and Dependency Engine so newly answered decisions unlock blocked components and recalculate Scope Readiness in real time.

## 2. Dynamic Scope Impact Simulation & Re-Analysis Diff Engine

- **What it solves:** When a client changes one core decision mid-discovery (e.g., switching from *"no login"* to *"Google SSO + RBAC roles"*), teams struggle to estimate the ripple effect on architecture, effort, and timeline.
- **How it works:** Extend the Dependency Intelligence Engine with a **What-If Impact Simulator** and automated **Requirement Diff Analyzer**:
  - Automatically compares revision `v(n)` against `v(n-1)` at the requirement-span level (highlighting newly added, clarified, contradicted, or removed scope items).
  - Computes downstream effort/risk propagation across the React Flow dependency graph whenever a critical decision flips, alerting teams before accepting silent scope creep.

## 3. Multilingual Client Request Ingestion & Bidirectional Issue-Tracker Sync

- **What it solves:** Global freelance teams frequently receive client voice-note transcripts or emails in regional/non-English languages and must translate confirmed scope into engineering backlogs.
- **How it works:**
  - **Cross-Lingual Evidence Grounding:** Preserve original non-English client text alongside aligned translations so the Assumption Firewall traces every requirement back to both the original-language span and its translated clause.
  - **Verified Backlog Sync (Jira / Linear / GitHub Issues):** Only requirements that pass `VERIFIED_EXPLICIT` validation and Human Approval can be pushed as structured tickets—automatically tagging blocked/unconfirmed dependencies as `blocked-by-client-decision`.
