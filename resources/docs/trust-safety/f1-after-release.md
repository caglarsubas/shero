# F1 · A reserve after a 06:15 release

**Fictional DC exercise · 38 people · No sign-off.** If the overnight responder must leave at 06:15, start the existing lunch responder’s briefing at **06:00**. This one shift change covered all 344 minutes after the 06:16 loss. It costs **$106 per Thursday** with a fee-free release. If release is optional, **keep the $96 extension**. It covers the same loss for $10 less with no earlier start.

The [persistent-loss rehearsal](f1-lunch.md) keeps the $96 extension and tests both urgent cases when the lost responder cannot return for lunch.

## One change to the roster

| Thursday | Leaves at 06:15 | Lost at 06:16 | Stays available to noon | Takes regular reserve at noon |
|---|---|---|---|---|
| Feb 11 | K2-R | T5 | T1 | K4-R |
| Feb 18 | K1-R | T4 | T5 | K3-R |
| Feb 25 | K2-R | T3 | T4 | K4-R |

The lunch responder briefs 06:00–06:15, stands by 06:15–12:00 and keeps the paid noon access check and 12:15–14:15 duty. Keep the [other assignments and breaks](f1-thursday.md#proposed-roster-and-cost) fixed. The search checked 19 fictional safety staff. Only the lunch shift could extend across the full interval. No separate shift fit. Tuesday ends at 22:15, leaving exactly **31h45** before briefing. A one-minute overrun disqualifies that early start. Keep the overnight reserve if the check fails.

## Same incidents replayed

- **06:00–06:15 · Feb 18.** Keep K1-R booked through noon unless A-O records a timely T4 acceptance, verifies T5 independently and confirms both at 06:15. An unanswered 06:00 offer triggers the [06:05 stop, 06:07 verification and 06:10 escalation](f1-reserve.md#proposed-handover--feb-18). Act earlier on known failure. A late answer, stale decision, conflict, missing operator or denied access blocks early release.
- **06:16 · T4 lost after K1-R leaves.** Count only T5 as reserve. No recall. Stop outreach immediately, verify with K1-E by **06:18** and escalate by **06:21**. For a silent loss first detected at 06:30, verification and escalation fall at 06:32 and 06:35. Record the detection delay. Recheck every 15 minutes. If T5 also disappears, the reserve gap returns to 344 minutes. The core lead and backup remain.
- **11:45–13:15.** Brief K3-R before the noon takeover. The briefing supplies no cover. Recheck T4 and T5 separately. Defer the break if cover fails or T5 is busy. In the [fixed 12:31 incident](f1-thursday.md#synthetic-replay--feb-18), with backup and regular relief lost during the break, both urgent cases get action at 12:34 by 12:36 only if T4 returns with verified access. Otherwise just **1/2** meets target. Keep the 12:46 and 13:01 reviews, 13:07 handover deadline, 13:31 report deadline and next-day 12:31 appeal deadline.
- **Other incidents.** The [prior replay](f1-coverage.md#same-incidents-separate-clocks) reproduced Wednesday’s zero short minutes at lunch and release, including engineering diversion. A missed 17:45 check still cancels 18:00. The failed noon transfer, two-minute midnight miss, Sunday escalation, March handover, clock change and restart holds are unchanged.

## Cost comparison

| Plan above protected Wednesday | Added per Thursday | Minutes without reserve after 06:16 loss | Feb 8–28 labor | Through Mar 28 |
|---|---:|---:|---:|---:|
| Release at 06:15 with one replacement | $50 | 344 | $65,082 | $120,154 |
| **Keep overnight reserve to noon** | **$96** | **0** | **$65,220** | **$120,292** |
| Release at 06:15 with lunch responder already present | $106 | 0 | $65,250 | $120,322 |

The $106 option adds $46 for 5¾ standby hours and $10 for briefing to the $50 plan. It adds 45 minutes and **$30 over three weeks** against fixed coverage. If the operator must retain K1-R after booking the extra work, that Thursday costs **$152** extra. One such week brings February to $65,296. Retaining all three brings it to $65,388. Use the [existing pay assumptions](f1-rehearsal.md#fictional-labor-costs-in-usd), with no absence credit. Add any cancellation charges or callouts separately.

**Which people are lost matters.** If K1-R and T4 both disappear at 06:15, verified T5 covers a 345-minute gap the $96 plan leaves open. If T4 and T5 both disappear at 06:16, the $96 plan still has K1-R. Neither plan protects against loss of the entire team.

**Delaying release shifts the risk.** A 06:30 check costs $52 if successful. A known 06:16 loss requires keeping the reserve to noon for $96. Losing the replacement at 06:31 after a successful release leaves 329 minutes uncovered.

## Evidence and decisions

**Verified offline.** Run `python3 -B resources/docs/trust-safety/f1_after_release.py`. The [script](f1_after_release.py) checked every single loss minute from 06:16 through 11:59 on each Thursday, all eight release patterns, 81 breaks and the three 48-hour windows. [Results](f1-after-release.json) are synthetic. No staff, application or provider test ran.

**Human evidence pending.** Founder to choose whether early release is necessary and confirm qualified staff, funding and terms. Developer and the safety lead should prove separate [named access](../../../packages/db/migrations/042_administration.sql#L28-L37), immediate removal of released access, continued reporting and [zero stale dispatch](../Shero_Acceptance_Tests.md#m22--fg-18-customer-journey-checks). Time both losses and repeat after corrections. Keep [manual restart](coverage-runbook.md#safe-restart--f4-proposed), [F1–F4 approvals](founder-decisions.md), independent review and the [product owner’s decision](../Shero_Acceptance_Tests.md#release-decision) separate. Real intake, uploads and introductions remain off.
