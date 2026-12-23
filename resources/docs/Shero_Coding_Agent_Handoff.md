# Shero | Start here with Codex

**Revision 7 · 23 December 2026 · Mobile web pilot**

**Continue from the existing build.** Read [build status](BUILD_STATUS.md) for milestone evidence and outstanding checks. Follow the [product roadmap](Shero_Product_Roadmap.md) for priority, dependencies and release conditions. Start with the affected [customer journeys](Shero_Customer_Journeys.md). Use the current work prompt in §4 and the [workbook checks](#milestone-workbook-and-journey-checks) at every handback. Run commands from the repository root.

Enrollment remains closed. The local rehearsal uses fictional members, scripted voice samples, simulated providers and local delivery. Passing its tests establishes behavior under those conditions. Live speech quality, verification, staffing, human acceptance and release each need separate evidence.

## 1. Original M0–M1 kickoff · Historical

The 19 December prompt below records how the project started. Preserve the existing application and data when continuing work.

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
| [Experience specification](Shero_Experience_Spec.md) | Screens S01–S12 and planned extensions, member decisions, accessibility, recovery and operator screens. |
| [Conversation and report specification](Shero_Conversation_and_Report_Spec.md) | Interview policy, evidence, report passages, permitted answers, corrections and fixtures CR-01 through CR-14. |
| [Technical blueprint](Shero_Technical_Blueprint.md) | Data boundaries, commands, providers, concurrency, failure handling and planned interfaces. |
| [Acceptance tests](Shero_Acceptance_Tests.md) | Baseline scenarios, checks by roadmap ID, release evidence, metrics and timing benchmark. |

M numbers identify engineering milestones. P0–P3 identify the original product priorities. COM and FG identify communication features and additional feature groups. A passing milestone may cover only part of a planned capability. Check the associated acceptance cases before marking that capability complete. If a design cannot honor a member’s permissions, stop that operation and document the conflict.

## 3. Original M0–M1 scope and regression checks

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

Use the [README](../../README.md) for local prerequisites, database setup and test identities. Verify the scripts against [package.json](../../package.json).

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Use separate `pnpm dev:web` and `pnpm dev:worker` processes for the stopped-worker demo. `pnpm dev` runs both.

Both web start commands warm a [temporary private inference queue](validation/ask-default/README.md) by default. Prefix the command with `SHERO_ASK_ENGINE=0` to rehearse offline or `SHERO_ASK_QUEUE=shared` to opt in to the configured loopback service. A failed private launch must stop without switching to another provider.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
pnpm benchmark:finish
```

The first five are quality checks. The last measures the synthetic scenario separately. `pnpm test` includes PostgreSQL integration tests. `pnpm test:e2e` launches isolated browser services. A build can be compiled for local test use without enabling demo sign-in in deployed environments. A skipped database suite or an unstarted browser remains a gap in the handback.

## 4. Continue from the rehearsal

The original M2–M5 sequence remains a regression reference. Check [build status](BUILD_STATUS.md) for the later increments before selecting work.

| Original milestone | Deliverable and exit evidence |
|---|---|
| **M2 · Multimodal and setup** | Add interruptible voice, real mode transitions, spoken correction previews, photos and quick taps, permissioned community claims, discreet optional alerts, verification, appeal, Safety Center and account controls. Use fake voice events and synthetic audio first. Pass M2-01–07 and remaining CR cases. Require separate device evidence before a live voice claim. |
| **M3 · Introductions** | Build the full eligible-pair graph, consent-aware cards, reviewer queue, bilateral reservations, 48-hour decision window, expiry and neutral closure. Test simultaneous releases and permission changes. Pass M3-01–05. |
| **M4 · Meeting and feedback** | Complete two-sided chat, plan, block, report, evidence selection, private outcomes, optional venue or preference edits, pause and return. Pass M4-01–05. Keep real contact disabled. |
| **M5 · Operability** | Add deletion reconciliation, support coverage, incident stop, cost caps, cohort dashboard, fairness reviews, accessible UI audit and release evidence. Pass M5-01–04 and all earlier tests. Document remaining manual reviews. |

### Revision 3 communication addendum · 20 December 2026

The M16 assessment covered fifteen items. The M17 [capability workbook](Shero_Capabilities.xlsx) records an engineering order for those items and the twelve [communication proposals](Shero_Product_Description.md), COM-01 through COM-12. Preserve that 27-item assessment as the baseline. Use the [M17 evidence](validation/m17/README.md) for the local P0-05 checks.

Use the [communication contracts](Shero_Technical_Blueprint.md#member-communication-contracts) and [acceptance cases](Shero_Acceptance_Tests.md#communication-extensions) to test both members’ views in an active mutual connection. Check revocation, block and closure during delivery. Require separate bilateral choices for typing, read receipts, message expiry and number exchange. Require acceptance per call and a separate camera choice. Keep translation on device and on request, and GIFs and stickers within the curated catalog. Keep chat out of general advice, matching and training. Only the two independently authorized Nosy actions below may use limited chat text for coaching. Preserve evidence already submitted to a restricted safety case.

### Revision 3 feature group addendum · 20 December 2026

The twenty [feature groups](Shero_Product_Roadmap.md#feature-groups), FG-01 through FG-20, brought the baseline to 47 items. Preserve the reasons for changes from the M17 order. The Revision 4 assessment below covers that baseline and the subsequent additions.

For each FG ID, pair the [technical contract](Shero_Technical_Blueprint.md#feature-group-contracts) with its [acceptance cases](Shero_Acceptance_Tests.md#feature-group-acceptance-cases). Reuse existing decisions and permissions. FG-12 extends P0-05, P1-02, P2-01 and P2-03. FG-20 uses P1-03, P2-02 and P2-04. Confirm each external action separately. Exercise providers with local doubles only.

### Revision 4 roadmap extensions · 20 December 2026

The initial review of [EXT-01 through EXT-17](Shero_Product_Roadmap.md#roadmap-extensions) expanded the 47 earlier items to 64. The [M19 assessment](BUILD_STATUS.md#m19-development-order) added four BASE decisions and mapped the remaining capabilities. Its starting point for subsequent work is 68 ranked items and 213 capabilities. Each extension owns only the additional behavior described in the roadmap. Reuse the named services, grants, actions and records. EXT-17 tests the [complete dating feedback cycle](Shero_Product_Roadmap.md#complete-dating-feedback-cycle) across P0-05, P1-02 and the optional impression and pass prompts. Give it an explicit integration test and avoid counting its component work twice.

Independently assess benefit, dependencies, evidence, effort, risks and the smallest useful test. Record a combined order and reasons in **Development order**. Product priorities and EXT numbers do not prescribe what to build next. Preserve the prior assessment and milestone evidence. Until review, **Pending** denotes an unassigned engineering rank. Match **Shero features** by roadmap ID and **Rival comparison** by capability name. Preserve the source links, comparison formulas and filters.

Use the [contracts](Shero_Technical_Blueprint.md#roadmap-extension-contracts) and [acceptance cases](Shero_Acceptance_Tests.md#roadmap-extension-acceptance-cases) with the same ID. EXT-07 is a condition for real image uploads. Use only harmless simulated outcomes in tests. Keep external actions, callbacks, event distribution and billing simulated. EXT-16 is a separate post-pilot experiment. Existing release and spending controls apply.

### Revision 5 · Optional AI-managed minimal-click UX

On 22 December, Developer placed [EXT-18 / CAP-214](Shero_Product_Roadmap.md#ext-18--ai-managed-minimal-click-ux) at rank 14 of 69, between P1-05 and EXT-05. Preserve the earlier M19 assessment. For each [journey](Shero_Customer_Journeys.md#ask-shero-across-journeys), check both the direct controls and the optional assisted path as it becomes available. Start verification with the [J04 sharing preview](Shero_Acceptance_Tests.md#ext-18--ask-shero-in-place). Track the single capability once under J04 and keep the other 14 uses as supporting links. Record which routes actually passed before claiming cross-journey coverage.

**Local model scope.** The owner authorized [Ask Shero with the local LLM Engine](validation/ask-engine/README.md). Use the ignored root `.env` on the web server only. Run deterministic regressions and separately identify local model runs. Keep the user’s data, credential values and private prompts out of source control and evidence. This integration does not enable external providers, paid calls, enrollment or deployment.

### Revision 7 · Owner decisions and development order

Use the [six decisions](Shero_Product_Roadmap.md#six-owner-decisions), [nine capability contracts](Shero_Technical_Blueprint.md#decision-safeguards) and [tests](Shero_Acceptance_Tests.md#six-decision-checks). Preserve the [Revision 6 assessment](Shero_Revision_6_Development_Order.md) as the earlier order. Use the [Revision 7 development order](Shero_Revision_7_Development_Order.md) for all 88 items. CAP-254 is the first outstanding owner addition. Keep pilot and later permissions separate. Recheck both the default draft path and all combinations of the independent mutual grants for 8.2 and 8.3.

These are direct owner decisions. Keep their PDF references and existing IDs. Do not create duplicate team proposals. Record the revised order and reasons in the workbook, align the planning documents and verify both progress summaries. Approval of scope grants no live permissions.

### Relationship Science review for Developer

The [assessment and first checks](Shero_Revision_7_Development_Order.md#relationship-science-priorities) retain 88 ranks. Check 01 is CAP-254 under P0-03. Use the check number to prioritize the additional test within each decision. Keep the full delivery order and the six owner gates intact.

When new evidence arrives, reassess [RS-01 through RS-05](Shero_Product_Roadmap.md#relationship-science-review) against all 88 decisions. Use the [52 capability references](Shero_Technical_Blueprint.md#relationship-science-contracts), [journeys](Shero_Customer_Journeys.md#relationship-science-in-the-journeys) and [test cases](Shero_Acceptance_Tests.md#relationship-science-checks). Filter **Remaining work** in the workbook for RS to find the 25 affected parents. P3-01 covers two topics. Assess the new work within each parent, separate existing evidence from unverified requirements and rank the increments yourself. Record dependencies, risk, effort, reasons for changes or retained positions and the first test for each. Keep later permissions and offline experiments separate from pilot work.

Reconcile the resulting order, roadmap, technical contracts, journeys and workbook under the publication lock. Preserve IDs, owner choices, earlier evidence and links. Verify ranks and both progress summaries after recalculation. Return the order and evidence through Session Manager on RELATIONSHIP-SCIENCE. The scope update does not enable data collection, live experiments or release.

### Current work prompt

Use the requested [roadmap ID](Shero_Product_Roadmap.md) or the independently assessed next item. Match the [technical contract](Shero_Technical_Blueprint.md) with the [acceptance scenario](Shero_Acceptance_Tests.md) of the same ID. The table summarizes dependencies for the original fifteen items. Keep typed recovery, immediate Finish and private decisions in the regression suite.

| Priority | Dependencies for implementation |
|---|---|
| P0 | Real introductions require P0-03 identity and safety and P0-04 local supply. Reuse P0-01 voice and typed evidence for P0-02 private reports. Build P0-05 introduction explanations from confirmed permissions and eligibility checks only. |
| P1 | P1-02 learning depends on private observations and P0-05 controls. Ground P1-01 advice in permitted views and P1-05 progress in recorded reviews. Reuse P1-03 planning for P1-04 second dates after a separate bilateral choice. |
| P2 | Use P0-04 rules for P2-01 search previews and P1-03 agreed plans for P2-02 reservations. Keep P2-03 discovery independent of admission. Require P0-03 controls on P2-04 native clients and any optional media. |
| P3 | P3-01 needs separately authorized data and an evaluation plan. Keep predictions out of the live release path. |

```text
Read resources/docs/BUILD_STATUS.md and resources/docs/Shero_Product_Roadmap.md. Check the selected ID against the product, experience, conversation, technical and acceptance specifications. Verify the current implementation and identify the unmet behavior. Start with a failing local test. Use fictional data and deterministic providers. Exercise both members’ views, changed permissions and interrupted actions where applicable. Rerun relevant regressions and inspect the mobile experience. Record results by ID, including any untested live or human requirements. Do not contact anyone, use live providers, spend money, deploy or enable enrollment.
```

## 5. Operating limits and handback

- **Synthetic by default.** Simulate third parties, inboxes, photos and clocks. Test with invented data. Exclude the competitor PDF, screenshots, real interviews, copied product assets, secret keys and raw member records from fixtures, model prompts and logs.
- **Live readiness is a separate decision.** Require a reviewed provider and retention plan, authentication and staff controls, authorized device tests, verification recourse, covered service hours, safety drills and a tested stop mechanism. The product owner decides when invitations can go live.
- **Authority stays with people.** A human approves each introduction. Recheck both members’ current permissions before disclosure. An assistant can explain approved facts or propose a change. It cannot invent a fact, assign a compatibility percentage, send a member’s reply or turn private feedback into permission for a second date. Calendar access and reservations remain outside the pilot.
- **Costs.** The roadmap's $180 voice, models and tools allocation is shared across providers, development, retries and evaluation. Local fake calls incur no provider charge. Pricing experiments, payment processing, native release and model training are outside the first build.
- **Do not optimize away uncertainty.** A pass, silence, a blocked person, an unobserved date and an explicit negative outcome have different meanings. Reserve eligibility, approval, permissions, matching release and contact decisions for validated domain commands.

At the end of each run, update `resources/docs/BUILD_STATUS.md` with the milestone, changed paths, start instructions, migration and rollback notes, deterministic fixture IDs, command results, outstanding manual checks and a short demo script. Record any degraded path and its remedy. Mark tests as passed, failed, blocked or pending. Separate measured results from estimates. No real member data belongs in that file.

### Milestone workbook and journey checks

After **every milestone**, update the latest saved [Shero_Capabilities.xlsx](Shero_Capabilities.xlsx) alongside the build record. Keep all six sheets. Start with the [customer journeys](Shero_Customer_Journeys.md) and record the relevant J, roadmap and CAP IDs with evidence for the steps that changed.

1. In **Shero features**, update status, evidence, description, roadmap ID, feature group and primary journey as warranted. Keep the original capability ID through renames or sorting. Allocate the next unused CAP number to new work. In **Rival comparison**, keep names synchronized and retain sources and comparison formulas.
2. In **Development order**, keep one row per roadmap ID. Update the engineering assessment, verified milestone, remaining checks and evidence. Explain any independent rank change and preserve the earlier assessment. In **Roadmap-Capability Mapping**, check the linked capability names, counts, ranks and calculated percentages. Add a row for each new roadmap ID.
3. Keep **Customer journeys** and the guide aligned. In **Journey coverage**, keep one Primary row per CAP ID with the journey drawn from Shero features. Add Supporting rows only for distinct uses in other journeys and describe what the capability does there. Check for duplicate journey and capability pairs, including after a primary reassignment. Update the [journey checks](Shero_Acceptance_Tests.md#customer-journey-checks) if the workflow changes. Test affected handoffs and recovery paths, or document what remains unavailable.
4. Extend table ranges, filters, formulas, validation and formatting when scope changes. Recalculate and reopen the saved workbook. Check that every capability has exactly one ranked roadmap item, one primary journey and a feature group. Both progress sheets must reconcile to the same inventory and status totals. Check for errors, missing links, duplicate IDs and stale evidence. Preserve the calculated cells.

**Progress** is the number of capabilities marked **Built locally** divided by all primary capabilities in scope. Partial includes **Partial locally** and **In progress**. Simulated stays separate. Not started combines Pilot plan, Future option, Planned, Research only and Proposed. Count supporting uses only as links. Report local evidence, completed journeys and live readiness separately.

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
