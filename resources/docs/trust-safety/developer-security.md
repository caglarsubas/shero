# Developer handoff · DC pilot safeguards

**Proposed work · No implementation or sign-off claimed.** D1–D11 are references within this review. Developer owns engineering order and tests. Follow the [Revision 7 priority](../Shero_Revision_7_Development_Order.md#pilot-decisions-and-first-checks) by starting [D5 · CAP-254](#d5--reconcile-deletion-holds-and-recovery) with D1’s data inventory and D2’s session checks. Use the [acceptance cases](../Shero_Acceptance_Tests.md#roadmap-acceptance-scenarios) and [legal questions](dc-federal.md). Scope D3 against the intended deployment and D4 against the resulting access events.

## Before real intake

### D1 · Match data use to permission

**Developer, privacy lead and AI Intelligence · M1-01, M2-06, P0-05, FG-03.** The [data model](../Shero_Technical_Blueprint.md#L47-L59) separates permissions. [M24](../validation/m24/README.md#L11-L16) exercises visibility and exports. A complete inventory of actual recipients, contracts and expiry is missing.

Start with these boundaries. For each field add purpose, permission version or other authority, owner, store, processor and region, logging policy, retention trigger, backup expiry and deletion receipt. Record unknown values as unresolved.

| Source | Permitted use to verify | Must stay out of |
|---|---|---|
| Invitation, contact, age and verification proof | Admission and narrowly authorized checks | Profile cards, prompts and ordinary support evidence |
| Interview, voice, private reflection | Approved processing or owner-only reflection | Training, research and partner display without their own authority |
| Confirmed matching fact | Current matching purpose | Portrait or opener without separately approved wording |
| Chat and selected report evidence | Participants and the assigned responder’s restricted snapshot | General matching, model context and unrelated staff views |
| Export, logs and backups | Authorized owner copy, restricted audit or recovery | Peer data in exports, secrets in logs and unrestricted recovery copies |

**Check.** Give each source a different harmless marker. Withdraw one purpose during queued work, change audience and retry. Compare approved fields with actual destinations including logs, exports and derived reports. Require zero disallowed markers and no restored grant. Extend [permission expiry](../../../tests/permission-expiry.test.ts) and [privacy exports](../../../tests/privacy-export.test.ts). Attach a redacted flow matrix and destination counts. Keep unclassified collection and external processing disabled.

### D2 · Bind identity to each authorized action

**Developer and identity provider · M0-02, P0-03, FG-01, FG-18.** [M19](../validation/m19/README.md#L35-L38) and [M23](../validation/m23/README.md#L13-L18) used simulated sign-in and recovery. [M22](../validation/m22/README.md#L16-L18) revoked previous access. The [local roster](../../../packages/db/migrations/042_administration.sql#L28-L37) represents two safety identities.

**Check.** Extend [session](../../../tests/access.test.ts), [recovery](../../../tests/account-access.test.ts) and [administration](../../../tests/administration.test.ts) checks with distinct member, support, reviewer and responder identities. In an authorized environment prove independent staff MFA, equivalent recovery assurance, monitored sign-in limits and loss of access on shift expiry, reassignment or revocation. Prefer phishing-resistant staff authentication. Include two devices, an access change while an export is queued and a member trying to collect a different owner’s export. Require one valid recovery, zero unauthorized reads, no restored grant and an account-owner notification via the approved test route. Attach the role-by-action results and redacted audit events. Keep live login, recovery and staff access off.

### D3 · Establish the deployment baseline

**Developer and platform owner · M0-02.** [Local deployment refusal](../../../tests/account.test.ts#L46-L86) is useful. The reviewed records do not establish security of the intended hosting environment.

**Check.** Diagram browser, API, worker, database, media, provider and administrative boundaries. Document risks and mitigations for account takeover, excess disclosure, lost credentials and dependency failures. For the candidate build supply reviewed configuration evidence for TLS, secure session cookies, browser origin policy, private response caching, encryption of storage and backups, key custody, secret rotation and least-privilege service identities. Attach dependency inventory, update owner and remediation dates. Require no test identities or fixture providers in deployment, no secrets in client artifacts or logs, and an approved fallback when an integration is unavailable. Hold deployment pending review.

### D4 · Detect, contain and record a suspected breach

**Developer, incident lead and counsel · M5-01, P0-03.** [Stop tests](../../../tests/operations.test.ts#L195-L247) exercise escalation. [Resume logic](../../../packages/db/operations.ts#L129-L181) alone cannot demonstrate containment or a legal notice decision.

**Check.** In a fictional replay, trigger a staff-access alert with the primary absent. Repeat with a provider alert. Correlate authentication, denials, evidence reads, ownership changes and queued effects by opaque IDs. Verify an acknowledged alert, tamper-protected logs with restricted access, isolation of affected access and zero ordinary dispatch after the stop. Preserve Help, Report, Block, appeal, withdrawal and deletion. Exercise the [DC notice boundaries](dc-federal.md#different-incidents-require-different-decisions) with dummy recipients, including an incomplete count. A notice decision must survive case closure. Require recorded containment, reconciliation and [manual restart](coverage-runbook.md#safe-restart--f4-proposed). Attach a timestamped timeline and post-recovery counts. Keep outreach stopped on uncertain containment.

### D5 · Reconcile deletion, holds and recovery

**Developer, privacy lead and providers · M5-02, J14, CAP-254.** [Five simulated processor acknowledgments](../validation/m24/restore.json) cannot establish external erasure. [Deletion reconciliation](../../../packages/db/deletion.ts#L100-L145) uses simulated records.

See the [CAP-254 trace](cap-254.md), [synthetic outage rehearsal](cap-254-rehearsal.md) and [13 acceptance tests](cap-254-tests.md). Start with a lost reply and recovery at four of five confirmations. The [saved drill’s source query](../../../scripts/restore.ts#L109-L115) only selects reconciled requests.

Use the [incomplete restore cases](cap-254-restore.md#developer-acceptance-tests) for both pending and complete receipts. A fresh view can still conceal a missing job, a stale purge record or an omitted exit for another member.

The [primary loss and cutover tests](cap-254-cutover.md#developer-acceptance-tests) require evidence that all exits went through the independent record. Recheck the decision to switch traffic if a new deletion arrives after verification.

Use the [seven write and rollback tests](cap-254-rollback.md#developer-acceptance-tests) to verify who can create a deletion and who can only replay it. If every record shares the same recovery permissions, an earlier state can conceal a confirmed exit.

For the [eight witness tests](cap-254-witness.md#developer-acceptance-tests), pair Developer’s recovery trace with Infrastructure’s effective permissions and change history. Confirm that the same actor cannot rewrite both the decision and the evidence used to authorize activation.

**First change.** Extend [deletion tests](../../../tests/deletion.test.ts) and the [current operations view](../../../apps/web/app/deletion.tsx#L45-L75) with a separate member receipt under the [exit contract](../Shero_Technical_Blueprint.md#L640). Use fictional CAP-205 booking and payment states. No transactions.

| Proposed [CAP-254 case](../Shero_Acceptance_Tests.md#L278) | Required result |
|---|---|
| Two active sessions, open chat, media, queued work and a booking. Cancel, then confirm once. | Cancel changes nothing. Explain plan effects, backup expiry and exceptions before confirmation. Confirmation ends both sessions, access, visibility, matching and queued contact immediately. |
| Lose the confirmation response. Retry with one processor unavailable and a held case. | Return the same private status-only receipt without reopening the account. No profile or case details. Show outstanding stores, lawful exceptions and deadlines. Never report completion on a partial acknowledgment. |
| Restore a stale copy in isolation, then replay callbacks. | Apply deletion before serving reads. Zero restored access, media, chat, memory, derivative reports or contact. Preserve only the authorized restricted hold, record its owner and expiry, and verify disposal when released. |
| Reconcile the final processor and backup expiry. | Attach per-store results, deduplicated receipts, provider evidence when authorized, and actual expiry or disposal proof. Close only the verified work. Keep real collection and unreconciled restores off. |

### D6 · Separate age holds from child protection reports

**Developer, safety lead and counsel · M1-01, M2-07, P0-03.** [Verification checks](../../../tests/verification-lifecycle.test.ts#L331-L353) separate age from photo review. The [image incident](../../../tests/image-screening.test.ts#L191-L276) is simulated. Neither proves the [required reporting decisions](dc-federal.md#different-incidents-require-different-decisions).

**Check.** Use abstract case labels only. Rehearse an unresolved age check, knowledge of an under-13 user, a text report meeting the DC trigger and a separate provider-reportable event. Test overlapping triggers. Record when each decision starts, who must act and which route applies. Block sensitive intake and matching on unresolved eligibility. Preserve reporting. No ordinary review timer may delay a required report. Simulate separate acknowledgments and a restricted preservation hold through deletion. Attach redacted decision and expiry records. Keep intake off without a working escalation route.

### D7 · Provide private, accessible recourse

**Developer, UI&UX and safety lead · FG-13, FG-14, FG-18.** [Help](../../../apps/web/app/account.tsx#L1148-L1179) saves a topic. [M26](../validation/m26/README.md#acceptance-checks) exercised a separate fraud appeal. An operational help and appeal service remains unproven.

**Check.** Extend [handover](../../../tests/administration.test.ts#L55-L132) and [fraud response](../../../tests/fraud-response.test.ts) with a named successor, another eligible appeal reviewer, a missed acceptance and an expired assignment. Require one owner or a sealed queue, no access for ordinary support to case content, unchanged deadlines and exactly one escalation per missed target. Reversal must preserve blocks and canceled deliveries. Attach an access timeline and moderated keyboard and screen-reader results for reporting, appeal and deletion. Keep enrollment and live enforcement off.

## Additional gates

### D8 · Before voice or AI processing

**Developer and AI Intelligence · P0-01, EXT-18.** The [voice rehearsal](../validation/voice-route/README.md#L24-L30) used synthetic clips with the phone microphone disabled. [Engine checks](../../../tests/ask-engine.test.ts#L227-L280) cover permission changes.

**Before an opt-in microphone test.** The [baseline notice](../../../apps/web/app/account.tsx#L989-L993) describes synthetic clips only. Match the notice to the actual build and explain local decoding, scoring before review and retention before opt-in. Require deliberate Start, visible capture, Stop and a fresh start after leaving. Verify zero active tracks after Stop, switching to text, backgrounding or cancellation. Discard temporary audio after processing or cancellation. Keep speech and transcript text out of shared evidence. [Capture contract](../Shero_Technical_Blueprint.md#L236)

**Check.** With a fictional transcript, compare denial, explicit grant, cancel, withdrawal and regrant during processing. Retire the old attempt. Verify no unapproved audio retention, no private markers in model requests or logs, no action from model output alone and continued typing and reporting. Confirm the approved destination and processor deletion separately. Attach request field counts and state changes. Keep unverified paths disabled.

### D9 · Before member media or a covered platform opens

**Developer, counsel and safety lead · EXT-07, J02, J13.** [M25](../validation/m25/README.md#what-was-checked) screens illustrations. [M5](../validation/m5/README.md#L18) already tested a [placeholder removal clock](../../../tests/media-rehearsal.test.ts). Neither proves accessible request intake or actual media disposal.

**Check.** Keep file validation, content screening, publication permission and removal separate. Use harmless placeholders for original, thumbnail, cached version, known copy and unrelated item. Require size and type limits, no sensitive metadata, no display before both current clearances and no stale clearance after replacement. If covered, exercise a nonmember or authorized representative request, including signature, locator, good-faith statement and contact. Preserve original receipt time through review and retries. Test the 48-hour boundary and one second late. Withhold completion while any required copy remains. Attach an inventory, purge receipts and restricted hold decision. Keep uploads off and apply the platform gate wherever counsel finds it relevant.

**Timing fixture.** The [March example](../../../tests/media-rehearsal.test.ts#L4-L6) starts March 13, 2027 at 10:00 DC time. The 48-hour limit falls March 15 at 11:00 after the clock change. Remove promptly. Use the limit only to detect a miss.

### D10 · Before any introduction

**Developer, safety and human reviewer · P0-04, P0-05, M4-02, M5-01.** [Block ordering](../../../tests/evidence.test.ts#L12-L119) and [withdrawal during review](../../../tests/privacy-visibility.test.ts#L338-L392) have local coverage. Repeat across the candidate build with a paused worker. Expire one permission, block, change eligibility and remove coverage in separate runs after approval. Require zero stale cards, alerts or messages after recovery, no waived eligibility and fresh bilateral authority for any new proposal. Attach pair decisions and queue totals. Hold introductions pending [pool and release checks](README.md#before-introductions).

### D11 · Before the October 2027 fraud notice rule

**Developer and counsel · FG-14.** Extend the [no-delivery fixture](../../../tests/fraud-rehearsal.test.ts) after [scope review](dc-federal.md#future-and-conditional-scope). Compare a qualifying fraud ban with a block or unconfirmed report. Include a recipient who later replied and a sender-only member. Require one simulated notice per eligible recipient and ban, the latest exchange time, approved content and a permitted channel. Exercise ordinary timing, provider delay and law-enforcement hold separately. Missing channel authority must escalate for resolution. Keep external notice delivery disabled here.

**Timing fixture.** The [existing dates](../../../tests/fraud-rehearsal.test.ts#L4-L8) precede the effective date. Add an eligible October 21, 2027 case at 16:00 UTC. Without a statutory delay the notice is due October 22 at 16:00 UTC. A duplicate or later appeal must not silently restart the timer.

## Evidence to return

For each item return build and environment, enabled scope, owner, fixture IDs, expected and observed result, sanitized artifact link, unresolved risk, fallback and retest after correction. Separate local simulation, authorized environment checks, provider receipts and witnessed human results. Keep private content and credentials out of the record. [Independent review and release](regulatory-security.md#decisions-still-open) remain separate.
