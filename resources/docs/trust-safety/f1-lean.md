# F1 comparison for one weekly DC batch

**February 8–28, 2027 · Fictional rehearsal only.** The lean roster needs **11 fewer people (25%)** but saves only **$840 (1.35%)** over three weeks. The same roles still need coverage. Rehearse this option if finding trained people is the constraint. Keep the [44-person plan](f1-roster.md) as the reference until the longer assignments and midday transfers have been tested with staff.

## Three-week comparison

| Measure | Original | Lean | Change |
|---|---:|---:|---:|
| Lead, backup and operator staff | 18 | 15 | −3 |
| Relief, alternate operators, engineering and delegates | 24 | 16 | −8 |
| Ordinary support | 2 | 2 | 0 |
| **People** | **44** | **33** | **−11** |
| Duty hours including break cover | 900 | 900 | 0 |
| Standby hours | 2,691 | 2,691 | 0 |
| Briefing hours | 115.5 | 94.5 | −21 |
| **Total person-hours** | **3,706.5** | **3,685.5** | **−21** |
| **Labor estimate** | **$62,148** | **$61,308** | **−$840** |
| Including $780 other costs | $62,928 | $62,088 | −$840 |
| Busiest individual week including standby | 33 h | 49 h | +16 h |
| Shortest interval between assignments | 39 h 45 min | 31 h 45 min | −8 h |

**Price assumptions.** Both models use $40 per duty or briefing hour and $8 per standby hour, including off-hours checks. The four reserve roles each start 42 shifts instead of 63. That removes 84 paid arrivals × 15 minutes. Just **26.25 additional callout hours** replacing standby in the lean plan would erase the savings. The same $780 allowance applies to both schedules at maximum volume. Staff need [separate funding](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion). The [follow-up rehearsal](f1-drill.md) prices separate checks and March coverage. Training, taxes, founder time, advisers and extra callouts remain unpriced.

**Weekly load.** Count assignments in the week they start, including the first briefing on February 7 at 23:45. Each lean week costs $20,436 for 1,228.5 person-hours. The original costs $20,716 for 1,235.5 hours. To reprice either plan, multiply duty and briefing hours by the duty rate and standby hours by the standby rate.

## Who covers each day

Read each cell as **date · core teams at 00:00 / 08:00 / 16:00 · reserve teams at 00:00 / 12:00 · support at 16:00**, Washington, DC time. Each letter A–E identifies three different people, a lead, backup and operator. Each K team has its own trained relief responder, alternate operator, Developer and escalation delegate. S1 and S2 alternate ordinary support until 19:00. The [offline schedule check](f1_drill.py) verifies the rotation and assignment hours.

| Day | February 8–14 | February 15–21 | February 22–28 |
|---|---|---|---|
| Mon | 8 · A / B / C · K1 / K3 · S1 | 15 · B / C / D · K2 / K4 · S2 | 22 · C / D / E · K1 / K3 · S1 |
| Tue | 9 · D / E / A · K2 / K4 · S2 | 16 · E / A / B · K1 / K3 · S1 | 23 · A / B / C · K2 / K4 · S2 |
| Wed | 10 · B / C / D · K1 / K3 · S1 | 17 · C / D / E · K2 / K4 · S2 | 24 · D / E / A · K1 / K3 · S1 |
| Thu | 11 · E / A / B · K2 / K4 · S2 | 18 · A / B / C · K1 / K3 · S1 | 25 · B / C / D · K2 / K4 · S2 |
| Fri | 12 · C / D / E · K1 / K3 · S1 | 19 · D / E / A · K2 / K4 · S2 | 26 · E / A / B · K1 / K3 · S1 |
| Sat | 13 · A / B / C · K2 / K4 · S2 | 20 · B / C / D · K1 / K3 · S1 | 27 · C / D / E · K2 / K4 · S2 |
| Sun | 14 · D / E / A · K1 / K3 · S1 | 21 · E / A / B · K2 / K4 · S2 | 28 · A / B / C · K1 / K3 · S1 |

The service windows stay Tuesday 16:00 through Friday 19:00, plus Monday, Saturday and Sunday 16:00–19:00. Check both responders at every duty change, at opening, every 15 minutes while open and before each Wednesday release by 18:00. Keep the Wednesday 17:30 staffing check. Each offer keeps its own 48-hour deadline. After hours, keep reports and appeals open with outreach paused. Ordinary support has no access to case evidence.

## Coverage checks and remaining gaps

**Completed offline.** Both saved schedules cover all 2,016 quarter-hour intervals, three decision windows and 81 break substitutions with no double bookings. Each schedules one safety reserve and a separate alternate operator. During a responder break the reserve already fills that seat. A further absence can leave just one responder. See the [relief drill, optional extra cover and March handover](f1-drill.md).

- **Handover.** The lean plan has 62 core and 41 reserve changes, each with 15 minutes of overlap. Core shifts stay at eight hours but rotate across nights, days and evenings. Reserve shifts extend to 12 hours. On February 17, K2 hands over to K4 at noon. K4-R begins relief at 12:15. Verify access before relief and defer the break if unavailable. Keep [acceptance, acknowledgment and the original deadline separate](coverage-runbook.md#handover--f2-and-f3-proposed).
- **Missed backup.** Applying Growth’s February 17 outage to both schedules leaves eight quarter-hours short if relief cannot take over until 19:45. At 17:45, E-B misses the lean check. E-O stops immediately and calls K4-R. Verify the stop by 17:47 and escalate by 17:50. Skip the batch. Require the [two-person restart review](coverage-runbook.md#safe-restart--f4-proposed) even after relief arrives.
- **After hours.** At 19:01 on February 28, C-L takes new reports. Alert C-B at 19:03 if unclaimed. Escalate at 19:06 if still untriaged. Neither model assigns a March 1 successor.

**Staffed drill pending.** Core staff peak at 41.25 hours a week and reserve staff at 49 including standby. Developer and the safety lead should demonstrate individual access at noon, timed alert response near the end of a 12-hour shift, and a stop with both responders absent. Verify reports and appeals still reach the queue, no proposals leave and restart requires a fresh review.

**Sign-off pending.** The founder must confirm workload, named staff, funding and continuing coverage. All [four decisions](founder-decisions.md), independent review and the product owner’s release decision remain open. Keep real intake, uploads and introductions disabled.
