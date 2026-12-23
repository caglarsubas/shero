# F1 · The 06:16 loss lasts through lunch

**Fictional DC exercise · February 2027 · No sign-off.** Keep the [$96 overnight extension](f1-reserve.md) and prebook one qualified responder, T6, **12:00–13:15 Thursday**. This is the smallest change that preserves every existing shift and break. It brings the roster to 39 people. Both urgent cases met the 12:36 target on all three Thursdays for **$50 extra per affected week**.

**If the substitute is unavailable, defer the lead’s break.** The lead and lunch responder then meet both initial targets without added labor at that moment. The [12:15 failure rehearsal](f1-lunch-failure.md) prices a later break and a separately staffed alternative. Keep outreach stopped.

## Cost and coverage

Assume the loss continues on all three Thursdays. The lead takes the original break. At 12:31 the backup and regular relief also become unavailable. Minutes short count time below two available responders.

| Option | People | Weekly increase over protected Wednesday | Cases on time | Minutes short | Feb 8–28 labor | Through Mar 28 |
|---|---:|---:|---:|---:|---:|---:|
| Overnight extension alone | 38 | $96 | 1/2 | 29 | $65,220 | $120,292 |
| **One new lunch shift** | **39** | **$146** | **2/2** | **0** | **$65,370** | **$120,442** |
| Reassign existing relief shifts | 38 | $238 | 2/2 | 0 | $65,646 | $120,718 |

**Booking assumption.** Pay T6 for 15 minutes of briefing and one hour on duty at $40/hour. That hour includes 15 minutes on each side of the 30-minute break. A protected but unused booking costs $18 including one standby hour at $8. With only one activation in three weeks, February labor is **$65,306**. Activate before the break. Paging at 12:31 with a five-minute delay pushes the second action to 12:39. [Same cost exclusions](f1-rehearsal.md#fictional-labor-costs-in-usd) apply, including other callouts. No absence credits.

## Same incident · Thursday Feb 18

1. **06:16.** T4 becomes unavailable and never returns this shift. K1-R remains the reserve until noon. Stop outreach, verify with Developer by 06:18 and escalate by 06:21. If first detected at 06:30, record the delay, verify by 06:32 and escalate by 06:35. Activate the prebooked T6 shift. Check coverage every 15 minutes.
2. **11:45–12:30.** B-O verifies that K3-R can take over at noon. K1-R’s 12-hour assignment ends then. T5 and T6 brief separately at noon. Confirm access, availability and conflicts by 12:15. On failure hold the break, verify the stop by 12:17 and escalate by 12:20 or earlier on known failure.
3. **12:31.** With B-L away until 13:00, remove B-B and K3-R through 13:15. T6 owns the urgent report and T5 the unrelated urgent appeal for at least 15 minutes each. Recheck the stop, page unclaimed work and finish triage by 12:33. Report acknowledgment and appeal review start at **12:34**, two minutes early. Without T6, one case misses. With no further loss or only B-B absent, all plans meet both targets.
4. **12:46 and 13:01.** Review both open cases. Offer the report to returning B-L at 13:02. Simulated acceptance at 13:04 meets 13:07. If missed, recheck the stop by 13:09 and escalate by 13:12 before T6 leaves at 13:15. Verify one owner and former access removal. Keep the report due **13:31 Thursday** and appeal due **12:31 Friday**. Reconfirm coverage before further breaks.

**Failure controls.** With the break held fixed, T6 arriving at 12:33 meets the deadline but leaves two minutes short. At 12:34 the second action misses by one minute. Denied access restores the 29-minute gap. The [earlier incidents](f1-after-release.md#same-incidents-replayed) reproduced Wednesday’s coverage and missed-check cancellation, the late midnight transfer, Sunday and March controls and restart holds. Losing both morning reserves still leaves 345 minutes unprotected before noon.

## If headcount must stay at 38

No separate assignment or single extension fit the 19 existing safety staff with their other duties fixed. Keeping the core roster and relief times, the lowest-cost grouping of the five relief responders adds **$142/week**. Two 5¾-hour standby intervals add $92 to the same $50 of duty.

| Thursday | Lost at 06:16 | Add at lunch | Covers both Wednesday 04:15 and 12:15 | Covers both Thursday 12:15 and 20:15 |
|---|---|---|---|---|
| Feb 11 | T5 | T2 | T3 | T1 |
| Feb 18 | T4 | T1 | T2 | T5 |
| Feb 25 | T3 | T5 | T1 | T4 |

The added lunch responder gives up Wednesday’s early and Thursday’s evening assignments. Retain every briefing and recheck. A failed combined assignment can affect two blocks. Rehearse each handback before relying on this rotation.

## Evidence and decisions

**Completed offline.** Run `python3 -B resources/docs/trust-safety/f1_lunch.py` to reproduce the [saved results](f1-lunch.json). The [script](f1_lunch.py) checks the prior replay, all three weeks, 81 breaks, 48-hour windows, 31h45 minimum rest and the 49-hour weekly cap. No staff, application or provider test ran.

**Pending.** Founder to choose a protected booking or the 38-person rotation and confirm [funding](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion). Safety lead and Developer should demonstrate [individual access](../../../packages/db/migrations/042_administration.sql#L28-L37), conflict-free appeal ownership, failed transfer, continued reporting and [zero stale dispatch](../Shero_Acceptance_Tests.md#m22--fg-18-customer-journey-checks). Repeat after corrections. Require [manual restart checks](coverage-runbook.md#safe-restart--f4-proposed). [F1–F4](founder-decisions.md), qualified independent review and [product-owner release](../Shero_Acceptance_Tests.md#release-decision) remain separate. Keep real intake, uploads and introductions off.
