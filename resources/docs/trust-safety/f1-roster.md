# F1 staffing roster for the DC pilot

**February 8–28, 2027, Washington, DC time. Fictional exercise only.** This rotation uses **44 people** and costs **$62,148** in modeled labor. It fills every planned interval on paper. No staff, rates or funding are confirmed. Keep intake and introductions closed.

The rotation covers 63 shifts. Use the [offline schedule check](f1_drill.py) to reproduce the hours and compare the two staffing plans.

## Proposed rotation

Six crews alternate by time of day. Each has seven distinct people. This scenario separates roles to expose their cost. A smaller shared roster would need its own overlap and absence checks. Append the role letter to the crew ID, for example **E1-L** for the first Wednesday evening lead.

| Role codes | People | Assignment |
|---|---:|---|
| L lead, B backup, O duty operator | 18 | Three separate people on duty during service and on call after hours. |
| R safety relief, X alternate operator | 12 | Cover breaks and stand by for one safety absence and one operator absence. |
| E Developer, D escalation delegate | 12 | On call for technical containment and staffing escalations. No automatic case access. |
| S1 and S2 ordinary support | 2 | Alternate daily from 16:00 to 19:00. No access to restricted evidence. |

The Growth & Operations scenario for one batch uses a Tuesday 18:30–20:00 review, Wednesday 17:30 staffing check and release by 18:00. Each offer expires 48 hours after its own release. The founder’s review time is separate from the 44 people.

| February dates | 00:00–08:00 | 08:00–16:00 | 16:00–00:00 | Support | Service hours |
|---|---|---|---|---|---|
| Mon 8, 22 | N1 | D2 | E1 | S1 | 16:00–19:00 |
| Mon 15 | N2 | D1 | E2 | S2 | 16:00–19:00 |
| Tue 9, 23 | N2 | D1 | E2 | S2 | From 16:00 |
| Tue 16 | N1 | D2 | E1 | S1 | From 16:00 |
| **Wed 10, 24** | N1 | D2 | **E1** | S1 | All day |
| **Wed 17** | N2 | D1 | **E2** | S2 | All day |
| Thu 11, 25 | N2 | D1 | E2 | S2 | All day |
| Thu 18 | N1 | D2 | E1 | S1 | All day |
| Fri 12, 26 | N1 | D2 | E1 | S1 | Until 19:00 |
| Fri 19 | N2 | D1 | E2 | S2 | Until 19:00 |
| Sat 13, 27 | N2 | D1 | E2 | S2 | 16:00–19:00 |
| Sat 20 | N1 | D2 | E1 | S1 | 16:00–19:00 |
| Sun 14, 28 | N1 | D2 | E1 | S1 | 16:00–19:00 |
| Sun 21 | N2 | D1 | E2 | S2 | 16:00–19:00 |

**Handover.** Incoming crews join at 23:45, 07:45 and 15:45. The first briefing starts February 7. The remaining 62 changes overlap by 15 minutes. Confirm both responders, pending cases and deadlines. Require acceptance within five minutes or earlier if due, then verify former access ended. Acknowledge the case separately. Follow the [stop and restart rules](coverage-runbook.md#missed-check-in--f2-proposed) on any missed check.

**Breaks.** On each of 27 full duty shifts, R covers the lead then backup, and X covers the operator. Paid 30-minute breaks start 4½, 5½ and 6½ hours into the shift. Each substitute joins 15 minutes early and stays 15 minutes afterward. If already covering an absence, defer that break. A second missing responder leaves no replacement.

**After hours.** Outreach stays off throughout the four weekly 21-hour gaps. Reports and appeals remain open. A Sunday 19:01 report goes to E1-L on February 14 and 28 or E2-L on February 21. Alert the corresponding backup at 19:03 if unclaimed and escalate at 19:06 if still untriaged. On the last Sunday, **no successor is scheduled from March 1 at 00:00**.

## Hours and price assumptions

Fictional rates are **$40 per duty or briefing hour and $8 per standby hour** across all roles. Hours count toward the week in which the shift starts. Each week totals **1,235.5 person-hours and $20,716**, or **3,706.5 person-hours** over three weeks.

| Three-week assignment | Duty hours | Standby hours | Briefing hours | Labor |
|---|---:|---:|---:|---:|
| Lead, backup and operator | 756 | 756 | 47.25 | $38,178 |
| Safety relief and alternate operator | 81 | 927 | 31.50 | $11,916 |
| Developer and delegate | 0 | 1,008 | 31.50 | $9,324 |
| Ordinary support | 63 | 0 | 5.25 | $2,730 |
| **Total** | **900** | **2,691** | **115.50** | **$62,148** |

The [original 756 hours in each category](founder-decisions.md#staffing-and-cost--february-828-2027) cover the three core roles. The expanded roster includes paid breaks, relief, briefing and standby. Each extra person-hour called in from standby adds $32 at these rates. Training, taxes, external advisers, founder time and March coverage remain unpriced. Adding the modeled $780 gives **$62,928** before those exclusions. The [$1,200 ceiling](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion) requires separate funding for paid staff.

## Evidence and remaining decisions

**Synthetic checks completed.** All 2,016 quarter-hour intervals had three distinct core assignments, including 81 break substitutions. No double bookings. Each crew member has 10 or 11 shifts over three weeks, 33 hours maximum per roster week and at least 39 hours 45 minutes between assignments. The checks included all three 48-hour decision windows. They measure scheduled availability only.

**Still pending.** The founder needs to decide whether to fund the rotation, name trained people and cover March. Developer and the safety lead need to demonstrate individual access beyond the [two local responder identities](../../../packages/db/migrations/042_administration.sql#L28-L37), overnight handovers, an unanswered alert and a stop with both responders absent. Standby cannot prove the proposed two-minute stop verification or five-minute response. [F1–F4](coverage-runbook.md#founder-decisions--all-pending), independent review and the product owner’s [release decision](../Shero_Acceptance_Tests.md#release-decision) remain open.
