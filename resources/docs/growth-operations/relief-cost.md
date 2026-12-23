# Covering any one relief no-show with sponsored staffing

**Use one continuous standby assignment, shared across shifts.** Keep a different trained alternate ready at each start. At the existing rates, Shero’s highest total for one no-show is **$976 over 24 hours or $1,198 over 48 hours** if the sponsor pays whoever fills the missed shift and an unused final booking can end on verified transfer. That closes the $16 and $286 gaps with $224 and $2 left. **Both terms require proof.**

**Synthetic scope.** Keep the [five-member scenario](relief.md) and $754 of other costs. Sponsorship covers baseline staffing, readiness, successor and administrative help. The primary disappears Thursday Feb 18, 2027 at 12:45 DC time. Test every one of three or six upcoming relief arrivals separately. A second simultaneous failure is outside this price.

## Remove the duplicate standby hours

| DC briefing | Alternate covers from | Next transfer | Applies to |
|---|---|---|---|
| Thu 16:00 | Thu 16:15 | Fri 00:15 | Both |
| Fri 00:00 | Fri 00:15 | Fri 08:15 | Both |
| Fri 08:00 | Fri 08:15 | Fri 18:15 for the final booking, otherwise Fri 16:15 | Both |
| Fri 16:00 | Fri 16:15 | Sat 00:15 | 48h |
| Sat 00:00 | Sat 00:15 | Sat 08:15 | 48h |
| Sat 08:00 | Sat 08:15 | Sat 18:15 | 48h |

Each original relief shift runs ten hours. Two consecutive bookings overlap for two hours. Only one replacement is needed at a time for one absence. Cover their entire combined interval, **26 or 50 hours** instead of 30 or 60. Every minute belongs to at least one possible missed shift. Each new alternate briefs for 15 paid minutes while the previous one remains responsible.

For a Thursday miss, the first alternate works 16:15–18:15 and stands by until 00:15. The next alternate covers the missing person’s 00:15–02:15 break duties. The scheduled midnight arrival stays spare. Nobody fills both roles. Require individual access, conflict checks, positive acceptance and fresh confirmation before each change. Never count briefing as cover. On failure, maintain the stop, verify by +2 minutes, escalate by +5, defer uncovered breaks and secure continuing authority. [Trust & Safety procedure](../trust-safety/coverage-runbook.md#missed-check-in--f2-proposed)

## Which prices fit

| Maximum Shero cash with one no-show | 24h | 48h |
|---|---:|---:|
| [Separate ten-hour bookings](relief.md#costs-against-1200) | $1,216 | $1,486 |
| Shared standby, existing billing and no credit | $1,184 | $1,406 |
| **Shared standby, sponsor pays the filled shift** | **$976** | **$1,198** |
| Shared standby, sponsored shift and illustrative $6.40 idle rate | $950.40 | $1,134 |
| Shared standby, no credit and illustrative $2.50 idle rate | $1,096 | $1,186 |

**Cost floor at the original rates.** The last possible miss requires all 16 / 40 earlier idle hours at $8, three / six $10 briefings and $64 for Developer and delegate response. Add $754. The sponsor must redirect the existing **$208** for four duty hours at $40 and six standby hours at $8 to the substitute work. No extra sponsor money or unpaid time is assumed. If the absentee must also be paid from that allowance, use the no-credit row. Scheduling alone leaves **$206** unfunded at 48h.

**The last booking matters.** If the last person misses, fund their substitute through 18:15 even after the 12:45 transfer. Otherwise end idle billing only after the successor accepts full responsibility at 12:45. At $8 this costs $948 / $1,170 with no miss and $932 / $1,154 with an earlier miss. Without that release term, even zero misses cost $1,214 at 48h. A failed transfer requires continued funded cover.

**Protect against a later loss too.** A responder who arrives then disappears can push the 48h bill to $1,233.87 under the $8 terms. With sponsorship following all remaining work, seek a guaranteed idle rate of **$6.44/hour or less**. The $6.40 example leaves **$249.60 / $66** after a no-show. Even budgeting all 26 / 50 hours as idle plus one response caps cash at **$1,014.40 / $1,198** without early release. Without transferable funding the 48h idle ceiling is **$2.85/hour**. These are price limits for dedicated availability. No provider terms or discounts are confirmed.

**Why keep the alternates.** Paying for briefings only on successful arrivals gives a lower no-show-only bound of $1,056 / $1,086 without funding transfer, or $848 / $878 with it. Releasing the alternate and then losing the Thursday responder one minute later leaves six hours without a reserve and 239 minutes short during break coverage. [Released staff cannot be counted](../trust-safety/f1-after-release.md#same-incidents-replayed).

## Verification and decisions

**Offline replay.** Run [relief_cost.py](relief_cost.py) with `python3 -B resources/docs/growth-operations/relief_cost.py`. Both schedules passed all nine single no-show positions. The shared rotation keeps 38 / 41 booked people including alternates, 31h 45m minimum rest, 49h weekly maximum, 9 / 18 breaks and 96 / 192 urgent review rounds with zero scheduled reader or reserve gaps. The prolonged cases still miss Thursday 13:31 and Friday 12:31. Escalate on the [original deadlines](relief.md#coverage-and-open-cases). The later-loss sensitivity tests cost and scheduled availability only.

**Founder time stays at 19h 57m**, including 15 minutes for one consolidated review. Keep the 90-minute deferral and the sponsored Friday admin hour in the 48h scenario. The operator runs each check. There are three minutes spare and no founder safety shift.

**Founder and Roadmap** should keep the rehearsal at $0 until the sponsor guarantees payment to the actual responders, protected standby pricing, exit terms and overruns. The [roadmap](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion) requires separate staffing funding. Trust & Safety and Developer should prove the midnight handoff, denied access, post-check loss and [manual restart](../trust-safety/coverage-runbook.md#safe-restart--f4-proposed) before any intake.
