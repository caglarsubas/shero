# F1 · The 39th responder fails the 12:15 check

**Fictional DC exercise · February 2027 · No sign-off.** At 12:15, **hold the lead’s break** unless an independently verified replacement is already on duty. Keeping the lead costs nothing extra for the initial response. The lead and lunch responder acted on both urgent cases at **12:34**, due **12:36**, on Feb 11, 18 and 25.

**To keep every break fixed**, prebook a 40th responder, T7, from **12:00 to 13:15**. This changes one assignment and adds **$50** to the [$146 plan](f1-lunch.md). If moving one break is acceptable, keeping 39 people adds **$36** and depends on two timely returns.

## Cost and coverage

Washington, DC time. Assume all three Thursdays lose the morning responder at 06:16, T6 at 12:15 and both backup and regular relief at 12:31. Count minutes below two responders from 12:31 to 13:15. Thursday costs are above [protected Wednesday](f1-coverage.md#synthetic-results-and-costs).

| Plan | People | Thursday | Cases on time | Minutes short | Feb 8–28 hours | Feb labor | Through Mar 28 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Take 12:30 break despite failure · unsafe control | 39 | $146 | 1/2 | 29 | 3,803.25 | $65,370 | $120,442 |
| Move lead break to 14:00 | 39 | $182 | 2/2 | 0 | 3,804.75 | $65,478 | $120,550 |
| **Keep 12:30 break with T7** | **40** | **$196** | **2/2** | **0** | **3,807** | **$65,520** | **$120,592** |

**Fixed break.** None of the other 19 safety staff could add the block or extend one assignment with all other duties fixed. The [38-person rotation](f1-lunch.md#if-headcount-must-stay-at-38) requires changing Wednesday in advance. Pay T7 for 15 minutes of briefing and 12:15–13:15 duty at $40/hour. This preserves 15 minutes on each side of the break. Starting briefing at 12:15 loses the first overlap. A prebooked, unused T7 costs $18 including standby. One activation in three bookings brings February to **$65,456**.

**Moved break.** Assume both absent responders return verified at 13:15. The lunch responder covers the backup’s 13:30–14:00 break. Regular relief covers the lead’s 14:00–14:30 break, the earliest available slot. Only their handover periods overlap. Confirm the backup is back **before** releasing the lead. Keep both substitutes through 14:45. Extend the lunch shift by 30 minutes ($20) and convert 30 minutes of standby to duty ($16). This saves **$14 per affected Thursday** if the extension is available on these terms. Keep [existing exclusions](f1-rehearsal.md#fictional-labor-costs-in-usd) and pay failed bookings in full.

## Same incidents replayed · Feb 18

1. **06:16–12:15.** T4 stays unavailable. Keep K1-R until noon. Stop outreach, verify by 06:18 and escalate by 06:21. K3-R briefs at 11:45 and takes over at noon. T5, T6 and any T7 brief separately at noon. On T6’s failed check, deny access, reconfirm the stop by 12:17 and escalate by 12:20. Act earlier on known failure.
2. **12:31.** B-B and K3-R disappear. Alert the delegate and Developer immediately. T7 or retained lead B-L takes the report. T5 takes the unrelated appeal. Both commit 15 minutes. Verify the stop, page any unclaimed work and finish triage by 12:33. Acknowledge the report and begin appeal review at 12:34. Escalate any miss at 12:36. Exactly two responders remain for **29 minutes with T7** or **44 minutes with B-L**. Neither plan has a spare then.
3. **12:46 onward.** Review open cases every 15 minutes. With T7, offer the report to returning B-L at 13:02. Assume acceptance at 13:04 by 13:07. On a miss recheck the stop by 13:09 and escalate by 13:12 before T7 leaves. With the moved break, B-L offers to K3-R at 13:17, accepted at 13:19 by 13:22. Keep the report open in this stress test. Escalate at **13:31** and preserve the appeal deadline of **12:31 Friday**.
4. **14:00 onward.** After B-B checks back in, T5 offers the appeal at 14:02, accepted at 14:04 by 14:07. For the moved break, review overdue work at 14:31 before K3-R hands back to B-L at 14:32, accepted at 14:34 by 14:37. No deadline resets. If either return or transfer fails, hold further breaks, keep stopped and secure relief. If neither returns, only B-L remains from 14:15 with the fixed plan or 14:45 with the extension.

**Failure controls.** Force the original break for comparison. If T7 is ready at 12:33, both actions meet 12:36 despite two minutes below two responders. Readiness at 12:34 misses by one minute. A five-minute callout misses by three. Denied access restores the 29-minute gap. Both cases meet target when B-B alone drops or both B-B and K3-R stay. The [earlier incidents](f1-coverage.md#same-incidents-separate-clocks) reproduced Wednesday lunch and engineering cover, cancellation on a missed 17:45 check, the midnight miss, Sunday and March cases and restart holds.

## Evidence and decisions

**Verified offline.** Run `python3 -B resources/docs/trust-safety/f1_lunch_failure.py` to reproduce the [results](f1-lunch-failure.json). The [replay](f1_lunch_failure.py) checks three weeks, 81 breaks, three 48-hour windows, 31h45 minimum rest and a 49-hour weekly cap. After correcting the review timer, a separate calculation confirmed both schedules, 16 reviews, five transfers and the cost table. No staff, application or provider test ran.

**Pending human evidence.** Founder to choose the break rule, confirm names, terms and funding. Safety lead and Developer should time a failed check and transfer, prove [named eligibility](../../../packages/db/migrations/042_administration.sql#L28-L37), [acceptance and revocation](../../../packages/db/operations.ts#L210-L251), conflict-free appeal review, [unchanged deadlines](../../../packages/db/operations.ts#L314-L323) and [zero stale dispatch](../Shero_Acceptance_Tests.md#m22--fg-18-customer-journey-checks). Keep Help, reporting, blocking, appeals, withdrawal and deletion available. Repeat after corrections. Require [manual restart review](coverage-runbook.md#safe-restart--f4-proposed). [F1–F4](founder-decisions.md), qualified independent review and [product-owner release](../Shero_Acceptance_Tests.md#release-decision) remain separate. Real intake, uploads and introductions stay off.
