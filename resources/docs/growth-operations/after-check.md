# A relief responder disappears after check-in

**Move the first alternate’s briefing to Thursday noon and keep intake closed.** The [earlier shared schedule](relief-cost.md) protected new arrivals from 16:15. It left the relief responder already working at the 12:45 host withdrawal exposed. A loss at 12:46 leaves **209 minutes without a reserve**, even with instant detection. Starting earlier removes that scheduling gap. A silent loss can still interrupt a case review.

**Synthetic scope.** Five DC members, February 18–20, 2027. One relief responder disappears for the rest of their shift. The two urgent cases stay open. Test every whole minute after the shift starts or host withdrawal, whichever comes later, until relief ends or the 12:45 transfer. Count overlapping responders separately. The 24h and 48h windows are alternative tests.

## From disappearance to recovery

The operator checks every 15 minutes. A reported loss, missed review or failed handback offer triggers action sooner. The recovery times below assume verified replacement access after detection. A relief shortage means one required position is unfilled. A case-owner gap means one case lacks an available authorized owner. The other case retains its owner.

| Detection and recovery assumption | Longest relief shortage | Longest case-owner gap | 24h tests missing one review, of 1,796 | 48h tests missing one review, of 3,593 |
|---|---:|---:|---:|---:|
| Reported immediately, 2 min to restore | 2 min | 2 min | 36 | 72 |
| Silent, 15-min checks, 2 min to restore | **16 min** | **15 min** | **192** | **384** |
| Silent, 15-min checks, 5 min to restore | 19 min | 18 min | 192 | 384 |
| Silent, 5-min checks, 2 min to restore | 6 min | 6 min | 84 | 168 |

These counts describe possible loss times. They do not estimate incident frequency. Without a verified recipient, the gap has no guaranteed end.

- **Thursday 18:16.** The sole reserve disappears. The 18:30 check detects it. With two-minute activation the alternate is ready at 18:32. Both cases keep their owners. If the alternate was released after the 16:15 check and relief vanished at 16:16, the [six-hour reserve gap](relief.md#why-six-hours-of-cover-falls-short) would return.
- **Friday 00:32.** Relief holds the report during the lead’s break. A silent loss is detected at 00:45. Verify containment by 00:47 and escalate any gap by 00:50. Reassignment at 00:47 misses the 00:46 review by one minute. A 01:32 loss similarly affects the appeal. Review overdue work immediately.
- **Friday 02:11.** An appeal handback is pending. Explicit acceptance by 02:15 leaves four minutes without the sender. If nobody accepts or regains authority, the 02:16 review is also missed. Never infer acceptance from expiry. [Local routing](../../../packages/db/migrations/042_administration.sql#L83-L103)

## Open cases and founder time

| Transfer | Scheduled reviews of both cases | Report due Thu 13:31, overdue by | Appeal due Fri 12:31, overdue by | Founder week before → after adjustments |
|---|---:|---:|---:|---:|
| Fri 12:45 · 24h | 96 | 23h 14m | 14m | 21h 27m → **19h 57m** |
| Sat 12:45 · 48h | 192 | 47h 14m | 24h 14m | 22h 27m → **19h 57m** |

Both [original deadlines](../../../packages/db/operations.ts#L314-L322) are missed because the stress test leaves both cases unresolved. Neither deadline falls in a modeled ownership gap. Escalate at each deadline, protect reporting and account controls, and keep outreach stopped. Hold breaks when relief is uncertain. Verify one owner, revoke former access and review all misses before [manual restart](../trust-safety/coverage-runbook.md#safe-restart--f4-proposed).

Keep [one 15-minute founder review](relief.md#costs-against-1200), move 90 minutes of source analysis into Feb 22 and retain sponsored Friday admin help for 48h. Three minutes remain. A 30-minute review exceeds 20 hours by 12 minutes. No founder safety duty.

## Shero cash against $1,200

Brief at 12:00, cover 12:15–00:15 and retain a paid 16:00 check. The first alternate reaches the 12-hour limit. Keep subsequent handovers unchanged. This uses 38 / 41 booked people and 30 / 54 hours of shared standby, including the final shift through 18:15.

| Sponsored baseline, one incident | 24h total | 48h total | 48h margin |
|---|---:|---:|---:|
| Original 16:15 start at $6.40, exposed before then | $1,014.40 | $1,198.00 | $2 left |
| Earlier start, all hours at $8 | $1,096.00 | $1,318.00 | $118 over |
| Earlier start, all hours at $6.40 | $1,048.40 | $1,232.00 | $32 over |
| **Earlier start, all hours at $5.80** | **$1,030.55** | **$1,199.75** | **$0.25 left** |
| $6.40 with verified transfer and five-minute recovery | $1,013.73 | $1,197.33 | $2.67 left |

**Assumptions.** Include $754 already used, three / six $10 briefings, $64 for one extra Developer and delegate response, and $10 replacing 15 minutes of idle pay at 16:00. The sponsor pays for actual replacement work. Full-hour rows budget all remaining minutes as idle. Without transferred funding, even $2.50 idle plus a full replacement can cost $1,205.38 over 48h.

**Transfer test.** The last row ends unused billing only on confirmed succession. A final-shift loss retains the substitute through 18:15. For the 48h test at $6.40, a 12:45 handover with no replacement credit costs $1,196.80. Delaying to 13:15 exhausts the budget. At 13:16 it costs $1,200.11. Never release staff just to meet that cutoff.

**Verification and decisions.** Run [after_check.py](after_check.py) with `python3 -B resources/docs/growth-operations/after_check.py`. Trust & Safety and Developer should time silent loss, denied emergency reassignment and pending acceptance against the [latest relief exercise](../trust-safety/f1-lunch.md) and [two local responder identities](../../../packages/db/migrations/042_administration.sql#L28-L37). Founder and Roadmap should require separate [staff funding](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion) and guaranteed overrun coverage. No people, prices, faster-check costs, provider access or response times are verified.
