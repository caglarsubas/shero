# Five-member DC pilot with a fully sponsored host

**Cash fits on paper. Keep intake closed.** The host would cover **$94,122 in modeled DC labor** through March 23 plus a separate **$180** for the competing program in this exercise. Shero would pay **$754**, leaving **$446** against $1,200. Two escalations take the founder to **19h 12m** in release week. A sponsor would need to guarantee people, access and response times as well as absorb all staffing costs.

**Synthetic scope.** Keep the [same five members](minimum.md#smallest-useful-two-wave-rehearsal), two invitation waves, one Wednesday batch of two pairs, 48-hour decisions and 35-day follow-up. Washington, DC time, 2027. Model daily 16:00–19:00 service plus continuous duty Feb 16 at 16:00 through Feb 19 at 19:00. Keep reports and appeals open around the clock. No real host, cases, quotes or spending.

## Cover all nine hours without a spare

Use the [33-person aligned rotation](shared.md#who-is-needed) plus **five additional trained responders**, 38 distinct people assigned to DC across the calendar. During the lead and backup breaks, normal relief is already replacing one of them. That leaves two responders and no spare for nine hours, six during decisions.

Give the extra responder an on-duty block spanning both breaks and transfers. The fictional identifiers below start with this pilot’s first full shift. Each joins 15 minutes before the listed block.

| DC duty block | Feb 16 | Feb 17 | Feb 18 | Feb 19 |
|---|---|---|---|---|
| 04:15–06:15 | — | T2 | T5 | T3 |
| 12:15–14:15 | — | T3 | T1 | T4 |
| 20:15–22:15 | T1 | T4 | T2 | — |

Nine blocks require **18 duty hours + 2h 15m of briefing = $810** at $40/hour. This protects all 36 exposed quarter-hours with a third scheduled responder. The [standby option](shared.md#what-must-hold-before-any-release) costs $234 and leaves activation time uncertain. Losing T1 for both blocks would reopen two hours of exposure. Verify individual access before relief. On a missed transfer, stop immediately, defer the affected break and arrange a replacement. Never assign cases to ordinary support.

## Competing incidents

| Test | Protected response | Failure and effect |
|---|---|---|
| **Feb 17, 17:45** · Another host client needs safety and engineering for two hours | Two distinct host staff outside the 38 cover that client, including a 17:30 briefing. With all DC checks passed, the 18:00 batch reaches four people. One remains unserved. | If the client takes DC’s backup and Developer and relief is delayed until 19:45, eight quarters lack a second responder. Stop at 17:45. Without technical proof by 17:47 treat the stop as unverified and use the fallback. Escalate by 17:50. Skip the batch. All five reach 14 days without an offer by Mar 2 absent another batch. |
| **Feb 18, 12:31** · Urgent report and separate urgent appeal during the lead’s break | Stop outreach immediately even with full staffing. Assign the regular relief responder and backup to different cases. T1 remains spare. Verify the stop and page any unclaimed work by 12:33. Triage both, acknowledge the report and begin appeal review by 12:36. | Lose the backup and T1 must be authorized to take over. Lose regular relief too and T1 is alone. Under the 15-minute workload assumption one case misses five-minute triage. Escalate, preserve both clocks and record the miss. |
| **Feb 28, 19:01** · After-hours urgent report | Activate lead, backup, operator, Developer and delegate. Verify containment and page backup if unclaimed by 19:03. Require triage and acknowledgment by 19:06. Keep the 20:01 urgent deadline. | No owner by 19:06 triggers escalation. Continue reporting, preserve evidence and review urgent work every 15 minutes. For the 23:45 March handoff require acceptance by 23:50 or earlier if due. A missing successor leaves March uncovered. |

**Stress assumptions.** The two Thursday cases each occupy one authorized owner for the first 15 minutes. The [separate Trust & Safety exercise](../trust-safety/f1-rehearsal.md#what-changed-during-the-break) assumes [two-minute routine triage](../trust-safety/f1_rehearsal.py#L45-L72). Its on-duty spare completes both triages on time, yet the team remains below two responders for 27 minutes after both losses. Keep outreach stopped.

**Protect the original clocks.** Preserve the Thursday report deadline at 13:31 and the separate 24-hour appeal clock. Keep the [stop, acknowledgment and restart steps](../trust-safety/coverage-runbook.md#case-deadlines--f3-proposed) separate. An [operational stop](../../../packages/db/operations.ts#L90-L123) can [close pending offers](../../../packages/db/proposals.ts#L163-L179). Retain first-delivery history, exclude operational cancellations from resolved pairs and never replay canceled contact. Date outcomes remain unknown.

## Founder time and the $1,200 ceiling

**Founder hours.** Retain [daily oversight and weekly reconciliation](shared.md#who-is-needed) plus the original two-hour rework reserve. Add two hours per escalated Shero case for operational review and follow-up. The host’s delegate handles immediate escalation. The founder has no safety shift or access to restricted evidence through this plan.

| Week or stress | Founder time | Result against 20h |
|---|---:|---:|
| Feb 8 · first intake | 13h 12m | 6h 48m spare |
| Feb 15 · ordinary batch | 15h 12m | 4h 48m spare |
| Same week with two Thursday cases | **19h 12m** | **48m spare** |
| Same week if a third escalation lands | 21h 12m | 1h 12m over |
| Feb 22 · one Sunday incident | 14h | 6h spare |
| March follow-up without incidents | 12h per full week | 8h spare |

If a third case is forecast, move 90 minutes of nonurgent source analysis into Feb 22 if available. That gives **19h 42m and 15h 30m** respectively. Otherwise hold new work and secure additional capacity. Protect personal wait reviews, incident handling and cash checks. Host onboarding and training time still need evidence.

**Host labor.** Use the [paid-check estimate](../trust-safety/f1-drill.md#march-coverage-proposal) of $93,088 plus $810 for active relief. On Thursday activate Developer and delegate for one hour each. On Sunday activate five roles for one hour each. Seven hours moving from $8 standby to $40 duty add **$224**. The combined host cost is **$94,302**. This counts only the competing program’s incremental hours in the scripted overlap. The host must already have independent capacity for unplanned calls. Open cases may require more hours.

| Who funds the stress run | Through Feb 28 | Mar 1–23 | Total |
|---|---:|---:|---:|
| Host · DC coverage including callouts | $48,950 | $45,172 | **$94,122** |
| Host · two separate staff for other client, 2h + 15m briefing each | $180 | — | $180 |
| Shero · [review, recruitment, infrastructure, tools and two attempts](minimum.md#work-and-protection-retained) | $754 | $0 assumed | **$754** |

**If sponsorship falls short**, passing only the callouts to Shero gives $978. Passing only the extra relief gives $1,564, **$364 over**. Both together give $1,788, **$588 over**. Fourteen callout hours alone would take Shero to $1,202. These comparisons use the ceiling once. The [roadmap](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion) requires separate staffing funding and ends the cash plan on Feb 28. The $446 balance is unallocated across categories. March needs a separate decision. No renewals, taxes, setup or support beyond the cutoff were priced.

## Verification and handoff

**Synthetic checks.** Run `python3 -B resources/docs/growth-operations/sponsored.py`. The [replay](sponsored.py) checks all 4,220 quarter-hours, the 288 review and decision intervals, extra shifts, competing assignments, founder load and costs. The [Trust & Safety drill](../trust-safety/f1-drill.md#proposed-staffed-drill) supplies the stop and handover rules. No live response or provider was tested.

**Trust & Safety and Developer** need to prove independent access for a third responder. The [local role list](../../../packages/db/migrations/042_administration.sql#L28-L37) permits two. Rehearse a simultaneous client claim, failed relief, after-hours escalation and unsuccessful March transfer. Keep reporting, blocking, appeals and deletion available. Require [manual restart](../trust-safety/coverage-runbook.md#safe-restart--f4-proposed) after containment, resolved urgent work, queue checks and lead plus operator approval.

**Founder and Roadmap** should keep the $0 rehearsal until the host demonstrates protected assignments across clients, substitutes, zero staffing charges to Shero, coverage of overruns and a funded successor after Mar 23. The [four safety approvals](../trust-safety/founder-decisions.md), independent review and product release remain open.
