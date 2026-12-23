# Five-minute or 15-minute relief checks?

**Rehearse five-minute checks for all scheduled relief over 24 hours.** The modeled bill leaves $95.85. Extending the same plan to 48 hours needs **$150.15 more** than the $1,200 ceiling. Faster checks only while relief holds a case match the review results for less work, but a reserve can still be missing for 16 minutes. Keep intake closed.

## One silent disappearance

Five fictional DC members. Start at the [host withdrawal](after-check.md) on Thursday, Feb 18, 2027 at 12:45 DC time. Transfer Friday or Saturday at 12:45. Test one loss for the rest of a shift at each whole minute after withdrawal or successful shift start, whichever is later. A loss on a check minute precedes the check. Count overlapping relief staff separately. The two windows are alternatives.

| Relief confirmation schedule | Longest undetected | Longest relief shortage | Longest gap in one case’s ownership | 24h tests missing one urgent review out of 1,796 | 48h out of 3,593 |
|---|---:|---:|---:|---:|---:|
| Every 15 min | 14 min | 16 min | 15 min | 192 | 384 |
| **Every 5 min** | **4 min** | **6 min** | **6 min** | **84** | **168** |
| Every 5 min for the relief case owner, otherwise 15 | 14 min | 16 min | 6 min | 84 | 168 |

**What changes.** Faster checks prevent 108 / 216 misses across alternative loss times (56.25%). These counts cannot predict incident rates. One required relief position falls vacant. In 270 / 540 tests the missing responder holds one case. The other case retains its owner. Misses split evenly between report and appeal. Each run keeps **96 / 192 review rounds for both cases**, every 15 minutes from 12:46. The faster schedule must already be running before the loss.

**Timing assumption.** Act on the first failed confirmation, review or handback offer. Assume authorized takeover two minutes later or a verified handback sooner. With five minutes to take over, maximum relief and ownership gaps rise to **19 / 18 minutes** on 15-minute checks and **9 / 9** on five-minute checks. Miss counts stay the same on these clocks. Denied access leaves recovery unbounded.

**Friday 00:32.** Relief disappears while holding the report. The 00:35 check permits takeover at 00:37, in time for 00:46. The 00:45 check gives 00:47, one minute late. A loss just before the 00:46 review misses it on both schedules. Review immediately on recovery.

| Transfer | Report overdue since Thu 13:31 | Appeal overdue since Fri 12:31 | Founder week before → after adjustments |
|---|---:|---:|---:|
| 24h | 23h 14m | 14m | 21h 27m → **19h 57m** |
| 48h | 47h 14m | 24h 14m | 22h 27m → **19h 57m** |

Both cases deliberately stay unresolved. Neither [deadline](../../../packages/db/operations.ts#L314-L323) falls in an ownership gap. Escalate at each deadline and preserve the original clocks. The operator runs checks. Keep one 15-minute founder review, defer 90 minutes of source work to Feb 22 and retain one sponsored Friday admin hour for 48h. Only three founder minutes remain.

## Shero cash and staff time

| Schedule | Check rounds 24h / 48h | Additional staff time 24h / 48h | 24h total vs $1,200 | 48h total vs $1,200 |
|---|---:|---:|---:|---:|
| 15 min | 96 / 192 | None | $1,030.55 · $169.45 left | $1,199.75 · $0.25 left |
| 5 min | 288 / 576 | 7h 12m / 14h 24m | **$1,104.15 · $95.85 left** | **$1,350.15 · $150.15 over** |
| Faster for the relief case owner only | 132 / 264 | 1h 12m / 2h 24m | $1,030.55 · $169.45 left | $1,199.75 · $0.25 left |

- **Sponsored baseline.** Retain the [38 / 41 booked people](after-check.md#shero-cash-against-1200), $754 other costs, $40 / $70 briefings and checks, $64 response and 29.75 / 53.75 unused alternate hours at $5.80. Assume sponsorship follows replacement work. Keep all existing operator, alternate and safety checks.
- **Extra work.** Allow [one minute](shared.md#cost-to-shero) per scheduled relief confirmation and one operator minute per extra round through transfer. Full five-minute checks add 240 / 480 confirmations and 192 / 384 operator minutes. Assume paid staff can absorb active work. Upgrading 138 / 282 regular standby minutes from $8 to $40 per hour adds **$73.60 / $150.40**. The targeted plan checks the older responder during [two 45-minute handovers every eight hours](independent.md#who-has-to-be-there), entirely on duty.
- **Pricing risk.** If every extra minute is billed separately at $40/hour instead, full five-minute checks cost $1,318.55 / $1,775.75 and targeted checks cost $1,078.55 / $1,295.75. Full five-minute checks over 48 hours need the sponsor to cover at least $150.15 of the $150.40 uplift under the table’s assumptions. No capacity or terms are confirmed.

## Verification and decisions

Run [checks.py](checks.py) with `python3 -B resources/docs/growth-operations/checks.py`. **Trust & Safety and Developer** should time the 00:46 loss, a check coinciding with a handback, denied reassignment and a busy alternate. Follow the [missed-check procedure](../trust-safety/coverage-runbook.md#missed-check-in--f2-proposed). Hold breaks, keep outreach stopped, preserve reporting and account controls, verify containment within two minutes of detection and escalate any remaining gap by five. Require explicit acceptance and [manual restart](../trust-safety/coverage-runbook.md#safe-restart--f4-proposed). The [separate failed-relief drill](../trust-safety/f1-lunch-failure.md) also tests a held break.

**Founder and Roadmap** should require evidence of spare staff time, funded overruns and [separate staffing funding](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion). All prices and response times are synthetic. No live test, enrollment or spending.
