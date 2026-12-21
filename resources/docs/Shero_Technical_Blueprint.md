# Shero | Technical blueprint

**Engineering contract · Greenfield mobile web pilot · 19 December 2026**

Start with a single application and one worker sharing PostgreSQL. The first deliverable is a locally runnable service using fictional adults, simulated media and deterministic providers. The same domain rules must hold if every model, notification and background job is unavailable.

**Critical separation.** A member can confirm a profile, finish their photos and become eligible while an optional private report is still processing. No match query, reviewer action or introduction may read that report.

Begin with [M0 and M1](Shero_Coding_Agent_Handoff.md). The [conversation contract](Shero_Conversation_and_Report_Spec.md) defines allowed input and validation. The [test matrix](Shero_Acceptance_Tests.md) gives executable scenarios and expected results.

## 1. Runtime and ownership

Use a pnpm workspace, strict TypeScript, Next.js App Router with Node route handlers, a Node worker, PostgreSQL through `pg`, ordered SQL migrations, Vitest and Playwright. Pin compatible versions in the workspace and lockfile. Use the same runtime validation schemas for HTTP, jobs and provider responses. Keep credentials and database clients out of browser bundles.

| Location | Owns |
|---|---|
| `apps/web` | Member and staff screens, server session checks, accessible controls, transport and error mapping. No eligibility logic in React. |
| `apps/worker` | Outbox dispatch, report generation, expiry, deletion tasks and reconciliation. Calls the same domain commands as web. |
| `packages/domain` | Pure decisions for permissions, readiness, reciprocal eligibility, state transitions, deadlines and metrics. Inject time and policy version. |
| `packages/contracts` | Validated transport types and versioned event schemas. Define each audience's output explicitly. |
| `packages/db` | SQL migrations, constraints, scoped repositories, role checks, transaction helpers and seeded fixtures. |
| `packages/providers` | Auth, transcription, speech output, structured extraction, report drafting, verification, private files and notification adapters. |
| `tests` | Real PostgreSQL integration tests, independent browser sessions, fictional turns, race barriers and failure scripts. |

Use a local clock that tests can advance, a fake inbox, synthetic photos and fixed model responses. Reject live credentials and outbound provider requests in synthetic mode. Demo role switching is local-only. Refuse a deployable build with demo authentication enabled. Publish a sample environment file containing placeholders only.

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
- **Reviewer** receives eligibility results and permitted review material. **Card composer** receives only approved disclosures and photos. Build each direction independently. Shared claims need evidence and sharing permission from both subjects. Hold a pair lacking an honest, publishable reason.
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
| `POST /me/profile/confirm`, `POST /me/permissions/revoke` | Confirm selected facts against a revision and separately record individual matching and sharing decisions. Withdraw permissions immediately without depending on a model. |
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

By M4, use independent database connections and barriers to race approvals, expiry, blocking and edits. Run two member browsers through mutual acceptance, chat, a proposed meeting and separate feedback. Assert that an outcome is invisible to the other member and chat content never appears in a provider request. Repeat with denial, stale sessions and deleted accounts.

By M5, record first readiness once. For 28-day reach include everyone first ready in the cohort. Count a member once for a jointly confirmed first date within their own window with two private yeses. Allow seven more days for responses. Track unanswered cases separately. A fixture of 40 members, six confirmed dates, five paired answers and three distinct mutually positive pairs yields 15% reach, 83.3% feedback coverage and 60% date quality.

Keep logs limited to opaque IDs, stages, durations, counts and error codes. Test deletion through derived outputs, private objects, active jobs and provider stubs. Document backup expiry and isolated evidence exceptions before admitting real people. A global release stop must halt new proposals and outbound invitations while preserving blocking, reporting and deletion.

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
