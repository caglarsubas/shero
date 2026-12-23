# F1 · Three rosters, the same incidents

**Synthetic rehearsal only · Washington, DC · February–March 2027.** Of these three options, only **38 with on-duty relief** met both routine triage targets in the break scenario. It still left one responder for 27 minutes and could not protect the 18:00 batch. The [follow-up rehearsal](f1-coverage.md) tests one extended relief assignment and overlapping engineering cover. No roster is cleared for live use.

## What changed during the break

**Same incident in each run.** On February 17, D-L takes the scheduled break. D-B drops at 12:31 and K4-R drops at 12:33. Stop outreach at 12:31. Verify the stop and escalate the second loss by 12:33. At 12:34 receive one routine report and an unrelated appeal. Retry the report at 12:35 with the same key. The simulation counts it once. Both case deadlines stay at 12:34 the next day.

| Synthetic result | 33 | 38 · standby | 38 · on duty |
|---|---:|---:|---:|
| Minutes with nobody available | 27 | 3 | **0** |
| Minutes with one responder | 17 | 26 | 27 |
| **Minutes below two**, including zero | **44** | **29** | **27** |
| First possible case owner | D-L at 13:00 | T2 at 12:36 | T2 at 12:34 |
| Report triage due 12:39 | 13:02 | 12:38 | 12:36 |
| Appeal triage due 12:39 | 13:04 | 12:40 | 12:38 |
| **Triage deadlines missed** | **2 of 2** | **1 of 2** | **0 of 2** |
| Acknowledge report by 13:04 | 13:05 | 12:41 | 12:39 |
| Start appeal review by 13:04 | 13:06 | 12:42 | 12:40 |

**Assumptions.** D-L returns at 13:00. D-B and K4-R return at 13:15. The extra responder T2 covers 12:15–14:15. Assume immediate availability on duty or five minutes from the 12:31 page to verified access on standby. One conflict-free responder triages the report then appeal at two minutes each, then takes one minute for each follow-up action. Page fallback for work still unclaimed at 12:36. Count a claim at the deadline as on time. Keep work sealed until assigned. A receipt or handover alone satisfies neither target.

**Timing sensitivity.** To avoid any time with nobody available, T2 must be ready by **12:33**. To finish both triages by 12:39, T2 must be ready by **12:35**. At one minute per case that second cutoff moves to 12:37. At three minutes per case, even immediate relief misses the second triage. Failed authorization gives the same coverage as 33. No response commitment has been approved.

## What extra relief could not fix

Each row starts independently under the [proposed drill](f1-drill.md#proposed-staffed-drill). Times below are calculated deadlines or fictional actions. Operator and Developer performance remains unmeasured.

| Same event for all three rosters | Result or required action |
|---|---|
| **Feb 17, 11:45 · access failure** | Stop immediately, verify by 11:47 and escalate by 11:50. Assume K4-R regains access at 12:30. Moving both breaks 15 minutes to 12:45 and 13:45 keeps two responders. No restart follows automatically. |
| **17:45 · missing backup** | One responder until 19:45 in all three runs. Verify by 17:47, escalate by 17:50 and **skip the 18:00 batch**. T2 ended at 14:15 and T3 starts at 20:15. If another client also takes Developer, treat the stop as unverified at 17:47 and use the independent fallback. |
| **23:58 · urgent report or urgent appeal** | Stop now, verify and page if unanswered by midnight. An offer at 23:59 accepted at 23:59:30 permits a separate acknowledgment or review start at 00:00:30, before 00:03. Acceptance at 00:04 leaves four minutes without a case reader after shift expiry. Acknowledgment at 00:05 misses by two minutes. Report due 00:58, appeal due 23:58 next day. |
| **Feb 28, 19:01 · after hours** | Verify and page by 19:03. Assumed acknowledgment at 19:05 meets 19:06. Escalate if unowned at 19:06. Urgent deadline stays 20:01. A 23:45 handoff accepted at 23:49 needs the proposed March team. Without it, trigger F2 at 23:50, verify by 23:52 and escalate by 23:55. Coverage ends at midnight with no return time. |
| **Mar 14, 01:59 · spring clock change** | Only with the [March extension](f1-drill.md#march-coverage-proposal). Using UTC elapsed time, verify and page at 03:01. Assumed acknowledgment at 03:03 meets 03:04. Urgent deadline stays 03:59. Outreach remains closed. |

**Two urgent arrivals require a separate test.** Adapt Growth’s February 18 incident to the three-week roster, where T5 takes the 12:15 shift. An urgent report and urgent appeal arrive at 12:31. Each requires its own responder for 15 minutes, with two minutes to triage and one to acknowledge or start review. Stop immediately. Verify and page by 12:33. Preserve the 13:31 report deadline and next-day 12:31 appeal deadline.

| Cases meeting both targets by 12:36 | 33 | 38 · standby | 38 · on duty |
|---|---:|---:|---:|
| Backup and regular relief present | 2/2 | 2/2 | 2/2 |
| Backup absent | 1/2 | 1/2 | 2/2 |
| Both absent | 0/2 | 0/2 | **1/2** |

## Fictional labor costs in USD

| Same three Wednesday batches | 33 | 38 · standby | 38 · on duty |
|---|---:|---:|---:|
| Feb 8–28 person-hours | 3,685.5 | 3,746.25 | 3,746.25 |
| February with checks bundled | $61,308 | $62,010 | $63,738 |
| **February with checks paid as duty** | **$61,596** | **$62,298** | **$64,026** |
| Paid checks plus one hour of extra responder activation | $61,596 | $62,330 | $64,026 |
| Feb 8–Mar 28 with paid checks, before callouts | $116,668 | $117,370 | $119,098 |

Use [the same rates and shifts](f1-drill.md#what-the-offline-check-found). Five extra people rotate through 54 hours plus 6.75 briefing hours. A standby hour converted to duty adds $32. For one T2 call from 12:31 to 13:31 including handback, only standby costs more. The on-duty option costs **$1,728 above scheduled standby** or **$1,696 more after that call**. No absence credits. Common incident costs, other callouts, training, taxes and nonstaff costs are excluded. March adds daily follow-up without new batches. Paid staffing needs [separate funding](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion).

## Verified locally and still open

**Completed offline.** Run `python3 -B resources/docs/trust-safety/f1_rehearsal.py` from the repository root. The [script](f1_rehearsal.py) uses the [original shifts](f1_drill.py) and checks 135 combinations of standby delay and triage time. [Saved results](f1-rehearsal.json) contain the three runs and local timestamps with UTC offsets. The policy model holds restart with one responder, an urgent appeal, a stale decision or missing concurrence.

**Developer and human evidence pending.** The [local roster](../../../packages/db/migrations/042_administration.sql#L28-L37) supports only two safety identities. Demonstrate [named handoff and loss of prior access](../../../packages/db/operations.ts#L210-L251) with relief, one receipt across retry, unchanged [case clocks](../../../packages/db/operations.ts#L314-L323), continued Help, Report, Block, appeal, withdrawal and deletion, and [zero stale dispatch](../Shero_Acceptance_Tests.md#m22--fg-18-customer-journey-checks). The safety lead and operator should time access, triage, containment and [manual restart](coverage-runbook.md#safe-restart--f4-proposed) in restricted records, then repeat after corrections. No application, provider or staff test ran here. [Founder decisions](founder-decisions.md), independent review and product-owner release remain open. Keep real intake, uploads and introductions disabled.
