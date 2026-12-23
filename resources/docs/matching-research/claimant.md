# Experiment 24 · Protecting the original claimant when changing partners

[Research index](README.md) · [Experiment 19](counterfactual.md) · [Experiment 20](proposal.md) · [Experiment 21](arrival.md) · [Experiment 22](standby.md) · [Experiment 23](joint.md) · [Decision rule](../../../scripts/matching-research/claimant-control.ts) · [Benchmark](../../../scripts/matching-research/benchmark-claimant.ts) · [Reproduce](#reproduce-and-verify)

## Decision

**Keep the new rule offline.** For every substitution, the replacement stayed in the original partner’s predicted benefit band, within 0.05 ranking points, and preserved or increased the original claimant’s forecast chance of an offer at all four horizons. The rule also retained every originally funded claimant. These checks narrowed the choices substantially. They could not prevent every loss in the simulation.

In 10,240 fresh synthetic pools, the six policies each used **154,411 reviewer minutes**. Compared with Experiment 23, Experiment 24 recovered **23 more overdue claims** and **20 more later arrivals met within four weeks**. The number of single-window members meeting in time stayed at 38,023. Seven fewer people suffered repeated losses. That last result reversed when we held the funded teams fixed.

| Experiment | Funded teams | Repeat loss | Still waiting | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 2,180 | 522 | 171 | 438,402 | 99,942 | 201,210 | 38,077 | 165,932 | 350 |
| 20 · Proposal risk | 2,427 | 273 | 102 | 437,794 | 99,755 | 200,936 | 37,988 | 166,000 | 421 |
| 21 · Later reservations | 2,338 | 329 | 116 | 437,891 | 99,762 | 200,980 | 37,995 | 165,990 | 426 |
| 22 · Tuesday release and minimum access | 2,229 | 330 | 131 | 437,928 | 99,783 | 201,057 | 38,029 | 165,959 | 398 |
| 23 · Joint allocation | 2,230 | 341 | 130 | 437,929 | 99,762 | 201,045 | 38,023 | 165,943 | 372 |
| 24 · Claimant protection | 2,230 | 334 | 130 | 437,968 | 99,782 | 201,074 | 38,023 | 165,948 | 395 |

The primary result sums the first seeded staffing order in each of six samples. All teams remain in the totals, including those receiving ordinary service. Experiment 19 reached the most people in both access groups, Experiment 20 had the fewest repeated losses and the most completed pairs, and Experiment 21 recovered the most overdue claims. Experiment 24 missed the joint requirements against at least one comparator in all 192 sample and staffing-order combinations. The orders reuse simulated histories. No live matching rule changed and nobody was contacted.

## How substitutions are screened

Suppose two partners pass all eligibility and safety checks. The first has a benefit score of 30 and the second scores 29.98. If the replacement raises the four-decision recovery estimate from 40% to 42% but lowers this week’s estimate from 10% to 9%, the planner keeps the original partner. The claimant could be at their last timely review this week.

1. **Identify the original plan.** For each opening, take the first permitted claimant in each pool under [Experiment 22](standby.md#policy-and-limits), including its one standby option. The reference partner is the highest-ranked permitted choice for that claimant. Reconstruct the reviewer allocation using those first choices, this week’s actual budget and this policy’s history. Keep every funded claim, including flexible claimants outside their first four weeks. Preserve every protected partner from that plan.
2. **Compare benefit.** Retain the [earlier ranking](../../../scripts/matching-research/proposal-model.ts), which includes a 20-point priority bonus and a continuous score for changes in meetings, recoveries and access risk. Require the same priority band and a score difference of at most 0.05. This is an experimental tolerance in ranking points chosen before the comparison. It has no percentage interpretation.
3. **Protect the individual.** Estimate the chance that an offer closes this specific claim if the team funds it with each partner. Reject any decrease this week, by next week, within four weekly decisions or by observation end. The first two checks cover the remaining two-round deadline when it has yet to pass. For overdue claims they still protect immediate recovery. These clock readings start at the decision. Timely member outcomes below start at arrival.
4. **Search again.** The [joint solver](../../../scripts/matching-research/joint-allocation.ts) filters before discarding otherwise equivalent choices. If one option fails, a lower-ranked admissible choice can still qualify. It prefers covering both groups, then reaching more protected people, keeping the earlier priority and tie rules. An equal-access outcome leaves the reference plan intact.
5. **Dispatch once.** Keep [eligibility, permission and availability checks](../../../scripts/matching-research/renewal.ts), [team risk limits](../../../scripts/matching-research/arrival-risk.ts), the single-window last-option veto and the existing [review and release calendar](standby.md#release-on-tuesday-at-0900). A different partner never starts another contact sequence. Renewal commits seven minutes and coordination nine, including verification. Pending requests keep their reservations. Screening cannot see future replies.

The incumbent protection applies to a single opening. Two policies can reach different openings after earlier decisions change availability, claims or actual minutes spent.

## Estimating the claimant’s recovery probability

The previous model estimates whether the total number of recoveries across four pools rises or falls. That signal alone cannot say whether the person requesting this review receives an offer. The [new model](../../../scripts/matching-research/claimant-model.ts) estimates a separate probability for each permitted partner and the original claim.

The [training simulator](../../../scripts/matching-research/claimant-sample.ts) chooses randomly among eligible partners for a funded claim when the first partner has no protected place. It keeps the claimant, setup requirement, dispatch order and other funded cases fixed at the opening. It uses the same permission and safety screens as the benchmark. Teams simulate either the advance allowance or ordinary staffing caps, with a 75% draw probability for the allowance. Randomization applies only to synthetic model-development data.

Each observation is a funded review. The [claim ledger](../../../scripts/matching-research/recovery-obligations.ts) records the original person and opening week. A subsequent claim for the same person cannot count. Only an offer on that original record is a recovery. An unanswered request, a withdrawal or an open claim at the end contributes no recovery. A meeting is a separate outcome.

The [fit](../../../scripts/matching-research/benchmark-claimant-fit.ts) uses four regularized logistic models with a penalty of four. Each estimates the conditional probability of the first offer in its interval among claims without a previous offer. A separate sample calibrates each interval with a monotone Platt fit. Combining the remaining probabilities of no offer gives cumulative forecasts that cannot decrease over time. Features include the observed claim age, current permitted windows, who would need to move, partner and claimant flexibility, known reciprocal fit, staffing and earlier risk estimates. No future replies, outcome records or member identifiers enter the model.

### Held-out calibration

[Model coefficients and validation results](claimant-fit.json) cover 10,240 training pools with 62,366 funded reviews, 3,840 calibration pools with 23,399 reviews and 3,840 validation pools with 23,267 reviews. All three sets use distinct teams and precede the six decision samples. The last three columns cover the 780 validation reviews randomly assigned a different partner.

| Recovery horizon | Predicted | Observed | Constant Brier | Raw Brier | Calibrated Brier | Alternative predicted | Alternative observed | Alternative Brier |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Decision week | 8.77% | 8.84% | 0.080592 | 0.078474 | 0.078472 | 8.74% | 8.46% | 0.076585 |
| Through next week | 21.48% | 21.39% | 0.168153 | 0.160886 | 0.160940 | 21.24% | 22.31% | 0.170055 |
| Through four decisions | 39.87% | 40.10% | 0.240190 | 0.223302 | 0.223322 | 40.41% | 40.13% | 0.230540 |
| Through end of follow-up | 66.61% | 66.79% | 0.221813 | 0.202303 | 0.202284 | 68.68% | 69.23% | 0.197906 |

Lower Brier scores mean smaller squared probability errors. The constant uses the corresponding training recovery rate. The calibrated estimates beat the constant at all horizons. Calibration changed the raw Brier scores little and increased them slightly at two intermediate horizons.

After observing that no extra review places went to single-window members, we separated validation by replacement partner flexibility. Among 538 reviews involving a single-window replacement, the four-decision forecast was 39.45% and the observed rate was 38.48%. Among 242 involving a flexible replacement, the figures were 42.54% and 43.80%. Those groups also differ in claim and scheduling circumstances. This exploratory check does not establish that schedule flexibility caused the gap or that forecasts are accurate for each substitution.

## Which substitutions survived?

The [benchmark](../../../scripts/matching-research/claimant-panels.ts) also runs the unrestricted solver on each Experiment 24 opening before binding the guarded choice. The following screen counts apply to those same openings. They can differ from Experiment 23 running its own history.

| Sample | Unrestricted | Lower band | Wide difference | Lower forecast only | Pass both | Actually selected | Gained by week four | Lost by week four |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Standard | 564 | 95 | 40 | 402 | 27 | 34 | 5 | 1 |
| Replication | 565 | 89 | 47 | 413 | 16 | 21 | 0 | 1 |
| Busy | 263 | 53 | 28 | 176 | 6 | 8 | 0 | 0 |
| Pressure | 204 | 72 | 0 | 116 | 16 | 21 | 1 | 0 |
| Annual | 701 | 100 | 9 | 576 | 16 | 19 | 1 | 2 |
| Annual pressure | 113 | 35 | 0 | 71 | 7 | 9 | 0 | 0 |

Of 2,410 substitutions the earlier solver would have chosen on these histories, 444 crossed into the lower band, 124 more exceeded the 0.05 tolerance and 1,754 more reduced recovery probability. **88 cleared both checks.** The guarded solver searched all permitted choices again, so a different eligible alternative could replace a rejected one. It ultimately chose **112 substitutions**. All passed both checks. Twelve led to approved introductions, one to a meeting that week and one directly recovered a qualifying overdue claim.

The rule retained all 43,802 originally funded claims and removed zero protected review places. Across openings it added 113 protected places, all for later arrivals. None of the additions involved single-window members. The number of team-weeks covering both groups rose from 29,423 to 29,449. In 193 weeks each group could be covered separately with the original partners but both could not fit together. Alternatives could cover both on time alone in 89 of those weeks. After enforcing the commitments and new checks, **no initial conflict was resolved**. The 26 extra weeks covering both groups came from openings where an alternative introduced coverage missing from the affordable first choices.

## Did the claimant recover?

For each selected substitution, a [separate replay](../../../scripts/matching-research/claimant-probe.ts) restores the first eligible partner for that claim alone. It verifies the original person, opening, cause, partners and decision-time forecasts and keeps the funded requests, order and setup costs fixed. It then lets replies, subsequent decisions and spending evolve on the same simulation tape. The decision rule never reads these replays.

| Experiment | Horizon | Forecast with original | Forecast with replacement | Recovered with original | Recovered with replacement | Gained | Lost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 23 | Decision week | 13.28% | 7.65% | 303 | 154 | 104 | 253 |
| 23 | Through next week | 26.17% | 20.13% | 616 | 502 | 88 | 202 |
| 23 | Through four decisions | 45.17% | 40.16% | 1,111 | 1,040 | 64 | 135 |
| 23 | Through end of follow-up | 73.22% | 70.65% | 1,757 | 1,718 | 29 | 68 |
| 24 | Decision week | 12.41% | 12.84% | 8 | 12 | 9 | 5 |
| 24 | Through next week | 24.68% | 25.60% | 23 | 26 | 8 | 5 |
| 24 | Through four decisions | 42.76% | 44.04% | 44 | 47 | 7 | 4 |
| 24 | Through end of follow-up | 69.85% | 71.87% | 74 | 76 | 5 | 3 |

The original claimant gained recovery within four decisions in seven of Experiment 24’s 112 substitutions and lost it in four. At observation end, five gained recovery and three lost it. The [replay for team 441240](../../../tests/matching-claimant-benchmark.test.ts) shows why the time window matters. A single-window member had an overdue claim after a no-show. Changing to a more recent arrival raised the predicted four-decision recovery probability from **38.81% to 39.76%**. The renewal with that partner was incomplete. The original partner would have yielded an offer that week. With the change, the claimant waited four more weeks. Counting only eventual recovery hides that delay.

Experiments 23 and 24 substitute in different cases. The counts of losses reflect both how often each policy intervenes and which claims it selects. A comparison of the two percentages alone cannot identify a causal effect. These local comparisons can also change subsequent workload. Summing changes in the individual branches produced seven extra minutes for Experiment 24. Only the full policy comparison fixes actual total spending.

### The three people involved

For each individual replay we also count changes in timely first offers and meetings measured from each person’s own arrival. Someone may have passed that deadline before the attempted substitution. One person can appear in more than one replay.

| Policy | Role | Timely offers gained | Timely offers lost | Timely meetings gained | Timely meetings lost |
| --- | ---: | ---: | ---: | ---: | ---: |
| 23 | Claimant | 44 | 115 | 14 | 32 |
| 23 | Original partner | 0 | 0 | 0 | 0 |
| 23 | Replacement partner | 42 | 1 | 12 | 2 |
| 24 | Claimant | 5 | 1 | 1 | 0 |
| 24 | Original partner | 0 | 0 | 0 | 0 |
| 24 | Replacement partner | 8 | 0 | 1 | 0 |

We also checked whether each of the three people had already met by the substitution week or received any offer in the following three weeks. Experiment 24 had three gains and one loss by this measure. This measure of subsequent opportunity is separate from the status of the original claim.

## Equal workload

The [six decision samples](../../../scripts/matching-research/claimant-panels.ts) follow 2,560 teams of four pools each. They contain 982,783 entrants during active outreach, including 859,903 later arrivals and 491,534 single-window members. The two groups overlap for 429,781 people. A further 180,218 entered during follow-up. The four shorter samples run 26 active weeks, the annual samples 52, each with another eight weeks of ordinary service. Busy reduces available staffing. Pressure adds slower responses, disrupted availability, withdrawals and cancellations. Each policy sees the same potential events.

Each team starts with 12 minutes and accrues two per active week. Shift, weekly and rolling limits remain binding. The [primary comparison](../../../scripts/matching-research/continuous-workload.ts) finds the largest common spend attainable by all six policies in each block of 32 teams. A seeded order selects whole team histories using actual setup, outreach and verification time. Automated screening and unused reservations consume no reviewer minutes. Because replies affect actual costs, this retrospective comparison can fund different teams at the same total spend. Teams outside the funded subset receive ordinary service.

**What the outcomes count**

- Timely offers and meetings count people during their first four weekly decisions after arrival, including those who later withdraw. Completed pairs include follow-up.
- A [repeat loss](../../../scripts/matching-research/continuous-impact.ts) counts a person missing offers in at least two different weeks in which ordinary service would have offered them a partner and they had yet to meet. Another offer in the same week prevents a loss. “Still waiting” counts people without a later offer after their last repeat loss.
- **Claims recovered** applies to 48,361 [specific escalated claims](../../../scripts/matching-research/continuous-panels.ts) that ordinary service left open after an absence or a week with no eligible partner. Recovery requires an offer on the same person, opening week and cause. The probability model covers every funded claim, since the planner cannot know at decision time which ones ordinary service would leave open.
- The [eleven pass conditions](../../../scripts/matching-research/standby-work.ts) require strictly fewer people with repeated losses while maintaining timely offers and meetings for later arrivals, completed pairs and exact recoveries. Timely offers and meetings must also hold steady or increase and repeated losses cannot increase for single-window members and separately for those in both groups.

### The two standard samples

The two standard samples together contain 4,096 pools. Each policy used 49,350 minutes across them.

| Experiment | Funded teams | Repeat loss | Still waiting | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 904 | 176 | 73 | 138,818 | 34,387 | 67,951 | 14,221 | 62,951 | 180 |
| 20 · Proposal risk | 995 | 111 | 44 | 138,641 | 34,343 | 67,859 | 14,196 | 62,979 | 196 |
| 21 · Later reservations | 988 | 123 | 45 | 138,685 | 34,335 | 67,867 | 14,190 | 62,978 | 204 |
| 22 · Tuesday release and minimum access | 930 | 134 | 54 | 138,679 | 34,354 | 67,899 | 14,217 | 62,974 | 199 |
| 23 · Joint allocation | 932 | 131 | 54 | 138,693 | 34,341 | 67,904 | 14,212 | 62,976 | 190 |
| 24 · Claimant protection | 931 | 140 | 56 | 138,701 | 34,354 | 67,903 | 14,215 | 62,966 | 200 |

### Results by sample

Differences below are Experiment 24 minus Experiment 23 for the first seeded staffing order. The linked files include all policies, alternative workload definitions, paired block statistics and ranges over 32 staffing orders.

| Sample and results | Minutes each | Repeat loss | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered | Orders passing vs 23 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](claimant-standard.json) | 24,622 | +4 | +14 | +8 | −1 | −1 | −7 | +2 | 0 / 32 |
| [Replication](claimant-replication.json) | 24,728 | +5 | −6 | +5 | 0 | +4 | −3 | +8 | 0 / 32 |
| [Busy](claimant-busy.json) | 11,428 | −6 | −3 | −4 | −4 | −5 | −1 | −1 | 0 / 32 |
| [Pressure](claimant-pressure.json) | 26,403 | 0 | +21 | +7 | +12 | +2 | +5 | 0 | 0 / 32 |
| [Annual](claimant-annual.json) | 49,246 | −10 | +11 | +4 | +16 | −1 | +10 | +10 | 2 / 32 |
| [Annual pressure](claimant-annualPressure.json) | 17,984 | 0 | +2 | 0 | +6 | +1 | +1 | +4 | 0 / 32 |

Experiment 24 met every condition against Experiment 23 in two annual orders and against Experiment 21 in seven busy orders. It never passed against Experiments 19, 20 or 22. In replication, repeat losses increased by one to 15 against Experiment 23 in all 32 orders. In the annual sample the change ranged from 19 fewer to 17 more. Overdue recoveries in the annual sample increased by two to 24 across those orders.

### Individual gains and losses

For each comparison, cells show the number gaining / losing the outcome. For repeat loss the first number counts people newly affected and the second counts people spared. “Both” means later arrivals with a single scheduling window.

| Compared with | Repeat loss | Later offered | Later met | One-window offered | One-window met | Both offered | Both met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Experiment 19 | 183 / 371 | 2,508 / 2,942 | 905 / 1,065 | 1,441 / 1,577 | 360 / 414 | 1,413 / 1,533 | 353 / 404 | 222 / 177 |
| Experiment 20 | 144 / 83 | 1,406 / 1,232 | 482 / 455 | 799 / 661 | 212 / 177 | 780 / 652 | 207 / 170 | 117 / 143 |
| Experiment 21 | 110 / 105 | 1,130 / 1,053 | 400 / 380 | 658 / 564 | 182 / 154 | 642 / 552 | 178 / 145 | 102 / 133 |
| Experiment 22 | 7 / 3 | 79 / 39 | 20 / 21 | 38 / 21 | 6 / 12 | 37 / 21 | 6 / 12 | 5 / 8 |
| Experiment 23 | 33 / 40 | 411 / 372 | 147 / 127 | 235 / 206 | 58 / 58 | 233 / 205 | 58 / 56 | 62 / 39 |

Against Experiment 23, 147 later arrivals gained a timely meeting and 127 lost one. The unchanged total for single-window meetings hides 58 gains and 58 losses. Across everyone, 62 original overdue claims gained recovery and 39 lost it.

| Experiment | One-window repeats | Both offered | Both met | Both repeats | Repeats during follow-up |
| --- | ---: | ---: | ---: | ---: | ---: |
| 19 | 211 | 170,848 | 31,929 | 204 | 38 |
| 20 | 120 | 170,600 | 31,841 | 117 | 31 |
| 21 | 147 | 170,638 | 31,845 | 144 | 35 |
| 22 | 148 | 170,712 | 31,884 | 144 | 35 |
| 23 | 154 | 170,700 | 31,876 | 150 | 27 |
| 24 | 149 | 170,728 | 31,878 | 145 | 34 |

The last column tracks people entering during follow-up, whose observation time varies. The other columns use people who entered during active outreach.

## Which safeguard mattered?

Including the intermediate policies reduces the common spend to 154,296 minutes each. Each variant after Experiment 23 retains all funded claims. The benefit and recovery variants independently add one of the two screens before the final row combines them.

| Policy | Substitutions | Lower band | Lower recovery forecast | Added protected places | Repeat loss | Later met | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 22 · First choice | — | — | — | — | 329 | 99,779 | 38,027 | 165,955 | 397 |
| 23 · Joint allocation | 2,416 | 452 | 2,325 | 2,422 | 344 | 99,768 | 38,027 | 165,946 | 372 |
| Keep every funded claimant | 2,416 | 453 | 2,325 | 2,417 | 347 | 99,766 | 38,026 | 165,943 | 372 |
| Keep claimants and limit the benefit difference | 1,874 | 0 | 1,779 | 1,875 | 343 | 99,784 | 38,025 | 165,949 | 381 |
| Keep claimants and apply the probability floor | 128 | 16 | 0 | 129 | 333 | 99,782 | 38,023 | 165,948 | 395 |
| 24 · Apply both restrictions after retaining claimants | 112 | 0 | 0 | 113 | 334 | 99,783 | 38,023 | 165,949 | 395 |

Keeping every funded claim alone left substitutions unchanged in count. The benefit screen alone still allowed 1,779 substitutions with a lower individual recovery estimate at one or more horizons. The probability floor alone reduced substitutions to 128, including 16 changes to a lower benefit band. Adding the benefit limit removed those lower-band changes and kept the same number of recovered overdue claims.

### Identical teams

To check whether the selection of funded teams mattered, we [matched actual minutes and team identities](../../../scripts/matching-research/standby-work.ts). The strict six-policy comparison uses the largest feasible subset in each block, with seeded tie breaking. It retained 672 teams across five samples at **45,401 minutes per policy**. Annual pressure had no nonempty matching subset. On those teams, Experiment 24 recovered three more original claims than Experiment 23 but had two more people with repeated losses.

A second check matches Experiment 24 separately to each previous policy. Each row has its own funded subset and spend. The numbers are differences from the policy in the first column.

| Compared with | Samples | Same teams | Minutes each | Repeat loss | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Experiment 19 | 6 | 2,078 | 148,947 | −98 | −319 | −133 | −96 | −43 | −21 | +48 |
| Experiment 20 | 5 | 1,333 | 87,139 | +26 | +1 | −17 | +23 | +3 | −38 | −34 |
| Experiment 21 | 6 | 1,546 | 107,573 | −5 | −69 | −29 | −14 | +9 | −64 | −34 |
| Experiment 22 | 6 | 2,543 | 178,114 | 0 | +5 | +1 | +1 | +1 | −1 | 0 |
| Experiment 23 | 6 | 2,368 | 165,578 | +13 | +4 | +13 | 0 | +4 | −3 | +14 |

The comparison with Experiment 23 retained 2,368 teams at 165,578 minutes each. It still produced 14 additional overdue recoveries and 13 additional timely meetings for later arrivals, but **13 more people experienced repeated losses**. Against Experiment 22 on 2,543 identical teams, repeat losses and overdue recoveries tied. None of the pairwise samples met all requirements. Matching on realized cost selects particular trajectories, so these comparisons also have limits.

### Other ways to count work

Values in each cell follow the order **19 / 20 / 21 / 22 / 23 / 24**. The first row summarizes the strict six-policy check. The second includes an illustrative 15 minutes per ordinary pair offered. The third removes the advance allowance while preserving staffing and rolling caps. The last gives all 2,560 teams the same advance allowance totaling 203,776 minutes per policy. Actual minutes used differ in that last row.

| Workload basis | Minutes | Repeat loss | Later met | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Identical teams, five feasible samples | 45,401 each | 119 / 73 / 88 / 111 / 109 / 111 | 86,459 / 86,429 / 86,432 / 86,434 / 86,424 / 86,434 | 33,684 / 33,670 / 33,668 / 33,678 / 33,674 / 33,678 | 149,683 / 149,701 / 149,716 / 149,674 / 149,666 / 149,674 | 84 / 111 / 117 / 100 / 97 / 100 |
| Including routine pair reviews | 13,654,671 each | 427 / 241 / 308 / 313 / 303 / 306 | 99,819 / 99,721 / 99,707 / 99,690 / 99,647 / 99,683 | 38,041 / 37,976 / 37,975 / 37,998 / 37,982 / 37,995 | 165,872 / 165,982 / 165,950 / 165,905 / 165,860 / 165,898 | 327 / 423 / 418 / 390 / 360 / 385 |
| No advance allowance | 229,046 each | 585 / 405 / 498 / 512 / 476 / 519 | 100,331 / 100,125 / 100,206 / 100,226 / 100,189 / 100,227 | 38,232 / 38,163 / 38,164 / 38,178 / 38,163 / 38,171 | 166,186 / 166,196 / 166,217 / 166,214 / 166,178 / 166,207 | 542 / 552 / 552 / 550 / 504 / 553 |
| All teams, equal allowance | 183,476 / 161,851 / 171,750 / 179,191 / 178,910 / 179,201 | 579 / 288 / 351 / 394 / 370 / 394 | 100,121 / 99,783 / 99,833 / 99,868 / 99,845 / 99,865 | 38,147 / 38,008 / 38,026 / 38,080 / 38,071 / 38,080 | 166,035 / 166,017 / 166,043 / 166,004 / 166,003 / 166,001 | 424 / 435 / 445 / 444 / 413 / 443 |

## Next experiment

Keep the individual protections and test a model of the **difference in recovery between two eligible partners for the same claim**. Use paired training replays on fresh teams, separate from the decision samples. Check the sign and size of predicted changes for single-window and flexible replacements separately. Compare the model with the current probability floor and Experiment 22’s first-choice rule. Measure whether extra single-window reviews lead to timely offers and meetings while maintaining original-claim recovery and reducing repeated losses on the same teams at equal workload.

[Experiment 25](paired.md) tests this paired comparison with separate calibration by claimant and replacement schedule, then compares all seven policies at equal reviewer workload.

## Reproduce and verify

Use the repository’s Node and pnpm versions and frozen lockfile. The first command reproduces the model, calibration and validation report. The benchmark reads the checked-in model. Each sample runs independent groups of whole teams in parallel.

```sh
set -eu
pnpm exec tsx scripts/matching-research/benchmark-claimant-fit.ts |
  cmp - resources/docs/matching-research/claimant-fit.json
for panel in standard replication busy pressure annual annualPressure
do
  pnpm exec tsx scripts/matching-research/benchmark-claimant.ts "$panel" |
    cmp - "resources/docs/matching-research/claimant-$panel.json"
done
pnpm test tests/matching-claimant-*.test.ts
pnpm typecheck
pnpm exec biome lint scripts/matching-research tests/matching-*.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.ts
```

[Model tests](../../../tests/matching-claimant-model.test.ts) check claim identity, withdrawals, intervals, cumulative probabilities, randomization and sample separation. [Decision tests](../../../tests/matching-claimant-control.test.ts) check the band and tolerance boundaries, tiny probability declines, missing predictions, funded claims and alternate choices after a veto. [Benchmark tests](../../../tests/matching-claimant-benchmark.test.ts) check the six-way cost calculation against exhaustive search, replay a full block, reconcile individual outcomes and verify the five earlier policies. The JSON keys `laterOfferLost` and `limitedOfferLost` refer to the full policy versus ordinary service. Fields beginning with `probeLater` and `probeLimited` refer to the three people in each single-substitution replay.
