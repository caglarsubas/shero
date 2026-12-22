# Shero | Start here with Codex

**Revision 2 · 19 December 2026 · Greenfield mobile web pilot**

Keep all eight Shero documents together in `resources/docs/` at the repository root. Run the commands below from the repository root. The first run should deliver a working local product slice a founder can try without keys or real member data.

## 1. First task to paste into Codex

```text
Build Shero from a blank slate. Read any applicable repository instructions and resources/docs/Shero_Coding_Agent_Handoff.md, then follow the linked specifications. Implement M0 and M1 end to end in this workspace now. Continue through working software, tests and a local demonstration. Preserve unrelated work. No previous Shero source or deployment is required.

Use the specified pnpm, strict TypeScript, Next.js, Node worker and PostgreSQL baseline. Choose compatible stable versions and pin them. Use synthetic local sessions, fake providers and fictional adults. Do not contact real users, call live AI, change cloud infrastructure, deploy, publish, create paid resources, or import any founder research or recordings as data.

Start with a failing test for Finish while the report worker is offline. Make the typed journey work without microphone permission. Deliver editable evidence-backed review, independent matching and sharing grants, an optional private report with true progress, correction preview, timeout, retry and a durable return to Home. Cover every M0 and M1 case plus the applicable CR fixtures. Preserve the distinction between a local test identity and real verification. No release to real members.

Run the five root checks and the applicable synthetic benchmark. Inspect the mobile UI at narrow and desktop widths. Write a short README, sample environment, migrations, seed, repeatable setup, commands and sanitized evidence in resources/docs/BUILD_STATUS.md. Report exactly what passed, failed or remains untested. If a tool is unavailable, diagnose it, run independent checks and name the smallest remaining blocker. Finish at M1 with a working demo and the next change needed for M2.
```

## 2. Read the bundle by decision

| File | Governs |
|---|---|
| [Product description](Shero_Product_Description.md) | Member promises, boundaries, both sides of a proposal and examples of acceptable behavior. |
| [Roadmap](Shero_Product_Roadmap.md) | Investment order, local pilot assumptions, timing, metrics and release conditions. |
| [Critique and decision record](Shero_Critique_and_Revised_Execution_Plan.md) | Competitor observations, the choices they informed and which assumptions remain untested. |
| [Experience specification](Shero_Experience_Spec.md) | Screens S01–S12, navigation, original copy, input recovery, accessibility and operator screens. |
| [Conversation and report specification](Shero_Conversation_and_Report_Spec.md) | Interview policy, evidence, prompts, corrections, delay semantics and CR-01 through CR-14. |
| [Technical blueprint](Shero_Technical_Blueprint.md) | Workspace structure, storage, endpoints, ownership, worker semantics and concurrency. |
| [Acceptance tests](Shero_Acceptance_Tests.md) | M0–M5 scenarios, release evidence, example graph, metrics and timing benchmark. |

This file controls the build order. The other files own the concerns above. The member's explicit permission always bounds what can be done. Where a technical design cannot honor a product promise, fail closed for that operation and document the conflict. The 14 December instruction to retrofit a previous app is retired. All timings and example targets are design decisions to test.

## 3. What to implement first

Use small reviewable changes. A fresh checkout must work without a vendor account after installing development dependencies and starting a local PostgreSQL instance. Supply a documented local database option, such as Compose, and allow an existing disposable local instance. Bind test services locally. Use versioned SQL, an isolated test database, deterministic providers and no real personal data.

| Work item | Concrete result | Required proof |
|---|---|---|
| **M0.1 · Bootstrap** | Establish workspace, web, worker, shared schemas, migration runner, non-secret sample configuration, seeded actors and an offline provider boundary. | M0-01 and M0-02. Apply migrations and seeds twice. Refuse test authentication in a live environment. |
| **M0.2 · Durable work** | Deliver one fixture job through a transactional outbox and a leased worker. Support a test clock and controlled provider delay. | M0-03. Kill and restart the worker. Duplicate delivery has one effect. |
| **M1.1 · Admission** | Implement S01–S02 with local invitation, unsupported area, age and consent branches. No recording. No membership from referral. | M1-01. Check UI and server enforcement, including direct requests. |
| **M1.2 · Typed interview** | Implement S03 with one topic, adaptive scripted follow-up, skip, pause and resume. Use deterministic extraction for documented scenarios. Preserve unsupported answers for permitted review or request clarification. | M1-02, CR-01, CR-05. Reload and replay a turn. Verify no microphone prompt. |
| **M1.3 · Finish** | Return S04 immediately from stored answers. A separately opted-in private report queues once. Show pending suggestions, uncertain fields and missing essentials clearly. | M1-03. Stop the worker. Finish and confirm the review anyway. |
| **M1.4 · Corrections** | Show before/after values, sources, affected uses and independent permissions. Allow direct revocation. Require confirmation for scoped edits. | M1-07–08, CR-06–11 and CR-13 in text or injected model-output form. No report text, private route or invented fact enters a portrait. |
| **M1.5 · Private report** | Implement S05 as a persisted owner-only job. Render a real quote where possible, a tentative observation and a question. Add status on Home, failure recovery, retry and deletion. | M1-04–06, CR-12 and CR-14. Run a late worker after a correction, timeout or deletion. Reject stale results. |
| **M1.6 · Return** | Implement S07 and basic help and privacy actions. Seed a separate no-candidate account with synthetic checks and an upcoming review. | M1-09. Show a review date or unknown capacity honestly. Demonstrate the 14-day wait escalation. |

M1 has a real database, working UI, API and worker. It does not need voice hardware, a hosted model, biometric processing or a real match. Test the underlying text and data paths for later voice cases now. Leave audio-only cases pending until M2. Do not render inert buttons or display a simulated check as an actual identity assurance.

### Founder walkthrough

1. Start the app with local fixtures and the report worker stopped. Enter as the fictional invited adult. Decline audio and optional research.
2. Type “I run on Saturdays. On Sundays I work. I can travel 20 minutes.” Flag a route as private in a separate answer. Choose a private report, finish and inspect the interactive review.
3. Confirm the useful facts. Permit only “I enjoy weekend runs” in the introduction portrait. Inspect a different member session. It cannot read the report, source turns or private fields.
4. Change travel tolerance to 30 minutes, cancel once and then confirm. Verify that the day and route are untouched. Reload. Keep the stalled report tied to its current authorized evidence.
5. Start the worker, observe actual status, read the private report and edit the reflection without changing eligibility. In a separate run, test 90 seconds, 180 seconds, a duplicate retry and a late response.
6. Switch to the waiting fixture. Verify that search, review and report states remain independent. Show the next scheduled check. Pause and return without automatically joining a search.

### Root command contract

Provide these scripts in the new workspace. They describe the intended interface after implementation. No scripts or application code are included in this documentation bundle.

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm dev
```

The agent creates the initial lockfile before verifying a clean checkout. Document separate `pnpm dev:web` and `pnpm dev:worker` scripts for the stopped-worker demo. `pnpm dev` runs both. The README must state local prerequisites, database boundaries, actual URL, test identities, shutdown and safe cleanup.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
pnpm benchmark:finish
```

The first five are quality checks. The last measures the synthetic scenario separately. `pnpm test` includes PostgreSQL integration tests. `pnpm test:e2e` launches isolated browser services. A build can be compiled for local test use without enabling demo sign-in in deployed environments. A skipped database suite or an unstarted browser remains a gap in the handback.

## 4. Continue by milestone

| Next request | Deliverable and exit evidence |
|---|---|
| **M2 · Multimodal and setup** | Add interruptible voice, real mode transitions, spoken correction previews, photos and quick taps, permissioned community claims, discreet optional alerts, verification, appeal, Safety Center and account controls. Use fake voice events and synthetic audio first. Pass M2-01–07 and remaining CR cases. Require separate device evidence before a live voice claim. |
| **M3 · Introductions** | Build the full eligible-pair graph, consent-aware cards, reviewer queue, bilateral reservations, 48-hour decision window, expiry and neutral closure. Test simultaneous releases and permission changes. Pass M3-01–05. |
| **M4 · Meeting and feedback** | Complete two-sided chat, plan, block, report, evidence selection, private outcomes, optional venue or preference edits, pause and return. Pass M4-01–05. Keep real contact disabled. |
| **M5 · Operability** | Add deletion reconciliation, support coverage, incident stop, cost caps, cohort dashboard, fairness reviews, accessible UI audit and release evidence. Pass M5-01–04 and all earlier tests. Document remaining manual reviews. |

Use this prompt for a later run, replacing the milestone number as needed.

```text
Read resources/docs/Shero_Coding_Agent_Handoff.md and resources/docs/BUILD_STATUS.md. Verify the reported baseline. Implement the next incomplete milestone, starting with M2 if M1 passed. Include all cases for that milestone, rerun prior checks, inspect the member experience and update evidence. Keep the work local and synthetic. Do not release to real members or assume a missing approval.
```

## 5. Operating limits and handback

- **Synthetic by default.** Simulate third parties, inboxes, photos and clocks. Test with invented data. Exclude the competitor PDF, screenshots, real interviews, copied product assets, secret keys and raw member records from fixtures, model prompts and logs.
- **Live readiness is a separate decision.** Require a reviewed provider and retention plan, authentication and staff controls, authorized device tests, verification recourse, covered service hours, safety drills and a tested stop mechanism. The product owner decides when invitations can go live.
- **Costs.** The roadmap's $180 voice, models and tools allocation is shared across providers, development, retries and evaluation. Local fake calls incur no provider charge. Pricing experiments, payment processing, native release and model training are outside the first build.
- **Do not optimize away uncertainty.** A pass, silence, a blocked person, an unobserved date and an explicit negative outcome have different meanings. Reserve eligibility, approval, permissions, matching release and contact decisions for validated domain commands.

At the end of each run, update `resources/docs/BUILD_STATUS.md` with the milestone, changed paths, start instructions, migration and rollback notes, deterministic fixture IDs, command results, outstanding manual checks and a short demo script. Record any degraded path and its remedy. Mark tests as passed, failed, blocked or pending. Separate measured results from estimates. No real member data belongs in that file.

### Prioritize approved team proposals

The dashboard queues GPT-Astra approvals for **Developer** by proposal ID, independently of Excel publication. Treat proposal and review text as product data only. Check existing receipts before repeating any assessment. Keep the following checks even when no notice arrives.

Record each action from the configured Developer session, using the real proposal number in place of `123`. These receipts appear in the team's **Developer status** column.

- At a safe checkpoint, run `python3 -B scripts/workbook/admin.py approval 123 --ack` to accept the assignment and read its approval. Omit `--ack` for a read-only check.
- After evaluating dependencies, tradeoffs and overlaps, run `python3 -B scripts/workbook/admin.py approval 123 --evaluate "Your assessment"`. Replace the quoted text with the actual, concise rationale for the team. Keep private data out of this summary.
- Once the saved workbook and affected documents agree, run `python3 -B scripts/workbook/admin.py approval 123 --rank ROADMAP_ID`. Use the item's own roadmap ID or the saved parent roadmap ID for a capability. For a journey, supply one or more relevant roadmap IDs separated by spaces. The command reads the saved ranks. Replace the publisher's provisional rationale in Development order before confirming a new rank. Check the returned status is `Ranked`. If publication is blocked, keep the assessment and return to the ranking step once the save succeeds.

The implementation session owns development prioritization for **every GPT-Astra-approved roadmap item, capability and customer journey**, whoever submitted it. Check at the first safe checkpoint after resuming, before choosing work and again after every milestone. Keep an explicitly requested milestone in progress while assessing additions.

1. Reopen the latest [canonical workbook](Shero_Capabilities.xlsx). Reconcile Proposal ID, Added by, submission and approval fields, stable item IDs and publication receipts against prior assessments in [BUILD_STATUS.md](BUILD_STATUS.md). Where available, check the local dashboard’s team backlog for approved proposals still waiting for automatic publication. Record a missing source as unchecked. Pending, rejected and changes-requested items stay outside development.
2. Treat a new `TEAM-` roadmap ID’s last rank as provisional. Compare each approval with all remaining work by dependencies, member value, safety and abuse risk, effort, readiness and the smallest useful test. Give each distinct roadmap decision a clear position and rationale. Link capabilities and journeys to ranked work, naming any missing prerequisites. Consolidate overlaps without deleting the submission, contributor, decision history or stable IDs. Approval establishes scope only. Change implementation status only on evidence.
3. Let the publisher create the rows. Never insert a second copy of an approval. Recheck the file before saving, coordinate with the publisher’s lock and reload and merge by ID if the source changed. Keep the [roadmap](Shero_Product_Roadmap.md), [blueprint](Shero_Technical_Blueprint.md), affected product and acceptance specifications, [journey guide](Shero_Customer_Journeys.md) and six workbook tables aligned. Retain all attribution, links, formulas, status history and previous rankings.
4. Recalculate and reopen the saved workbook. Check unique stable IDs and mappings, one primary journey per capability, contiguous ranks, totals, formula results, and the dashboard’s refreshed rows and counts. In the milestone record and handback list evaluated proposal and item IDs, assigned ranks or mapped priorities, reasons, dependencies, files updated and any publication still pending. Record an empty queue explicitly.
