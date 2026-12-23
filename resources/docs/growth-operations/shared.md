# Can five DC members share a safety team?

**Keep live intake closed.** The smallest rotation I could verify under the [lean roster’s](../trust-safety/f1-lean.md#three-week-comparison) shift lengths and rest interval has **32 people plus the founder**. That could mean four internal technical responders and 28 people supplied by a partner. The 33-person option costs less because it requires fewer separate checks. Only a separately funded team fits the current budget. Neither roster is funded or approved.

**Same fictional pilot.** [Five newly ready people](minimum.md#smallest-useful-two-wave-rehearsal), two pairs on Wednesday Feb 17, one person still waiting. Keep daily 4–7 pm DC service from Feb 8 through Mar 23, continuous duty Feb 16 at 4 pm through Feb 19 at 7 pm and immediate after-hours reporting and appeals. No shorter decision windows, clock resets or unpaid founder shifts.

## Who is needed

| Assignment | Aligned shifts | Shared shifts |
|---|---:|---:|
| Lead, backup and independent operator, eight hours each | 15 | 15 |
| Safety relief, alternate operator and escalation delegate, twelve hours each | 12 | 11 |
| Developer on call, twelve hours | 4 | 4 |
| Ordinary support, three hours daily | 2 | 2 |
| **Distinct people excluding founder** | **33** | **32** |
| **Peak simultaneous assignments including briefings** | **14** | **12** |

Seven people must be available simultaneously, eight during ordinary support, plus incoming staff during handovers. Sharing means **different assignments on different shifts**. Eleven cross-trained people rotate through relief, alternate operator and delegate starts four hours apart. Each returns every 44 hours. Keep the Developer independent. Require expiring access by assignment, no case access for ordinary support and a different authorized person for conflicts or appeals. If the next role would conflict, substitute or stop.

**Why 32 is a conditional minimum.** Preserve 15 minutes of overlap, at least 31h 45m between assignments and weekly peaks of 41h 15m for core staff and 49h including standby for reserves. These are modeling choices. With aligned starts, 15 core, 16 reserve and two support shifts starting from Monday noon through Wednesday 00:00 cannot share anyone. Staggering spreads that load. Each shift blocks another start for its length plus 32 hours. Over a typical day, the average number working or unavailable is 3 × 40/8 + 4 × 44/12 + 35/24 = **31.125**. Round up to 32. The replay constructs that schedule. Different shift lengths need a new test.

**Founder.** Keep the [12h 42m peak](minimum.md#work-and-protection-retained) for intake, curation and operations. Add 15 minutes daily to check the coverage log and 45 minutes weekly to reconcile incidents, access and billing. Peak **15h 12m of 20**, leaving 4h 48m. The founder covers no safety or standby role. Allow a separate preparation week for source screening, partner review and rehearsal. Actual onboarding time is unknown.

## Cost to Shero

All prices are **synthetic**. Each row includes $754 of other costs. Gaps compare the total with $1,200 once. The [roadmap](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion) reserves that budget through Feb 28 and requires separate funding for paid staffing. March needs its own decision.

| Coverage model through Mar 23 | Staff charged to Shero | Total | Gap vs $1,200 |
|---|---:|---:|---:|
| Aligned, 33 paid at reference rates | $93,088 | $93,842 | $92,642 |
| Shared shifts, 32 paid at reference rates | $95,076 | $95,830 | $94,630 |
| Outsourced, 4 internal + 29 external | $52,193.80 | $52,947.80 | $51,747.80 |
| Outsourced, 4 internal + 28 external | $54,624.60 | $55,378.60 | $54,178.60 |
| Host funds everything except scheduled check time | $1,560 | $2,314 | $1,114 |
| Host funds all coverage, including callouts | $0 | $754 | $446 left |

**Why the smaller team costs more.** The [earlier $91,864 estimate](../trust-safety/f1-drill.md#march-coverage-proposal) priced standby at $8/hour. Here, move the core trio to $40/hour for 15 minutes at each off-hours check outside an existing briefing. That adds $24 per check. Fixed elapsed shifts preserve rest across the March clock change, adding ten separate opening checks. Reserve-only checks number 41 aligned or 123 staggered. Two partial shifts at startup add $20 in briefings for the staggered team. The difference is **$1,988**. If all checks were bundled into standby, the difference would be $20.

**Outsourcing assumption.** Keep $9,320 for internal Developer cover. Pay the external team $40/hour for active work and briefings, plus just 10% of its $8 standby rate. For 29 external staff that is $38,330 + $4,543.80. Even free external standby leaves a **$47,204** gap. Through February alone the discounted gaps are $28,710.40 aligned and $29,788.80 staggered. Two extra vendor hours replacing discounted standby add $78.40. Training, taxes, contract setup and later support are unpriced.

**Host assumption.** A fully funded host could charge only incremental work. Billing one minute per core role at each of 780 scheduled checks gives 39 person-hours at $40. This tests pricing only. Staff must remain available throughout. Even if the founder could reallocate the remaining cash, the most Shero could pay would be **$446 for 44 days**, about $10.14/day including incidents. Under the current budget, seek a separately funded commitment covering all staffing. No host, subsidy or rate is verified.

## What must hold before any release

- **Trust & Safety** should rehearse the aligned rotation first. A shared supplier needs protected capacity even during simultaneous incidents at another client, named substitutes, an independent fallback channel and evidence of individual access. Count a conflicting assignment as an absence. A shared inbox cannot fill a shift.
- **Break coverage.** Both schedules preserve two responders but lack a spare for nine hours, six during decisions. The [additional relief option](../trust-safety/f1-drill.md#what-the-offline-check-found) uses five more trained people across nine rotations. Add $234 on standby or $810 on duty for 18 hours plus 2h 15m of briefing. Defer an uncovered break and stop on a missed takeover.
- **Trust & Safety and Developer** should test a missing backup at 5:45 pm, conflicting client demand, loss during a break and an urgent appeal across midnight. [Stop immediately](../trust-safety/coverage-runbook.md#missed-check-in--f2-proposed), verify by two minutes, escalate by five or immediately if both responders are absent. Keep reporting, blocking and account controls available. Preserve triage and acknowledgment deadlines. Require [manual restart](../trust-safety/coverage-runbook.md#safe-restart--f4-proposed). [M22](../BUILD_STATUS.md#m22--administration-and-operations) demonstrates local controls only.

**Synthetic verification.** Run [shared.py](shared.py) with `python3 -B resources/docs/growth-operations/shared.py`. Both rotations passed 4,220 quarter-hour checks, all 288 review and decision intervals, 27 break substitutions and the rest and workload checks. The [Trust & Safety replay](../trust-safety/f1_drill.py) reproduced the earlier cost and break exposure. No person, provider or response time was tested.

**Founder and Roadmap.** Keep the $0 rehearsal. Consider a funded host only with named staff, tested cross-client capacity, incident terms, March handoff and continuing support beyond Mar 23. All [four safety decisions](../trust-safety/founder-decisions.md) and [release approvals](../Shero_Product_Roadmap.md#5-what-must-work-before-real-introductions) remain open.
