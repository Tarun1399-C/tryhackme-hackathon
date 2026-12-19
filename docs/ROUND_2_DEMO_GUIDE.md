# BriefReady — Round 2 Demonstration Guide (3 Minutes)

**Target Audience:** Hackathon Judges & Evaluators  
**Core Message:** *"BriefReady doesn't just generate a project brief. It protects projects from misunderstandings before development even begins."*

---

## 0:00 – 0:30 | The Problem & Landing Experience

1. Open the BriefReady Landing Page.
2. Highlight the core thesis on screen:
   > **"Don't build on what you assume. Build on what you can prove."**
3. Briefly explain the 4-Gap Problem from Round 1: clients omit payment gateways, authentication rules, and deadlines, while developers and ordinary AI tools silently guess them.
4. Click **"Start Analysing"** to enter the **Guest Workspace** immediately—zero login friction.

---

## 0:30 – 1:15 | Live Request Analysis & Evidence Traceability

1. Click **"UrbanCraft E-Commerce Store (Demonstration Sample)"** to load a realistic ambiguous client email and execute `/api/analyze`.
2. Point out the **Scope Readiness** dashboard:
   - Readiness is capped below 55% (**"Not Ready to Begin"**) with an explicit explanation naming the unresolved blockers (`Payment Gateway`, `Customer Accounts vs. Guest Checkout`, `Delivery Partner`, and the Auth conflict).
3. Switch to the **Requirements** tab and click any Confirmed or Unclear requirement:
   - Show the **Immutable Original Request** panel on the left highlighting the exact verbatim source phrase and displaying the SHA-256 integrity hash.
   - Show the **Conflict Detection Engine** displaying *"we don't need login"* side-by-side against *"view their order history and track their orders"*—without automatically guessing a winner.

---

## 1:15 – 2:00 | Signature Feature: The Assumption Firewall (Live Probe)

1. Open the **Assumption Firewall** tab.
2. Show the 6 independent backend rules and the per-item Grounding Audit Log (`VERIFIED_EXPLICIT`, `VERIFIED_AMBIGUOUS`, `VERIFIED_MISSING_GAP`).
3. Use the **Live Assumption Firewall Probe** right on screen:
   - Keep the simulated claim `"Stripe Payment Gateway & Apple Pay"` with a fabricated quote `"Customers must pay using Stripe and Apple Pay"` and click **Run Probe**.
   - Show the backend returning **`BLOCKED BY ASSUMPTION FIREWALL`** (`0% match`, Rule 1 & 5 triggered), proving the backend treats AI output as untrusted input.

---

## 2:00 – 2:35 | Dependency Graph & Prioritised Client Questions

1. Open the **Dependency Graph** tab (powered by React Flow).
2. Click **"Customer Accounts vs. Guest Checkout"** (Missing Decision) to highlight all downstream components it affects: *Registration & Onboarding, Login & Session Auth, User Profiles, Access Control, Database Architecture*.
3. Click **"Inspect Client Question"** to jump straight to the **Client Questions** tab:
   - Show `CRITICAL`, `IMPORTANT`, and `OPTIONAL` groupings with explicit *"Why this priority"* reasoning, inline editing, and one-click **"Copy All"** for sending directly to the client.

---

## 2:35 – 3:00 | Editable Brief, SQLite Persistence & Export

1. Open the **Project Brief & Export** tab.
2. Edit a deliverable checklist item or overview inline—showing missing decisions clearly marked **`Pending Client Confirmation`**.
3. Click **"Save to History"**, record a Human Review Approval (`Approved with Open Questions`), open **Project History** to show the persisted SQLite record, and click **Export PDF** / **Export TXT** to download the final deliverable.
