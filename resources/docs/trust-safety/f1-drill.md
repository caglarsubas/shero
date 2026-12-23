# F1 · Relief failures and the March handover

**Fictional DC exercise · 2027 · Staffed drill pending.** The [three-roster replay](f1-rehearsal.md) found that only the 38-person on-duty option met both routine triage targets during a double absence. Use that option first in a staffed drill. Defer a break if relief fails and stop outreach on a missed takeover. No plan has confirmed staff, funding or release approval.

## What the offline check found

Both [33](f1-lean.md) and [44](f1-roster.md) keep two responders scheduled through all 81 planned breaks. During each lead or backup break, the relief responder is already working. That leaves **no spare safety responder for 27 hours**, including **18 of 144 hours** when offers are open. In the February 17 example, K4-R covers D-L from 12:30 to 13:00. Losing D-B leaves just K4-R. The alternate operator cannot read cases or fill that seat.

| February 8–28 | People | Person-hours | Checks included in standby | Checks paid as duty | Spare during safety breaks |
|---|---:|---:|---:|---:|---|
| Original | 44 | 3,706.5 | $62,148 | $62,148 | None |
| Lean | 33 | 3,685.5 | $61,308 | $61,596 | None |
| Lean with extra standby | 38 | 3,746.25 | $62,010 | $62,298 | One if reachable |
| Extra responder on duty | 38 | 3,746.25 | $63,738 | $64,026 | One if verified |

**Pricing assumptions.** The [original rates](f1-lean.md#three-week-comparison) are $40 on duty or briefing and $8 on standby. Growth’s alternative pays the three core staff for 15 minutes of duty at each off-hours change outside a core briefing. That adds $24 per check. The lean rotation has 12 separate checks in February, reducing the savings from $840 to **$552**.

**Optional exercise.** Rotate five additional trained responders T1–T5 in order over the 27 full shifts. This spacing preserves the lean plan’s minimum rest. T1 briefs at 20:00 on February 9. Each covers two hours starting 4h15 into the core shift. The 54 hours plus 6.75 briefing hours cost an extra $702 on standby or $2,430 on duty. A missed check still triggers the stop.

## Proposed staffed drill

Use separate fictional sessions and a controlled DC clock. Run each row independently so a prior stop cannot hide a failure. Use the [F2 and F3 proposals](coverage-runbook.md#missed-check-in--f2-proposed). These times are targets for rehearsal. No human response has been measured.

| Fictional event | Expected action and evidence |
|---|---|
| **Feb 17, 11:45 · failed reserve transfer** | K4-R fails access at briefing. D-O stops on known failure, verifies with Developer by 11:47 and escalates by 11:50. K2-R ends at noon. Defer the 12:30 break. Confirm D-L and D-B remain available and replan both breaks before relief. The 44-person plan keeps D1-R through noon. |
| **12:31 · second loss during a break** | With D-L away, D-B drops. D-O stops immediately. At 12:33 verify the stop and remove K4-R too. Alert Developer and delegate at once. At 12:34 retry one report with the same key and appeal a separate resolved case. Expect one report, one appeal, sealed evidence and original clocks. Use fallback by 12:36. Log missed triage at 12:39 if still unowned. Reconcile urgent and overdue work first on return. Repeat with authorized T2. After both losses, T2 alone cannot restart. |
| **17:45 · pre-release check** | E-B is absent and K4-R is delayed. E-O stops at 17:45, verifies by 17:47 and escalates by 17:50. Eight quarter-hours lack a second responder. Skip the 18:00 batch even if relief arrives at 19:45. Repeat with another client claiming E-B. A conflicting assignment counts as absence. |
| **23:58 · urgent case across midnight** | E-L marks a new report urgent. Stop now. E-O and K4-E verify by midnight. Offer to A-L at 23:59 only with overlapping authorization. Require acceptance before E-L expires. Repeat with acceptance missing. Page backup at midnight if unanswered. Require separate acknowledgment by 00:03. Keep the case due at 00:58. For an urgent appeal received at 23:58 instead, log review start by 00:03 and preserve the new 24-hour appeal clock. |
| **Mar 14, 01:59 · clock change** | Repeat immediate recognition outside service. The next minute is 03:00. Verify the stop at 03:01 and require fresh acknowledgment by 03:04. A one-hour urgent deadline falls at 03:59. Record elapsed time in UTC and keep outreach closed. |

**Every stop.** Verify zero new admissions, interviews, approvals and outbound deliveries. Keep Help, Report, Block, appeal, withdrawal and deletion available. Test [restart](coverage-runbook.md#safe-restart--f4-proposed) with just one responder, an unresolved urgent appeal and a stale decision separately. Each must fail. Require both responders, containment, resolution of urgent work, reconciled queues and lead plus operator concurrence. Only the operator restores during published hours. Recheck immediately and after 15 minutes. Never replay canceled contact.

## March coverage proposal

The February rosters end at midnight. **At 23:45 on February 28**, have C and K3 brief D and K2 for a proposed 00:00 March 1 takeover. Continue the [lean rotation](f1-lean.md#who-covers-each-day) without resetting it. March 1 starts D / E / A, K2 / K4 and S2. If nobody accepts an offer made at 23:45, trigger F2 at 23:50 or sooner if due. Keep outreach off. Briefing alone grants no access.

**Preserve elapsed shift lengths through March 14.** Fixed local start times shorten the lean minimum rest from 31h45 to 30h45. Rehearse core changes at 09:00 and 17:00 that day, then 01:00, 09:00 and 17:00. K teams change at 13:00 and 01:00. Keep daily support at 16:00–19:00. Test the 16:45 briefing during service. The replay preserves 31h45 between lean shifts and 39h45 in the original.

| Labor from Feb 8, including follow-up | 33 · bundled | 33 · paid checks | 44 · bundled | 44 · paid checks |
|---|---:|---:|---:|---:|
| Three Wednesdays through Mar 28 | $115,348 | **$116,668** | $117,308 | $117,668 |
| Only Feb 17 through Mar 23 | $91,864 | $93,088 | $93,624 | $93,864 |

Assume no March batches. In weeks without reviews or open offers, model daily 16:00–19:00 service with all seven roles on call outside it. The lean weekly plan has 40 separate reserve checks and 15 opening checks. The smaller exercise has 41 and 10. Assume last readiness at 16:00 on Feb 21 or Feb 16 respectively. [35 elapsed days](../../../packages/domain/metrics.ts#L353-L363) end at 17:00 on the last costed day. Neither cutoff ends support obligations. A late report or appeal still needs a funded successor. Totals exclude extra relief, callouts, training, taxes and nonstaff costs.

## Evidence and handoffs

- **Completed offline.** Run `python3 -B resources/docs/trust-safety/f1_drill.py` from the project root. The [check](f1_drill.py) compares both February tables and counts 2,016, 4,220 and 4,700 quarter-hours per roster through Feb 28, Mar 23 and Mar 28 respectively. It checks scheduled capacity and time arithmetic only.
- **Developer · pending.** [M22](../validation/m22/verification.txt#L92-L99) shows a two-person transfer. The [local roster](../../../packages/db/migrations/042_administration.sql#L28-L37) recognizes two safety identities and [handoff](../../../packages/db/operations.ts#L210-L251) selects the other responder. Demonstrate an explicit recipient among three overlapping responders, denial to former staff, and one owner or sealed evidence. Across [DC midnight](../../../packages/db/migrations/042_administration.sql#L59-L70), preserve [case deadlines](../../../packages/db/operations.ts#L314-L323) and prove [no stale dispatch after restart](../Shero_Acceptance_Tests.md#m22--fg-18-customer-journey-checks). Record unavailable steps as gaps.
- **Safety lead and operator · pending.** Record role aliases, build, run ID, UTC event times, acknowledgments, deadlines, access denials, delivery counts and first failure. Keep evidence restricted. Repeat failures after corrections and attach both results. Keep names and case content out of this repository.
- **Founder · pending.** Choose whether to fund extra cover, verify workload and name continuing staff beyond the final day. [F1–F4](founder-decisions.md), independent review and [owner release](../Shero_Acceptance_Tests.md#release-decision) remain separate. Keep real intake, uploads and introductions disabled.
