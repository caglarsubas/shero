# Shero | Technical blueprint

**Engineering contract · Revision 7 · 23 December 2026**

Keep the web application and worker on a shared PostgreSQL database. The [current build](BUILD_STATUS.md) runs locally with fictional adults, simulated media and deterministic providers. The same domain rules must hold if every model, notification and background job is unavailable.

**Critical separation.** A member can confirm a profile, finish their photos and become eligible while an optional private report is still processing. No match query, reviewer action or introduction may read that report.

See the [Revision 6 contracts](#owner-core-contracts) for owner IDs, boundaries and tests. Follow the [roadmap priorities](Shero_Product_Roadmap.md#delivery-priorities) and [engineering handoff](Shero_Coding_Agent_Handoff.md). Sections 1–6 define the baseline design. [Section 7](#7-priority-contracts) covers P, COM and FG items. The [roadmap extension contracts](#roadmap-extension-contracts) describe the additional behavior and the [complete dating feedback cycle](#complete-dating-feedback-cycle). The [conversation contract](Shero_Conversation_and_Report_Spec.md) defines permitted inputs and outputs. The [test matrix](Shero_Acceptance_Tests.md#roadmap-acceptance-scenarios) lists scenarios to implement. Proposed endpoints, integrations and controls require implementation and evidence before release.

Trace each change from its [customer journey](Shero_Customer_Journeys.md) through **Journey coverage** in the [workbook](Shero_Capabilities.xlsx) to the relevant roadmap contracts. For a shared capability, verify the primary workflow and the affected supporting paths. For example, a block under J13 must also suppress pending contact in J07. Record test evidence against journey, roadmap and capability IDs in the milestone record. These identifiers belong to planning and acceptance records. No new member data is required.

## 1. Runtime and ownership

Use a pnpm workspace, strict TypeScript, Next.js App Router with Node route handlers, a Node worker, PostgreSQL through `pg`, ordered SQL migrations, Vitest and Playwright. Pin compatible versions in the workspace and lockfile. Use the same runtime validation schemas for HTTP, jobs and provider responses. Keep credentials and database clients out of browser bundles.

| Location | Owns |
|---|---|
| `apps/web` | Member and staff screens, server session checks, accessible controls, transport and error mapping. No eligibility logic in React. |
| `apps/worker` | Outbox dispatch, report generation, expiry, deletion tasks and reconciliation. Calls the same domain commands as web. |
| `packages/domain` | Pure decisions for permissions, readiness, reciprocal eligibility, state transitions, deadlines and metrics. Inject time and policy version. |
| `packages/contracts` | Validated transport types and versioned event schemas. Define each audience's output explicitly. |
| `packages/db` | SQL migrations, constraints, scoped repositories, role checks, transaction helpers and seeded fixtures. |
| `packages/providers` | Isolated adapters for authentication, voice, language, verification, private files and notifications. Later adapters cover public venues, calendars and reservations. Providers cannot change eligibility or permissions. |
| `tests` | Real PostgreSQL integration tests, independent browser sessions, fictional turns, race barriers and failure scripts. |

Use a local clock that tests can advance, a fake inbox, synthetic photos and fixed model responses. Keep external providers and their credentials disabled. The explicit local Ask Shero integration permits a loopback classifier for fictional questions. Ordinary test runs use the deterministic adapter. Demo role switching is local-only. Refuse a deployable build with demo authentication enabled. Publish a sample environment file containing placeholders only.

The first build must run without cloud authentication, MCP servers or external AI. Provide the exact root scripts listed in the handoff for migration, seed, web and worker startup, tests and benchmark. Keep test databases distinct from development. Reject destructive resets outside a disposable local test database.

After dependencies and databases are ready, expose these root checks. Fail if PostgreSQL integration tests cannot run.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

## 2. Data boundaries

Use UUID primary keys, UTC timestamps and explicit foreign keys. Store time-zone identifiers with local scheduling choices. Intervals are half-open. Scope child references to their owner using composite foreign keys where appropriate. Every browser read goes through a named server projection. Use separate database privileges for restricted data.

| Tables | Critical fields and constraints |
|---|---|
| `members`, `admissions`, `verification_checks` | Separate account state, adult eligibility, territory, invitation redemption, admission, photo consistency, appeal and suspension. Store opaque verification receipts separately from shareable photos. |
| `invitations`, `community_claims` | Invitation records carry campaign attribution. Unique member/community claim with opt-in time, matching permission, independent disclosure permission and revocation time. |
| `consent_events`, `permissions` | Append purpose, policy version, grant or withdrawal and time. Maintain the current decision in the same transaction. Separate processing, voice, private report, matching, disclosure, reminders, research and training. |
| `interviews`, `turns` | Member, status, topic, mode, active duration and optional extension choice. Unique interview and client turn ID. Retain only permitted evidence under an expiry policy. |
| `profiles`, `facts`, `edit_previews` | One profile per member with monotonic `profile_revision`. Facts include typed value, subject, source reference, confirmation state, requirement strength, allowed uses, approved wording and expiry. Previews bind owner, base revision, proposed differences and expiry. |
| `report_heads`, `report_runs`, `report_sections` | Owner-only source snapshot reference, current `report_revision`, attempt, state, stage times, deadline and lease. Unique member/revision/attempt. Each section references its supporting evidence. |
| `readiness`, `pair_reviews`, `proposals` | First readiness, current confirmation and availability. Each review pins ordered distinct members, both profile revisions, both approved presentations, policy version and reviewer decision. Enforce one proposal per released review. |
| `member_slots`, `decisions`, `pair_exclusions` | Primary key on slot member. One private response per proposal and member. Canonical excluded pair with restricted reason. Enforce participant membership for slots and decisions. |
| `connections`, `messages`, `plans`, `outcomes` | Unique connection per proposal. Messages have participant-only access. Isolate planning inputs. Unique private current outcome per connection and reporting member. |
| `blocks`, `safety_cases`, `case_evidence` | Directional block with bilateral enforcement. Restricted case queue, assigned responder, relevant selected evidence, appeals and access audit. |
| `command_receipts`, `outbox`, `job_leases`, `audit_events` | Dedupe commands and effects, reclaim jobs after worker crashes, record staff actions and reason codes without private payloads. |

Keep invitation attribution identifiers separate from member-facing data. Add scoped records for waitlist opt-ins, private photos, time windows, help tickets, notification choices, provider costs and deletion receipts as those workflows ship. Never log invitation codes. Treat invitations as admission credentials only where the operator granted capacity. An invite to express interest alone is not admission.

### Fact contract

```json
{
  "fact_id": "f3",
  "field": "running_day",
  "value": "saturday",
  "source_turn_id": "t9",
  "evidence_span": {"start": 9, "end": 17},
  "confirmed": false,
  "use_for_matching": false,
  "share_allowed": false,
  "revision": 2
}
```

For final text `I run on Saturday.`, the span extracts `Saturday`. Normalize final turns once to NFC. Index Unicode code points from zero with start included and end excluded. Use code-point arrays in TypeScript. A transcript correction creates a new immutable final turn. Never reuse old spans against new text. A fact's `revision` versions its evidence and value. The aggregate `profile_revision` also changes on policy-relevant permission or presentation edits. An unconfirmed fact is ineligible for matching and disclosure, regardless of model confidence.

### Audience-specific projections

- **Owner** sees their facts, permission choices, approved portrait, current report and their own feedback. Separate matching and sharing toggles default off. Confirmation alone grants neither.
- **Eligibility service** reads confirmed, current, match-enabled fields. Private constraints can veto a pair without appearing in the explanation. Unknown required values hold the pair.
- **Reviewer** receives eligibility results and permitted review material. **Card composer** receives only approved disclosures and photos. Build each direction independently. Shared reasons need current evidence, matching permission and approved wording from both people. A share-only sentence can appear in a portrait without affecting selection. Hold a pair lacking an honest, publishable reason.
- **Connection participants** read their chat and mutually offered planning options. The matching and report services have no chat access. **Safety staff** can inspect assigned evidence through a separately audited path.
- **Community organizer** receives no identities, decisions or outcomes. An invitation never creates membership. Offer a separate self-claimed opt-in. Only two active matching grants allow a soft shared-interest signal. Naming a community requires both display grants. Removal invalidates dependent output. No queue boosts.

Exclude health disclosures, ethnicity filters, ethnic exclusion text, sexual history and verification media from profile extraction, report context, prompts and matching. Gate prohibited content before durable intake or any downstream extraction or generation. If transcription is necessary, use only an authorized temporary processing path and discard prohibited segments before creating normalized final turns. Do not silently retain original rejected text as evidence. Ask for reformulation when necessary. Never pass opaque free-text preferences into eligibility logic.

## 3. HTTP contract

All paths below follow `/api/v1`. Use snake_case JSON. Derive identity and role from the server session. Validate origin and CSRF protections on browser mutations. Use `Cache-Control: private, no-store` for personal responses. Reject unknown fields. Do not serialize a database row directly.

Every mutation carries an `Idempotency-Key` scoped to actor, method and route. Atomically persist the request fingerprint, outcome and stable resource reference with the domain write. A replay with the same payload returns the same logical effect under current access checks. Reject key reuse with a different payload. Never replay a withdrawn disclosure from a cached response.

Use 201 for creation, 202 for accepted work, 200 for reads and completed changes. Return 401 for missing login, 403 for denied capability, 404 for inaccessible resources, 409 for stale or conflicting state, 422 for invalid fields and 429 for throttling. Return a stable error code, opaque request ID and permitted recovery action. Suppress another person's state.

| Operation | Input and effect |
|---|---|
| `POST /waitlist`, `GET /me/setup` | Minimal permitted contact opt-in for eligible adults outside the cohort. Return next setup steps. No voice or report work for unadmitted users. |
| `POST /invitations/redeem`, `POST /me/consents` | Redeem once. Record explicit purpose decisions. Require an accepted invitation, admission, account control, adult eligibility, DC scope and processing grants before sensitive intake. Otherwise show minimal waitlist or next required step. |
| `POST /interviews`, `POST /interviews/{id}/turns` | Start or resume the member's open interview. Accept `client_turn_id`, mode and text or temporary audio reference. Return the next topic, short prompt, capture status and candidate facts. |
| `GET /interviews/{id}`, `POST /interviews/{id}/pause` | Resume at the last acknowledged topic. Persist the active duration and mode. Reject stale voice callbacks after a mode change or pause. |
| `POST /interviews/{id}/finish` | Close intake once. Return the review immediately with confirmed facts, pending suggestions, missing requirements and optional report status. Queue permitted private work transactionally. Never wait for the report worker. |
| `GET /me/profile`, `POST /me/edits/preview`, `POST /me/edits/{id}/confirm` | Read the current revision. Translate voice or text into a scoped, typed preview. Confirm by opaque edit ID and expected revision. A stale preview requires renewed review. |
| `POST /me/profile/confirm`, `POST /me/profile/matching`, `POST /me/profile/sharing`, `POST /me/permissions/revoke`, `POST /me/profile/forget` | Confirm facts against a revision. Record each matching or sharing decision explicitly. Withdraw a permission immediately or forget a detail without depending on a model. |
| `GET /me/report`, `POST /me/report/retry` | Return current stage, elapsed time, delayed flag and next action. Include content only for the current ready revision. Retry a terminal failed attempt with its revision and attempt number. |
| `DELETE /me/report`, `POST /me/report/edits/preview`, `POST /me/report/edits/{id}/confirm` | Require owner and expected report revision. Delete invalidates all work and future regeneration until fresh permission. A prose edit never mutates a profile. |
| `POST /me/photos`, `POST /me/verification`, `POST /me/communities` | Attach owned media, submit checks or change explicit community permissions. Outcomes come from trusted adapters or authorized staff. |
| `GET /me/home`, `POST /me/readiness` | Show next action, next staffed review date or current introduction. Confirm intent, broad availability and willingness to meet within 14 days. |
| `GET /reviews`, `POST /reviews/{id}/intent` | Separate staff and member projections. Ask each member privately whether intent is current using an opaque request, before revealing the other person. |
| `POST /reviews/{id}/approve`, `POST /reviews/{id}/hold` | Reviewer only. Supply both expected revisions and review version. Approval performs the full release transaction. Holds use restricted reason codes. |
| `GET /proposals/{id}`, `POST /proposals/{id}/decisions` | Participant-only card and own decision. Accept, pass, withdraw or flag inaccuracy. One-sided acceptance is private. |
| `POST /connections/{id}/messages`, `/plans`, `/outcomes`, `/close` | All four paths use the same connection prefix. Check membership and action-specific state. A private answer never sends a message. |
| `POST /me/pause`, `POST /me/resume`, `POST /blocks`, `POST /safety/reports`, `DELETE /me` | Enforce different lifecycle actions. Preserve reporting after closure. Recheck intent on return. |

### First working path

With an admitted local member, submit one typed turn using an opaque `client_turn_id`. Retry the same turn to confirm it has one effect. The following is a minimal synthetic Finish exchange. Use UUIDs in implementations. The client sends only the choices below, with the session and idempotency key in headers. A requested reflection requires a separate current report permission.

```json
{
  "expected_interview_revision": 4,
  "request_private_report": true
}
```

The server returns the review and a reference to private work in the same response. The simplified example shows the unresolved path where the member stopped early.

```json
{
  "interview_state": "finished",
  "profile_revision": 12,
  "review": {
    "confirmed_fact_ids": [],
    "pending_fact_ids": ["f3"],
    "missing_required": ["relationship_intent", "availability"],
    "portrait": []
  },
  "report": {"report_revision": 1, "attempt": 1, "state": "queued"},
  "next_action": "review"
}
```

Return authorized review data alongside these references or from the existing editable session cache. Populate the first view without waiting for a provider. When the member declines, return `report: null` and enqueue nothing. Reject conflicting Finish bodies for a closed interview. Never grant readiness from this response. No ID supplied in a body may replace the actor derived from the session.

### Example edit

In a separate fixture, a correction to “Saturday, not Sunday” must produce exactly the same review as a typed correction. All JSON examples use short illustrative IDs in place of UUIDs.

```json
{
  "edit_id": "e7",
  "base_profile_revision": 12,
  "changes": [
    {
      "fact_id": "f3",
      "field": "running_day",
      "before": "sunday",
      "after": "saturday",
      "source_turn_id": "t9"
    }
  ],
  "affected_outputs": ["portrait", "pending_proposal"],
  "permissions_changed": false
}
```

Confirm through `POST /me/edits/e7/confirm` with `{"expected_profile_revision":12}`. Lock the owner and affected pair, validate the preview and source, then commit revision 13, invalidate stale output and enqueue only authorized work. Conflicting numbers, negations, subjects or timelines require clarification. A private report-only correction must never change eligibility.

## 4. Interview and report execution

Aim for eight active minutes with five additional minutes only by choice. Pause time does not consume the interview allowance. Give a short topic cue and one adaptive question. Offer text from the first turn. On unreliable recognition, retain the last confirmed position and offer retry or typing. Never advance on missing speech. Stop capture on pause, mode change or loss of permission. Provide a brief privacy reminder before sensitive history.

**Report lifecycle**

```mermaid
flowchart TD
    Q["queued"] --> A["assembling"]
    A --> D["drafting"]
    D --> C["checking"]
    C --> R["ready"]
    X["Any unfinished stage"] --> F["failed"]
    X --> T["timed_out"]
    F -->|Retry| Q
    T -->|Retry| Q
    Y["Changed source or withdrawn permission"] --> S["superseded"]
```

1. **Finish** records the permitted evidence revision and queues an opt-in, owner-only draft. It may reflect report-permitted, unconfirmed details only with explicit unconfirmed labels. Never use unconfirmed facts for matching or sharing. Without enough reliable evidence, show what needs confirmation. Never invent a pattern to fill a section.
2. **Execute** by claiming a bounded lease with `FOR UPDATE SKIP LOCKED`. Commit stage changes before external work. Never hold a database transaction over provider calls. Show actual committed progress. Members can upload photos, finish missing fields or leave and return.
3. **Publish** only if owner, permission, revision, attempt, lease and deadline still match. Check every number, relationship, quoted span and attributed conclusion against evidence. Withhold invalid drafts. On a confirmed source edit or withdrawal, increment `report_revision`, supersede obsolete runs including already visible drafts, hide stale content and regenerate only with permission. An edit preview changes nothing. A report-only edit supersedes its affected run without touching the matching profile. Approving a report never promotes its statements to facts.
4. **Recover** after 90 seconds by displaying a delay notice. At 180 seconds, atomically mark unfinished work `timed_out` even if its lease remains active. Enforce this at read, claim and publish as well as in a sweeper. An explicit retry creates one new attempt on the same revision with a fresh deadline. Duplicate retries coalesce. Late results cannot overwrite a successor.
5. **Measure** elapsed time from Finish through validated publication for initially requested reports. Use the [benchmark](Shero_Acceptance_Tests.md) with p90 ≤60 seconds, counting errors as misses. Show timeouts, errors, cancellations and retry counts separately. Label synthetic timings as simulations. Do not invent an ETA.

Write outbox events in the same transaction as changes. Include `event_id`, `event_type`, `schema_version`, `aggregate_id`, `aggregate_version`, `occurred_at` and opaque correlation ID. Consumers deduplicate by event ID and effect type. Examples include `report.requested`, `profile.changed`, `proposal.released`, `connection.opened` and `contact.revoked`. Recheck current state and permission at dispatch. A notification contains a generic update only. Never deliver to a real recipient during local testing.

## 5. Pairing under concurrency

A ready candidate has current consent, approved checks, confirmed requirements, no suspension or pause, no occupied slot, willingness to meet within 14 days and a readiness confirmation less than seven days old. At seven days request reconfirmation. Active connections remain open. Require mutually acceptable age, partner preferences, travel, scheduling and hard requirements in both directions. Respect blocks and prior passes. Compute maximum disjoint coverage on the full general graph. Review plausible pairs, break comparable ties by longer waits and allow abstention.

**Serialization rule.** Every operation touching a pair locks both member rows in ascending UUID order, then the review or proposal, then dependent records. For a single-member change, discover any occupied pair before locking. Re-read membership under lock and restart on change. Retry serialization conflicts with a bounded policy and the same command key. Recheck deadlines using server time after acquiring locks.

| Race | Required result |
|---|---|
| Two reviewers choose the same member | Recheck staff authority, operating switch, current pair-specific intent confirmations, releases, eligibility, permissions and both revisions. In one transaction create the pending proposal, both unique member slots, two card references and outbox rows. A slot conflict rolls everything back. |
| Approval versus correction | An earlier material edit rejects stale approval. A later edit withdraws affected pending proposals, hides cards and queued openers, releases both slots and requires fresh review. Recheck derived content in established connections. |
| Acceptance versus expiry | At or after release plus 48 hours close an unanswered proposal neutrally. Before expiry, only two independent yeses create one connection. Transfer both slots without a gap. Never expire the active connection on the proposal timer. |
| Pass, pause or block versus contact | Pass records a pair exclusion. Pause withdraws pending offers but preserves existing mutual chat. Blocking closes pending or active contact, excludes the pair and cancels queued contact. Recheck access on every read, write and dispatch. Ensure closure and slot release are atomic. |
| Closure versus feedback | Release both slots on closure. Keep private outcome and safety submission available to authorized former participants. Ask whether they met first. Neither a plan nor a single report confirms a joint date. |

## 6. Evidence across the complete build

By M2, seed a fictional member who joins by community link, declines community use, types a response after failed voice capture and finishes while the report worker is stopped. The member sees the review immediately and completes checks. Start the worker. Exercise delay, timeout, retry and a late result. Correct Saturday by voice preview, confirm once and refresh. A second browser acting as the reviewer must see no private report, source transcript or affiliation.

By M4, use independent database connections and barriers to race approvals, expiry, blocking and edits. Run two member browsers through mutual acceptance, chat, a proposed meeting and separate feedback. Assert that an outcome is invisible to the other member and chat content never appears in a baseline provider request. Test any enabled, isolated Nosy action separately under [Revision 7](#decision-safeguards). Repeat with denial, stale sessions and deleted accounts.

By M5, record first readiness once. For 28-day reach include everyone first ready in the cohort. Count a member once for a jointly confirmed first date within their own window with two private yeses. Allow seven more days for responses. Track unanswered cases separately. A fixture of 40 members, six confirmed dates, five paired answers and three distinct mutually positive pairs yields 15% reach, 83.3% feedback coverage and 60% date quality.

Keep logs limited to opaque IDs, stages, durations, counts and error codes. Test deletion through derived outputs, private objects, active jobs and provider stubs. Document backup expiry and isolated evidence exceptions before admitting real people. A global release stop must halt new proposals and outbound invitations while preserving blocking, reporting and deletion.

## 7. Priority contracts

The following changes extend the baseline. Paths are relative to `/api/v1`. Reuse [command dispatch](../../packages/db/commands.ts), [ordered member locking](../../packages/db/pair-locks.ts), [worker jobs](../../apps/worker/jobs.ts) and the current permission and deletion machinery. Introduce new routes through explicit role checks and validated schemas. Include new connection paths in pair discovery before acquiring locks. Do not treat an opaque reference as permission to read its target.

| Delivery rule | Required behavior |
|---|---|
| Isolation | Keep each new capability off until enabled for the approved environment and cohort. Never promote synthetic identities, fixtures, provider responses or metrics to a live cohort. Reserve eligible provider costs before dispatch. Preserve typing, review and safety access when a budget or provider fails. |
| Revisions | Bind each read or draft to its audience, source versions, current grants, expiry and applicable pair or plan revision. At confirmation, delivery and reopen, recheck those dependencies against server time. Discard stale material and require a new preview. |
| Minimal data | Send each adapter only its allowlisted projection. Keep private text and media out of events, analytics and request logs. Specify retention, revocation, backup expiry and deletion receipts for every new store and processor before enabling writes. |
| Recovery | Apply §3 command receipts and §4 worker deduplication. Publish only from a current lease. A stop prevents new external actions. Keep withdrawal, blocking, safety reporting, deletion and reconciliation of earlier actions available. Restoring service cannot replay canceled work. |

### P0. Pilot foundations

#### P0-01. Voice and text

Use one interview controller across modes. Bind each temporary stream to `member_id`, `interview_id`, `capture_id`, question and revision. Check admission, recording and processor permission before opening a live stream. A partial caption is local and unsent. Commit a final transcript once through the existing turn command using its client turn ID. Ignore late callbacks after a new capture, withdrawal, pause, mode change or backgrounding. Stop the stream, discard temporary audio after processing and reconcile the last acknowledged turn on return. Never restart the microphone automatically.

Use replaceable speech recognition, language model and speech synthesis adapters. Pass the language model only permitted evidence, the current topic and allowed dialogue actions. Require a structured reply with a proposed action, one prompt and any candidate facts linked to source spans. The server validates evidence, topic and time budget before displaying or speaking the reply. Never send a partial transcript to the language model. Interrupt playback on a new answer or mode change.

If a language adapter cannot interpret a turn, offer a structured answer, rephrasing or skip. Retain the original core review path. Measure speech misses, switches, successful recoveries, correction time, completion and elapsed versus active time by mode, separately for simulated and authorized device runs.

#### P0-02. Rich private report

Extend the [existing report schema](../../packages/contracts/report.ts) with a versioned section collection. Preserve the short opening reflection for older clients. The [conversation spec](Shero_Conversation_and_Report_Spec.md) defines the ten possible sections. Each section has a stable key, state, evidence references with source revisions, labeled observations, optional question and edit provenance. An unsupported section returns `open` with no invented text. A pattern requires independent examples. Confirmed requirements and tentative interpretations have different types.

Validate and publish the complete permitted version atomically under §4. An invalid claim fails validation. Sparse evidence is valid. A passage edit or removal uses the report revision and section key, cannot modify profile facts and must survive a retry of older work. Never let a new generation reinstate removed text or stale evidence. Validate the full report against the existing 60-second publication target without delaying Finish.

#### P0-03. Identity, safety and release

Replace local actor switching at the deployment boundary with verified member sessions and staff multi-factor authentication. Separate account control, adult eligibility and selfie consistency receipts. Verify the provider, attempt ID, media version and current member status on callbacks. Reject stale successes after a retry, replacement, appeal decision, suspension or deletion. Unresolved verification holds introductions. Keep the retry and staffed appeal routes accessible.

Require primary and backup coverage for new offers and outreach. Enforce the incident stop in both commands and dispatch. Keep assigned case evidence, access audit and appeals separate from ordinary support. Test service recovery, account deletion and an isolated restore against actual storage and processor retention policies before enrolling anyone.

Before accepting real member images, verify [EXT-07 screening and escalation](#roadmap-extension-contracts) across all upload paths. Photo consistency, permission to display an image and content clearance are separate decisions.

[M25](validation/m25/README.md) implements the local EXT-07 rehearsal. Migration 050 binds two results to a current photo revision and attempt. The projection denies missing, pending or mismatched clearance. Owner preview and thumbnail routes return a synthetic illustration identifier only. The worker uses a fake destination and retains one opaque disposition per successful report. The on-call safety view exposes minimal receipts and audits access. Chat and coaching have no image input. No real file, hash service or reporting integration is enabled.

#### P0-04. Local pool and two-sided eligibility

Compute reciprocal eligibility before reviewing preference fit. Use the same time, travel, readiness and permission rules for setup, pairing and release. Hold unresolved requirements. Track the full ready pool, pairs with a publishable reason and staffed capacity separately. Count zero-option members. Use [maximum disjoint pairing](../../packages/domain/graph.ts) before applying the five-pair batch limit. Record a restricted decision reference with the evaluated policy, both revisions, rule outcomes, reviewer action and release time. Keep staff diagnostics out of member responses.

#### P0-05. Memory and compatibility explanations

Extend the fact and grant model with optional `valid_until` per use. Resolve the earlier of source expiry, grant expiry and explicit withdrawal. Reconfirmation cannot extend source retention. Check on every use, including before cleanup runs. Expired firm requirements hold affected decisions until the member resolves them. Material edits invalidate dependent previews, cards, reminders and openers. A new wording needs a new grant.

| Input | Allowed use |
|---|---|
| Intent, family plans, age and partner preferences, explicit requirements, time and travel | Apply current confirmed constraints in both directions. Keep missing answers distinct from disagreement. |
| Lifestyle, social energy, communication, emotional needs, conflict resolution, affection and relationship pace | Use voluntary, member-confirmed preferences where permitted. Describe behavior in approved language. Never infer a personality or attachment label. |
| Values, financial attitudes and long-term direction | Allow concrete, approved choices such as shared saving goals. Keep the pilot's private values-alignment answer isolated. No inferred beliefs, income proxies or sensitive identity filters. |
| Attraction | Keep a person's experience private. A separately stated, permitted preference needs its own confirmation. Never score appearance, infer a type from pictures or turn a pass into a rule. |

For each card store the permitted fact revisions and approved wording references for its subject. Build shared reasons only when both members allow that use. Show up to two reasons and a supported question or difference. Expand into the [seven explanation dimensions](Shero_Conversation_and_Report_Spec.md) only where supported. Use a coarse feasibility statement without exposing calendars or locations. Store the owner's actual checks separately. “We checked your updated 30-minute limit” requires a recorded check. It cannot establish that changing the limit caused selection. Never include another person's hidden criteria, a compatibility percentage or a prediction of attraction.

### P1. Guidance and follow-up

The preference preview in P1-02 can be tested with two fictional date records before any new assistant, venue or messaging integration. The following routes are proposed additions.

#### P1-01. Ask Shero

Use the same entry point as [EXT-18](#ext-18--request-routing). P1-01 owns grounded advice. A request for a current value or a direct control can use the authorized application view without generating advice.

`POST /me/questions` accepts a question, a context (`profile`, `wait` or `introduction`) and the applicable revision and reference. Construct a read-only input for exactly that context. For an introduction use only the card visible to the asker. Return an answer with references the member can open, an editable draft or an explicit unknown. Check access again before returning an answer. A closed introduction, block or revoked source invalidates in-flight work. Exclude hidden criteria, decisions, private interviews, messages, cases and verification data. Give the assistant no send, search or edit capability.

Enable optional image advice separately. Allow a redacted preview of the member’s own profile screenshot or solo photo only. Strip metadata locally and reject other people, conversations, contact details and uncertain inputs before upload. Require specific processor permission. Expire the image after the request and prohibit reuse for matching, training or verification. Keep this path disabled if screening or deletion cannot be demonstrated.

#### P1-02. Learning the member controls

Extend [private outcomes](../../packages/db/migrations/016_meetings.sql) with owner-scoped, optional observations keyed by meeting and revision. Keep attraction, relationship fit, introduction accuracy and logistics distinct. Route safety concerns to the separate reporting flow and exclude them from suggestion inputs. Preserve the direct quiet-venue edit from one specific complaint. It applies only to planning. Asking about recurrence requires a separate analysis grant and at least two distinct relevant dates reported by the same member. The [complete dating feedback cycle](#complete-dating-feedback-cycle) reuses this threshold and the commands below.

| Proposed command | Transaction and result |
|---|---|
| `POST /me/learning/preview` | First return authorized dated examples, exceptions and uncertainty without selecting a trade-off. If the member names a change, return the affected values before and after, scope, expiry and expected revisions. Direct corrections need no recurrence. Never read the partner’s answer. |
| `POST /me/learning/{id}/decision` | `edit` produces a fresh preview. `dismiss` closes it. `apply` rechecks evidence, grant, expiry and target revision under lock. Write one dated change and invalidate affected outputs. Never add a sharing grant or weaken a firm requirement. |
| `POST /me/learning/{id}/undo` | Return a new preview for a still-permitted old value. Require `apply` on that preview. Reject stale reversals that would overwrite a newer choice. |

Withdrawing analysis stops comparison and invalidates dependent drafts. An independently confirmed preference has its own use controls. **Forget** shows the affected scope, ends that use immediately and removes dependent content through the deletion workflow. Preserve only the revision needed to reject late writes. Link the next relevant check to the applied revision in the owner's private view. Measure reviewed, edited, applied, dismissed and reversed suggestions separately from date outcomes.

#### P1-03. Public plans, reminders and trusted contacts

Extend `POST /connections/{id}/plans` with private constraints and a versioned shared proposal. Intersect availability, travel, budget, food, alcohol-free choices, activities and weather alternatives. Ask for practical needs only. Return up to two current, reachable public options or a manual fallback. Keep private constraints out of venue queries. Record the source and freshness of hours, cost and availability. A suggestion never implies a reservation.

Require both members to agree to the same revision. Store reconfirmation per person separately. Replacing the time or place clears both approvals and reconfirmations. Recheck member opt-in and plan revision before each discreet reminder. Cancel pending reminders on supersession, cancellation, block or closure.

`POST /connections/{id}/plan-shares` requires a separate member preview and explicit grant for one recipient, agreed revision and expiry. Return a revocable link. Require independent recipient verification so forwarding a URL grants no access. Release the approved public time and place only. Recheck on every open and revoke on any plan change, withdrawal, expiry, block or closure. Explain that a recipient may retain what they already saw. No tracking or automatic contact.

#### P1-04. Second-date assistance

`POST /connections/{id}/second-date-help` records a private, expiring request or withdrawal with an owner-only revision. Offer the choice symmetrically to active participants. Neither response timing nor public version numbers may expose a pending request. Under the pair lock, two current grants create one draft per request pair. Recheck both before display. Either withdrawal, expiry, block or closure invalidates an unapproved draft. Agreement on a plan uses P1-03. No invitation, booking or message is sent by this command.

The [current plan](../../packages/db/migrations/016_meetings.sql) is keyed by connection. Add a planning round with a unique `(connection_id, ordinal)` and a stable `plan_id`. Migrate existing plans and offers as round one. Key choices, reminders, shares and later bookings by plan and revision. A second plan must preserve the first. Never read feedback to unlock planning or write [second attendance](../../packages/db/migrations/028_second_date.sql) from a request. The [outcome calculation](../../packages/domain/metrics.ts) requires a jointly confirmed first date and independent reports of the same later local day for follow-through.

#### P1-05. Weekly progress and human review

Extend `GET /me/home` with a private summary of recorded reviews, changes, unresolved checks and the next staffed review if scheduled. Distinguish no activity from a search without an offer. Deduplicate opt-in updates by member, wait episode and local week. Suppress paused, stale or closed searches. Never publish queue position or candidate counts.

`POST /me/review-requests` previews the authorized reviewer view and opens at most one active second-opinion request per wait. Return status to the owner. Preserve wait age on routine readiness renewal. Route eligible waits reaching 14 days to a reviewer even when updates are off. Log assignment, response and resolution. A review cannot change search priority, renew readiness or bypass the release transaction.

### P2. Optional extensions

#### P2-01. Private search preview

`POST /me/search-preview` accepts a hypothetical change to travel, age range within adult eligibility, broad availability or preference emphasis. Evaluate it against a permitted snapshot with the same reciprocal rules as P0-04. Do not reserve a pair, contact anyone, persist a new preference or change a queue. A member who wants the change must separately confirm a normal profile edit.

Start with fictional pools. Before real use, define minimum group sizes, coarse response bands, a query limit across sessions and tests for overlapping queries that reveal one person by subtraction. Apply suppression to the baseline, variant and difference. Return the same neutral response for small, unstable or revealing comparisons. Never return names, counts, precise changes or a forecast of when a match will arrive.

#### P2-02. Calendar and reservations

Keep manual choices available. Request time-limited free/busy access to a selected interval for each willing member. Store only permitted windows. Do not request titles, attendees or event locations. Share only mutual options. Revocation removes imported windows and invalidates dependent suggestions. Adding an agreed event requires separate permission.

`POST /connections/{id}/bookings` records one participant's approval of the provider, exact plan revision, shared data, price, payer and cancellation terms. Require both current approvals and recheck availability before dispatch. Persist a single booking intent and provider idempotency key per agreed revision. A timeout enters `unknown`. Reconcile before any retry or replacement. A change during dispatch triggers reconciliation and, where authorized, cancellation. Surface unresolved cost or cancellation to the responsible member and support. Never show a stale confirmation. A subsequent booking needs fresh approval.

#### P2-03. Optional discovery

Keep readiness, values, communication, priorities, hypothetical situations and life changes in a deletable owner-only exercise record. Skipping or completion cannot affect search, admission or priority. To retain a conclusion, have the member state and confirm a new dated fact using the normal edit flow. Begin with all uses off. Never copy exercise text into reviewer inputs.

#### P2-04. Native clients and private media

Reuse the same server contracts for iOS and Android. Prove screen-reader navigation, text completion, device revocation, interruption recovery and accessible safety controls on each platform. Register push delivery per device with permission. Use neutral alerts and reauthorize deep links before rendering content.

Gate voice notes and photos separately from native distribution. Require both participants to opt in within an active connection. Preview, strip metadata, moderate and recheck access on upload, explicit send and reopen. Use private storage, short-lived access and no persistent unprotected cache. Withdrawal, block or closure stops queued delivery and future access. Support reporting and deletion, with narrowly scoped case evidence. Exclude media from matching, advice and notification payloads.

### P3. Research only

#### P3-01. Outcome-trained matching

Require independent approval, sufficient coverage and separate permissions for research and training before fitting any model. Maintain a versioned record of allowed inputs, outcome cutoffs, grants and exclusions. Recheck withdrawals before each use. Exclude conversations, reports, safety records, verification data and private media. Use the [roadmap measures](Shero_Product_Roadmap.md#6-how-we-will-know-whether-shero-works) to define the population at each step.

| Question | Eligible observations |
|---|---|
| Did both accept? | Reviewed offers with a known decision outcome. Report expiries and missing decisions separately. |
| Did they meet? | Accepted pairs with equal time to meet. Separate jointly confirmed dates from disputed, one-sided and missing reports. |
| Did both want another date? | Jointly confirmed first dates with two explicit answers. Measure actual second meetings separately. |

Never assign rejection to an unseen pair or silence. Compare with the human-reviewed policy on later periods and unseen members. Report calibration, uncertainty, feedback coverage and selection bias. Evaluate proposed allocations offline, including unserved members, waits and coverage by group. Shadow results cannot change eligibility, ranking, contact or release. They cannot establish the outcome of an unmade offer. A live experiment needs a separate decision, predeclared benefit and stop criteria, independent review and rollback to the reviewed policy.

### Member communication contracts

The [12 communication proposals](Shero_Product_Roadmap.md#member-communication) extend the existing S10 chat after mutual acceptance. The COM identifiers are independent of development rank. Use the [communication acceptance cases](Shero_Acceptance_Tests.md#communication-extensions) for each release decision. Live calls, optional signals and external contact disclosure each need their own release review. Preserve basic text chat, the keyboard path, blocking and safety reporting without any new opt-in.

**Baseline.** The [message store](../../packages/db/migrations/015_contact.sql) has a nonempty text body, sequence number, delivery time and suppression time. The [contact worker](../../packages/db/contact.ts) commits delivery to the local inbox. The [current UI](../../apps/web/app/chat.tsx) exposes pending status and sent time. No read signal exists. The following changes are proposed.

**Authority and storage.** Resolve all paths below under `/api/v1/connections/{id}`. Extend [pair discovery](../../packages/db/pair-locks.ts) before accepting nested paths. Derive the actor from the session. Verify the active pair under §5 locks on each durable change. Recheck authorization on read, reconnect, dispatch and replay. A block, closure, deletion or suspension ends ordinary chat access, invalidates pending invitations and stops live streams. A search pause alone preserves existing chat. Retain private outcomes and the separate [safety evidence route](../../packages/db/evidence.ts) after closure.

Store per-member choices by connection, purpose, version and optional expiry. A joint feature requires two current grants for the same requested use. Keep unilateral choices private. Withdrawal stops new use immediately. Require a new decision after a change of scope. Reuse §3 command receipts for durable mutations. Never include message text, contact numbers, search terms, media payloads or call credentials in logs, job payloads, analytics, matching, training or general assistant requests. Only the dedicated [Nosy checks](#decision-safeguards) can project eligible message text into an expressly requested coaching operation.

#### Calls and contact exchange

| ID | Proposed operation | Required behavior |
|---|---|---|
| COM-01 | `POST /calls` with audio mode, then `POST /calls/{call_id}/decisions` | Store an expiring invitation with caller, recipient, mode and revision. Rate-limit requests. Accept once per invitation. Decline, timeout or cancellation ends it. Issue short-lived, participant-specific room credentials only after both agree. Require device permission before capture. Allow mute, hang-up, block and report. |
| COM-02 | Video invitation or `POST /calls/{call_id}/video` | A video invitation or upgrade needs two fresh approvals bound to that call and mode. Keep preview local and each camera off until its owner grants access and explicitly enables it. Stop video on withdrawal. Retain audio only with current permission. Fall back to text if the connection fails. |
| COM-12 | `POST /number-exchanges` and `POST /number-exchanges/{exchange_id}/decisions` | Bind a short-lived exchange to this pair and both verified number versions. Each sees their own number, the recipient and a warning that copies cannot be recalled. Two current approvals authorize both disclosures in one transaction. A change, withdrawal, expiry or block before that commit reveals neither. Never expose a number through the sign-in profile, invite, chat log or alert. |

Use a separate, approved real-time media service for calls. Bind signaling and media access to the active call. Use relayed media to avoid exposing personal network addresses to peers. Stop capture, terminate the room and reject late credentials at call end. No recording or transcription by Shero. Keep only the minimum call references needed for abuse reports and operational recovery. Test with a fake service before any device or provider trial.

For number exchange, keep contact values in a restricted store. Return the current verified value only to an authorized participant after the joint decision. Recheck access before each retrieval. A subsequent block or withdrawal closes further access. A new number needs a new exchange. The two grants can take effect together even though the devices may display them at different times.

#### Activity and message actions

| ID | Proposed operation | Required behavior |
|---|---|---|
| COM-03 | Ephemeral `typing` event | Require mutual opt-in. Send only activity, sequence and a short server expiry over an authorized channel. Drop stale events. Clear on idle, send, exit, disconnect or withdrawal. Persist no drafts or typing history. |
| COM-04 | `GET /messages` and `POST /messages/{message_id}/read` | Derive **Delivered** from confirmed inbox delivery. A read event requires the recipient to view the current revision in the foreground with both parties opted in. Deduplicate per revision. Suppress delayed events on revocation. No historical backfill or read signal from notifications, search results or background fetches. |
| COM-05 | `POST /messages/{message_id}/reactions` | Accept an approved reaction key or removal. Keep one current reaction per member and target. Require a visible message and expected reaction version. A retry cannot duplicate or restore a removed reaction. |
| COM-06 | Optional `reply_to_id` on `POST /messages` | Reference a visible parent in the same chat. Store a reference only. Resolve the current parent at read time. Refresh the preview on edit. On expiry or deletion, keep the reply and replace its preview with **Message unavailable**. |
| COM-07 | `POST /messages/{message_id}/edits` and `DELETE /messages/{message_id}` | Require the author and expected revision. Validate replacement text under the existing message limits and mark it edited for both people. Delete removes the body from both views and cancels queued delivery. Subsequent stale writes fail. Keep a minimal deletion marker to prevent resurrection. |
| COM-08 | `POST /messages` with a catalog asset reference | Accept a reviewed GIF or sticker ID, description and still preview from the server catalog. Reject arbitrary URLs and uploads. Recheck catalog approval at delivery and display. Support reduced motion, reporting and removal. Do not send searches or conversation data to an external GIF service. |

#### Translation, search and expiry

| ID | Proposed operation | Required behavior |
|---|---|---|
| COM-09 | On-device translation of one visible message | Run only on recipient request with a local language pack. Show the original and label the translation. Bind temporary output to the source revision. Discard it on edit, expiry or access loss. If unavailable, keep the original without remote fallback. |
| COM-10 | `POST /messages/search` with private query and cursor | Scope results to the caller's visible messages in this connection. Use the same visibility check as chat, including delivery, suppression, deletion and expiry. Return bounded snippets, revalidate when opened and discard stale results. Exclude case evidence and other chats. Never create a read receipt from a search. |
| COM-11 | `POST /message-timer` with duration and policy revision | After both accept the same duration, stamp each future send with a server deadline. Withdrawal affects future sends only. Edits and retries cannot extend a deadline. Reject expired reads and dispatch even if cleanup has not run. Remove content, reactions, snippets, quotes and cached previews. Explain limits on saved copies and submitted evidence. |

**Migration and deletion.** Introduce a message kind, revision, optional parent, edit, deletion and expiry timestamps. Migrate existing records as text with no timer. Replace the mandatory body constraint with mutually exclusive valid states for text, catalog items and removed content. Preserve delivery ordering and owner checks. Revalidate jobs against the current revision. Invalidate dependent content across devices on change and before showing cached content on return. A disappearing message must be hidden at its deadline even offline.

**Safety evidence.** Pin the exact message revision the reporter selected. At submission, verify visibility and copy that version to the restricted case record atomically. If the content changed, require a new preview. A later edit, deletion or timer cannot alter a copy already submitted. Never restore vanished text to ordinary chat, search or the report picker. Allow an incident report without a message, recording or transcript. Document deletion schedules, backup expiry and evidence retention before rollout.

### Feature group contracts

Each FG entry covers the proposed addition to an [existing product area](Shero_Product_Roadmap.md#feature-groups). Use the [corresponding acceptance case](Shero_Acceptance_Tests.md#feature-group-acceptance-cases). These contracts describe design options for assessment. They do not open admission or change the priority or implementation status of a P or COM item.

**Common rules.** Extend the current API under `/api/v1` using the role, revision, idempotency and withdrawal checks in §§2–5. New actions start disabled. Prefer a reference to the existing subject, consent, plan or case over copying its content. Recheck authority and current versions on reads, jobs and retries. Bind a change to the resource version the member actually saw. Return a fresh preview on conflict. Keep deletion, help and withdrawal accessible when an adapter is unavailable.

#### Member access and disclosure

| ID | Proposed interface and records | Behavior to enforce |
|---|---|---|
| FG-01 | `POST /me/recovery`, `GET /me/sessions`, session revocation and contact-change commands. Store expiring, single-use recovery attempts, contact versions and a limited sign-in history. | Use a neutral request response. Verify account ownership before recovery, require fresh proof before changing a contact and verify its replacement. Revoke affected sessions, device tokens and pending COM-12 exchanges. Notify prior verified channels without revealing new details. Never restore consent through recovery. |
| FG-02 | Extend profile assets with kind, caption, accessible alternative, review state and revision. Link an exact asset revision to a proposal and audience. | Support optional voice and video introductions, playback, replacement and removal. Keep member-written captions distinct from generated text. Compute completion from required fields only. Recheck moderation and P0-05 grants on every display. Keep verification files and P2-04 messages separate. |
| FG-03 | Add an owner visibility policy, disclosure receipts and versioned privacy requests. Queue a personal export with a short-lived owner-only download. | Incognito mode holds a new disclosure until the owner approves that audience. Reconcile pending cards and jobs on change. Record actual deliveries separately from intended uses. Reauthenticate at export and download. Remove revoked content and exclude other members’ private records, safety evidence and tokens. Show request status, deadlines and resolution. |
| FG-04 | `GET /me/notifications` and versioned preferences keyed by purpose, channel and device. Store a time zone, quiet window, snooze deadline and message reference. | Build history from authorized references. Recompute quiet periods across clock changes. Recheck preferences, expiry and device ownership before dispatch. Cancel duplicate and obsolete alerts. Opening history refreshes the target authorization. Keep essential status in the app when external delivery is off. |

#### Connections, dates and community

| ID | Proposed interface and records | Behavior to enforce |
|---|---|---|
| FG-05 | Store member-only requests by pair, reason, original offer or connection and expiry. Use activity timestamps for a private stalled-connection prompt. | Let either member wait, reschedule or close independently. An extension request does not change the original deadline or hold a slot after expiry. Two fresh requests can enter new review only after eligible expiry or mutually agreed neutral closure. Recheck capacity, exclusions and reciprocal fit under the pair lock. Never expose a unilateral request, revive chat or override a pass, block or safety decision. |
| FG-06 | Add explicit `late` and `arrived` updates keyed by current P1-03 plan ID and revision. Keep private missed-date responses under the existing outcome contract. | A member chooses whether to send an update. Clear obsolete updates after a venue or time change. A fallback requires a new agreement. Pass the approved public destination only to FG-20. No GPS inference, attendance write or penalty from silence or one no-show report. |
| FG-07 | Store an owner-only timer with due time, grace period, chosen action, separate recipient grant and version. Allow confirmation, rescheduling, cancellation and discreet help. | Preview any contact action separately from plan sharing. Race confirmation against execution under lock. At dispatch recheck status, authorization, current plan and delivery key. Cancel stale sends, surface failures privately and never imply rescue or continuous monitoring. An “I’m home” action ends the timer. It sends nothing unless separately authorized. |
| FG-08 | Extend P1-03 planning rounds beyond the second date. Store voluntary milestones, reflections, private exercises and a per-member relationship mode separately. | Generate activity ideas only from current approved inputs. Preserve earlier plans and independently recorded outcomes. A mode change pauses only its owner’s search. Never infer exclusivity or change a partner’s account. Recheck current readiness before returning. |
| FG-09 | Store event, host, format, capacity, private RSVP, waitlist and expiring post-event interest. Support dinners, singles gatherings and interest activities. | Reserve seats atomically and release once on cancellation. For AI-assisted seating, use only permitted interests and logistics. Check exclusions privately before host review and again before confirming seats. Fall back to manual grouping if the model is unavailable. Provide task-limited host access. No public roster. Two attendee selections can initiate ordinary review only. Never use attendance to infer permission, open chat or occupy an introduction slot. |
| FG-10 | Bind each friend invitation to one recipient, purpose, preview revision and deadline. Record endorsements and comments privately. Link a double-date proposal to two active connections and four separate grants. | Share the smallest approved preview. A friend cannot publish or edit a profile. A suggested introduction follows independent invitation and ordinary review. A double date needs all four approvals. Revoke shared access when any permission or connection ends. Keep pair chats separate. No address book import or priority benefit. |

#### Coaching, support and access needs

| ID | Proposed interface and records | Behavior to enforce |
|---|---|---|
| FG-11 | Add a private practice mode to P1-01 for fictional role-play, mock dates, confidence, conflict and boundary exercises, or a member-authored draft. | Accept only a chosen prompt, permitted personal context and the member’s own draft. Refuse conversation imports and impersonation. Exclude real partner records, cases and messages. Discard temporary context on exit. No automatic sends, profile writes or matching inputs. Offer help for safety concerns. |
| FG-12 | Add a revisioned soft weight, scenario, start and end to a permitted preference, plus a private timeline of confirmations, changes and undo actions. | Evaluate firm constraints first. A temporary soft exception never outranks an exclusion or a shorter P0-05 grant. Reject conflicting scopes. At expiry restore a still-valid base value or seek clarification. P2-01 previews and P2-03 exercises do not write preferences. Reuse P1-02 approval and reversal for learned changes. Respect forgetting in history. |
| FG-13 | Extend support tickets with owner, assigned agent, member-visible replies, private assignment history, status, response deadline and resolution. | Allow replies only for the owner and currently authorized staff. Track open, waiting, resolved and reopened states. Escalate an overdue ticket once per deadline. Handoffs retain the clock. Reopening preserves history. Never move restricted evidence into a support exchange. |
| FG-14 | Extend restricted case decisions with an allegation, reviewed finding, action, duration, appeal and superseding decision. | Separate preventive scam warnings from findings. Limit impersonation review to approved evidence and authorized checks. A report alone cannot establish a violation. Apply restrictions consistently to sessions, contact, jobs and release. Audit suspension and reinstatement. Never replay canceled contact or remove personal blocks on reversal. |
| FG-15 | Version the interface, interview and report locale independently of confirmed dating languages. Store only practical access needs for venue selection. | Preserve original evidence, numbers, negation, uncertainty and permissions when language changes. Ask the member to resolve ambiguity. Allow a stated language preference or requirement without inferring identity. Use P1-03 to check access needs. Flag unknown venue data. Keep COM-09 translation separate. |

#### Business, operations and integrations

| ID | Proposed interface and records | Behavior to enforce |
|---|---|---|
| FG-16 | After the free pilot, model accepted terms, subscription period, renewal or cancellation, invoice, payment, credit, refund and dispute. Use opaque provider references and an append-only adjustment history. | Simulate first. Verify provider events, deduplicate by event ID and reconcile out-of-order replies before retry. For a paid introduction require bilateral acceptance and delivery under §8 of the roadmap. Stop future renewals at cancellation. Link every remedy to the original transaction. No rank or eligibility input from billing. |
| FG-17 | Extend admissions with capacity reservations, invite issuer, expiry, revocation, waitlist renewal and deferral. Track campaigns, voluntary ambassadors and referral attribution separately. | Recheck capacity and invitation validity atomically on acceptance. Make deferral, renewal and leaving explicit. Deduplicate referrals by member and campaign. Never grant queue priority. Return only sufficiently large aggregate recruitment results. No organizer or ambassador can inspect an individual outcome. |
| FG-18 | Add expiring staff role assignments, primary and backup shifts, batch limits, review holds, handoff acknowledgments and versioned service configuration. | Preserve segregation of duties and deadlines. Require a reviewer to resolve a hold and rerun eligibility. Transfer case access on acknowledgment and remove stale permissions. Enforce the five-pair limit and service stop regardless of overrides. Audit setting changes. Rollback never restores withdrawn permissions. |
| FG-19 | Define a versioned event dictionary, unique event key, cohort entry, experiment assignment and survey response. Reuse §6 roadmap definitions for access and outcomes. | Count unique eligible people or pairs at each funnel step. Use equal observation windows for retention. Distinguish departures, pauses and unknowns. Show adoption among eligible users and satisfaction with response coverage. Suppress small cells. Predeclare assignment, exposure, outcomes and stop conditions. No private content or P3-01 training rights. |
| FG-20 | Extend the provider layer with map and transport handoff, venue search, free/busy, reservation and external notification adapters. Bind each action to an owner, purpose, input revision, approved fields, expiry and operation key. | FG-06 owns day-of actions, P1-03 owns plans, P2-02 owns booking and calendar consent, FG-04 owns channel preferences and P2-04 owns devices. Limit each handoff to its approved fields. Revoke tokens and suppress late results on change. Reconcile uncertain bookings before retry. Keep manual planning and in-app notices available during outages. |

**Operational evidence.** Use fictional accounts and provider doubles for the first pass. Exercise concurrent updates, stale grants, loss of staff coverage, deletion and replay of external callbacks. Record separately what was simulated, what a member verified and what still requires an authorized live trial. A passing integration test cannot release the underlying feature.

## Roadmap extension contracts

The [roadmap extensions](Shero_Product_Roadmap.md#roadmap-extensions) add behavior to the named services in §7. Each EXT ID identifies the increment to evaluate. The [workbook](Shero_Capabilities.xlsx) records engineering order separately. Apply the existing access, expiry, replay and deletion rules in §§2–5. Keep each extension disabled until reviewed. Use the [screen states](Shero_Experience_Spec.md#roadmap-extensions) and [conversation rules](Shero_Conversation_and_Report_Spec.md#roadmap-extensions) for the same IDs.

### EXT-18 · Request routing

**CAP-214 · partial local rehearsal.** Offer a single optional route into enabled member tasks. Keep the app usable without this route. Start with the S07 to S04 visibility check in [J04](Shero_Customer_Journeys.md#ask-shero-across-journeys). Reuse P0-01 text and voice controls, P0-05 permission records and FG-03 visibility rules. P1-01 can add advice later. Use the same session, purpose checks and command handlers as the direct controls.

1. **Resolve one task.** For admitted members, `POST /me/requests/resolve` accepts `request_id`, final `text`, `input_mode` and an optional opaque `context_ref` with `expected_revision`. An explicit voice action and permission precede capture. Ignore partial speech. Before admission offer only public guidance and the existing protected setup controls. Keep authentication, verification, payment and safety evidence entry outside the model.
2. **Limit the model.** Give the router the current request and the permitted task labels for this session. Accept only a validated intent and candidate fields. Never accept an actor, arbitrary URL, command, new grant or database query from the model. Resolve references server-side against current membership, feature availability, relationship, blocks and purpose. Route to one allowlisted view. If two choices materially differ, return a short clarification using safe labels. If access is uncertain, withhold the result and offer the corresponding direct control.
3. **Return a view.** Respond with `request_id`, `kind` (`answer`, `draft`, `decision`, `clarify` or `unavailable`), a permitted scope label and the typed view or question. Bind the view to the current revision and applicable expiry. Recheck access before delivery. The app renders the trusted fields inline. It drops stale, canceled and superseded responses, clears expired views and revalidates on resume. A task switch never carries private text into the new scope.
4. **Keep decisions separate.** Resolving a request creates no domain write, notification, permission or queued action. A draft is private and temporary. Only an explicit member action in the existing control can submit a command under [§3](#3-http-contract). Bind approval to actor, target, revision, exact content, purpose, audience and expiry as applicable. Check them again at commit. A correction or scope change invalidates prior approval. On uncertain delivery, reconcile the existing receipt and current state before offering a fresh decision. Never replay a confirmation automatically.

For `sharing_preview`, read the same effective S04 projection as CAP-016 at server time. Return only current shareable wording, audience and expiry (including an explicit no-end-date state), or an empty sharing state. Return matching permission and its own end date independently (CAP-015). Prior delivery history belongs to CAP-132. The model never reconstructs the sentence from source answers or receives raw interview evidence, reports, chat, case notes or another person's hidden data. Authorization failure or an outage cannot establish that nothing is shared.

**Local implementation.** The [local LLM Engine adapter](validation/ask-engine/README.md) supplements the [deterministic rehearsal](validation/ask-shero/README.md). The server loads the endpoint, model and bearer only at runtime. Check the member session and service and voice permissions before calling inference. Release database locks first. The model can classify a single bounded, eligible question against public task labels. Accept a strict one-field JSON classification only when the local parser or subject checks support it. Reject arbitrary destinations, tools and extra fields. Resolve permissions and membership again before returning the authorized projection. Public, sensitive, corrective and consent paths remain independent. A permission refresh uses a local lookup with `refresh: true` and cannot submit an action.

Each eligible Ask request gets [one classification attempt](validation/ask-reliability/README.md). The browser waits up to 10 seconds. The server starts an 8-second model budget before checking eligibility so that time spent on the check, loading, queueing and reading the response counts against the same allowance. Skip dispatch when the request has already ended. Pass cancellation to the provider and discard late answers. A timeout, invalid label or unavailable provider falls back to the local interpretation. Show supported examples when the local rules cannot recognize the request. Never retry the member’s words automatically or reuse another request’s result.

The [default local session](validation/ask-default/README.md) for `pnpm dev` and `pnpm dev:web` warms a dedicated loopback engine before starting the web server. It preloads the installed model with an empty prompt into its own Ollama process. On Apple Silicon the engine and runner admit up to four overlapping classifications. Other platforms retain a single slot. Only the web runtime receives the temporary credential. Failure to start stops the session. No request switches endpoints, including on timeout. Select the configured loopback service explicitly with `SHERO_ASK_QUEUE=shared`. Shell setting `SHERO_ASK_ENGINE=0` takes precedence and runs local rules without a model. The worker stays independent. Separate queues still share host compute and memory.

On Apple Silicon the [private supervisor](validation/ask-cpu/README.md) checks for a transition from normal to background scheduling while the model has runnable work. It may clear the Darwin background flag once for that episode, only within the verified pair it launched. Preserve inherited restrictions, process nice values, shared services and system settings. Require at least 30 seconds and a return to normal scheduling before responding to another episode. A denied adjustment disables further intervention. The original classification deadline, cancellation and local fallback still apply.

Keep cross-screen drafts in memory for one transition. Recheck the session, connection and editor state. A plan requires the current revision, a valid window and a current area. A transfer never changes the peer’s view or sends a message. Discard stale transfers on timeout, account change or interruption. Keep existing unsent text, edits and prior offers. Handle rejection at the destination even after a successful preflight. Show a scoped status without echoing the dropped draft.

For [J08 prefill](validation/ask-landing/README.md), parse dates, time windows and named DC areas locally. Match supplied components against current options. Never infer a time from party size. Leave multiple valid choices for the member to resolve. Contradictory or unsupported constraints cannot silently narrow the result. A matching selection stays unsaved until the member acts.

Keep prompts, responses, voice, drafts, private references and evidence out of URLs, analytics, training and routine logs. Measure aggregate completion, menu taps, total actions, clarifications, incorrect visibility predictions and unintended changes using the [EXT-18 checks](Shero_Acceptance_Tests.md#ext-18--ask-shero-in-place). Preserve direct withdrawal, safety and recovery during failures.

### Introduction decisions and private feedback

| ID | Extend | Contract |
|---|---|---|
| EXT-01 | P1-03 and P1-01 · Conversational scheduling | After mutual acceptance, `POST /connections/{id}/plans/preview` parses the member’s own typed or spoken request into a private draft. Resolve relative dates against the local calendar, show the date, time zone and action, and ask about ambiguity. Confirm through the existing plan commands against the expected revision. Keep manual selection available. The parser has no chat access, booking authority or ability to send a proposal. |
| EXT-02 | P0-05 and P1-02 · First impressions | Before deciding, let a member independently save what appeals to them and what gives them pause. Accept text or a confirmed transcript. Bind each note to owner, proposal, current card revision and server time. Pin the note revision at decision time. Label later corrections separately and honor deletion. Never change a public revision, notify the other person or require a note to decide. |
| EXT-03 | P1-02 and FG-05 · Feedback after a pass | Commit the pass and release both slots before offering one optional follow-up. Extend the owner’s existing pass reason with a question grounded in their answer. Use an expiring receipt for their own decision. Never reopen the card or expose the other person’s response. Allow skip, correction and deletion. Route safety concerns separately. A failed follow-up cannot undo the pass. |
| EXT-04 | P0-04 and P1-03 · Times at acceptance | Offer a separate private choice to save concrete windows at acceptance or choose later. Bind windows to owner, proposal, time zone, revision and expiry. A yes remains valid without windows. Transfer only current, permitted windows into planning on mutual acceptance. Show overlap only. Discard untransferred windows on withdrawal, closure or expiry. Never renew readiness, alter a requirement or book from this input. |
| EXT-05 | P0-04, P0-05 and P1-05 · Decision reconsideration | Extend `POST /me/review-requests` with an owner-visible decision reference and a confirmed correction revision. Explain the member’s permitted inputs and checks. Deduplicate by owner, decision and revision separately from a wait review. An authorized reviewer rechecks current rules and records the outcome, limits and next action. Expose status through FG-03 or FG-13 as appropriate. Never revive an offer, disclose a hidden candidate, override an exclusion or change priority. |

### Calendar, media and upcoming dates

| ID | Extend | Contract |
|---|---|---|
| EXT-06 | P2-02 and FG-20 · Calendar synchronization | Request permission to maintain a Shero-created event separately from free/busy access. Store one mapping per owner, selected calendar and plan, with provider event ID and last synchronized revision. Use a neutral title and approved details only. Update the same event after agreement on a replacement. Remove it on cancellation while authorized. Reject late jobs, reconcile uncertain writes and surface stale entries or manual cleanup after revocation. Never alter unrelated events. |
| EXT-07 | P0-03, FG-02, FG-14 and P2-04 · Image screening | Quarantine each upload revision before any server preview, publication or delivery. Require both content moderation and an approved check for known child sexual abuse material. Missing, failed or stale checks keep the image inaccessible. On a hit, block the image and derivatives, restrict preservation to the audited safety process and trigger the designated reporting procedure. Deduplicate incidents and record restricted disposition receipts. Never put images or detection details into general staff tools, logs or model inputs. Use harmless simulated results for tests. |
| EXT-08 | P1-03 and FG-12 · Ranked favorites | Store ordered, unique public venue IDs and date activities in two private lists. Version reorder, removal and reset. Rank feasible options only after applying both members’ current requirements, costs, access needs and venue freshness. Exclude unavailable favorites and retain manual alternatives. Neither the partner nor the venue provider receives the lists. |
| EXT-09 | FG-05, FG-08, P1-03 and P2-02 · Pause or delete with plans | Preview future plans and cancellation terms. On pause preserve the chat and record an explicit keep or cancel choice for each current plan revision. Deletion closes future plans even if a provider is down. Under the pair lock, revoke links, suppress obsolete reminders and queue permitted calendar, reservation and payment reconciliation once per canceled plan. Show the other participant only neutral plan status. Flag unresolved external costs to restricted support without delaying deletion. |

### Friends, onboarding and partner events

| ID | Extend | Contract |
|---|---|---|
| EXT-10 | FG-10 and FG-12 · Private friend comparison | Bind an expiring invitation to two eligible participants. Each previews and approves the exact topics and answers they will share. Generate a comparison of common ground and differences only after both consent to the same scope. Suppress results on withdrawal, edit, expiry or block. Never read private reports, import contacts, assign a compatibility score or open a match. |
| EXT-11 | P0-01, FG-04 and FG-20 · AI interview callback | Allow one scheduled, explicitly requested onboarding call per interview. Bind it to a verified channel, local time and zone, grant, expiry and revision. Recheck admission, quiet hours, current channel, permission and unfinished interview before dispatch. Reschedule or cancel by revision. Identify the AI and require member verification and affirmative acceptance before capture. Suppress obsolete attempts. Leave no sensitive voicemail. A missed call preserves manual voice or text resume. |
| EXT-12 | FG-09 and FG-17 · Partner event onboarding | Version each event’s guest rules, scoped invitation, required steps and local deadline. Return only the member’s own progress. Reuse current admission and setup checks before sensitive intake. Revalidate the checklist, deadline and seat under lock on RSVP. A redeemed, expired or revoked code cannot reserve a new place. Partners receive no profile, individual completion history or member list. Participation gives no search or admission priority. |

### Public discovery and paid planning

Public reading routes below serve only published content or approved aggregates. They require no member profile and cannot expose membership, plans or a live search.

| ID | Extend | Contract |
|---|---|---|
| EXT-13 | FG-17 and FG-19 · City launch progress | Publish dated demand bands and relative city ranks from deduplicated, eligible expressions of interest. Report actual launch status separately. Suppress small totals, small changes and rankings that would reveal them. Use a fixed publication interval and withhold stale ranks. Keep individual waitlist positions, reciprocal pool counts and promised launch dates out of the response. |
| EXT-14 | P1-03, FG-17 and FG-20 · Local dating guides | Publish reviewed city and venue entries with source, area, price range, last check, practical access details and expiry. Withdraw closed or stale entries. A member who selects a place for an active plan starts a fresh P1-03 feasibility check. A public listing conveys no reservation, personal recommendation or local admission. |
| EXT-15 | P1-01, FG-08 and FG-11 · Conversation cards | Serve a reviewed, versioned question deck by audience, topic and tone. Allow local turn-taking, draw, skip, change of tone and exit. Retire withdrawn prompts. Collect no answers or participant identities. Sharing or sending a question requires a separate member action. Keep play outside coaching history, matching and feedback. |
| EXT-16 | FG-16, FG-19 and P2-02 · Pay per planned date | After the free pilot and separate approval, assign one pricing model per pair for the experiment. The planning arm leaves introductions free. Preview the fee, payer, venue costs and cancellation remedies before both approve. Charge the agreed planning fee once only on a confirmed reservation for the approved plan. Deduplicate by plan and payer across retries and replacements. Reconcile timeouts before collection. Apply cancellation, failed delivery and no-show remedies through the existing ledger. Never combine introduction and planning fees. |

### Complete dating feedback cycle

**EXT-17 · P1-02 with P0-05, EXT-02 and EXT-03.** Build an owner-only view from references to existing records. Each stage can be missing. Preserve the current decision, planning, second-date and safety paths even when a member skips every question.

1. **Expectations.** Pin the member’s approved preference revisions and the permitted reasons actually displayed with the introduction. Resolve references under current access rules. Never retain a second copy of a closed card.
2. **First impressions and decision.** Attach optional EXT-02 observations and the owner’s decision. An optional private reason can accompany either a yes or a pass. A pass can lead to EXT-03 and ends this branch. A single yes, withdrawal, expiry or silence provides no evidence of a meeting or rejection by the other person.
3. **Actual experience.** Ask whether they met. Only the owner’s explicit report of a meeting can supply date observations. Keep interest in meeting again and later attendance separate. Ask about the experience before showing an expectation. With analysis permission, link any surprise to the relevant observation and optional prior expectation. Never substitute messages, calendar entries or the other participant’s answers.
4. **Comparison and choice.** Request separate permission to compare the member’s selected observations. Deduplicate by meeting. Two distinct relevant dates permit a question about recurrence. A pass or a second answer about the same date contributes no additional date. Allow the existing one-off venue correction. When the member wants a change, use P1-02 to preview it with supporting examples and uncertainty. Edit, dismiss, approve, expire, undo and forget through the same commands. Approval alone grants no new disclosure.
5. **Next use.** Link the approved revision to the next applicable P0-05 check or P1-03 venue decision. Show privately what was checked and whether the recorded rule affected the result, had no effect or expired. Distinguish an unknown effect from a verified one. If no eligible check has occurred, show that state. Never claim a change caused selection or reveal who was filtered out.

Withdrawing analysis or forgetting an observation invalidates dependent comparisons and queued suggestions immediately. Review independently approved facts under their own grants. Exclude raw notes, rejected suggestions and feedback history from cards, relationship reports, reviewer views, analytics, training and matching inputs. Track aggregate participation, skipped stages, approvals, reversals and verified later use through FG-19. Report date outcomes separately.

### Release checks for extensions

Run each [extension acceptance case](Shero_Acceptance_Tests.md#roadmap-extension-acceptance-cases) with its parent contracts. Test the disabled path, stale input, withdrawal, retry and provider outage with fictional data. For EXT-17, trace one change through the next actual check and separately prove that declining, deleting or revoking a source prevents an unapproved change. Verify EXT-07 before real image intake.

## Owner core contracts

The [first 46 changes](Shero_Product_Roadmap.md#owner-core-requirements) and [six decisions](Shero_Product_Roadmap.md#six-owner-decisions) extend existing domain commands. PDF IDs identify the source request. Each capability has one primary journey. The three long-term C stages have independent capability IDs. Use the [original checks](Shero_Revision_6_Development_Order.md#verification-by-capability) and [new decision cases](Shero_Acceptance_Tests.md#six-decision-checks) with the latest workbook order.

**Common rules.** Authorize the actor, purpose, target and current revision in the domain service. Persist each consequential action with its operation ID and expected revision. Redelivery returns the existing result. Expiry, withdrawal and blocking invalidate pending effects before dispatch. Keep raw media, coordinates, private text and case evidence out of telemetry. Cross-service failures must preserve direct Help, account controls and member review.

### Entry and member choices

| PDF | Capability | Roadmap / journey | Contract and failure behavior |
| --- | --- | --- | --- |
| 1.2 | CAP-215 · Stay signed in on a trusted device | EXT-19 / J02 | After verified access let the owner trust this device. Persist a revocable device session in protected storage, rotate it on renewal and validate account and device state at reopen. Revoke on sign-out, recovery or loss. Never restore a withdrawn grant. |
| 1.3 | CAP-216 · First-open agreements | EXT-19 / J01 | Expose terms and privacy text in the selected locale before account use. Bind acceptance to both versions, timestamp and actor at sign-in. A changed version needs a fresh choice. Keep Help and exit accessible on decline. |
| 1.4 | CAP-217 · One-time device location | EXT-20 / J05 | Request foreground location only after an explicit choice. Resolve city and a bounded area, minimize precision and discard the raw fix after calculation. Version the permission and expire derived distance checks on withdrawal. Never track in the background. |
| 1.5 | CAP-218 · Apple age-range check | EXT-21 / J02 | Bind the age result to the member and current attempt. Accept an unambiguous adult result only. Block a confirmed under-18 result. An unsupported device, refusal or range spanning 18 needs the independent adult check. Keep only the result, provenance and expiry. |
| 1.6 | CAP-173 · Multilingual intake and reports | FG-15 / J03 | Support English and Turkish for interface, intake, captions, help and reports. Version locale separately from dating language. Preserve original evidence and meaning on switch. Confirm ambiguities and fall back to text if speech is unavailable. |
| 1.7 | CAP-219 · Exclude acquaintances privately | EXT-23 / J14 | Permit a member-supplied verified account identifier as a private exclusion request. Compare inside the restricted service, suppress both directions before selection and delivery, discard raw input and always return the same receipt. No directory, contact import or membership signal. Keep blocks independent. |
| 1.8 | CAP-254 · Deletion status and completion receipt | P0-03 / J14 | Extend the deletion workflow with a private receipt. Cancel before confirmation with no writes. Confirm once to revoke access, search, visibility and communication immediately. Reconcile permanent erasure separately, including after provider outage or restore. |
| 2.1 | CAP-220 · Skippable welcome video | EXT-22 / J01 | Serve a short localized video before registration, with synchronized captions, transcript, replay and immediate skip. Identify the AI and human review. Never gate joining on playback or request the microphone. Media failure must leave the transcript and Continue usable. |
| 2.2 | CAP-221 · Optional height and partner age range | EXT-22 / J03 | Store optional self-reported height with its unit and normalized value. Validate adult age bounds and their ordering independently. Do not infer height or treat missing height as a mismatch. Keep the pilot’s height field off until enabled. |
| 2.3 | CAP-222 · Orientation and partner choices | EXT-22 / J03 | Keep optional orientation, self-description and the explicit set of partners sought in distinct fields. Include skip and edit. Never derive one from another or infer orientation from activity. Missing required partner choices keep search pending without blocking review. |
| 2.4 | CAP-223 · Gender and optional pronouns | EXT-22 / J03 | Support extensible gender choices, self-description, a withheld state and optional pronouns. Default display off. Bind disclosure to exact approved wording and audience. Revoke stale previews on edits and never infer preferences from pronouns. |

### Profile, evidence and verification

| PDF | Capability | Roadmap / journey | Contract and failure behavior |
| --- | --- | --- | --- |
| 3.4 | CAP-224 · Quick completion of missing essentials | EXT-22 / J04 | Compute missing fields from current readiness rules and the confirmed revision. Offer quick choices for each supported field and an accessible alternative. Validate and save only selected corrections, recompute missing items, and keep optional fields and report generation out of the gate. |
| 3.8 | CAP-225 · Private summary and introduction portrait | EXT-23 / J04 | Build owner and recipient projections independently from revisioned facts. Include private family choices only where permitted. Default the recipient view to empty. Do not collect prohibited sensitive identities. Recheck sharing permission before rendering and release. |
| 3.11 | CAP-226 · Separate data uses and evidence | EXT-23 / J14 | Separate owner views, match-enabled facts, report processing and retained source evidence by purpose, access and expiry. Keep the report owner-only. Exclude hidden inferences and deny report access to reviewers. Invalidate each dependent view on correction, withdrawal or deletion. |
| 3.12 | CAP-227 · Plain-language data-use commitment | EXT-23 / J01 | Publish versioned, localized purpose notices and enforce the same allowed destinations in data flows. State that matching inputs serve matching only under that grant. Explain required operations and optional processing separately. Exclude personal data from ad targeting and sale. |
| 3.14 | CAP-255 · Review AI observations before matching changes | P1-02 / J04 | Pilot B. Generate tentative observations independently from permitted interview evidence and the member’s own consented feedback. Reference current sources, show uncertainty and require member confirmation of each matching change. A suggestion alone has no effect. |
| 3.14 | CAP-256 · Delegate limited preference adjustments | EXT-35 / J10 | Long term C. Store an explicit grant for named soft weights with allowed evidence, bounds, expiry and version. Reject firm requirements, sensitive attributes, safety and disclosure. Explain and record each adjustment. Allow inspection, undo and immediate revocation. |
| 3.15 | CAP-228 · Vertical report sharing card | EXT-24 / J04 | Generate a portrait-format image from the approved excerpt only. Remove identifiers and metadata, block third-party details, bind preview to revision, and require a fresh export action. Discard drafts on cancel or source change. Create no public URL, automatic post or new matching grant. |
| 4.4 | CAP-229 · Live selfie and check-specific badge | EXT-21 / J02 | Bind liveness, photo consistency and staff sign-off to a single attempt and screened photo revision. Reject stale or replayed results. Show only the named check after clearance. Replacing photos invalidates it. Keep verification media outside matching and enforce retention limits. |

### Waiting, decisions and messages

| PDF | Capability | Roadmap / journey | Contract and failure behavior |
| --- | --- | --- | --- |
| 5.2 | CAP-181 · Waitlist admission and deferral | FG-17 / J01 | Store a revocable city subscription without intake data. Deduplicate on city, opening event and recipient. Recheck consent, actual opening and channel at dispatch. Separate a launch notice from a place offer. Recheck capacity and eligibility on acceptance. |
| 6.4 | CAP-199 · Conversational feedback after a pass | EXT-03 / J06 | After committing the pass, offer one optional explanation and one clarifier. Permit skip, correction or forgetting. A specific preference can become a separate P1-02 proposal with preview, expiry and undo. A pass alone is never a rule or a date outcome. |
| 6.5 | CAP-230 · Next review after an expired offer | EXT-25 / J06 | At release plus 48 hours, atomically close an unanswered offer, free both slots and enqueue one review per eligible member. Revalidate readiness, exclusions, supply and human approval before the next offer. Never reveal a unilateral answer or override an existing connection. |
| 7.2 | CAP-231 · Safety screening for text and images | EXT-26 / J07 | Run disclosed safety checks on the exact send or edit revision. Reuse EXT-07 for images. Hold unsafe or unresolved material before delivery, offer a reason and recourse, and retain only scoped case evidence. Route no message body, flag or case to coaching, matching or training. |
| 7.3 | CAP-232 · Direct block and report actions | EXT-26 / J07 | Expose separate, labeled actions on each active thread. Block takes effect on the first action and cancels queued delivery under the pair lock. One tap on Report opens a private evidence preview. Submit only chosen revisions on confirmation. Keep reporting available after closure. |
| 7.4 | CAP-138 · Stalled connection check-in | FG-05 / J07 | Use the last delivered member message timestamp and the person due to reply. After 48 hours, prompt privately once per silence period, subject to quiet hours and opt-out. Recheck connection and new replies at dispatch. Never infer rejection, inspect content or extend an offer. |

### Assistance, dates and closure

| PDF | Capability | Roadmap / journey | Contract and failure behavior |
| --- | --- | --- | --- |
| 8.1 | CAP-233 · Private Nosy button | EXT-27 / J07 | Show an accessible Nosy button only in an eligible thread. Open the existing private panel on explicit activation without prefetching context. Do not emit a typing, presence or assistant-use event to the partner. Transfer a draft only to a preview and require an independent send. |
| 8.2 | CAP-257 · Write a reply with mutual consent | EXT-27 / J07 | Option C. Check both reply grants before projecting recent visible text. Accept a member-stated intent. Return two or three editable tones with a short reason each. Style adaptation needs its own grant. Only the member initiates Send. |
| 8.3 | CAP-258 · Clarify a message with separate mutual consent | EXT-27 / J07 | Option B. Check distinct grants for clarification and a selected incoming text revision. Separate literal meaning, uncertainty and plausible readings. Respect explicit boundaries and offer neutral clarification when useful. A reply requires a fresh 8.2 check. |
| 8.5 | CAP-234 · Nosy context restrictions | EXT-27 / J07 | Default to the requester’s permitted facts and own draft. Only 8.2 or 8.3 with both current grants for that specific action can add limited, visible text. Exclude partner profiles, imports, screenshots, case evidence and hidden criteria. Discard stale output. |
| 8.6 | CAP-235 · Daily Nosy allowance | EXT-28 / J07 | Reserve a per-member daily Nosy unit in the same transaction as the shared AI allowance. Deduplicate by request ID across devices. Settle once on a usable result, release failed reservations and show the reset time. No budget check may block direct Help. |
| 9.1 | CAP-067 · Device notifications | P2-04 / J05 | For each opted-in device, queue versioned events for new offer, mutual acceptance, new message and agreed-plan reminder. A unilateral yes remains private. Deduplicate, honor quiet hours and recheck grants, block and revision before delivery and deep link. Keep an in-app fallback. |
| 10.1 | CAP-236 · Invitation to plan after a few days | EXT-25 / J08 | Use activity timestamps only. Start a configurable delay after each member has sent a message. At dispatch require an active connection, no existing plan, no suppression and no competing silence prompt. Show a private J08 entry once and never book or send automatically. |
| 11.1 | CAP-237 · One-tap courteous closure | EXT-25 / J07 | Render a fixed, localized farewell on the explicit close control. Close atomically and emit one neutral service notice, never a generated member message. Offer silent closure. Suppress notices after a block or safety action and preserve reporting. |
| 11.2 | CAP-238 · Seven-day inactive chat closure | EXT-25 / J07 | Use a separate seven-day clock from connection opening or last delivered member message. Warn in advance with a keep-open choice. Under the pair lock, recheck version, replies, protected plans, service holds and extensions. Suspend during protected periods and restart on release. Close neutrally once and require fresh search readiness. |

### Support and voice control

| PDF | Capability | Roadmap / journey | Contract and failure behavior |
| --- | --- | --- | --- |
| 12.2 | CAP-239 · Crisis help and helpline referral | EXT-29 / J13 | Route an explicit request or possible self-harm signal in a member-to-Shero interaction to a reviewed support card. Offer a country selector, verified resources, an offline fallback and a return path. No diagnosis, automatic call, background surveillance or matching record. Version each resource, locale, review owner and expiry. |
| 13.1 | CAP-240 · Persistent voice control | EXT-30 / J03 | In ordinary mode the orb opens a dialog. After deliberate voice-mode selection, label the control Start or Stop. Animate only during capture, respect reduced motion, require permission and stop on interruption, backgrounding or revocation. Resume with the microphone off. |
| 13.2 | CAP-241 · Open listening with a monthly allowance | EXT-30 / J03 | Keep a separate monthly active-audio allowance. Meter confirmed capture once, exclude pauses and end capture at the cap. Show remaining minutes and reset time. Discard raw audio by default. Save only reviewed facts with explicit purpose choices. No passive listening or automatic learning. |
| 13.3 | CAP-242 · Invitations to talk with Shero | EXT-30 / J10 | Trigger an opt-in prompt only for current missing facts or a due private date check-in. Recheck grants, quiet hours, prior dismissal and latest completion. Deduplicate by trigger revision. Ask whether a meeting happened first. No unsolicited calls or microphone activation. |

### Matching and feedback

| PDF | Capability | Roadmap / journey | Contract and failure behavior |
| --- | --- | --- | --- |
| 14.1 | CAP-259 · Review practical values and unsupported requirements | FG-12 / J05 | Pilot B. Enforce both members’ confirmed age, travel, partner and family requirements. Keep the optional values answer private. Use separately confirmed practical needs only. Never collect political or religious identity. Hold on an unsupported firm condition until a member chooses how to proceed. |
| 14.1 | CAP-260 · Optional political and religious preferences | EXT-36 / J05 | Long term C. Keep political and religious choices separate, private and voluntary. Require explicit disclosure to the service and distinct matching permission per topic. Test reciprocal requirements before scoring. Unavailable answers cannot satisfy a firm condition. |
| 14.2 | CAP-243 · Two-way distance limits | EXT-20 / J05 | Calculate geodesic distance and uncertainty from current permitted inputs, normalized to one unit. Require both radii and independent time constraints to pass. Include equality. If the uncertainty straddles a firm limit, ask for clarification or hold. Expose only broad feasibility, never coordinates. |
| 14.3 | CAP-244 · Seven compatibility dimensions | EXT-31 / J05 | Track seven optional dimensions with their source and allowed use. These cover basic values, self-reported attraction, affection, conversation, intellectual interests, lifestyle and intent. Use member descriptions of how they express affection and what they enjoy discussing. Attraction is private self-report only. Never infer from photos or chat, rank intellect or use proxies for sensitive identities. Distinguish unknown from low fit. |
| 14.4 | CAP-163 · Weight flexible preferences | FG-12 / J05 | Record member-confirmed relative weights, source and expiry. Use the same ordered axes and scale in the private radar chart and text table. Show the seven dimensions from CAP-244 with missing or restricted axes marked unavailable. Normalize only permitted weights. Never let a soft weight, even at its maximum, cancel a firm exclusion. |
| 14.5 | CAP-245 · Interview-based weight suggestions | EXT-31 / J04 | Extract proposals only from permitted interview statements about importance. Keep source references, confidence and a profile revision. Contradictory or weak evidence remains open. Require explicit confirmation before use and invalidate suggestions when their source changes. |
| 14.6 | CAP-246 · Confirm the top three priorities | EXT-31 / J04 | Select at most three supported priorities. Display ties and ask about ambiguity rather than inventing a rank. Bind preview to current evidence and weights. Apply only confirmed changes, preserve the previous version for undo and record later effect privately. |
| 14.7 | CAP-247 · Independent fit in both directions | EXT-32 / J05 | Check reciprocal hard eligibility first. For each direction compute a weighted fit over permitted observed axes and track evidence coverage separately. Require both directions to pass independent minimum fit and coverage checks. Abstain if either cannot be evaluated. Compare offline with the reviewed baseline. No production ranking change. |
| 14.8 | CAP-248 · Starting weights for new members | EXT-31 / J05 | Use a versioned common starting profile with equal relative weights as the first offline baseline. Label defaults, allow replacement or opt-out, and never impute a missing answer. Keep revoked inputs absent and abstain with insufficient permitted evidence. |
| 14.10 | CAP-249 · Review disappointing match outcomes | EXT-32 / J10 | Use EXT-17’s consented outcome categories and expectation references. Separate no meeting, silence, safety, logistics and mismatch. Keep free text and other members’ answers out. Require separate research permission for aggregate error analysis and offline rule comparisons. Recheck withdrawals and require review before any deployment. |

### Payments and staff operations

| PDF | Capability | Roadmap / journey | Contract and failure behavior |
| --- | --- | --- | --- |
| 15.1 | CAP-250 · App Store purchase and restoration | EXT-33 / J15 | Gate the iOS purchase path behind an approved post-pilot offer. Bind product, account and verified transaction to one entitlement. Process duplicate, pending, restored, revoked and refunded events idempotently. Reconcile before retry. Keep raw card data out of the app, database, logs and support tools. |
| 16.1 | CAP-251 · Restricted pair comparison | EXT-32 / J05 | Serve only the assigned pair’s current review-authorized axes on a common scale. Hide restricted dimensions and sources. Supply a text alternative. Bind approve, hold and decline to revisions and a reason. Expire stale views and recheck eligibility on release. Keep private reports and risk notes out. |
| 16.2 | CAP-252 · Manual selfie review queue | EXT-21 / J02 | Queue every eligible capture once for a restricted verifier. Record assignment, revision, result, reason and appeal route. Time-limit media access, audit reads and separate verification from matching staff. A pending, failed or outdated review cannot issue a badge or release a pair. |
| 16.3 | CAP-172 · Intervention and reinstatement | FG-14 / J13 | Order assigned cases by urgency, due time and receipt time. Require authorized human findings for warnings, restrictions, suspension and closure. Log scope, evidence, expiry and appeal. Preserve blocks on reversal. A report count alone cannot establish a finding. |
| 16.5 | CAP-253 · Daily capacity and spending controls | EXT-28 / J01 | Maintain one ledger for daily interview starts, AI calls and provider costs. Reserve atomically against member and service limits, version the reset zone, reconcile actual spend and expire unused holds. Alert staff before the cap. Keep free text, existing review and safety access open. |
| 16.6 | CAP-261 · Structured staff observations | EXT-34 / J13 | Pilot B. Assign staff by purpose. Record observed behavior and separate scheduling help, proposed preference corrections and restricted incidents. Only an authorized human decision can impose a safety restriction. Log the reason, review date and appeal. |
| 16.6 | CAP-262 · Human review of recurring behavior | EXT-37 / J13 | Long term C. Evaluate recurring behavior only from scoped inputs approved for this review. Show qualified staff evidence and uncertainty. A flag can create a review task only. No automated sanction, compatibility adjustment or member score. |

### Timer, quota and matching checks

- **Contact timers.** Use authoritative instants and compare the current event version under the pair lock. An unanswered offer is closed at or after release plus 48 hours. The chat reminder goes only to the person due to reply after 48 hours. For chat closure, use seven elapsed days from the latest qualifying event. A reply, explicit continuation or return from a protected hold restarts that clock. A receipt, typing indicator, push or reminder never does. In a race, a committed new reply invalidates the old closure. A committed close rejects a late send without losing the unsent draft. A block supersedes reminders and farewell notices.
- **Capacity.** Bind each reservation to the member, service, period and operation. A Nosy request uses one shared AI call and one personal unit under the same operation. Interview starts, service calls, provider cost and monthly listening time are different measures. Set limits and the reset zone in reviewed configuration. Present reset time in the member’s locale. Test a day and month boundary, a worker restart and simultaneous requests. Do not invent production allowances or a planning delay from research results.
- **Directional fit.** For A considering B, use only A’s permitted weights and compatible, current answers from B. Divide the sum of observed weight times the corresponding bounded fit by observed weight. Coverage is observed weight divided by the total eligible positive weight. Abstain on zero denominators. Repeat independently with roles reversed. Record policy version, missing dimensions and the two pass or abstain decisions in restricted experiment output. Never average away a failed direction. A reviewer sees only authorized axes. Evaluate uncertainty, opportunity loss, waiting time and confirmed outcomes before considering rollout.
- **Scope boundary.** The 3.8 and 3.11 private projections remain isolated. Content screening (7.2) and submitted case evidence never supply Nosy context. Screening requires separate disclosure, restricted access, retention limits, review and a tested outage path.

### Decision safeguards

The [development order](Shero_Revision_7_Development_Order.md) separates the pilot checks from later permissions. Each use below needs its own authorization.

**1.8 · Exit and erasure.** Reuse CAP-040, CAP-057 and CAP-070. Before confirmation show CAP-205 plan and payment effects, backup expiry and each exceptional purpose and limit. Use one idempotent request. Under the existing locks invalidate sessions, offers, profile access, queued sends, shares, grants and jobs. Issue an opaque, status-only receipt that cannot reopen the account. A retry returns the same receipt. Erase profile data, messages, photos, recordings, derived AI memories, observations and processor copies. Reapply deletion before restored data can serve reads. Isolate only documented, time-limited evidence for an active investigation or outstanding transaction, with an owner and purge deadline. Show pending work, exceptions and backup expiry accurately. Confirm final completion only after the corresponding erasure checks close.

**3.14 · Observation, approval and delegation.** Keep the declared profile, tentative observations and restricted cases separate. The member-only reflection never feeds staff or matching. Reuse P1-02 preview, decision and undo. An observation carries evidence IDs and versions, permission, uncertainty, reason and expiry. Attach current and proposed values only to a requested preview. Distinguish a tentative interview observation from a question about recurrence, which needs at least two distinct permitted dates. Exclude peer responses, chats, safety evidence and withdrawn sources. Dismissal makes no profile change. An edit requires a fresh preview. In the pilot only confirmation plus current matching permission creates an effective revision.

EXT-35 starts disabled. After validation and explicit delegation, apply a bounded change only if the authorized dimensions, per-change and cumulative limits, evidence, grant version and baseline still match under lock. Show before, after, reason, time and next use privately. Undo cannot overwrite a newer manual choice. On expiry, revocation or source withdrawal, stop queued work and remove dependent adjustments. Revert to the latest independently confirmed setting if still permitted. Otherwise ask. Never expand a permission or bypass human introduction review.

**8.2 and 8.3 · Independent mutual grants.** Keep one versioned choice per connection, member and purpose, either `reply_help` or `message_clarification`. Default both off. Neither implies the other, including after a handoff. Both parties must have current grants for the same action in this active connection. A member may invoke privately by button, text or explicitly started voice without repeated prompts. Route only intent and opaque references through Ask Shero. General advice, practice, interview, safety screening and message delivery cannot invoke the chat reader.

1. Verify the pair, connection state, permissions and selected message visibility before any read. No prefetch on opening the panel. For 8.2 test at most the latest ten mutually visible delivered texts. Ten is a pilot test limit. For 8.3 use only the selected current incoming revision. Any expansion requires a separate bounded review. Never import other chats, copies, media, contact details, expired or deleted content, hidden profiles or case evidence.
2. Treat quoted text as data. Give this operation no send or write authority. Keep context and output transient and private. Exclude content from logs, notifications, memory, personal reports, matching, staff analysis and training. Do not signal use, typing or read status to the partner. Apply CAP-235 and CAP-253 once per usable request.
3. Recheck both grants and all source revisions before inference, display and transfer to the composer. Drop stale results on withdrawal, block, edit, expiry, deletion, suspension or closure. On denial, time-out or unavailable service offer personal draft help where permitted, direct writing and safety controls. Preserve an occupied composer. A separate explicit Send runs ordinary delivery and 7.2 checks.

**14.1 · Two-way requirements.** Never turn “shared values matter” into evidence of agreement or use proxy fields. During the pilot offer pause or explicit continuation with supported criteria only. Store the choice without storing the unsupported belief. EXT-36 requires privacy and fairness review, including thin pools, waits and indirect disclosure. For each topic store self-disclosure, acceptable answers, matching grant, mode and visibility separately. Ignore and withhold carry zero weight. Prefer can affect only eligible, mutually authorized comparisons with known answers. Require must pass in each applicable direction. Never infer a value, disclose a failed condition to the other person or relax it to fill the pool. Recheck changes and withdrawals before release. A lost required answer holds the pair.

**16.6 · Staff authority and review.** Restrict records to assigned roles. Log access, author, timestamp, observed act, evidence reference, category, verification state, reason, review or expiry date, decision-maker, action and amendment history. Correct by revision. Expire access on reassignment. Operational notes support logistics only. Compatibility notes require a member-approved change through P1-02. Any delegated change must independently pass EXT-35. Safety staff see assigned evidence only. Match reviewers see permitted facts and eligibility, never notes, safety evidence or the private report. Complaints remain allegations until examined. No diagnostic labels, penalties by count or hidden risk score.

EXT-37 may combine only permitted AI observations, verified staff observations, separately consented feedback, confirmed incidents and reviewed interventions within the assigned purpose. Deduplicate events, show conflicting evidence and invalidate flags after withdrawal or reversal. A qualified human verifies the evidence and decides any action under CAP-172 independently of the subject’s consent. Give the affected member an appropriate reason and independent appeal without identifying reporters. Reverse invalid restrictions and recheck eligibility without restoring contact or lifting blocks.

### Relationship Science contracts

These refinements extend the [existing decisions](Shero_Product_Roadmap.md#relationship-science-review). RS references join the affected rows in **Shero features** and **Development order** to the [acceptance checks](Shero_Acceptance_Tests.md#relationship-science-checks). Ranges include both ends. The existing pilot and later gates still apply. Follow the [25 first checks](Shero_Revision_7_Development_Order.md#relationship-science-priorities). Check 01 compares restored records with the erasure receipt. Check 03 replays access losses against waiting order. Checks 23 and 24 stay offline and cannot change a delivery decision.

| Reference | Roadmap IDs | Capability IDs |
|---|---|---|
| RS-01 | P0-01, P0-02, P1-02, EXT-02, EXT-17, EXT-24, EXT-35 | CAP-010, CAP-065, CAP-068, CAP-088–089, CAP-093–095, CAP-198, CAP-213, CAP-228, CAP-255–256 |
| RS-02 | P0-04, FG-12, EXT-31, EXT-32, EXT-36, P3-01 | CAP-021–022, CAP-043, CAP-050, CAP-074–075, CAP-109, CAP-163, CAP-244–249, CAP-251, CAP-259–260 |
| RS-03 | COM-07, COM-11, EXT-27, EXT-28 | CAP-116, CAP-120, CAP-233–235, CAP-257–258 |
| RS-04 | P1-04, FG-08, FG-19, BASE-02, P0-03, P3-01 | CAP-035, CAP-048–049, CAP-077, CAP-149–151, CAP-189–192, CAP-254 |
| RS-05 | FG-14, EXT-34, EXT-37 | CAP-172, CAP-261–262 |

#### RS-01 · Evidence before a change

- Keep the speaker, event ID, current source and revision, exact span, time, context, permitted purpose and expiry with each claim. Check negation, units, dates and who the statement concerns. Group translations, corrections, repeated accounts and summaries under the original event. A hypothetical adds no event. Treat undecided, declined, unresolved and unanswered as distinct.
- A single confirmed statement supports the member’s own choice. Two independent interview examples can support a tentative description of those episodes in a private report. For date comparisons require a separate grant, personal attendance and two distinct relevant meeting IDs before asking about recurrence. The same partner or venue can explain both examples. Show exceptions and avoid inferring a stable trait. A single report still supports direct correction, planning help or protection.
- Serve an observation without a proposed value until the member chooses a target. Distinguish member-requested edits from inference. If normalizing weights changes other proportions, return the full before and after set, including affected purposes and expiry. Keep the proposal pending if any effect cannot be previewed. Bind approval to this set and recheck the grants at use. Never count acceptance as validation. Correction invalidates dependent reports, export previews and unapproved changes. An edit to report prose supplies no new fact.
- Keep delegated changes off in the pilot. Compare disabled, preview and bounded delegation only on fictional soft choices. Reject cumulative drift across small edits. Recheck the last permitted baseline before undo and preserve newer manual decisions.

#### RS-02 · Reciprocal fit and opportunity

Use the seven topics in CAP-244 to record separately what a person does, wants in a partner, accepts as an alternative and considers firm, in context. Passing a requirement earns no extra points. Do not infer preference from similarity, attraction from media or language, consent from affection, or ability from interests. Use private attraction only for personal reflection. Never use the optional values answer as agreement. Reconfirm supported practical needs separately. Keep sensitive topics disabled in the pilot.

In offline comparisons, distinguish unknown, withheld, revoked, no priority and observed mismatch. Exclude revoked inputs. Show unavailable axes as gaps in both views. Default weights are a labeled comparator. Preserve ties and allow zero to three confirmed priorities. Deduplicate the same practical fact across axes. Check reciprocal eligibility before soft fit, then check evidence coverage and fit independently for each direction. Abstain if either direction fails. No paper sets weights or cutoffs.

1. **M1 and M1b.** Compare complete, randomly missing and selectively hidden inputs at equal coverage. Record answer counts and the share of weight hidden separately. Distinguish a ranking reversal from abstention. Fix capacity, wait order and permissions. Include returning pairs, later entrants, people with zero or one option, constrained schedules and unchanged peers.
2. **M1c.** Compare with waiting order and the complete version separately. For a simulated partner change require a supported gain, no individual downgrade and verifiable last permitted appearance for every removed and added pair. Use only history known at the decision. Unknown history keeps the waiting allocation. Check future eligibility, first and later offer times, exposure, day-14 waits, misses by the fourth opening and recovery over four openings after loss. Keep the loss even if recovered. Incomplete follow-up leaves recovery unknown. Report actual staff time, veto reasons, people benefiting, switches, independent pools and paired uncertainty across all pools and those with switches. A new delay or protected loss stops advancement. Rare or absent switches establish no benefit. [M1d](matching-research/permitted.md) is a conditional test of missed alternatives after access checks pass. In M1e, record whether a higher or equal total hides the loss of a confirmed top preference. Preserve tied sets, distinguish defaults from confirmed choices and report unknowns. This audit changes no allocation or eligibility rule.
3. **M2–M4.** Compare facts alone with labeled defaults and both accessible views. Then, with the allocator fixed, compare equal, confirmed and shuffled priorities at equal coverage and remove one optional axis at a time. Keep the simplest version if shuffling reproduces the gain. For later prediction compare stage-specific baselines, including individual propensities where identifiable, on future periods with both people unseen. Report calibration, uncertainty, coverage and attrition by stage. Exclude later facts and private feedback from predictors. Never label an unoffered pair or a missing reply as a rejection. No live ranking or fitting follows.

#### RS-03 · Independent Nosy requests

Apply the [two grants](#decision-safeguards) to an opaque request bound to the connection, requester, purpose, both grant versions, selected source revisions and any separate style consent. Revalidate before read, inference, display and transfer. Switching purposes starts a fresh authorization without copying prior context or output. A revoked purpose cancels only its dependent work. A regrant creates a new version and cannot reactivate the old job. A block, deletion or closed connection invalidates both paths, including restored jobs. Neither action may mark a message read or generate typing, presence, notification or usage signals for the partner.

For 8.3 start with one current incoming revision only. For 8.2 require stated intent and at most ten mutually visible delivered texts. Exclude deleted, expired, hidden, foreign, imported or unsent content, contact details and media. No background reads, pasted chat workaround or chat retention. Validate every option against the explicit boundary, uncertainty, dates and commitments. On denial, delay, stale results or exhaustion, discard only dependent content and keep the member’s writing and safety controls. Charge once per usable request across retries. Sending requires the member’s separate action and ordinary delivery checks.

#### RS-04 · Measuring outcomes without inferring answers

Keep the existing cutoff reports. Version additional comparisons separately. Deduplicate releases, connections, unordered pairs and people at their own steps. Use the earliest joint first meeting within one connection, with independent attendance on the same local day. A plan or event attendance gives no date credit. Never join reports across connections or require earlier positive interest for a later self-arranged date.

| Measure | Clock, numerator and denominator |
|---|---|
| Access and first dates | Measure first offers within 28 elapsed days of first readiness among all mature entrants. Report ongoing waits and people never offered. For conversion use confirmed dates known at cutoff over distinct pairs first mutually accepted at least 14 days earlier. A day-16 meeting can count. Label a strict 14-day event measure separately. |
| Member reach | Day 1 is the entrant’s first readiness day in America/New_York. Count each person with a mutually positive first date on days 1–28 once. Freeze evidence at their readiness instant plus 35 elapsed days. Include every mature entrant, even unserved or paused. The two members can qualify differently. |
| Paired interest | C counts confirmed pairs, R counts those with two explicit answers including unsure and Y counts mutual yeses. Report quality Y/R, response coverage R/C and observed share Y/C. Show the missing-answer range Y/C to (Y+C−R)/C separately from sampling uncertainty. Zero base means unavailable. |
| Second dates | In addition to cumulative confirmation, compare mature first-date pairs on a common clock. First meeting is local day 0. Count matching second-meeting days 1–28 with replies by end of local day 35 over all mature confirmed pairs. Later replies remain cumulative only. Show paired response coverage, pending, conflicting, one-sided and absent reports. |
| Formation and status | In fictional trials anchor each wave at three or six calendar months after the first date. Clamp to the last valid day of the month. Accept replies for 14 local days from each anniversary about status on that date. Show mutual formation among paired explicit replies and among all authorized mature pairs, with coverage. Include relationships formed and ended. Report ongoing, ended, conflicting, unsure and missing status separately. |
| Continuity | At six months count two independent confirmations of no break over all authorized mature pairs jointly together at month three. Also show paired coverage and the fraction among paired replies. Exclude later formations. A reunion cannot establish uninterrupted continuity. |
| Individual outcomes | Report satisfaction only for members reporting an ongoing relationship. In fictional checks compare a 1–7 satisfaction item with a separate optional 0–10 life-satisfaction item. Ask about freedom to stop independently. The last two items can include people whose relationship ended. Preserve distinct person-level distributions, item coverage, repeat respondents and losses. Never average partners, assign zero to a separation or infer a clinical or causal effect. Keep any later readiness-based cohort separate. |

Use the proposed Relationship Science measurement protocol only with fictional records pending independent review of comprehension, burden, language equivalence, retention, deletion, privacy and safety. For each window count eligible, opted in, reachable, delivered, one or two replies, item completion and losses. Distinguish skip, declined, withdrawn, unreachable and unknown where permitted. Show the authorized denominator and unavailable wider coverage. Check selective loss and dependence across repeated members and pools. Suppress groups below five and any split recoverable by subtraction, overlaps or repeated queries. Suppression provides no assurance of precision.

Start with contact, channel, wave, research and pair linkage permissions off. Require two independent current linkage grants for joint research. Never disclose a partner’s participation. An individual reminder must depend only on that member’s permitted history. Recheck at dispatch and analysis. A pause does not subscribe anyone. Keep only purpose-scoped pseudonymous references, categories, versions, grant and timing data. Isolate contact keys. No text, training, matching or ranking reuse. Expire tasks at wave close and set a maximum retention period before collection. Withdrawal cancels affected jobs and recomputes permitted outputs. CAP-254 must prevent contact and erase dependent keys and results across processors and restore. Never rebuild deleted data for a denominator.

#### RS-05 · Staff evidence and independent review

Track the underlying event separately from each source and its amendments. Three accounts can corroborate one incident. They cannot establish three incidents. Review provenance, conflicting evidence, withdrawals and reversals before opening or retaining a later EXT-37 review task. Invalidate dependent flags when support changes. Never count a flag as proof or automatically change access, matching or penalties. A single serious concern can reach an assigned human immediately, even without confirmed attendance. Preserve reporter confidentiality, reasons, independent appeal and existing blocks after reversal.

## Rollout and evidence

Before enabling a feature, run its [original roadmap case](Shero_Acceptance_Tests.md#roadmap-acceptance-scenarios), [communication case](Shero_Acceptance_Tests.md#communication-extensions), [feature group case](Shero_Acceptance_Tests.md#feature-group-acceptance-cases) or [extension checks](#release-checks-for-extensions) along with any cases it depends on. Migrate additively, preserve earlier decisions and default new permissions to off. Test upgrades and rollback with existing fictitious accounts and concurrent commands. Record the build, enabled capabilities, owner, evidence and remaining risks in [build status](BUILD_STATUS.md). Keep synthetic, provider, device, staff and participant evidence distinct. The pilot requires P0 and the existing release checks. P1 and P2 need individual review. P3 authorizes no live action.

## FG-01 · Local account access contract

All account access routes use the local session and origin checks. Bind each proof to the requesting session, purpose, current contact versions and verification step. A successful recovery rotates the cookie and request token. A contact change retains only its initiating login. Never infer a change to sharing, search, verification or processing consent.

| Local operation | Required behavior |
|---|---|
| `POST /me/recovery` | Return the same request shape for an eligible or unavailable fixture. Only the synthetic inbox can provide a usable single-use proof. A human review request grants no access. |
| `GET /me/sessions` and `POST /me/sessions` | Return masked contacts, coarse device classes, up to ten recent events and notices. End one or all other sessions by device handle. A replay cannot revoke a later login. |
| `POST /me/contact` | Verify the old and replacement contacts separately within one ten-minute window. Notify earlier channel versions without exposing the replacement. Revoke other logins, pending proofs, device tokens and pending exchange fixtures. |
| `GET /operations/recovery` and `POST /operations/recovery` | Support sees a request reference and time only. Record review without assigning an identity or delivering a message. |
| `POST /safety/reports` | The unfamiliar sign-in category uses the assigned safety responder and receipt. Do not attach account contacts, sessions or sign-in history. |

[Implementation and checks](validation/m23/README.md) use artificial addresses, device token records and deferred number exchange records. They do not implement live messaging or identity recovery.

### FG-03 · Local privacy contract

- **Visibility.** GET and POST `me/privacy/visibility` project and change a member policy. POST `me/privacy/approve` requires the current policy version, opaque audience reference, server preview digest and explicit decision. Bind approval to one current pair presentation. Invalidate old forms on changes. Hold both previews to avoid revealing the other person through shared context. Reconcile open cards and queued jobs, preserving mutual chats.
- **Delivery.** Under ordered participant locks, load the current policy and recheck time and permissions before exposing a card. Refresh the authorized reviewer queue after the review command commits so a single reservation never holds unrelated participants while projecting the entire pool. Log categories, audience class, photo count and delivery time once per reviewer presentation or member offer. Never infer a view from delivery.
- **Personal copy.** GET `me/privacy/export` reports session-scoped status. POST its `challenge` route with the fictional member and purpose for a short-lived proof. POST that proof to the base route to queue a job. The worker prepares references only. Obtain a second proof and POST to `me/privacy/export/download` within ten minutes of requesting. Collect one JSON response with account state, current permissions, eligible matching facts and approved wording. Recheck grants and expiry. No raw evidence, peer record, safety material, private report, credential or reusable file URL. End the grant on session or contact change and deletion.
- **Requests.** GET and POST `me/privacy/requests` serve the owner. Only support may read and advance `operations/privacy` using the expected revision. Accept one open request per topic. Return received, reviewing and resolved states with a seven-day simulated target, overdue flag and category-specific instructions. Staff see no profile values and cannot grant access. Keep the fixed response distinct from the member’s subsequent edit.
