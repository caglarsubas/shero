# When an independent relief responder misses a shift

**Reserve a 36th trained person for Thursday’s shift, from the 16:00 briefing through Friday 02:15.** That closes the six-hour reserve gap and protects both sets of breaks for **$282 extra** including incident response. Keep intake closed. One booking protects only this shift.

**Synthetic assumptions.** In the [five-member rehearsal](independent.md), the host disappears Thursday Feb 18, 2027 at 12:45 DC time. The independent lead and backup already own separate urgent cases. The 16:15 relief responder misses the 16:00 check. Keep all other shifts fixed. None of the other 34 people can cover this entire assignment within the [rest and shift limits](../trust-safety/f1-coverage.md#smallest-change-under-the-existing-rotation).

## Why six hours of cover falls short

| Relief plan | No reserve between 18:15 and 00:15 | Short of a second relief responder during breaks and handbacks |
|---|---:|---:|
| No replacement | 360 min | 240 min |
| Extend the preceding and following shifts to 12h each | 120 min | 240 min |
| Cover only 18:15–00:15 | 0 min | 240 min |
| Start briefing five minutes late | 0 min | 5 min |
| Release at 00:15 | 0 min | 120 min |
| **Brief at 16:00 and retain through 02:15** | **0 min** | **0 min** |

The two case owners remain available if breaks are deferred. The unprotected six hours contain 24 urgent reviews. A reserve shortage alone does not establish a missed review.

1. **16:00.** Keep intake, offers and dispatch stopped. Record the absence, activate the prebooked substitute and verify individual access, independence and conflicts. The operator and Developer recheck containment by 16:02. Escalate gaps to the delegate by 16:05. Current owners handle the 16:01 review. [Missed check procedure](../trust-safety/coverage-runbook.md#missed-check-in--f2-proposed)
2. **16:15–18:15.** Confirm readiness after the full briefing. The incumbent covers the 16:30 and 17:30 breaks. The replacement stays spare, then becomes the sole reserve until 00:15. Continue checks every 15 minutes. If access fails or the substitute is late, defer breaks, secure qualified cover and record the gap.
3. **00:00–02:15.** Brief the next responder at midnight and count them only after confirmation at 00:15. The replacement covers the 00:30 and 01:30 breaks in sequence with the newcomer spare. Verify accepted handbacks by 01:15 and 02:15 and the next review at 02:16. On failure escalate immediately and secure continued authorized coverage. [Relief failure drill](../trust-safety/f1-reserve.md#proposed-handover--feb-18)

## Coverage and open cases

| Transfer at 12:45 | Staff who work after loss | Breaks / internal case transfers | Reviews of both cases | Reader / reserve gap | Report overdue | Appeal overdue |
|---|---:|---:|---:|---:|---:|---:|
| Fri Feb 19 · 24h | 26 | 9 / 18 | 96 | 0 / 0 min | 23h 14m | 14m |
| Sat Feb 20 · 48h | 35 | 18 / 36 | 192 | 0 / 0 min | 47h 14m | 24h 14m |

The replacement takes the absentee’s place. Both cases stay open deliberately, so **both deadlines are missed despite staffed reviews**. Escalate the report at Thursday 13:31 and the appeal at Friday 12:31, or earlier if due. Keep [original clocks](../../../packages/db/operations.ts#L279-L314), one authorized owner per case and working Help, reporting, blocking, appeals and account controls. At final transfer brief at 12:30, review at 12:31 before offering at 12:40 and require acceptance by 12:45. Check again at 12:46. [Handover and restart](../trust-safety/coverage-runbook.md#handover--f2-and-f3-proposed)

## Costs against $1,200

| Protection | Added cost | Total staffing after loss | With $754 already used | Over ceiling |
|---|---:|---:|---:|---:|
| Thursday shift · 24h | $282 | $4,921.60 | $5,675.60 | **$4,475.60** |
| Thursday shift · 48h | $282 | $9,447.60 | $10,201.60 | **$9,001.60** |
| Any one of three arrivals · 24h | $462 | $5,101.60 | $5,855.60 | $4,655.60 |
| Any one of six arrivals · 48h | $732 | $9,897.60 | $10,651.60 | $9,451.60 |

**Price assumptions.** Add 4¼ duty and briefing hours at $40 plus six standby hours at $8, or **$218**. Budget another **$64** for one hour each of Developer and delegate response above standby. Assume no absence refund. The [base](independent.md#funding-and-founder-time) includes successor briefing and Friday admin help where needed. Separately, continuous readiness before loss costs $47,958.40. Including that, the Thursday fix brings Shero’s modeled totals to $53,634 / $58,160 before primary and later successor payroll.

**If the missing shift is unknown**, reserve a different alternate for each upcoming start. Their assignments and required rest overlap. That means 38 / 41 people booked across the rotation. Charge one activation and $90 per unused booking, including full commitments crossing transfer. If a sponsor covers all baseline staffing and readiness, Shero’s $754 plus the Thursday fix reaches $1,036. Protecting every start reaches $1,216 / $1,486. To fit arithmetically, unused bookings would have to average at most $82 / $32.80. The [roadmap](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion) requires separate staffing funds.

**Founder time.** Allow 15 minutes for the absence and invoice review. Weekly demand rises to 21h 27m / 22h 27m. Move 90 minutes of source analysis to Feb 22. For 48 hours, retain the $40 Friday admin hour after support closes. Both tests reach **19h 57m of 20**. A 30-minute review would exceed the limit by 12 minutes. The founder covers no safety role.

**Verification and decisions.** Run [relief.py](relief.py) with `python3 -B resources/docs/growth-operations/relief.py`. It checks 601 release times and replays each single missed arrival. Trust & Safety and Developer should demonstrate late access, a failed midnight transfer, case permissions and [manual restart](../trust-safety/coverage-runbook.md#safe-restart--f4-proposed). Founder and Roadmap should retain the $0 rehearsal pending protected staffing and funding. No people, availability, provider pricing or live controls are verified.
