# Shero DC pilot · Trust & Safety

**23 December 2026 · Keep intake, real image uploads and introductions closed.** Shero can issue a receipt while no responder is on duty. The demo relies on declared age and a fictional recovery inbox. A separate M26 appeal can now reverse a fraud restriction in the local rehearsal while preserving blocks.

[Roadmap §4](../Shero_Product_Roadmap.md#4-first-ten-weeks) · [§5](../Shero_Product_Roadmap.md#5-what-must-work-before-real-introductions) · [P0 acceptance](../Shero_Acceptance_Tests.md#p0--pilot-foundations) · [Release criteria](../Shero_Acceptance_Tests.md#release-decision) · [Build record](../BUILD_STATUS.md)

**Assumed scope** is free mobile web for invited DC adults. Risk order and owners are proposed.

**Current focus · [CAP-254 witness independence and freshness](cap-254-witness.md) · [Developer tests](cap-254-tests.md).** An inherited permission let a fictional administrator roll three records back together. The protected checkpoint exposed the missing exit after the permission was revoked. The affected copy remained isolated. Developer and Infrastructure still need to demonstrate who can change the evidence and how they verify it is current.

[Unrecorded deletions and shared rollback](cap-254-rollback.md) · [Primary loss and cutover](cap-254-cutover.md) · [Restore checks](cap-254-restore.md) · [Outage rehearsal](cap-254-rehearsal.md) · [Deletion trace](cap-254.md)

[DC and federal obligations](dc-federal.md) · [NIST and OWASP review](regulatory-security.md) · [Developer handoff](developer-security.md). The review covers Revision 7, M5, M19, M22–M26 and offline voice evidence. Legal applicability, deployment security, provider evidence and staffed incident response remain open. The staffing exercises below address only responder availability.

## Before real intake

| Priority and step | Local evidence · synthetic only | Proposed owner and missing proof | What stays closed |
|---|---|---|---|
| **1 · [J13](../Shero_Customer_Journeys.md#j13--get-help-or-report-harm) coverage** · P0-03, FG-18, M5-01 | [M19](../validation/m19/verification.txt#L444-L450) routed to backup. [M22](../validation/m22/verification.txt#L92-L99) preserved deadlines and revoked former access. [Shift expiry](../validation/m22/verification.txt#L54-L59) paused outreach. | **Founder** names a trained human safety lead and backup. Publish DC hours, emergency guidance and response limits. **Lead and Developer** demonstrate absence detection, escalation, breach response and a staffed [incident drill](incident-tabletop.md). | Admissions, new interviews, offers and outbound contact if either responder is absent or a critical incident remains open. |
| **2 · [J02](../Shero_Customer_Journeys.md#j02--set-up-and-verify-my-account) → J03 identity** · M0-02, M1-01, P0-03, FG-01 | [Intake](../../../apps/web/app/account.tsx#L287-L398) uses declarations. [M19](../validation/m19/README.md#what-the-tests-established) simulates staff MFA in one browser. [M23](../validation/m23/README.md#customer-journey-checks) simulated recovery and revocation. | **Developer and identity provider** verify invitation, capacity, account control, DC eligibility, 18+ and consent before sensitive answers. Test independent staff MFA, logged access denials, single-use recovery, both contact proofs and revocation. Lost-contact review cannot grant access. Preserve withdrawals. | Real login, recovery, staff access and interviews. |
| **3 · J13 help, fraud and appeals** · P0-03, M4-02 | [Help saves only a topic](../../../apps/web/app/account.tsx#L1148-L1179). A [reporter’s case decision](../../../apps/web/app/operations.tsx#L267-L287) alone leaves access unchanged. [M26](../validation/m26/README.md#acceptance-checks) separately exercises a restricted member’s appeal to another responder. | **Support and safety leads** prove separate staffed routes. Rehearse suspected minors, impersonation, scams and harassment through restricted review, proportionate action and private appeal. Allow blocking independently. A report alone establishes no violation. | Intake without real recourse. Keep restricted evidence out of ordinary support. |
| **4 · J02–J04 consent** · P0-01, P0-02, M2-06 | [Local policy](../../../apps/web/app/account.tsx#L977-L1025) covers simulated processing. [S04](../BUILD_STATUS.md#s04--private-review-and-exact-sharing) separates matching and disclosure. | **Privacy adviser and Developer** review geography, processors, retention and screening notices. Require explicit permission before recording or sharing with AI. Verify separate reflection, research and training choices, withdrawal mid-job and sanitized logs. Default to no raw audio retention. Exclude chat, cases, health and verification media from matching. | Sensitive collection, external processing and recording. Research and training stay off. |
| **5 · [J14](../Shero_Customer_Journeys.md#j14--manage-my-data-or-leave) deletion** · M5-02, CR-14 | [M19](../validation/m19/restore.json), [M22](../validation/m22/restore.json), [M23](../validation/m23/restore.json) and [M24](../validation/m24/restore.json) each show two ledger replays, five simulated acknowledgments, zero queued deliveries and preserved selected evidence. | **Developer and privacy lead** delete seeded records mid-job across actual stores and processors. Verify receipts, backup expiry and narrow evidence exceptions. Restore in isolation and replay late callbacks. No account, media, derived report, share or contact returns. | New real records and unreconciled restores. Deletion stays available during outages. |

### Optional features on hold

[Feature group tests](../Shero_Acceptance_Tests.md#feature-group-acceptance-cases) extend the mandatory safeguards above. Until verified, disable each feature in the UI, direct requests and jobs.

- **FG-13 · J13 tickets.** [M24](../validation/m24/README.md#customer-journey-checks) returns fixed instructions. Support must demonstrate private replies, named ownership, reassignment without deadline reset, loss of former staff access, one escalation per deadline and reopening with history.
- **FG-14 · J13 enforcement.** [M26](../validation/m26/README.md#what-each-run-proves) verified a synthetic restriction and reversal with the block intact and queued contact suppressed. [Fraud notice fixtures](../../../tests/fraud-rehearsal.test.ts#L76-L105) send nothing. Safety, Developer and counsel still need to validate decision rules, staff independence, notices, retention and appeal timing.
- **FG-03 · J14 → J13 privacy.** [M24](../validation/m24/verification.txt#L70-L77) held incognito previews and rechecked export identity. Privacy lead and Developer must staff corrections, distinguish delivery from viewing and test withdrawal during dispatch. Require fresh proof for one-use downloads excluding peer, revoked and restricted data.
- **EXT-18 · J13 and J14.** [Local checks](../validation/ask-landing/README.md#L15-L16) show Report first and three deliveries grouped by DC date. Ask opens the reporting route without submitting. The [physical run used a substitute phone](../validation/ask-landing/README.md#L35-L53). Keep direct controls available without the model.

### Evidence still required for enrollment

- **Human evidence is [pending](../validation/m5/acceptance/human.md).** UI&UX should test deletion and independent Block and Report before, during and after contact with keyboards and screen readers. Targets are 8/12 unaided profiles and 4/5 correct audience explanations. [M22’s corrected handoff](../validation/m22/README.md#device-evidence) awaits a physical Fold7 repeat.
- **Provider evidence is pending.** [M25 timings](../validation/m25/finish.json) are local. Developer and AI Intelligence must check real-device speech, typing, corrections and [authorized staging latency](../Shero_Acceptance_Tests.md#provisional-latency-benchmark). Finish p90 ≤2 seconds even with the worker down. Optional report p90 ≤60 seconds and ≥27/30 first attempts on time, counting failures.
- **Before enrollment**, founder and Growth & Operations confirm an opt-in DC source and affordable coverage. Developer repeats [fictional pool checks](../BUILD_STATUS.md#m18--reciprocal-dc-eligibility), M0–M5, relevant regressions and all five P0 cases. Require qualified independent privacy, security and safety review and [Şirin Uzuner’s explicit approval](../BUILD_STATUS.md) of build, environment and scope. Record owners, risks and rollback. Any critical privacy, eligibility, safety or blocking defect stops release.

## Before any real image upload

**6 · [EXT-07](../Shero_Acceptance_Tests.md#roadmap-extension-acceptance-cases) · J02, J04, J07 and coaching.** [M25](../validation/m25/README.md#what-was-checked) hid pending illustrations and [retried a simulated report](../../../tests/image-screening.test.ts#L191-L274). Keep all real uploads off, including verification selfies. Any intake path needing images inherits this hold.

- **Developer and approved providers** must prove secure storage and [quarantine](../Shero_Technical_Blueprint.md#calendar-media-and-upcoming-dates) on every path. Require moderation and screening for known child sexual abuse material on the same revision and attempt. Deny reads, previews, thumbnails and sharing until both clear. Test clean, hit, timeout, outage, replacement and stale success with harmless fixtures only. Chat and coaching uploads stay disabled.
- **Safety lead and qualified advisers** must approve a staffed reporting procedure. Demonstrate blocked originals and derivatives, restricted preservation and one audited result per required report across retries. Distinguish [child protection reports from intimate image removal](dc-federal.md#different-incidents-require-different-decisions). Use a fake destination. Keep detection details out of support, logs and models.

## Before introductions

**7 · J02 → J05 verification · M2-07, P0-03.** [M19](../validation/m19/verification.txt#L444-L446) rejected late success during appeal. Before enrollment, Developer, verification provider and safety lead must demonstrate [separate account, adult and photo consistency checks](../Shero_Technical_Blueprint.md#p0-03-identity-safety-and-release), failed capture, retry and staffed appeal. Hold each member out of matching until [all three pass](../../../tests/verification-lifecycle.test.ts#L331-L351). Image clearance grants no sharing permission.

**8 · J05 → J07 release · P0-04, P0-05, M3, M4-02.** [M22 limits](../validation/m22/README.md#customer-journey-checks) and [M24 visibility](../validation/m24/README.md#customer-journey-checks) used fixtures. After authorized intake, Growth & Operations must measure reciprocal options, zero-option members, simultaneous coverage and actual staffing. Hold offers without a suitable pair.

- **Assigned human reviewer** checks mutual requirements, blocks and passes, readiness under seven days and availability within 14 days. Require approval of both cards with exact, authorized wording. One open introduction each. At most five disjoint pairs per staffed batch or the lower staffed cap.
- **Developer** verifies [blocking before dispatch](../../../tests/evidence.test.ts#L12-L117), expiry and withdrawal after one yes. Suppress stale cards and contact. Require fresh review. Chat needs two yeses before 48 hours.

<a id="proposed-tabletop--fictional-not-run"></a>

## Fictional incident tabletop

**[F1 · The 39th responder fails at 12:15](f1-lunch-failure.md)** · Hold the lead’s break unless separate cover is verified. Both urgent cases met the 12:36 target for $182 per affected Thursday with a later break or $196 with a 40th responder and the original break. At $146, taking the break left one case late. Human approval remains open.

**[F1 · The 06:16 loss lasts through lunch](f1-lunch.md)** · A 75-minute booking for a 39th responder kept both urgent cases on time for $50 above the $96 extension. Regrouping 38 people costs $142 extra per week. If cover fails, defer the break. Staffing and approval remain open.

**[F1 · A reserve after a 06:15 release](f1-after-release.md)** · Starting the lunch responder at 06:00 closed the 344-minute gap for $106 per Thursday. Keep the $96 extension if early release is optional. Staffing and terms still need human verification.

**[F1 · Keep a reserve through noon](f1-reserve.md)** · Booking the overnight reserve through noon closed the 345-minute gap after a failed handover in the replay. Budget $96 per Thursday. A confirmed early release could save up to $46 but leaves a later loss exposed. Terms and staff verification remain open.

**[F1 · Two urgent cases on Thursday](f1-thursday.md)** · Transferring 5¾ existing standby hours brings Thursday’s increase to $50 a week. Both urgent cases met the synthetic deadline with Wednesday coverage unchanged. The $96 option retains a second standby person until noon. A staffed transfer remains unverified.

**[F1 · Protecting Wednesday with 38 people](f1-coverage.md)** · Extending one relief shift for $192 a week closed the 27-minute lunch gap and the two-hour release gap in the replay. Independent engineering cover adds $110 a week. A missed check still cancels the batch. Staffed verification and approval remain open.

**[F1 incident results for 33 and both 38-person rosters](f1-rehearsal.md)** · During the fictional double absence, the three options left 27, three and zero minutes with nobody available. Only the on-duty option met both routine triage targets. All three skipped the batch after a separate 17:45 failure. Human response remains unverified.

**[F1 relief drill and March handover](f1-drill.md)** · Both the 33-person and 44-person rotations use their only safety substitute for 18 of 144 offer-decision hours. The drill covers a failed noon handover, a second absence, a midnight report and the March clock change.

**[F1 staffing comparison](f1-lean.md)** · The 33-person rotation saves $840 against the [44-person roster](f1-roster.md) over three weeks if standby includes checks, or $552 if separate checks count as duty. Longer standby shifts and midday transfers need a staffed drill. Both plans are fictional.

**[Founder decision brief](founder-decisions.md)** · Recommended defaults, staffing costs and what stays disabled for each of the four pending decisions. The [safety lead and backup runbook](coverage-runbook.md) gives the drill steps. All proposed thresholds await a staffed rehearsal and founder approval.

**[Desk walkthrough complete](incident-tabletop.md) · Staffed drill pending.** The fictional exercise ends with a hold on restart. Recorded availability cannot establish that a responder is reachable. An acknowledged urgent case still blocks restart, but the task list hides its deadline. A case decision alone cannot establish breach containment.

[Developer handoffs](incident-tabletop.md#developer-handoffs--proposed-in-risk-order) cover a continuous incident test, handoff during shift loss, response timing and safe restart after revocation and appeal. These checks remain proposed. [Human and provider evidence](incident-tabletop.md#human-and-provider-evidence-outstanding) is separate.

## Three decisions for the founder and Developer

1. **What data and providers will the pilot use?** Decide whether intake needs images. Name the privacy adviser to review territory, age proof, processing, retention and [reporting duties](dc-federal.md).
2. **What must the candidate build demonstrate?** Start with [CAP-254](developer-security.md#d5--reconcile-deletion-holds-and-recovery). Identify the deployment, approved test boundaries, access controls and evidence for independent security review.
3. **Who owns incidents and appeals?** Name the safety lead, backup, incident authority and separate appeal reviewer. Prove containment and [safe restart](coverage-runbook.md#safe-restart--f4-proposed). Keep the [product owner’s release decision](../Shero_Acceptance_Tests.md#release-decision) separate.
