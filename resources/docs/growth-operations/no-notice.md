# Five DC members if the host leaves without notice

**Keep intake closed.** If everyone at the primary host loses access, a prepaid balance and a backup arriving tomorrow leave both urgent cases without a reader. Require independent responders who can take ownership immediately, protected payroll and a funded successor. The first review is **one minute away**.

**Synthetic assumptions · DC time, 2027.** Keep the [one-batch pilot](sponsored.md) with two Wednesday offers delivered to four people. One remains unserved. Replace the [planned Thursday exit](withdrawal.md#protect-the-two-urgent-cases) with loss of all primary staff and credentials at **12:45 on Feb 18**. The backup can first own cases 24 or 48 hours later. Its final 15 minutes of preparation are included in the delay. No departing staff are available for overlap. A funding-only exit with staff and access intact is a [different test](continuity.md).

## Exposure if no independent team is ready

At **12:31 Thursday**, an urgent report and separate urgent appeal trigger a stop. Assume the original responders acknowledge the report and start appeal review by 12:34, inside the proposed 12:36 target. Both stay open for the stress test. The [original clocks](../../../packages/db/operations.ts#L279-L314) run through the interruption. Use any earlier existing deadline. Review both every 15 minutes from recognition, starting at **12:46**.

| First authorized backup | No reader, even with prepaid cash | Review rounds missed | Report due Thu 13:31, overdue by | Appeal due Fri 12:31, overdue by |
|---|---:|---:|---:|---:|
| Fri Feb 19, 12:45 | 24h | 96 | 23h 14m | 14m |
| Sat Feb 20, 12:45 | 48h | 192 | 47h 14m | 24h 14m |

Each round covers both cases. The first gap removes 24 hours of scheduled duty. The second removes 30h 15m of duty and 17h 45m of on-call cover. A fully staffed first day covers both deadlines but leaves **24 hours and 96 rounds** uncovered if those staff leave Friday and the backup arrives Saturday. Even two minutes of lost authorization misses the first round. Immediate, continuous coverage leaves zero scheduled gaps. Any unresolved deadline still counts as missed, even with a reader.

## Protect the cases during withdrawal

1. **At 12:45**, keep invitations, intake, interviews, release and dispatch stopped. Escalate both absences immediately through an independent operator, Developer and delegate. Verify containment by 12:47. If unverified, request an independent delivery halt. Escalate remaining gaps again by 12:50 and check the stop every 15 minutes. Keep Help, reports, appeals, blocking, withdrawal, deletion, closure and receipts working. Reconcile canceled offers without replay, resolution credit or resetting wait ages. [Stop procedure](../trust-safety/coverage-runbook.md#missed-check-in--f2-proposed)
2. **Before 12:46**, verify one authorized owner per case and remove former access. With the lead on break, the independent backup and regular relief each take one case. Extra relief stays available. An alternate operator, Developer and delegate complete the eight assigned roles including the resting lead. If no authorized reader remains, seal evidence, preserve retries and receipts, record each miss and reconcile urgent and overdue cases first on return. Keep case contents away from the founder. [Deadlines](../trust-safety/coverage-runbook.md#case-deadlines--f3-proposed)
3. **At the eventual transfer**, brief the successor from 12:30. The acting team handles the 12:31 review, including Friday’s appeal deadline. Offer transfer at 12:40 and require explicit acceptance by 12:45 or earlier if due. Verify sole ownership, prior access removal and the 12:46 review. If acceptance fails, retain authorized cover, escalate and extend funding. Without that team there is no staffed handover. [Handover rules](../trust-safety/coverage-runbook.md#handover--f2-and-f3-proposed)

## What the reserve has to pay

**Price continuous duty while both cases stay open.** Assume a separately funded team already present before loss, with its own credentials, technical controls and [break coverage](sponsored.md#cover-all-nine-hours-without-a-spare). It works until the delayed backup accepts. Pay $40/hour for duty or briefing and $8/hour for standby. Include eight incoming quarter-hour briefings ($80) in each transfer. Figures apply to this Thursday start.

| Delay | Distinct staff through transfer | Payroll until transfer | Admin help | Protected draw including briefing | Shero total if charged the draw plus $754 | Over $1,200 |
|---|---:|---:|---:|---:|---:|---:|
| 24h | 29 | $4,555.07 | $0 | **$4,635.07** | $5,389.07 | **$4,189.07** |
| 48h | 38 | $9,061.07 | $40 | **$9,181.07** | $9,935.07 | **$8,735.07** |

The [previous reserves](continuity.md#how-small-can-the-prepaid-amount-be) of $4,650 and $9,156 leave **$14.93 spare** and **$25.07 short** respectively. A $4,650 balance alone falls $4,531.07 short at 48 hours. If the cases resolve before Friday 19:00 and ordinary standby suffices, the Saturday draw falls to $7,073.07 including seven briefings and admin help.

**Overnight adjustment.** Extend full duty from Friday 19:00 through Saturday 16:00 to finish the shift. Before Saturday takeover, convert 52.5 core hours and 6.5 relief hours from standby at $32 extra per hour. Exclude the already paid Saturday 11:45 check. Add 5.25 hours of extra relief and briefing at $40 plus one more $10 transfer. That adds **$2,108** to the ordinary Saturday draw. The successor pays the last $452 of added duty. With a Friday transfer it pays the full $2,550 duty extension.

**Beyond the draw.** The successor still needs $67,016 or $62,510 respectively through Mar 23. Mirroring the rotation from Feb 8 up to loss would cost an additional $25,100.93 in readiness. Counting that illustration, the primary’s earned pay, each draw and later work once gives **$121,852.93 / $121,892.93** in DC labor. Training, taxes, longer incidents, availability fees and later care are unpriced. With full outside sponsorship Shero uses **$754**, leaving **$446**. The [roadmap](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion) requires separate staffing funds. March needs a new decision.

## Founder time in the week of Feb 15

Start with [15h 12m](continuity.md#founder-time-against-20-hours) including rework, add two hours of oversight per escalation and two for the draw and host change. Assume a further hour of reconciliation on day two. Move 90 minutes of nonurgent source analysis to Feb 22, bringing that week to 15h 30m. Protect wait reviews and financial controls.

| Delay | Demand | After deferral | Further adjustment | Final against 20h |
|---|---:|---:|---|---:|
| 24h | 21h 12m | 19h 42m | None | 19h 42m |
| 48h | 22h 12m | 20h 42m | Delegate 1h of nonsensitive administration for $40 | 19h 42m |

Only 18 minutes remain. Without help at least 42 more minutes must move in the second test. The founder takes no safety shift.

## Verification and decisions

**Checked offline.** Run [no_notice.py](no_notice.py) with `python3 -B resources/docs/growth-operations/no_notice.py`. It replays the [calendar](shared.py) and [minute ledger](withdrawal.py), tests four access patterns and prices the additional shifts. An independent calculation reconciled all 63,300 baseline minutes against the [Trust & Safety roster](../trust-safety/f1_drill.py) and reproduced both extended-duty draws. The [separate Trust & Safety drill](../trust-safety/f1-coverage.md#same-incidents-separate-clocks) tests partial absences. Its extra responders would also disappear in a total loss of that host.

**Still unproven.** Trust & Safety and Developer should demonstrate independent containment, reassignment of both cases, failed acceptance, sealed queues and revoked access. The [local roster](../../../packages/db/migrations/042_administration.sql#L28-L37) allows two safety identities and [handoff selects the other responder](../../../packages/db/operations.ts#L206-L247). Require resolved urgent work, reconciled queues, two fresh responders, separate lead and operator concurrence and [restart checks](../trust-safety/coverage-runbook.md#safe-restart--f4-proposed) immediately and 15 minutes later.

**Founder and Roadmap** should retain the $0 rehearsal until independent staffing, accessible funds, admin cover and continuing support beyond the transfer are demonstrated. No staff, prices, provider terms, live controls or approvals are confirmed.
