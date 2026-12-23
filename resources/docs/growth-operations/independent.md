# An independent team for five DC members

**Keep intake closed. Rehearse with seven people assigned at the moment of loss and a pool of 35 for continuous readiness.** At the Thursday cutoff, 26 distinct people cover the next 24 hours and 35 cover 48 hours. Other start times can take 28 in one day. These are minimums for the shifts below, assuming the independent team remains intact. The founder and the receiving host are separate.

**Synthetic scenario · DC time, 2027.** Replay the [Thursday withdrawal](no-notice.md). All primary staff and credentials disappear at 12:45 on Feb 18. Two urgent cases stay open. Four members received Wednesday offers and one is still waiting. Preserve each wait, keep outreach stopped and give canceled offers no resolution credit.

## Who has to be there

| Independent assignment | Repeating starts and length | At 12:45 | Through Fri 12:45 | Through Sat 12:45 |
|---|---|---:|---:|---:|
| Safety lead, backup and separate operator | 04:00, 12:00, 20:00 · 8h each | 3 | 12 | 15 |
| Trained safety relief | 00:15, 08:15, 16:15 · 10h each | 1 | 4 | 6 |
| Alternate operator, Developer and escalation delegate | 00:00, 12:00 · 12h each | 3 | 9 | 12 |
| Ordinary support, no case access | 16:00–19:00 | 0 | 1 | 2 |
| **Distinct people** | Incoming staff brief 15 minutes early | **7** | **26** | **35** |

**At loss**, six work and the alternate operator stands by. The independent lead and backup are both present during the primary’s lunch break. One owns the report and the other handles the unrelated appeal. The operator verifies the stop with Developer. The delegate secures cover. Relief stays available.

**How six relief responders cover every break.** Each works two hours, stands by for six, then works two more. The 08:15 responder and 16:15 arrival overlap until 18:15. One covers the 16:30 and 17:30 half-hour breaks in sequence, including handbacks. The other stays spare. The alternate covers the 18:30 operator break. Repeat every eight hours. This combines the [previous separate relief shifts](no-notice.md#what-the-reserve-has-to-pay) and saves three people in each tested window.

**Why the count holds.** Each assignment prevents another booking from briefing until 31h 45m after shift end. At peak, 26 such intervals overlap in the first test and 35 in the second. The roster meets both bounds. At most 13 independent staff are present together, including briefings. The final handover brings together seven outgoing and eight incoming people. Weekly load peaks at 49 hours including standby. Across 14,400 possible minute starts, 24 hours takes 20–28 people and 48 hours always takes 35. A surprise loss cannot rely on a favorable shift boundary. [Break rules](../trust-safety/f1-roster.md#proposed-rotation) and [rest assumptions](../trust-safety/f1-coverage.md#smallest-change-under-the-existing-rotation) remain proposals.

## Open cases and failure tests

**Prefer independent ownership from receipt.** At 12:31 Thursday stop releases and dispatch, activate relief, Developer and delegate, and assume initial action on both cases by 12:34 against 12:36. Independent credentials, case records, reporting and stop controls must survive the host. If the primary still owns both cases at 12:45, emergency reassignment must work immediately. A two-minute access delay misses **12:46**. Without authorized readers, seal evidence, preserve receipts and retries, escalate immediately and reconcile overdue work first. Never copy cases to the founder.

| Transfer | Scheduled review rounds for both cases | Reader gap with independent owners | Report due Thu 13:31, late if unresolved | Appeal due Fri 12:31, late if unresolved |
|---|---:|---:|---:|---:|
| Fri Feb 19, 12:45 | 96 | 0 min | 23h 14m | 14m |
| Sat Feb 20, 12:45 | 192 | 0 min | 47h 14m | 24h 14m |

At loss verify containment by 12:47 and re-escalate outstanding gaps by 12:50. Keep Help, reporting, blocking, appeals, withdrawal, closure and deletion available. Review every 15 minutes. Escalate unresolved work at each [original deadline](../../../packages/db/operations.ts#L279-L314), or earlier if due. Both deadlines are missed in this prolonged stress test even with coverage. Brief the successor at 12:30, handle the 12:31 review first, offer transfer at 12:40 and verify acceptance by 12:45 and review at 12:46. On failure keep authorized staff, extend funding and remain stopped. [Handover](../trust-safety/coverage-runbook.md#handover--f2-and-f3-proposed)

**Additional failure for Trust & Safety.** Deny Thursday’s 16:00 relief briefing. Defer breaks and retain the incumbent until 18:15. Without replacement, two core responders remain but there is no reserve for six hours until 00:15. The next break also lacks its spare. One additional independent responder booked for that specific 10-hour assignment costs $90 if held or $218 if used, assuming no absence credit. This covers the two affected break blocks only. [Test failed relief and loss after acceptance](../trust-safety/f1-reserve.md#proposed-handover--feb-18).

## Funding and founder time

| Duration | Independent payroll after loss | Incoming briefing | Admin help | Required through takeover | With $754 already used | Over $1,200 |
|---|---:|---:|---:|---:|---:|---:|
| 24h | $4,559.60 | $80 | $0 | **$4,639.60** | $5,393.60 | **$4,193.60** |
| 48h | $9,045.60 | $80 | $40 | **$9,165.60** | $9,919.60 | **$8,719.60** |

**Assumptions.** Each full day costs $4,486 for 94h 45m of duty and briefing at $40/hour and 87h of standby at $8/hour. Convert the remaining 46 minutes of the first hour for three activated staff at $32 extra per hour, adding $73.60 once. The [prior reserves](continuity.md#how-small-can-the-prepaid-amount-be) leave $10.40 at 24h and fall $9.60 short at 48h. The additional failure cover above is optional in this single-host-loss calculation.

**Readiness is separate.** Running this full rotation continuously from Feb 8, including shifts already underway at opening, adds **$47,958.40** before loss. If Shero pays that too, modeled totals reach **$53,352 / $57,878**. These exclude the original host’s payroll, later successor shifts, training, taxes and longer callouts. Full outside staffing sponsorship leaves Shero at $754 with $446 remaining. The [roadmap](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion) requires separate staff funding.

**Founder.** The [existing workload](no-notice.md#founder-time-in-the-week-of-feb-15) reaches 21h 12m / 22h 12m, including rework. Defer 90 minutes of source analysis to Feb 22. In the 48-hour test, assign Friday support one paid hour of nonsensitive reconciliation after support ends, 19:00–20:00. Both finish at **19h 42m of 20**. Without that help the 48-hour test exceeds the weekly limit by 42 minutes. No founder safety shift.

**Verification and handoff.** Run [independent.py](independent.py) with `python3 -B resources/docs/growth-operations/independent.py`. The minute replay checks 9 / 18 breaks and 18 / 36 internal case transfers. The [M22 simulation](../BUILD_STATUS.md#m22--administration-and-operations) and [two eligible identities](../../../packages/db/migrations/042_administration.sql#L28-L37) do not prove cross-host access. Trust & Safety and Developer should demonstrate sole ownership, denied access, protected relief, revoked credentials and [manual restart](../trust-safety/coverage-runbook.md#safe-restart--f4-proposed). Founder and Roadmap should keep the $0 rehearsal pending verified people, protected funds and continued coverage after transfer. No live exercise, provider terms or approval.
