# F1 · Two urgent cases on Thursday

**Fictional DC rehearsal · February 2027 · 38 people.** Rehearse a **$50 weekly handover**. Keep Wednesday intact. On Thursday, extend the early responder through 13:15 and end the overnight reserve’s assignment at 06:15 after a verified transfer. This saves **$46 per week** against the [$96 extension](f1-coverage.md#synthetic-results-and-costs). It retains the original single reserve from 06:15 to noon. The $96 option gives a second person on standby during those hours.

The [failed handover rehearsal](f1-reserve.md) tests keeping the overnight reserve booked through noon unless the operator confirms early release.

## Proposed roster and cost

| Thursday | Overnight reserve ends 06:15 | Takes standby until noon, then covers lunch | Regular reserve from noon | Existing lunch responder |
|---|---|---|---|---|
| Feb 11 | K2-R | T5 | K4-R | T1 |
| Feb 18 | K1-R | T4 | K3-R | T5 |
| Feb 25 | K2-R | T3 | K4-R | T4 |

**Why $50.** Keep the [Wednesday responder and engineering shifts](f1-coverage.md#smallest-change-under-the-existing-rotation), all breaks, 15-minute overlaps, paid noon check and full 12:15–13:15 cover. No separate lunch shift fits the five relief responders’ rest intervals. Only the 04:15 block can extend across lunch each week. Of 24 quarter-hour end times from 06:15 to noon, 06:15 is the earliest that preserves both early breaks and handback. This minimizes added hours under those constraints.

The $96 option changes one assignment. Shortening a second assignment transfers 5¾ existing standby hours at $8/hour. The only extra time is 1¼ hours of briefing and duty at $40/hour. Assume the 06:00 transfer fits the existing paid overlap and the shorter shift can be billed as scheduled. No credit for absences or unpaid recalls.

| Labor with paid checks | Thursday extra per week | Feb 8–28 hours | Feb 8–28 labor | Through Mar 28 | Both cases on time after double loss |
|---|---:|---:|---:|---:|---:|
| Protected Wednesday only | $0 | 3,778.50 | $64,932 | $120,004 | 1/2 |
| Keep both on standby | $96 | 3,799.50 | $65,220 | $120,292 | 2/2 |
| **Transfer standby** | **$50** | **3,782.25** | **$65,082** | **$120,154** | **2/2** |

Three weeks save **17¼ hours and $138**. Combined Wednesday and Thursday changes cost $352/week above the original 38-person plan. [Same pricing assumptions](f1-rehearsal.md#fictional-labor-costs-in-usd) exclude training, taxes, extra callouts and nonstaff costs. March assumes continued coverage without new batches.

## Synthetic replay · Feb 18

1. **06:00–06:15** · T4 briefs at 04:00 and works 04:15–06:15. Confirm T4 as sole reserve before releasing K1-R. An offer at 06:00 still unaccepted at 06:05 triggers a stop, verification by 06:07 and escalation by 06:10. Confirm continuing cover explicitly. If K1-R leaves and T4 is unavailable, the lead and backup remain but **345 minutes lack a reserve**. The $96 plan retains K1-R.
2. **11:45–12:15** · K3-R briefs at 11:45 and takes over at noon. T4 and T5 independently verify access from noon. Never count T4 twice. If T4 is still handling another case or fails access, stop, verify by 12:02, escalate by 12:05 and defer the break. Act earlier on known failure.
3. **12:31** · Keep the lead on break. An urgent report and separate urgent appeal arrive together. Remove B-B and K3-R. Stop immediately. T4 takes the report and T5 the appeal, each for at least 15 minutes. Verify the stop and page unclaimed work by 12:33. Both triages finish at 12:33. Acknowledgment and review start at **12:34**, due **12:36**. Both cases also meet the targets with neither loss or only B-B absent.
4. **12:46 and 13:01** · Review each open case. Assuming the lead returned at 13:00, offer T4’s case at 13:02. Simulate acceptance at 13:04, due by 13:07 before T4 leaves at 13:15. On a miss keep stopped and escalate. Verify one owner and remove former access. Preserve **13:31 Thursday** for the report and **12:31 Friday** for the appeal. Neither action resolves a case.

**Delayed access.** Hold the break and both losses fixed for this stress test only. T4 ready at 12:33 meets 12:36 but leaves two minutes below two responders. A 12:34 arrival misses by one minute. Denied access leaves 1/2 on time and 29 minutes short until the lead returns.

**Wednesday and other incidents.** All three repeats kept zero minutes short at lunch, release and during engineering diversion. A missed 17:45 check still cancels 18:00. The [earlier controls](f1-coverage.md#same-incidents-separate-clocks) reproduced exactly, including the failed noon transfer, two-minute midnight miss, Sunday report, missing March successor, spring clock change and restart holds. Keep Help, reporting, blocking, appeals, withdrawal and deletion available during any stop.

## Evidence and human decisions

**Completed offline.** Run `python3 -B resources/docs/trust-safety/f1_thursday.py` to reproduce the [saved results](f1-thursday.json). The [replay](f1_thursday.py) checked 4,700 quarter-hours, all 81 breaks and 576 quarters in the three 48-hour offer windows. The 31h45 rest minimum and 49-hour weekly maximum held. No application, provider or staff test ran.

**Pending.** Developer and the safety lead must prove named access beyond the [two local identities](../../../packages/db/migrations/042_administration.sql#L28-L37), [explicit transfer](../../../packages/db/operations.ts#L228-L244), revocation, conflict handling and stop behavior. Time a staffed failure and repeat after corrections. Founder approval of reserve qualifications, shorter paid assignments, funding and [F1–F4](founder-decisions.md), qualified independent review and [product-owner release](../Shero_Acceptance_Tests.md#release-decision) remain separate. Keep real intake, image uploads and introductions disabled.
