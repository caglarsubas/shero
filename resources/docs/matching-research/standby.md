# Experiment 22 · Tuesday release, standby recovery and single-window access

[Research index](README.md) · [Experiment 19](counterfactual.md) · [Experiment 20](proposal.md) · [Experiment 21](arrival.md) · [Scheduler](../../../scripts/matching-research/standby-schedule.ts) · [Benchmark](../../../scripts/matching-research/benchmark-standby.ts) · [Reproduce](#reproduce-and-verify)

## Decision

**Keep Experiment 22 offline.** The new rule funded a review in every team-week with an affordable, screened single-window case. That guarantee improved access to reviewer time. It did not reliably protect individual offers or meetings over the next four weeks.

Across six synthetic samples, **each policy used 155,606 actual minutes** for setup, outreach and verification. Experiment 22 produced 19 more timely offers and three more timely meetings for single-window members than Experiment 21. It also recorded **63 more people with repeated losses**, 26 fewer timely meetings for later arrivals and 11 fewer recoveries. Across 32 staffing orders in each sample, no order met all requirements against any of the three earlier policies. The same conclusion holds using Experiment 21’s original five requirements.

| Experiment | Teams funded | Repeat loss | Later offers | Later met | One-window offers | One-window met | One-window repeats | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 2,196 | 536 | 439,220 | 100,143 | 202,129 | 38,177 | 201 | 165,884 | 415 |
| 20 · Proposal risk | 2,445 | 325 | 438,537 | 99,936 | 201,787 | 38,091 | 110 | 165,862 | 456 |
| 21 · Later reservations | 2,353 | 332 | 438,651 | 99,981 | 201,811 | 38,093 | 117 | 165,882 | 450 |
| 22 · Tuesday, standby and access guarantees | 2,253 | 395 | 438,556 | 99,955 | 201,830 | 38,096 | 137 | 165,839 | 439 |

The table sums the first assignment in each sample. The 10,240 pools form 2,560 reviewer teams. Teams outside a policy’s funded subset keep ordinary service and are included in the totals. The six samples have different staffing, demand and durations. Summing gives a workload and outcome accounting of this simulation mix. It does not estimate a pilot population rate.

**What counts.** Later arrivals enter after initial intake. Timely offers and meetings count people during the first four weekly decisions after their arrival. A member with a single scheduling window is in the simulation’s constrained group. The groups overlap. A repeat loss means a person missed offers in at least two distinct weeks when ordinary service would have offered an introduction and they had yet to meet. Receiving a substitute offer in the same week avoids a loss. Completed pairs count simulated meetings, including follow-up. Recovery requires an offer on the original claim with the same member, opening week and cause. Ordinary service must have left it open and escalated with at least one absence or week without an eligible partner.

No real member was contacted. This work changes only offline experiments. No simulated result grants permission to share availability or schedule a meeting.

## Policy and limits

### One standby claimant per pool

The [recovery planner](../../../scripts/matching-research/renewal.ts) keeps the original deadlines, contact rules and order. It skips claims with no eligible partner. For the first viable claimant it checks all eligible partners using [Experiment 21’s team calibration](arrival-risk.json), including the earlier individual and future-arrival limits. If every partner fails, it evaluates just the next viable claimant in the same queue. A permitted primary retains priority. A rejected second claimant ends the search.

The planner evaluates both claims before contact. Only the selected proposal can reach the desk. The desk dispatches at most one request per pool per week. An unfunded request, a decline or a missing reply cannot trigger a second contact in that pool. The backup inherits its own original claim and deadline. The planner cannot read an absent person’s private calendar. A request cannot ask a person with a single window to move.

### Minimum access

The rule has two enforceable protections.

1. **A funded review.** Across the four screened pool submissions, guarantee at least one fully funded Monday request involving a single-window claimant or partner whenever one fits. Funding includes setup and verification. A renewal costs seven minutes and coordination costs nine. This is a team-week minimum. Some members will still be waiting if multiple people qualify.
2. **An individual veto.** Reject a proposal if removing both participants would leave another single-window member with zero known compatible partners when they had at least one. Apply this to present people outside the ordinary reference offers, including people temporarily lacking readiness. The [member history](../../../scripts/matching-research/counterfactual-state.ts) excludes people who have departed, completed a meeting or have yet to arrive. The check concerns remaining potential partners. A compatible person may still be unavailable or may decline. Different members may depend on the same remaining person.

The [opening allocator](../../../scripts/matching-research/arrival-reservations.ts) looks for a way to cover the minimum and the existing later-arrival reservation together. One case can cover both. Otherwise it funds two when both full commitments and their setup costs fit the available time. It retains the highest-priority later case that still allows both requirements, favoring the final timely week and then older due dates. If both are individually affordable but cannot be covered together, **the single-window minimum takes priority**. This is a research assumption. Conflicts are counted explicitly.

### Release on Tuesday at 09:00

The Monday opening still admits ordinary requests and can release idle reserved time to an overdue case. At Tuesday’s staffed opening, 24 hours later, the [scheduler](../../../scripts/matching-research/standby-schedule.ts) recomputes the team balance. A visible decline or expired window releases four unspent verification minutes from any previously funded request. Pending responses keep their reservation. Setup and work already performed remain charged. The desk can fund one previously screened, unsent claimant whose deadline has passed, starting with the oldest deadline. It skips expired windows and requires both the setup shift and the full remaining review budget to fit.

Wednesday at 08:00 provides a final check under the same rules. The [reply clock](../../../scripts/matching-research/async-timing.ts) starts at actual dispatch, respects response hours and keeps the original Wednesday 09:00 cutoff. Only timely confirmations that a reviewer verifies before the cutoff can authorize an introduction. A later decline still prevents future reminders. The [reservation audit](../../../scripts/matching-research/standby-audit.ts) independently enumerates feasible protected cases, rebuilds visible releases and checks against [staffing and contact records](../../../scripts/matching-research/shared-audit.ts). No future decline may fund an earlier request.

## Where the time went

In the primary comparison, teams using Experiment 22 recorded 37,087 weeks with at least one screened single-window submission. Of these, 2,367 lacked enough time and **34,720 of 34,720 affordable weeks** received a funded opening request. In 3,641 of those weeks at least one such request led to an approved introduction. Only submitted requests enter this calculation. People with no feasible request or no permission to contact remain in the overall outcomes.

| Sample | Team-weeks with single-window requests | Affordable | Funded | Approved | Conflicts with later access | Tuesday sent | Tuesday approved | Tuesday recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Standard | 5,526 | 5,313 | 5,313 | 635 | 23 | 18 | 1 | 0 |
| Replication | 5,630 | 5,369 | 5,369 | 636 | 21 | 37 | 10 | 1 |
| Busy | 2,573 | 2,504 | 2,504 | 304 | 5 | 14 | 0 | 0 |
| Pressure | 7,001 | 6,248 | 6,248 | 469 | 62 | 37 | 2 | 0 |
| Annual | 11,863 | 11,182 | 11,182 | 1,261 | 54 | 43 | 4 | 0 |
| Annual pressure | 4,494 | 4,104 | 4,104 | 336 | 36 | 20 | 1 | 0 |

Of the 31,006 team-weeks with an affordable later-arrival case, 30,805 had one funded at opening. In the 29,937 weeks with both groups present and individually affordable, a single request covered both 29,607 times. Two separate requests covered both 129 times. The remaining **201 conflicts** are the cost of giving priority to the single-window minimum. The last-option check rejected 5,073 otherwise permitted partner previews. One member can appear in multiple candidate evaluations.

| Path | Cases sent | Approved | Original overdue claims recovered directly |
| --- | ---: | ---: | ---: |
| Standby claimant | 6,602 | 547 | 10 |
| Tuesday release | 169 | 18 | 1 |
| Wednesday release | 75 | 0 | 0 |

After 42,354 first-claimant rejections, 24,301 had a second viable claimant and 7,413 alternatives passed screening. A standby case can also be a Tuesday release, so the rows overlap. Tuesday released 17,852 unspent minutes and Wednesday released another 7,464. The actual work on those new requests was 585 and 235 minutes respectively. Reclaimed time can remain unusable if it is spread across weeks or teams, or no permitted overdue request fits. The policy-wide 439 recoveries also include original requests and later changes in ordinary service.

## Equal workload

The [six holdouts](../../../scripts/matching-research/standby-panels.ts) contain 983,323 entrants during outreach and 179,110 more during follow-up. No member drops out of a denominator because of withdrawal. The first four samples run for 26 weeks of outreach and both annual samples run for 52. Each has eight additional weeks of ordinary service. The busy setting gives reviewers fewer minutes. Pressure adds tight staffing, slower replies, withdrawal and cancellation shocks and disrupted availability. Every policy receives the same underlying potential events. The prior calibration and risk ceilings stay fixed.

Every team starts with 12 minutes and accrues two per active week. Weekly caps, four-week rolling limits and shift calendars remain binding. For the primary comparison, [exact matching of minutes](../../../scripts/matching-research/continuous-workload.ts) uses blocks of 32 teams. Each policy receives the largest jointly attainable spend in its block, up to the least costly full deployment. Selection uses realized costs and a seeded team order. A team follows the chosen rule for its whole trajectory or remains on ordinary service. Only actual work is charged. Automated screening and idle holds cost zero reviewer minutes. This design is retrospective. Replies affect realized cost, so the four funded subsets can differ.

**Pass criteria.** Require fewer people with repeated losses and no reduction in timely later offers, timely later meetings, completed pairs or exact recoveries. Additionally, timely offers and meetings must each hold steady or increase, and repeated losses cannot increase, for single-window members and separately for later single-window members. Each of these six additional conditions is checked independently. The [comparison code](../../../scripts/matching-research/standby-work.ts) reports the original and extended pass counts. The 32 orders reuse the same simulations and measure sensitivity to staffing order. They are not independent samples.

### Two standard samples

Each policy spent exactly **49,250 minutes** in 4,096 pools with 308,017 entrants, including 258,865 later arrivals and 154,312 single-window members. Of those, 129,672 belonged to both groups.

| Experiment | Teams funded | Repeat loss | Later offers | Later met | One-window offers | One-window met | One-window repeats | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 903 | 171 | 139,516 | 34,852 | 68,424 | 14,358 | 55 | 63,093 | 196 |
| 20 · Proposal risk | 993 | 113 | 139,312 | 34,808 | 68,283 | 14,340 | 40 | 63,135 | 209 |
| 21 · Later reservations | 990 | 119 | 139,359 | 34,826 | 68,284 | 14,335 | 42 | 63,133 | 225 |
| 22 · Tuesday, standby and access guarantees | 933 | 140 | 139,339 | 34,818 | 68,288 | 14,338 | 49 | 63,107 | 229 |

Compared with Experiment 21, single-window meetings rose by three. Fifty people gained a timely meeting and 47 lost one. Among later single-window members, 46 gained and 46 lost one. Experiment 22 recovered four more claims in total, with 49 gained and 45 lost. On the same two samples, Experiment 20 had the fewest repeats and Experiment 19 reached the most later arrivals.

### Differences by sample

Each row subtracts the indicated policy from Experiment 22 at the first staffing order. Negative repeat counts are favorable. Negative offer, meeting and recovery counts mean that fewer people or claims were served.

| Sample | Against | Minutes each | Repeats | Later offers | Later met | One-window offers | One-window met | One-window repeats | Pairs met | Recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](standby-standard.json) | 19 | 24,629 | −22 | −83 | −34 | −80 | −19 | −4 | +3 | +11 |
| Standard | 20 | 24,629 | +15 | +18 | −1 | +14 | −2 | +7 | −12 | +15 |
| Standard | 21 | 24,629 | +8 | −6 | −2 | +4 | +1 | +4 | −9 | +2 |
| [Replication](standby-replication.json) | 19 | 24,621 | −9 | −94 | 0 | −56 | −1 | −2 | +11 | +22 |
| Replication | 20 | 24,621 | +12 | +9 | +11 | −9 | 0 | +2 | −16 | +5 |
| Replication | 21 | 24,621 | +13 | −14 | −6 | 0 | +2 | +3 | −17 | +2 |
| [Busy](standby-busy.json) | 19 | 11,737 | −13 | −55 | −19 | −28 | −9 | +1 | −11 | −4 |
| Busy | 20 | 11,737 | 0 | −16 | −11 | −15 | −11 | −1 | −5 | −1 |
| Busy | 21 | 11,737 | +2 | −19 | −4 | −1 | −1 | 0 | −1 | −3 |
| [Pressure](standby-pressure.json) | 19 | 27,063 | 0 | −89 | −24 | −45 | −12 | 0 | −17 | +4 |
| Pressure | 20 | 27,063 | 0 | −48 | 0 | −37 | −7 | 0 | +4 | 0 |
| Pressure | 21 | 27,063 | 0 | −61 | −15 | −32 | −10 | 0 | −6 | +2 |
| [Annual](standby-annual.json) | 19 | 49,586 | −94 | −291 | −85 | −84 | −28 | −55 | −26 | −14 |
| Annual | 20 | 49,586 | +46 | +34 | +14 | +48 | +13 | +20 | −5 | −20 |
| Annual | 21 | 49,586 | +42 | −16 | 0 | +23 | +8 | +14 | −6 | −9 |
| [Annual pressure](standby-annualPressure.json) | 19 | 17,970 | −3 | −52 | −26 | −6 | −12 | −4 | −5 | +5 |
| Annual pressure | 20 | 17,970 | −3 | +22 | +6 | +42 | +12 | −1 | +11 | −16 |
| Annual pressure | 21 | 17,970 | −2 | +21 | +1 | +25 | +3 | −1 | −4 | −5 |

In the annual sample, Experiment 22 had 13 to 42 more repeats than Experiment 21 across the 32 orders. In annual pressure, it recovered one to eleven fewer claims across those orders. The recovery advantage observed when we pooled the two standard samples did not generalize.

### Changes for individuals across all samples

Each cell gives gains / losses against the comparison rule. For repeat loss the first number is people newly affected and the second is people spared. “Both” means later arrivals with a single scheduling window. The table counts each person separately even when gains and losses cancel in the totals.

| Compared with | Repeat loss | Later offered | Later met | One-window offered | One-window met | Both offered | Both met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Experiment 19 | 200 / 341 | 2,261 / 2,925 | 855 / 1,043 | 1,282 / 1,581 | 347 / 428 | 1,259 / 1,536 | 339 / 414 | 225 / 201 |
| Experiment 20 | 135 / 65 | 1,284 / 1,265 | 428 / 409 | 747 / 704 | 179 / 174 | 730 / 696 | 172 / 171 | 129 / 146 |
| Experiment 21 | 123 / 60 | 957 / 1,052 | 329 / 355 | 596 / 577 | 147 / 144 | 578 / 570 | 141 / 141 | 104 / 115 |

For example, 147 single-window members gained a timely meeting and 144 lost one against Experiment 21. The net change of three conceals those losses. Among people in both groups, 141 gained and 141 lost a timely meeting.

## Which changes helped?

On the standard samples, adding all intermediate variants to the [workload comparison](../../../scripts/matching-research/benchmark-proposal.ts) lowers the common spend to 49,180 minutes each. The Wednesday variant reclaims unused verification time from all earlier requests. Each subsequent row adds one change.

| Policy | Repeat loss | Later met | One-window offers | One-window met | Both met | Pairs met | Recovered | Tuesday approvals | Wednesday approvals |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 171 | 34,849 | 68,421 | 14,357 | 11,535 | 63,097 | 201 | 0 | 0 |
| 20 · Proposal risk | 110 | 34,804 | 68,282 | 14,338 | 11,523 | 63,130 | 208 | 0 | 0 |
| 21 · Later reservations | 119 | 34,825 | 68,279 | 14,335 | 11,520 | 63,132 | 223 | 0 | 5 |
| Reclaim across all cases on Wednesday | 119 | 34,823 | 68,285 | 14,334 | 11,519 | 63,130 | 223 | 0 | 5 |
| Add Tuesday release | 119 | 34,822 | 68,286 | 14,333 | 11,518 | 63,131 | 223 | 15 | 0 |
| Add standby | 128 | 34,815 | 68,288 | 14,338 | 11,520 | 63,101 | 218 | 14 | 0 |
| Add single-window minimum | 141 | 34,820 | 68,287 | 14,337 | 11,519 | 63,103 | 217 | 13 | 1 |
| 22 · Add last-option protection | 127 | 34,810 | 68,286 | 14,336 | 11,518 | 63,102 | 224 | 11 | 0 |

At this workload, adding Tuesday release increased approvals after Monday from five to 15. Recoveries stayed at 223. Adding standby increased single-window meetings by five while repeats rose by nine. Adding the last-option veto to the minimum reduced repeats by 14 and increased recoveries by seven. Ten fewer later arrivals met in time. These comparisons include changes in which teams fit the budget.

### Identical teams

The [four-way workload calculation](../../../scripts/matching-research/standby-work.ts) finds the largest subset of teams per block with positive work under every rule and equal aggregate minutes across all four. It enumerates two halves of the block and combines opposite differences in costs, using the pre-drawn order to break ties. Only costs enter this selection. Everyone else keeps ordinary service. In this table and the next, the values follow Experiments **19 / 20 / 21 / 22**.

| Sample | Teams retained | Minutes each | Repeat loss | Later met | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Standard | 133 / 512 | 7,575 | 17 / 15 / 15 / 15 | 17,442 / 17,445 / 17,443 / 17,443 | 7,155 / 7,156 / 7,154 / 7,152 | 31,527 / 31,535 / 31,533 / 31,527 | 26 / 31 / 30 / 26 |
| Replication | 124 / 512 | 6,958 | 27 / 27 / 25 / 23 | 17,147 / 17,145 / 17,153 / 17,146 | 7,073 / 7,066 / 7,067 / 7,069 | 31,434 / 31,451 / 31,458 / 31,446 | 25 / 42 / 41 / 37 |
| Busy | 37 / 256 | 2,010 | 9 / 10 / 9 / 8 | 8,724 / 8,726 / 8,719 / 8,717 | 3,530 / 3,533 / 3,526 / 3,527 | 15,720 / 15,724 / 15,718 / 15,715 | 4 / 5 / 6 / 5 |
| Pressure | 345 / 512 | 20,199 | 3 / 3 / 3 / 3 | 12,842 / 12,832 / 12,834 / 12,828 | 4,483 / 4,487 / 4,485 / 4,483 | 17,587 / 17,578 / 17,578 / 17,578 | 13 / 16 / 16 / 13 |
| Annual | 180 / 512 | 19,850 | 124 / 85 / 86 / 88 | 30,662 / 30,634 / 30,642 / 30,636 | 11,569 / 11,560 / 11,561 / 11,558 | 53,269 / 53,259 / 53,267 / 53,264 | 43 / 53 / 46 / 50 |
| Annual pressure | 0 / 256 | Unavailable | — | — | — | — | — |

Across the standard samples this retains only 257 of 1,024 teams. Repeat losses fall from 40 under Experiment 21 to 38, but recoveries also fall from 71 to 63. Annual pressure has no positive four-way solution within the blocks. Equal staffing and equal realized minutes together can produce a small, selected sample.

### Alternative ways to count work

The combined calculation adds an illustrative 15 minutes for every offered pair, including unsuccessful introductions. The unpaced calculation removes the advance allowance and keeps the other caps. The final row uses every team with the same 65,536-minute allowance. Only this last row permits different actual spending.

| Workload basis | Minutes | Repeat loss | Later met | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Primary | 49,250 each | 171 / 113 / 119 / 140 | 34,852 / 34,808 / 34,826 / 34,818 | 14,358 / 14,340 / 14,335 / 14,338 | 63,093 / 63,135 / 63,133 / 63,107 | 196 / 209 / 225 / 229 |
| Identical teams | 14,533 each | 44 / 42 / 40 / 38 | 34,589 / 34,590 / 34,596 / 34,589 | 14,228 / 14,222 / 14,221 / 14,221 | 62,961 / 62,986 / 62,991 / 62,973 | 51 / 73 / 71 / 63 |
| With ordinary pair reviews | 4,879,817 each | 147 / 103 / 101 / 123 | 34,795 / 34,788 / 34,790 / 34,764 | 14,330 / 14,330 / 14,318 / 14,318 | 63,057 / 63,116 / 63,108 / 63,080 | 199 / 206 / 217 / 211 |
| No advance allowance | 62,383 each | 199 / 153 / 211 / 222 | 34,932 / 34,919 / 34,959 / 34,941 | 14,390 / 14,391 / 14,387 / 14,378 | 63,134 / 63,178 / 63,176 / 63,155 | 271 / 284 / 304 / 302 |
| All teams, equal allowance | 55,608 / 50,197 / 50,742 / 53,576 | 188 / 113 / 119 / 145 | 34,901 / 34,809 / 34,830 / 34,836 | 14,378 / 14,340 / 14,337 / 14,347 | 63,116 / 63,136 / 63,138 / 63,128 | 225 / 210 / 226 / 237 |

With every team funded, Experiment 22 used 2,834 more minutes than Experiment 21. It reached ten more single-window members with timely meetings. That result cannot be attributed to improved allocation at equal cost.

## Next experiment

Keep all three earlier policies. Test whether a second **permitted partner for the same claim** can satisfy both access commitments before moving to another claimant. Give preference to a joint solution only within the original risk limits. Keep one contact sequence per pool and log which otherwise feasible cases a limited budget prevents. Compare the outcome for the people affected by a conflict, along with everyone still waiting after a repeat loss. Count actual recovery against the original claim separately from approvals.

[Experiment 23](joint.md) tests this proposal and compares the resulting offers, meetings and recoveries against Experiments 19–22 at equal reviewer time.

## Reproduce and verify

Use the repository’s Node and pnpm versions and frozen lockfile. The command runs independent groups of whole reviewer teams in parallel. Run the panels sequentially.

```sh
set -eu
for panel in standard replication busy pressure annual annualPressure
do
  pnpm exec tsx scripts/matching-research/benchmark-standby.ts "$panel" |
    cmp - "resources/docs/matching-research/standby-$panel.json"
done
pnpm test tests/matching-standby-*.test.ts
pnpm typecheck
pnpm exec biome lint scripts/matching-research tests/matching-*.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.ts
```

The [candidate tests](../../../tests/matching-standby-candidates.test.ts) check primary priority, opt-outs, single dispatch, stable deadlines and the last remaining partner. The [schedule tests](../../../tests/matching-standby-schedule.test.ts) check both reservation floors against exhaustive feasible choices, the release clock, pending replies, expiry, reclaimed minutes and tampered logs. The [benchmark tests](../../../tests/matching-standby-benchmark.test.ts) compare the four-way calculation with exhaustive subsets, replay a fresh 128-pool block, compare the original rules and reconcile all six reports.
