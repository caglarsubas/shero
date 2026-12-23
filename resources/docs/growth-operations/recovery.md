# Missed February 17 batch · Friday recovery or one more week?

**Synthetic comparison · DC time, 2027 · No spending or live release**

**Prefer a Friday rehearsal if full weekend coverage is available.** Ten fewer people wait at least 14 days for their first offer. If staffing fails, skip Friday. A March extension can recover proposal volume, but it cannot undo those waits. Both options fit the 20-hour founder limit and the $1,200 ceiling **before labor**. Neither funds the proposed safety roster.

## Same cohort, different timing

Keep the [stress-test assumptions](stress-test.md#what-changed) fixed. The two waves of 25 and five codes yield 20 first-ready people. Intake takes 18 minutes per code. Both paths lose the Feb 17 batch before release. Replay the same six sets of four disjoint pairs, below the five-pair cap. One pair per batch accepts the next day. Three expire at 48 hours and voluntarily reconfirm Monday. No new recruitment or relaxed requirements.

| At 6 pm | Friday, Feb 19 | Extra Wednesday, Mar 24 |
|---|---:|---:|
| Never served just after the Feb 17 stop | 12 | 12 |
| Never served Feb 19 | 4 | 12 |
| Never served Feb 24 | 2 | 4 |
| Never served Mar 3 onward | 2 | 2 |
| Ever waited ≥14 days by Feb 24 | 1 | 9 |
| Ever waited ≥14 days, Mar 3 onward | **2/20 (10%)** | **12/20 (60%)** |
| Median first-offer wait across all 20 by Mar 17 | 8d 14h | 14d 2h |
| Resolved / pending proposals Mar 17 | 20 / 4 | 16 / 4 |
| Date all 24 proposals resolve | Mar 19 | Mar 26 |

Eight people get first offers five days earlier and two get them seven days earlier, saving **54 person-days of waiting**. On Feb 24 at 4 pm, one first-offer wait reaches the [336-hour review threshold](../../../packages/db/waits.ts#L17-L31) under Friday recovery, versus nine with the extension. Six people whose Friday offers expired also need review after they [reconfirm availability](../../../packages/db/account.ts) through `POST me/readiness`. At ten minutes per check, Friday leaves **20 minutes spare** before the 5:30 pm release checks. The extension leaves none.

Both paths reach 18 distinct people. Two still have no reciprocal option. At the common Mar 24 cutoff their waits are 42d 1h and 36d 1h. Keep both in the denominator and continue personal reviews. The Mar 24 batch serves eight repeat recipients after the last [28-day member window and seven response days](../Shero_Product_Roadmap.md#6-how-we-will-know-whether-shero-works) close Mar 23. Neither plan models actual dates.

## Work and money

Compare the same seven weeks, Feb 8–Mar 28, including support after the last offer. In the Friday case, assume Mar 22–28 retains daily 4–7 pm service, wait reviews and after-hours reporting. The extension keeps the full Wednesday schedule that week.

| Work or cost | Friday | Extension |
|---|---:|---:|
| Founder hours, week of Feb 15, including failed preparation | 15 | 13 |
| Peak founder hours in any week | 19 | 19 |
| Founder hours through Mar 28 | 94 | 95h 40m |
| Wait reviews due, including repeat checks and returns | 57 | 67 |
| Lead, backup and operator duty / on-call hours, Feb 15–21 | 378 / 126 | 252 / 252 |
| Same three roles, duty / on-call hours over seven weeks | 1,701 / 1,824 | 1,764 / 1,761 |
| Cash through Feb 28, excluding staff | $774 | $766 |
| March cash, assuming no renewals | $24 | $32 |
| Total cash before staffing | **$798** | **$798** |
| Illustrative expanded roster labor through Mar 28 | $142,652 | $144,956 |

**Cash.** The [same $750 base](schedule.md#founder-hours-and-cash) plus 24 attempts at $2 each leaves $402 overall, only $12 within the $200 infrastructure allowance. The [roadmap ceiling](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion) ends Feb 28. March and paid staffing need separate decisions.

**Staffing sensitivity.** Trust & Safety’s [fictional F1 roster](../trust-safety/f1-roster.md#hours-and-price-assumptions) ends Feb 28. Extrapolating its $40 duty and $8 standby rates, Friday converts 126 core and 18 relief hours from standby to duty, **adding $4,608 that week**. Reducing the final week to follow-up saves $6,912, making Friday $2,304 cheaper across seven weeks. If full hours must continue, Friday instead costs **$4,608 more**. Both calculations include briefings and the spring clock change. No actual staff, quotes, training, incident callouts, taxes or later follow-up costs are confirmed.

## Friday release decision

1. **Trust & Safety and Developer** must verify the [manual restart](../trust-safety/coverage-runbook.md#safe-restart--f4-proposed) after the two-hour absence. Reconcile cases and queues. Discard Wednesday approvals. Use a newly staffed batch.
2. **Founder and reviewer** would review again Thursday 6:30–8 pm, then recheck both members’ [current consent, intent and cards](../../../packages/db/pairing.ts#L683-L727) Friday 5:30–6 pm. Hold any stale pair. No second successful batch that week.
3. **Trust & Safety** must cover every deadline through Sunday Feb 21 at 6 pm. Fill Friday 7 pm–Saturday 4 pm and Saturday 7 pm–Sunday 4 pm with live duty for all three roles, relief and verified handoffs. Standby alone leaves 42 service hours uncovered. Without proof, retain the stop until safe and seek an extension only if funded.

**Verification.** Run `python3 -B resources/docs/growth-operations/recovery.py` from the project root. The [comparison](recovery.py) uses the [original cohort](wednesday.py). Checked 14 new snapshots against Shero’s [wait and proposal calculations](../../../packages/domain/metrics.ts), reproduced the $62,148 three-week F1 control and preserved all 24 prior snapshots.
