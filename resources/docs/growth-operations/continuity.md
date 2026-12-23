# Prepaid reserve or backup host for five DC members?

**Keep intake closed.** If the original team can leave, prefer an independently staffed backup host. Pair it with **$4,650 in protected transition funding** only if the current team can reliably stay for 24 hours and the backup already funds all later shifts. A sudden loss of access requires independent coverage already in place. Cash alone cannot make that transfer safe.

**Synthetic scope.** Use the [38-person DC rotation](sponsored.md#cover-all-nine-hours-without-a-spare), two offers, nine extra relief blocks and seven callout hours from Feb 8 through Mar 23, 2027. Keep the [same withdrawal dates](withdrawal.md#when-to-pause). All hours are DC time. These are minimum amounts for this schedule at $40/hour on duty or briefing and $8/hour on standby. No funding, staff, provider terms or release clearance are confirmed.

## What each option protects

| Decision | Prepaid reserve | Backup host |
|---|---|---|
| What must survive withdrawal | Independent control of funds and the existing staff’s access, authority and availability | Independent people, credentials, technical controls and protected payment for every remaining shift |
| Minimum DC labor funding from opening | **$94,122** prepaid if no other money is guaranteed | **$94,122** in combined primary and successor labor, plus up to **$80** for one additional overlap |
| Thursday Feb 18, 13:00 exit | **$68,949.07** left to fund with the same team | **$69,029.07** for a new team, eight immediately and 37 across remaining shifts |
| Principal failure | Staff or system access disappears despite funded payroll | Replacement shares unavailable staff or needs more setup time than the notice allows |
| Shero cash if protected externally | **$754**, leaving **$446** | Same if the host also absorbs readiness fees, transfers and overruns |

**Count remaining labor once.** The original team earns $25,172.93 through Thursday’s cutoff. The backup then needs $68,949.07 of remaining work plus eight 15-minute briefings at $10 each. The combined $94,202 excludes availability before takeover. The $180 for the other client’s incident stays with that program.

| Independent cutoff | Same team | Backup including overlap | Shortfall if Shero pays, same / backup |
|---|---:|---:|---:|
| Feb 17, 18:00 before release | $72,484 | $72,564 | $72,034 / $72,114 |
| Feb 18, 13:00 during decisions | $68,949.07 | $69,029.07 | $68,503.07 / $68,583.07 |
| Mar 1, 00:00 scheduled change | $45,172 | $45,172 | $44,726 / $44,726 |

The canceled batch leaves $450. Otherwise $446 remains. These shortfalls give Shero all remaining cash for comparison. The [roadmap](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion) requires separate labor funding and a new decision for March. The $1,200 ceiling ends Feb 28. It does not renew.

## How small can the prepaid amount be?

Only shorten the reserve when someone else has guaranteed the balance. Assume the primary team keeps working through transition and the incoming team joins 15 minutes before takeover. The table uses the highest cost across every whole-minute start that fits inside the modeled calendar.

| Backup ready to take over in | Current payroll | Protected amount including overlap | Gap after $754 of other costs |
|---|---:|---:|---:|
| 24 hours | $4,570 | **$4,650** | **$4,204** |
| 48 hours | $9,076 | **$9,156** | **$8,710** |

On Thursday a 24-hour delay draws **$4,619.07** including overlap. The backup then funds **$64,410**. Together they cover the same $69,029.07. The original team must still handle the Thursday report and Friday appeal before Friday’s 12:45 briefing. A one-day reserve with no funded successor runs out while support obligations continue.

**Readiness cost matters.** An independently funded host could charge Shero $0. For scale, paying a second roster for every scheduled hour on standby without activating it would add **$68,290** for 7,535 standby hours and 200.25 briefing hours. This sensitivity excludes extra checks. Stop standby billing for any hours converted to replacement duty. No quote, training, emergency activation premium, taxes, renewals or post-Mar 23 costs are included.

## Handover and pause requirements

1. **Before intake.** Verify the reserve can pay staff if the sponsor stops cooperating. Reconcile paid shifts and the protected balance daily. For a backup host, confirm named independent responders, operator, relief, alternate, Developer, delegate and support. Test simultaneous client demand, independent stop controls and access expiry. Keep every planned break covered. If the reserve falls short or a shift is uncertain, pause new work immediately.
2. **At notice.** Freeze intake, reviews for release, offers and outbound dispatch. Keep Help, reporting, appeals, blocking, withdrawal and deletion open. Verify containment within two minutes. Escalate immediately if both responders are lost, otherwise by five minutes for any uncovered role. A payroll change can leave case ownership intact only while authorized people and access continue.
3. **On a host change.** Preserve 15 minutes of staffed overlap. Wednesday’s 17:45 notice and Sunday’s 23:45 notice leave **zero setup minutes** before briefing. Thursday’s 12:30 notice leaves 15 minutes before the 12:45 briefing. For an immediate Thursday transfer, review both urgent cases at 12:46, offer at 12:47 and require acceptance by 12:52 or earlier if due. Verify one owner per case, revoke prior access and retain the 13:31 report and next-day 12:31 appeal deadlines. Follow the [handover and restart procedure](../trust-safety/coverage-runbook.md#handover--f2-and-f3-proposed).
4. **If the transfer fails.** Retain each authorized owner until acceptance or access expiry. Without an authorized reader, keep evidence sealed and receipts available. Escalate through the independent channel and record every miss. [One hour without a reader](withdrawal.md#protect-the-two-urgent-cases) misses four review rounds and leaves the urgent report 14 minutes overdue. Require resolved urgent work, reconciled queues, two confirmed responders and separate lead and operator approval before manual restart.

## Founder time against 20 hours

Keep [15h 12m of ordinary release-week work](sponsored.md#founder-time-and-the-1200-ceiling), including oversight and rework. Add two hours per escalated case, leaving 48 minutes before the funding change. Assume one hour for an already-tested reserve draw and reconciliation. Use the [previous two hours](withdrawal.md#founder-capacity-and-decision) for a backup switch, including the funding check. No founder safety shift.

| Two escalations plus | Demand | Over 20h | Move 90m of nonurgent analysis to Feb 22 |
|---|---:|---:|---:|
| Prepaid draw only | 20h 12m | 12m | **18h 42m** |
| Backup switch including draw | 21h 12m | 1h 12m | **19h 42m** |
| Backup switch takes an extra hour | 22h 12m | 2h 12m | **20h 42m** |

The following week becomes 15h 30m including its Sunday incident. If handover takes an extra hour, remove or delegate at least 42 more minutes of discretionary work before exceeding the cap. Preserve casework, wait reviews and daily financial controls. Initial setup and training hours remain unverified.

**Verification.** Run [continuity.py](continuity.py) with `python3 -B resources/docs/growth-operations/continuity.py`. The [withdrawal ledger](withdrawal.py) covers 63,300 elapsed minutes, including the spring clock change. The comparison checks 61,861 one-day and 60,421 two-day windows. The [current roster](../../../packages/db/migrations/042_administration.sql#L28-L37) permits two safety identities and [handoff selects the other responder](../../../packages/db/operations.ts#L206-L247). No cross-host transfer, access guarantee or price was tested with people.

**Founder and Roadmap.** Keep the $0 rehearsal. Before intake, require proof of separately funded continuity through all remaining shifts and a successor for later cases. Ask Trust & Safety and Developer to demonstrate a missed transfer and sudden loss of host access under the [pending safety decisions](../trust-safety/founder-decisions.md). Keep independent review and owner release approval separate.
