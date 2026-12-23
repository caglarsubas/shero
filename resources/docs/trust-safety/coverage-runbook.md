# DC safety lead and backup runbook

**Draft for a fictional drill · Founder approval pending · P0-03, FG-18, J13, M5-01**

**If either responder cannot be confirmed, hold opening or stop outreach immediately.** Preserve reporting and account controls. One qualified responder may work assigned cases. One responder cannot reopen service.

This draft uses the [pilot requirements](../Shero_Technical_Blueprint.md#p0-03-identity-safety-and-release) and the [incident tabletop](incident-tabletop.md). All staffing choices, intervals and authorities marked **F1–F4** are proposals. No roster, monitoring service, response commitment or restart has been approved.

## Who is on duty · F1 proposed

| Role | Responsibility |
|---|---|
| Safety lead | Take new cases, assess urgency, record acknowledgment, coordinate containment and review unresolved deadlines. |
| Backup | Confirm availability independently. Take over when assigned, verify the stop and request relief. Never use another responder’s login. |
| Duty operator and alternate | Watch for missed check-ins independently of both responders. Record actual availability, stop service, verify the result and escalate staffing gaps. Ordinary support gets no case content. |
| Trained relief and founder’s duty delegate | Relief can take cases only after individual access and assignment. The delegate secures cover and owns unresolved operational escalations. Neither title grants case access. |
| Developer on duty | Verify the stop across admissions, release and dispatch. Contain affected access, reconcile queues and document what can safely resume. |

Before the drill, record the duty window, two distinct responders, relief, operator, alternate, delegate and Developer in a restricted roster. Confirm the staff channel and an independent fallback. Use role and incident reference only in alerts. If the backup is already handling the case, alert relief. Keep names, contacts and case evidence out of this repository.

## Missed check-in · F2 proposed

Start the clock when a check is missed or a failure becomes known, whichever comes first. Record UTC and display Washington, DC time. These checks concern staff. A [member’s missed date check-in](../Shero_Product_Roadmap.md#L165) alone never triggers this procedure.

1. **15 minutes before opening or a shift change**, the operator checks the roster, individual staff authentication, access expiry, queue availability and stop controls. Both responders separately confirm their role, ability to take cases and next check time. If either is missing **5 minutes before opening**, keep service closed and start escalation.
2. **At opening, every 15 minutes while open and immediately before each batch**, require fresh confirmation from each responder. A signed-in browser or an availability flag cannot substitute. A silent absence could go unnoticed for nearly 15 minutes. One missed confirmation triggers the stop at the due time. There is no grace period for sending.
3. **Act earlier** on reported absence, expired access or shift, failed duty channel, inaccessible safety queue, missed takeover or missed response target. If the operator misses a check, the alternate takes over. If neither can verify coverage, the available responder stops service. Developer should make the stop automatic at a missed deadline even if everyone is unreachable. This remains unverified.

| Time from the first failure | Action and owner |
|---|---|
| **Immediately** | Operator or available responder uses [Stop new offers](../../../apps/web/app/operations.tsx#L114-L168) if running. Under **Manage responder coverage**, mark unavailable responders absent and **Save coverage**. Record time and revision. Alert the other responder and relief. If both are absent or the stop cannot be confirmed, involve the delegate and Developer immediately. |
| **By +2 minutes** | Operator verifies **Service paused** after refresh. Developer confirms no new admissions, interviews, approvals or outbound effects. If unconfirmed, label the stop **unverified**, use the fallback channel and request an engineering halt of affected delivery paths. Preserve safety access. |
| **By +5 minutes** | If either role remains uncovered, escalate to the founder or duty delegate. Record the acting case owner or sealed queue, next attempt and expected relief. Use the alternate channel if nobody answers. |
| **Every 15 minutes until coverage and containment are confirmed** | Operator records coverage and stop status. The assigned responder reviews urgent and overdue work. Reconcile any unassigned cases on return. Escalate deterioration immediately. Keep original times through retries and handovers. |

**During a stop** keep Help, Report, Block, closure, withdrawal and deletion available. Preserve earlier chat history and unsent drafts. Explain the interruption, monitoring limits, approved emergency guidance and next confirmed staffed window without exposing staff or promising a reply. A receipt confirms submission only. [Member requirements](../Shero_Experience_Spec.md#L115)

## Case deadlines · F3 proposed

**Existing simulation.** A [new case](../../../packages/db/migrations/039_responder_coverage.sql#L19-L36) is due in 24 hours. [Urgency](../../../packages/db/operations.ts#L288-L323) takes the earlier of the existing deadline and one hour after escalation. Appeal starts a new 24-hour clock. These clocks continue through absence.

**Proposed internal targets.** Always use the earlier applicable deadline. If it has passed, escalate now and record the miss. A new owner inherits the clock.

| Event | Assigned responder and operator |
|---|---|
| Report or appeal received, including out of hours | Alert the designated responder immediately. Confirm a human owner and initial triage within **5 minutes of receipt**. If unclaimed, alert backup at **+2 minutes**. Missing ownership or triage at +5 triggers F2. |
| Routine case | Record **Acknowledge** within **30 minutes of receipt**. For an appeal, log review start separately. The appeal stays pending until a decision. |
| [Immediate danger, possible underage access, suspected breach or urgent image removal](../../../apps/web/app/operations.tsx#L31-L36) | Stop immediately on recognition. Use **Mark urgent** where available. For a suspected breach, involve Developer and the privacy lead immediately to isolate affected access and preserve restricted records. Alert backup if unanswered at **+2 minutes**. Require fresh acknowledgment by **+5 minutes from recognition**, even after routine triage. For an urgent appeal, use appeal receipt as the start and record review in the restricted log. |
| Target missed or unresolved at the case deadline | Start F2 immediately or update the active incident. Notify the delegate and secure relief. Review unresolved urgent cases every **15 minutes**. Preserve separate times for first action, acknowledgment, resolution and appeal. Never resolve merely to clear the clock. |

**Fictional timing check.** In [R1](incident-tabletop.md#fictional-incident-log), urgency at 10:02 would trigger a backup alert at 10:04 and require acknowledgment by 10:07. The 10:10 acknowledgment missed the proposed target by **3 minutes**. At 11:05 R1 was also **3 minutes past its 11:02 case deadline**. Log both misses even though the [task view hides the deadline after acknowledgment](../../../apps/web/app/operations.tsx#L181-L194).

**After hours · F1 and F3.** Keep outreach closed. Propose a trained on-call responder, backup and operator for reports and appeals, with a positive check at each duty change and the same receipt targets. The one-batch plan leaves four 21-hour gaps per week. Without on-call cover, a Sunday 19:01 report would wait 20 hours 59 minutes for Monday 16:00. If unclaimed, alert backup at 19:03 and escalate at 19:06. Until coverage is confirmed and resourced, keep the pilot synthetic.

## Handover · F2 and F3 proposed

- **Planned.** Begin with **15 minutes of overlap**. Select **Offer handoff**. Until acceptance, the on-duty sender remains responsible. The recipient sees a reference and deadline only. Require **Accept handoff** within **5 minutes of the offer**, sooner if a response deadline or shift expiry comes first. Start F2 on a miss. Handle work already due before transferring it.
- **After acceptance.** Verify one authorized owner, unchanged state and deadline, and removal of the former view. In the restricted case record confirm the last action, outstanding protections, next action and time. Acceptance leaves an open report awaiting separate acknowledgment. [M22 evidence](../validation/m22/verification.txt#L92-L99)
- **Unexpected absence.** With no offer pending, verify reassignment to the remaining on-duty responder. If the sender disappears during an offer, the eligible recipient still must accept. If the recipient becomes unavailable, verify the offer lapsed and recheck ownership. Never copy evidence to work around a delay. [Routing rules](../../../packages/db/migrations/042_administration.sql#L83-L103)
- **Neither reachable.** Cases stay sealed. Keep accepting reports and preserving deadlines. On first return, verify reassignment and review the oldest urgent and overdue items first. Continue the stop. [M19 evidence](../../../tests/responder-coverage.test.ts#L175-L196)

## Safe restart · F4 proposed

**Hold if any check fails or remains unknown.** Complete steps 1–3 before authorizing restart. Keep a restricted decision record.

1. **Operator** confirms the published DC window, two fresh check-ins, valid shifts and access, working fallback and relief. Before a new batch, verify continuous cover through every 48-hour offer window. Renewing a shift or restoring settings alone cannot reopen service.
2. **Safety lead** verifies ownership of all waiting cases, reviews each missed deadline and confirms resolution of every urgent case and urgent appeal. Confirm actual containment, including affected access and member protections. [Acknowledged urgent cases still block restart](../../../packages/db/operations.ts#L56-L80).
3. **Developer** reconciles blocks, withdrawals, deletions, approvals, closed offers and pending messages, alerts and reminders. In an isolated replay require zero stale deliveries, zero unauthorized reads and a verified reporting path. Record any residual risk and the fallback.
4. **Lead and a distinct duty operator** record concurrence, incident reference, times, evidence links and current service revision. Only the designated operator selects **Restore service** once. Refresh and reassess any stale decision. The [local control](../../../packages/db/operations.ts#L129-L181) does not enforce this two-person review.
5. **Immediately and after 15 minutes**, check queue counts, report access and coverage again. Require fresh review for offers and deliberate sending of drafts. On recurrence, urgent appeal, stale dispatch or access failure, stop immediately and reopen the incident.

## Founder decisions · all pending

See the [founder decision brief](founder-decisions.md) for staffing hours, budget implications and what stays disabled for each decision.

| Decision | Approval needed before use |
|---|---|
| **F1 · People and budget** | Name the roster, set DC hours and confirm funding for relief, after-hours reporting and appeals. Approve fallback channels and member guidance. |
| **F2 · Stop authority** | Approve who can stop without waiting, the check-in and handover cadence, and the 2-minute verification and 5-minute escalation limits. |
| **F3 · Response** | Approve triage, acknowledgment, handover and review targets after measuring a staffed rehearsal. Name breach and appeal owners. |
| **F4 · Restart** | Approve the two-person decision, authorized operator, fallback and post-restart review. Keep product release approval separate. |

**Evidence still missing.** Developer should extend the [tabletop tests](incident-tabletop.md#developer-handoffs--proposed-in-risk-order) to cover silent absence of all staff, a failed stop, a Sunday report and overnight relief across the [24-hour shift limit](../../../packages/db/administration.ts#L90-L107) and [DC day boundary](../../../packages/db/migrations/042_administration.sql#L59-L70). The [local role model](../../../packages/db/migrations/042_administration.sql#L28-L37) covers two responders. Automatic absence detection, relief rotation and actual reachability remain unverified. A staffed drill, qualified independent review and the product owner’s [release decision](../Shero_Acceptance_Tests.md#release-decision) remain outstanding.
