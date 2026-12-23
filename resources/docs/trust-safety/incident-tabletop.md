# DC incident tabletop · A report during loss of coverage

**22 December 2026 · Desk review complete · Staffed exercise pending**

**Decision in the exercise — hold restart.** A member can receive a receipt while nobody can read the case. The local service can also become eligible for restart before an operator has verified breach containment. Keep real intake, uploads and introductions closed under the [pilot register](README.md).

I compared [roadmap §5](../Shero_Product_Roadmap.md#5-what-must-work-before-real-introductions), [J13](../Shero_Customer_Journeys.md#j13--get-help-or-report-harm), [M4-02 and M5-01](../Shero_Acceptance_Tests.md#L65-L75), [P0-03](../Shero_Acceptance_Tests.md#L102) and [M22](../Shero_Acceptance_Tests.md#m22--fg-18-customer-journey-checks) with local source at `d5ad539` and saved synthetic runs. [M25](../validation/m25/verification.txt#L6-L7) lists the relevant service suites. I found no single run connecting all steps below. No application, provider or live test ran for this review.

## Fictional incident log

**Assumptions.** Use the [fixture clock](../../../tests/helpers.ts#L18-L29) on 8 February 2027, DC time, within an assumed staffed window. A–B, C–D and E–F are story labels for separate eligible pairs. All times and decisions below are invented.

**Local rules.** A new report is [due in 24 hours](../../../packages/db/migrations/039_responder_coverage.sql#L19-L36). [Urgent escalation](../../../packages/db/operations.ts#L288-L323) sets the earlier of the current deadline and one hour from escalation. An appeal starts a new 24-hour clock. These rules carry no promise of human response.

### 1 · Block, report and stop proposals

**10:00.** B threatens A over a payment. A blocks B while another message and alert wait, then reports one delivered message from the closed conversation as **R1**. The block stands independently. Only the selected evidence belongs in the case. The allegation establishes no violation. A gets a private receipt and sees the [monitoring limits and emergency guidance](../../../apps/web/app/controls.tsx#L95-L126).

**10:02.** The assigned primary marks danger. R1 stays open, now due **11:02**. Stop new admissions, interviews, approvals and dispatch immediately. Close the unrelated queued C–D offer, suppress pending contact and leave E–F history readable with its unsent draft intact.

**Evidence and gap.** [M4-02](../../../tests/evidence.test.ts#L12-L96) covers block before delivery and reporting after closure. [M19](../validation/m19/verification.txt#L165-L166) and the [pause checks](../validation/m19/verification.txt#L235-L238) cover separate browser paths. [Receipt creation](../../../packages/db/controls.ts#L70-L80) and [incident containment](../../../packages/db/operations.ts#L329-L338) are separate actions. The two minutes before triage are assumed. There is no measured response here or proof of simultaneous suppression across these pairs.

### 2 · Primary disappears before acknowledgment

**10:07–10:10.** An operator records the absence. With no handoff pending, the backup inherits R1, sees one selected message and acknowledges at 10:10. Deny the former primary, B and ordinary support access to the case. The deadline stays **11:02**. [Emergency transfer](../../../tests/responder-coverage.test.ts#L28-L90) checks these permissions and deliberately reaches the overdue boundary before acknowledgment. [M19’s device run](../validation/m19/ios/run.json) instead starts the critical report with the primary already absent.

**Planned transfer branch.** If an offer preceded the absence, the backup gets a reference, revision and deadline only. Acceptance transfers access, preserves state and removes the sender’s access. An open case still needs acknowledgment. [M22](../validation/m22/ios/run.json) and the [25-hour transfer test](../../../tests/administration.test.ts#L55-L103) support this distinction.

**Gap.** [Duty status](../../../packages/db/migrations/042_administration.sql#L28-L37) uses recorded availability, shifts and valid access. It cannot establish reachability. With a pending offer and an absent sender, [routing waits for the eligible recipient to accept](../../../packages/db/migrations/042_administration.sql#L83-L103). A missed check-in and an unanswered transfer each need a named escalation owner.

### 3 · Both responders unavailable

**10:15–10:16.** The backup also drops out. R1 remains acknowledged. At 10:16 G reports an unfamiliar sign-in through J02 as **R2**, loses the reply and retries. Expect one private receipt immediately on retry. R2 is due **9 February at 10:16**. Both cases stay sealed until reassignment. Explain the interruption without identifying staff. Keep direct Help, Report, Block, withdrawal and deletion available. Refuse joining, new interviews even after invite redemption, sending and plan edits.

**Evidence and gap.** [Zero coverage](../../../tests/responder-coverage.test.ts#L175-L196) seals old and new reports and preserves both deadlines after a day. [M23](../validation/m23/verification.txt#L68-L74) checks sign-in retry. [M24](../validation/m24/verification.txt#L153-L155) checks a receipt after reload and deletion during a stop. [Paused intake](../../../tests/paused-intake.test.ts#L4-L55) allows withdrawal and completion of existing work. These checks leave retry, account controls and a clear explanation of the wait during total absence unverified together.

### 4 · Backup returns and a breach is suspected

**11:05.** Route both cases to the backup. Refuse restart. R1 was acknowledged in ten minutes but remains unresolved three minutes past due. The [restart check](../../../packages/db/operations.ts#L56-L80) includes acknowledged urgent cases. The [overdue flag](../../../packages/db/operations.ts#L183-L189) and [visible deadline](../../../apps/web/app/operations.tsx#L181-L194) include open cases, appealed cases and open member challenges. Neither shows the overdue time for an acknowledged R1 without a challenge.

**11:06–11:09.** The backup acknowledges R2 routinely. At 11:07 a fictional access discrepancy suggests a breach. Escalate **R2**, since R1 already has an urgent reason. R2 returns to open, due **12:07**. Reject premature resolution and require a fresh acknowledgment at 11:09. Keep the stop in force and request isolation of the affected session and a review of access records.

**Gap.** The [breach test](../../../tests/operations.test.ts#L210-L245) verifies a single escalation across retries. [M23](../validation/m23/verification.txt#L85-L92) separately verifies device revocation. Neither proves containment in this incident. Also, the [response metric](../../../packages/db/metrics.ts#L120-L146) takes the earliest staff action. For R1 that contributes **2 minutes** to the calculation, while acknowledgment took **10**. J13 needs both acknowledgment time and unresolved cases past deadline.

### 5 · Resolve, appeal and decide whether to restart

**11:15–11:25.** The primary returns. Refuse restart while either urgent case remains unresolved. Assume the backup records both resolutions solely to exercise the remaining steps. At 11:20 A appeals R1, due **9 February at 11:20**. Deny B access to A’s receipt and reject restart even with both responders present. At 11:25 the handler reverses the decision. [Private appeal](../../../tests/operations.test.ts#L124-L148) leaves service stopped. [Case decisions](../../../apps/web/app/operations.tsx#L283-L287) neither message members nor change sanctions.

**11:30 · Hold.** [Resume](../../../packages/db/operations.ts#L129-L181) checks current revision, coverage, urgency and the service window. It [suppresses pending work](../../../packages/db/operations.ts#L91-L126). [Support or on-duty safety](../../../packages/db/operations.ts#L420-L435) can operate the local control. I found no check there for a designated human’s review of breach containment, blocks, withdrawals, deletions and remaining queues.

**Conditional restart branch.** After those checks, require an explicit authorized restart in published DC hours. Replay old approvals, messages, alerts and reminders twice. Expect zero stale deliveries, no restored account or revoked permission, and A’s block intact. Require fresh review for a new offer and an intentional Send for E–F. [Stale approvals](../../../tests/operations.test.ts#L247-L280), [unsent drafts](../../../tests/browser/operations.spec.ts#L164-L213) and [M24 restore](../validation/m24/restore.json) have separate synthetic evidence. Any discrepancy keeps the stop in place pending correction and repeat.

## Developer handoffs · proposed in risk order

Use the [isolated test harness](../Shero_Acceptance_Tests.md#test-harness). Each row describes unrun work.

| Priority and scope | Test to add | Evidence needed to close |
|---|---|---|
| **1 · P0-03, M4-02, M5-01** | Extend [responder coverage](../../../tests/responder-coverage.test.ts) and [browser operations](../../../tests/browser/operations.spec.ts). Seed once per scenario, with disjoint pairs. The [connection helper](../../../tests/connect.ts#L4-L45) uses A–D. Pause workers at block and stop, then run steps 1–5 without resetting. | Show both member views, closed cards, no stale deliveries or alerts, a single R2 on retry and working safety and exit controls. Repeat from healthy service with only the backup lost so an earlier incident stop cannot mask a coverage failure. |
| **2 · FG-18, P0-03** | In [administration tests](../../../tests/administration.test.ts), compare no offer, sender lost during offer, recipient shift expiry, then both absent. Race acceptance against expiry, retry and roll back settings. Add a silent absence once the safety lead defines the trigger. | One valid assignment or sealed evidence, unchanged deadline, no stale access in an open tab or API, and one recorded escalation for an unanswered handoff. Renewing a shift alone cannot reopen service. |
| **3 · J13, M5-01** | Add [metrics](../../../tests/metrics.test.ts) and [operations](../../../tests/operations.test.ts) assertions at 11:01, 11:02 and 11:05. Separate first action, acknowledgment and unresolved age. Preserve small-group privacy. | R1 contributes 2 and 10 minutes to distinct measures. At 11:05 count one unresolved case past due, zero awaiting late acknowledgment. For R2 check a new urgent acknowledgment after two minutes. Repeat with the earlier deadline already elapsed. |
| **4 · J02, J14, FG-14** | Join [session revocation](../../../tests/account-access.test.ts), [deletion](../../../tests/deletion.test.ts#L157-L193) and appeal to restart. Use a separate account for deletion. Try a stale restart, an urgent appeal after restart, then [sanction reversal and replay](../Shero_Acceptance_Tests.md#L173). | Deny revoked access, stop again on appeal, preserve only permitted evidence and require a new restart. Prove reinstatement preserves blocks and canceled contact before enabling enforcement. Record any unavailable step explicitly. |

**Return to Trust & Safety** with build, seed, controlled times, role, case alias, revisions, deadlines, denied actions, delivery counts and first failed step. Exclude message text, contact details and credentials. Record corrections and repeat results separately.

## Human and provider evidence outstanding

- **Founder and safety lead** name the trained primary, backup and escalation owner. Set DC hours, missed check-in and transfer limits, stop and restart authority, and member guidance. A staffed drill must record actual acknowledgment, handover, containment, backlog review and restart decisions.
- **Developer and approved providers** still owe independent staff authentication, revocation, access logs and deletion evidence. The local restore uses simulated processors.
- **Qualified independent reviewers and the product owner** retain separate review and release decisions under [§5](../Shero_Product_Roadmap.md#5-what-must-work-before-real-introductions). This walkthrough records no human pass or approval.
