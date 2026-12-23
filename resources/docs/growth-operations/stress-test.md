# DC Wednesdays · Stress test through March 17, 2027

**Synthetic only · $0 spent · No staffed shifts or live member evidence**

**Keep one Wednesday rehearsal and limit wave 2 to five codes in this scenario.** Missing February 17 increases the number waiting at least 14 days for a first offer from **2 to 12 of 20**. Both runs end with the same two people unserved. Protect review time before adding invitations. More batches alone cannot help those two while they have no reciprocal options.

## What changed

- **Smaller wave.** Model 25 codes then five, reduced from the [seven-code example](schedule.md#recommended-calendar). Eight people first qualify Feb 9, nine Feb 10 and three Feb 16, all at 4 pm DC. One person per wave has no suitable counterpart throughout. Everyone waiting renews before expiry.
- **Slower intake.** Budget 18 minutes per code including failed attempts, up from 12. Hold readiness dates fixed to isolate the workload effect. Further delay could leave fewer eligible pairs at review.
- **Missed batch.** Suppose the backup misses the Feb 17 check at 5:45 pm. Stop before release. Assume two hours without backup and a successful [manual restart review](../trust-safety/coverage-runbook.md#safe-restart--f4-proposed) after relief arrives. No catch-up release, spend or stale delivery. Fresh review starts again the next Tuesday.
- **Fictional choices.** Each successful Wednesday delivers four distinct pairs out of five possible staffed places. One pair accepts Thursday and stays occupied. Three expire Friday after 48 hours and voluntarily reconfirm Monday. No pair repeats. These fixed pairings exercise access and workload without predicting interest or dates.

## Weekly access and waits

Each row is Wednesday at 6 pm DC, just after delivery. **Unserved** means never delivered an offer. **Returning** counts previously served people ready again and still free after this batch. Wait ages are elapsed days and hours among the unserved. The last column includes everyone whose first wait has reached 336 hours, even after delivery.

| Cutoff | First ready to date | Pairs sent | First / repeat recipients | Unserved | Returning | Unserved median / longest | Unserved ≥14d | Ever ≥14d |
|---|---:|---:|---:|---:|---:|---|---:|---:|
| Feb 10 | 17 | 4 | 8 / 0 | 9 | 0 | 2h / 2h | 0 | 0 |
| Feb 17 · stop | 20 | 0 | 0 / 0 | 12 | 6 | 7d 2h / 7d 2h | 0 | 0 |
| Feb 24 | 20 | 4 | 8 / 0 | 4 | 6 | 8d 2h / 14d 2h | 1 | 9 |
| Mar 3 | 20 | 4 | 2 / 6 | 2 | 6 | 18d 2h / 21d 2h | 2 | 12 |
| Mar 10 | 20 | 4 | 0 / 8 | 2 | 4 | 25d 2h / 28d 2h | 2 | 12 |
| Mar 17 | 20 | 4 | 0 / 8 | 2 | 2 | 32d 1h / 35d 1h | 2 | 12 |

**March 17 reconciliation.** Forty deliveries reached 18 distinct people. The [all-entrant median](../../../packages/domain/metrics.ts#L139-L174), counting open waits through cutoff, rose from 7d 2h without the stop to 14d 2h. Of 20 proposals, **16 resolved and four remain open**. At most 20 will resolve by March 19, four short of the [24 target](../Shero_Product_Roadmap.md#6-how-we-will-know-whether-shero-works). Seventeen member windows have matured and three close March 23. No date outcomes were simulated.

## Weekly work, coverage and cash

Weeks begin Monday. Founder hours reserve the full week, including the last week. Staffing hours cover elapsed weeks through **March 17 at 6 pm**. Cash accumulates at each Wednesday release.

| Week of | Wait reviews due · first-offer / returning | Founder h / 20 | Duty / on-call hours needed | Coverage risk | Added cash | Cumulative |
|---|---:|---:|---:|---|---:|---:|
| Feb 8 | 0 / 0 | 19 | 252 / 252 | Only 1 founder hour spare | $8 | $758 |
| Feb 15 | 0 / 0 | 13 | 252 / 252 | Backup absent 2h, batch skipped | $0 | $758 |
| Feb 22 | 9 / 6 | 13 | 252 / 252 | Nine checks just before release | $8 | $766 |
| Mar 1 | 4 / 12 | 13h 10m | 252 / 252 | Peak of 16 checks | $8 | $774 |
| Mar 8 | 2 / 12 | 12h 50m | 252 / 249 | Spring clock change Mar 14 | $8 | $782 |
| Mar 15 | 2 / 10 | 12h 30m | 87 / 111 | Decision coverage extends past cutoff | $8 | $790 |

**Founder.** Reserve 10.5 hours weekly for the batch, coordination, follow-ups, administration and rework, even during a stop. Add intake and ten minutes per review, reserving at least six reviews. Six full weeks total **83.5 hours**. The 57 checks are modeled demand. [Review at 14 days and recheck weekly](../../../packages/db/waits.ts#L18-L31) if no next date was set. [Reconfirmation](../../../packages/db/account.ts) updates `reconfirmed_at` and preserves `waiting_since`, while [closure clears the previous review](../../../packages/db/migrations/027_wait_reviews.sql#L10-L25). On Feb 24, nine first waits cross 14 days at 4 pm. Their 90 minutes consume the entire interval before the 5:30 pm release check. Protect that time and reduce or hold releases if checks run late.

**Trust & Safety.** The [proposed three-role roster](../trust-safety/founder-decisions.md#staffing-and-cost--february-828-2027) needs a lead, backup and operator. Standard weeks have 84 service hours and four 21-hour gaps requiring on-call cover. Through cutoff **1,347 duty and 1,368 on-call hours remain unconfirmed**, before relief, handoff overlap, support or engineering. The missed shift stays in required hours. Protect another **144 duty hours** across the three roles for the final 48-hour decision window through March 19. Prove absence detection, stop, relief and restart before any live invitation.

**Cash.** Start with the [fictional $750 allocation](schedule.md#founder-hours-and-cash) and add $2 per attempted pair. February ends at $766. March adds $24 assuming no renewals. **$790 leaves $410 of $1,200 before staffing**, including only $20 left in infrastructure. A $25 infrastructure renewal would exceed that category by $5. The [ceiling ends February 28](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion). March continuation needs a separate decision. Paid staffing is unfunded. Actual quotes and staffing costs remain unknown.

## Decision and verification

[Compare Friday recovery with a March 24 extension](recovery.md) for the same missed Wednesday, including the proposed Trust & Safety staffing costs.

Seven codes with five newly ready people would raise peak unserved from 12 to 14 and peak weekly reviews from 16 to 18 under the same outage. Restoring 12-minute intake saves three founder hours across both waves but leaves waits unchanged in this fixed-arrival model. **Founder and Roadmap** should defer further volume until coverage is demonstrated and the two isolated waits are reviewed for voluntary changes or a better source. Never pressure anyone to relax a requirement.

Run `python3 -B resources/docs/growth-operations/wednesday.py` from the project root with Python 3.11+ for the [four offline scenarios](wednesday.py). The 24 snapshots were cross-checked against Shero’s [access and resolution calculations](../../../packages/domain/metrics.ts). This is a scheduling exercise. It provides no evidence of real supply, staffing, provider performance or release readiness.
