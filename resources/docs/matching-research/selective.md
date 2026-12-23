# Experiment 26 · When to keep the original partner

[Research index](README.md) · [19](counterfactual.md) · [20](proposal.md) · [21](arrival.md) · [22](standby.md) · [23](joint.md) · [24](claimant.md) · [25](paired.md) · [Fitted model and validation](selective-fit.json) · [Benchmark](../../../scripts/matching-research/benchmark-selective.ts) · [Reproduce](#reproduce-and-verify)

## Decision

**Keep Experiment 26 offline.** At **154,242 reviewer minutes per policy**, it accepted 4 of 1,789 proposed partner changes (0.22%). Restoring the first partner in each case changed no claimant’s recovery at any deadline. Experiment 25 made 87 changes on these pools. It gained six immediate offers and lost nine. With just four accepted changes, zero observed losses provides little evidence about safety.

Compared with Experiment 25, two fewer people experienced repeat losses, one more overdue claim recovered and three more pairs met. **Eight fewer later arrivals met on time.** When we matched the same teams at equal minutes, the differences in repeat losses and recoveries disappeared. The separately trained loss estimate also scored worse overall than Experiment 25’s indirect estimate.

| Experiment | Funded teams | Repeat loss | Still waiting | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 2,175 | 536 | 208 | 438,855 | 99,987 | 201,340 | 37,898 | 165,822 | 370 |
| 20 · Proposal risk | 2,422 | 320 | 139 | 438,139 | 99,786 | 201,075 | 37,825 | 165,796 | 434 |
| 21 · Later reservations | 2,328 | 330 | 137 | 438,250 | 99,832 | 201,103 | 37,841 | 165,819 | 432 |
| 22 · Tuesday release and minimum access | 2,220 | 406 | 169 | 438,394 | 99,852 | 201,256 | 37,866 | 165,829 | 394 |
| 23 · Joint allocation | 2,222 | 382 | 152 | 438,363 | 99,840 | 201,213 | 37,852 | 165,838 | 375 |
| 24 · Claimant protection | 2,220 | 410 | 168 | 438,403 | 99,853 | 201,254 | 37,868 | 165,829 | 390 |
| 25 · Paired differences | 2,220 | 408 | 169 | 438,390 | 99,861 | 201,244 | 37,867 | 165,826 | 393 |
| 26 · Evidence requirement | 2,220 | 406 | 169 | 438,394 | 99,853 | 201,255 | 37,867 | 165,829 | 394 |

Each policy ran on the same 10,240 synthetic pools. The totals include everyone in the active cohort, including people in pools that received ordinary service. No member data, permission changes, real introductions or outreach were involved.

## What changed

Suppose the first partner would get the claimant an offer this week. The replacement instead produces one next week. The claim still recovers within four decisions, but the switch cost the claimant an immediate opportunity. It may also have used up the last week before a deadline. The [new rule](../../../scripts/matching-research/selective-model.ts) estimates the chance of losing this week’s offer even if the claimant recovers later.

1. **Let the optimizer choose.** Begin with the funded claims and first partners under [Experiment 22](standby.md). Keep the funded claimants and protected incumbents. Only eligible partners in the same priority band, within 0.05 ranking points of the original, may replace a first partner. Apply the existing availability, permission, reviewer capacity, risk and last-option checks. The [joint optimizer](../../../scripts/matching-research/joint-allocation.ts) chooses among those partners to improve protected access.
2. **Compare the two paths.** For the winning replacement, estimate gains and losses on that same claimant’s original obligation. Require a nonnegative predicted difference at all four deadlines, from this week through the end of follow-up.
3. **Check this week independently.** Reject any proposal whose direct probability of losing this week’s offer exceeds 5%. Gains for other claimants cannot offset this check.
4. **Check the evidence.** Among comparable decisions passing both point tests in an independent cohort, require at least 30 distinct reviewer teams in the same claimant and replacement schedule group. The one-sided 95% upper bound on the proportion of those teams with any immediate loss must be at most 10%.
5. **Abstain when necessary.** A veto restores the original partner on that funded claim, preserving the reviewer slot and other assignments. No further search, contact sequence or extra reviewer minutes follow from the veto. The next opening can use updated information.

The two risk limits and minimum sample size are offline research choices. The 5% limit is a point estimate for one proposed switch. The 10% limit applies to uncertainty about the group of exposed teams. They measure different risks. Neither guarantees protection for an individual.

## Learning from the optimizer’s choices

[Experiment 25](paired.md) learned from all comparable alternatives, including many the optimizer would never select. Here the [training generator](../../../scripts/matching-research/selective-sample.ts) runs the same benefit-constrained optimizer used at decision time, including staffing, access priorities, dominance pruning and tie breaks. Only a winning replacement for a funded first choice gets a training label. The first partner must be flexible and outside the protected arrival window. A replacement must add protected access.

In a paired replay, the simulator restores one original partner while keeping the same pool, claimant, opening week, cause, history, dispatch time, other tickets and potential events. Each path continues under the same proposal policy. Subsequent actions and actual minutes can differ. An offer on an unrelated later claim receives no credit. Only pre-dispatch features are passed to the planner.

The [paired recovery models](../../../scripts/matching-research/paired-fit.ts) estimate how often partners disagree on recovery by each deadline, then which partner wins conditional on a difference. The direction model shares evidence across deadlines. Its inputs include signed partner contrasts, the rank gap and frozen Experiment 24 probability differences. Each change model also uses claimant and staffing conditions.

A separate [binary loss model](../../../scripts/matching-research/selective-fit.ts) targets an immediate offer with the first choice and no immediate offer with the replacement. Its labels include delayed recoveries. Both paths recovering this week, neither recovering, and only the replacement recovering all have loss label zero. Regularized logistic fits use independent Platt calibration and partially pooled adjustments for the claimant’s schedule, followed by the claimant and replacement schedule combination. Immediate loss is estimated directly even when the paired model predicts positive net recovery.

### Independent cohorts

| Cohort | Pools | Teams | Comparable alternatives | Optimizer proposals | Paired replays | Immediate losses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Train | 20,480 | 5,120 | 8,032 | 4,780 | 4,780 | 492 |
| Calibrate | 10,240 | 2,560 | 4,146 | 2,452 | 2,452 | 268 |
| Initial evidence | 15,360 | 3,840 | 6,191 | 3,662 | 3,662 | 407 |
| Additional evidence | 40,960 | 10,240 | 16,231 | 9,642 | 81 | 4 |
| Validate | 10,240 | 2,560 | 3,711 | 2,237 | 2,237 | 234 |

The training set starts at pool 530,000, calibration at 555,000, initial evidence at 570,000 and validation at 590,000. The additional evidence set starts at 630,000. Policy comparisons start at 680,000. Each cohort is disjoint from the others and from Experiment 25. The five modeling environments cover standard, busy, pressure, annual and annual pressure scenarios. A seeded team draw applies the advance time allowance with probability 0.75.

**Why expand the evidence sample?** Only 13 of 2,452 calibration proposals passed both point tests. At that frequency the original evidence sample could produce fewer than 30 qualifying teams. Before inspecting validation outcomes we fixed an additional 40,960 pools and kept the trained coefficients, calibration and decision limits unchanged. The [additional cohort](../../../scripts/matching-research/selective-evidence.ts) still executes every optimizer nomination. To save computation it replays only proposals passing both frozen point tests. Their rate of loss is conditional on passing. It cannot be compared directly with the unfiltered loss rate in earlier rows.

### How much support was available?

A team contributes one observation per schedule combination in which it has at least one qualifying nomination. Any immediate loss among those nominations counts as a loss for that team. The upper endpoint inverts the binomial lower tail at 0.05, using the exact one-sided Clopper–Pearson construction. With 30 teams and no losses the endpoint is about 9.50%. A cell with no teams receives an upper limit of 100%. Sparse groups do not borrow other groups’ team counts.

| Claimant / replacement | Original teams | Combined teams | Nominations | Loss teams | Upper bound | Proposed in benchmark | Accepted in benchmark |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| One window / flexible | 27 | 104 | 109 | 5 | 9.84% | 199 | 4 |
| One window / one window | 0 | 0 | 0 | 0 | 100.00% | 1,376 | 0 |
| Flexible / flexible | 0 | 0 | 0 | 0 | 100.00% | 20 | 0 |
| Flexible / one window | 0 | 0 | 0 | 0 | 100.00% | 194 | 0 |

Only a single-window claimant with a flexible replacement qualified. Initially that group provided 28 proposals from 27 teams, with one loss and an upper bound of 16.40%. The extra cohort added 81 proposals from 77 teams, with four losses. The combined limit of **9.84%** narrowly clears the 10% rule. One more loss team at the same sample size would fail it.

**The evidence depends on pooling staffing conditions.** The following diagnostic splits the 104 qualifying teams two ways. Each pair of rows covers the same sample. We kept the original pooled rule fixed for the benchmark.

| Conditions | Teams | Proposals | Loss teams | Upper bound | Validation proposals passing both point checks |
| --- | ---: | ---: | ---: | ---: | ---: |
| 26 weeks under pressure | 11 | 11 | 0 | 23.84% | 2 |
| 52 weeks under pressure | 93 | 98 | 5 | 10.97% | 8 |
| With advance time allowances | 59 | 60 | 3 | 12.62% | 7 |
| Without advance time allowances | 45 | 49 | 2 | 13.34% | 3 |

No individual setting cleared both evidence requirements on its own. None of the standard, busy or annual scenarios without pressure produced a qualifying proposal in either evidence or validation. In particular, the pooled result does not establish a loss rate below 10% for the staffing rule used in the main comparison.

The bound assumes independent teams with a common event probability within each cell. The simulated mix of staffing conditions, different numbers of proposals per team and changes to future decisions limit that approximation. The bound is specific to a schedule group and has no simultaneous coverage guarantee across groups. A policy that declines earlier proposals may reach different later states from the evidence-generating policy.

## Independent validation

The validation rows are the optimizer’s proposals before the new vetoes. The Brier score is the mean squared error for the binary immediate-loss event. Lower is better. The earlier paired model estimates loss from the probability of a change and the probability the replacement loses given a change. The refitted indirect score uses the same construction trained on winning proposals. The direct score uses its own loss labels. Rows overlap. “Changes” counts proposed substitutions, including proposals that would be vetoed.

| Claimant / replacement or decision | Changes | Losses | Observed | Direct estimate | 25 Brier | Refit indirect Brier | Direct Brier |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 2,237 | 234 | 10.46% | 10.81% | 0.093550 | 0.094032 | 0.094320 |
| One window / any | 1,943 | 197 | 10.14% | 10.17% | 0.091109 | 0.091495 | 0.091745 |
| Flexible / any | 294 | 37 | 12.59% | 15.06% | 0.109684 | 0.110799 | 0.111335 |
| One window / flexible | 280 | 24 | 8.57% | 8.12% | 0.078312 | 0.078628 | 0.078107 |
| One window / one window | 1,663 | 173 | 10.40% | 10.51% | 0.093264 | 0.093661 | 0.094041 |
| Flexible / flexible | 34 | 1 | 2.94% | 12.01% | 0.034895 | 0.038570 | 0.039363 |
| Flexible / one window | 260 | 36 | 13.85% | 15.45% | 0.119464 | 0.120245 | 0.120747 |
| Net differences pass | 173 | 16 | 9.25% | 7.17% | 0.083769 | 0.083603 | 0.083438 |
| Both point checks pass | 10 | 0 | 0.00% | 4.58% | 0.004730 | 0.002384 | 0.002106 |
| All checks pass | 10 | 0 | 0.00% | 4.58% | 0.004730 | 0.002384 | 0.002106 |
| Experiment 25 predictions pass | 93 | 9 | 9.68% | 7.92% | 0.087097 | 0.085709 | 0.085223 |

On 2,237 validation proposals from 1,392 teams the direct model predicted 10.81% immediate loss against 10.46% observed. Its Brier score was worse than the training-rate constant (0.093665) and both indirect estimates. The paired increase in error was 0.000770 against Experiment 25 (standard error 0.000386) and 0.000288 against the refitted indirect estimate (standard error 0.000113). Standard errors cluster decisions by reviewer team and hold the fitted models fixed.

The direct score was slightly better than Experiment 25 in the only supported schedule group. The improvement was 0.000205 with a standard error of 0.000787. For flexible claimants the direct model predicted 15.06% against 12.59% observed. These results do not support replacing the earlier probability estimates across the board.

### Recovery differences

A gain has value +1, a loss −1 and a tie zero. Mean squared error (MSE) measures how closely each forecast approximates that observed difference for the same pair. The deadline is measured from the funding decision. End of follow-up includes all remaining weeks in that simulated trajectory.

| Recovery deadline | Gains | Losses | Observed difference | Predicted difference | 24 MSE | 25 MSE | Refit MSE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Decision week | 99 | 234 | -6.03% | -6.34% | 0.144838 | 0.145128 | 0.145872 |
| Through next week | 83 | 199 | -5.19% | -5.11% | 0.123477 | 0.123354 | 0.123776 |
| Through four decisions | 58 | 158 | -4.47% | -3.62% | 0.095008 | 0.094811 | 0.094953 |
| End of follow-up | 28 | 80 | -2.32% | -1.86% | 0.048016 | 0.047836 | 0.047803 |

Refitting on optimizer choices reduced squared error against Experiment 25 only at the end of follow-up. All four predicted differences were nonnegative for 173 proposals. Those included 16 immediate losses and 11 immediate gains. The direct risk limit rejected 163 of them, including every one of those gains and losses.

**Only ten validation proposals on ten teams passed.** All ten had the same recovery outcome with either partner at each deadline. The direct estimate averaged 4.58%. With zero observed losses in ten independent teams, the one-sided 95% upper limit is still 25.89%. The diagnostic for Experiment 25 applies its probability test to these same candidates. Its full optimization order is different and is benchmarked separately.

## Decisions and individual replays

The [policy replay](../../../scripts/matching-research/selective-control.ts) examines every accepted and rejected proposal on the actual incoming history of Experiment 26. For an accepted switch it restores the first partner. For a rejected switch it forces that one replacement and runs the remaining policy unchanged. Only the evaluator can force a decision. The comparison always measures the replacement relative to the first choice.

**Read rejected and accepted rows differently.** In a rejected row, a loss is an opportunity the veto protected and a gain is a benefit it gave up. In the accepted row, gains and losses are consequences of actual switches. The first applicable veto determines the row. Predicted losses sum the individual direct estimates. The same claim may appear at several openings, so these counts cannot be added to population totals.

| Decision | Proposals | Predicted losses | Immediate gains | Immediate losses | Four-decision gains | Four-decision losses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Predicted recovery decreases | 1,647 | 196.72 | 88 | 184 | 49 | 107 |
| Above immediate-risk cap | 138 | 10.90 | 7 | 11 | 5 | 6 |
| Too few teams | 0 | 0.00 | 0 | 0 | 0 | 0 |
| Upper bound too high | 0 | 0.00 | 0 | 0 | 0 | 0 |
| Accepted | 4 | 0.19 | 0 | 0 | 0 | 0 |

The optimizer considered 3,006 comparable alternatives and nominated 1,789. The four-deadline forecast rejected 1,647. The direct loss check then rejected 138 more. Forcing those 138 decisions individually shows the cost of the extra check. It protected 11 immediate opportunities while forgoing seven, and protected six four-decision recoveries while forgoing five. **The expanded evidence rule issued no additional vetoes.** Every proposal that passed the two point tests belonged to the one supported group.

The four accepted proposals split evenly between the two pressure panels. All concerned single-window claimants and flexible later arrivals. One request received approval. None led to the replacement meeting that week or to recovery of an obligation left unresolved by ordinary service. No timely offer or meeting changed for the claimant, original partner or replacement in those four replays. The summed immediate loss estimate was 0.19. Zero observed losses in such a small sample is unsurprising.

The planner retained all 43,582 original funded claim decisions and removed no protected person from the opening allocation. These are planning checks. A retained review can still lead to a missed opportunity. Two of the four replacements had a worse forecast at one or more deadlines under Experiment 24’s separate marginal model. Experiment 26 uses the paired difference for this decision.

### Accepted changes across policies

| Experiment | Deadline | Substitutions | Recovered with original | Recovered with replacement | Gained | Lost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 24 | Decision week | 97 | 11 | 16 | 9 | 4 |
| 24 | Through next week | 97 | 18 | 22 | 8 | 4 |
| 24 | Through four decisions | 97 | 42 | 46 | 6 | 2 |
| 24 | End of follow-up | 97 | 70 | 72 | 2 | 0 |
| 25 | Decision week | 87 | 14 | 11 | 6 | 9 |
| 25 | Through next week | 87 | 19 | 16 | 5 | 8 |
| 25 | Through four decisions | 87 | 35 | 35 | 4 | 4 |
| 25 | End of follow-up | 87 | 61 | 63 | 3 | 1 |
| 26 | Decision week | 4 | 1 | 1 | 0 | 0 |
| 26 | Through next week | 4 | 1 | 1 | 0 | 0 |
| 26 | Through four decisions | 4 | 1 | 1 | 0 | 0 |
| 26 | End of follow-up | 4 | 3 | 3 | 0 | 0 |

These policies choose different cases. The comparisons isolate the effect of one switch within each policy’s own history. They do not enforce equality of later minutes on each replay branch. The equal-workload results below instead compare complete policies.

### Which check mattered?

| Rule | Swaps | Immediate gains | Immediate losses | Four-decision gains | Four-decision losses | Repeat loss | Later met | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 25 · Earlier paired model | 88 | 6 | 9 | 4 | 4 | 408 | 99,865 | 37,868 | 165,827 | 394 |
| Optimizer choice alone | 1,789 | 95 | 195 | 55 | 113 | 388 | 99,853 | 37,863 | 165,853 | 384 |
| Refit net differences | 143 | 8 | 13 | 6 | 7 | 404 | 99,862 | 37,867 | 165,834 | 389 |
| Add immediate-loss cap | 4 | 0 | 0 | 0 | 0 | 406 | 99,856 | 37,868 | 165,829 | 393 |
| 26 · Also require evidence | 4 | 0 | 0 | 0 | 0 | 406 | 99,856 | 37,868 | 165,829 | 393 |

For this comparison we matched the seven earlier algorithms and all four new variants at **154,210 minutes each**, 32 minutes below the primary comparison. That difference changes some funded teams. The refitted recovery filter alone retained 143 changes, including 13 immediate losses. Adding the direct cap reduced that to four changes. All four survived the evidence rule. The cap also gave up all eight observed immediate gains from the refitted policy. These policies can reach different later decisions, so the individual veto replays above give the cleaner estimate for any one decision.

### What changed when the evidence sample grew?

We ran a [separate sensitivity analysis](../../../scripts/matching-research/benchmark-selective-support.ts) after validation to isolate the effect of evidence size. The [two complete runs](selective-support.json) began in week one on all 2,560 identical teams, each spending **179,652 minutes** in total. Neither run changed a fitted weight, risk limit or staffing rule. Matching just these two policies allowed every team to participate.

| Evidence | Proposals | Negative recovery difference | Above immediate-risk cap | Too few teams | Accepted | Repeat loss | Later met | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Initial | 2,076 | 1,903 | 163 | 10 | 0 | 439 | 99,952 | 37,917 | 165,901 | 439 |
| Expanded | 2,076 | 1,903 | 163 | 0 | 10 | 439 | 99,952 | 37,917 | 165,901 | 439 |

All ten proposals that the initial policy declined for insufficient evidence became eligible. The expanded policy made three substitutions under pressure over 26 weeks and seven under pressure over 52 weeks. The individual comparisons showed no change to repeat-loss status, original-claim recovery or timely offers and meetings for either protected group. In this sample the extra evidence changed the partner chosen without improving those outcomes.

## Equal reviewer workload

The [six panels](../../../scripts/matching-research/selective-panels.ts) contain 2,560 teams of four pools each. The four shorter panels run for 26 active weeks and the two annual panels for 52, followed by eight weeks of ordinary service. The busy setting limits available staff. Pressure also changes responses, withdrawals, availability and cancellations. All policies face the same potential events.

The active population comprises 981,581 people, including 858,701 later arrivals, 490,589 with one scheduling window and 429,348 in both groups. Ordinary service left 48,800 escalated obligations unresolved. A further 179,167 people entered during follow-up.

For the primary comparison each team begins with 12 reviewer minutes and accrues two per active week. Existing shift and rolling limits apply. Within each 32-team block the [workload solver](../../../scripts/matching-research/continuous-workload.ts) finds the largest equal spend attainable across the eight policies using whole team histories. The costs include actual setup, outreach and verification. Automated scores, simulated diagnostic replays and unused reservations consume no reviewer minutes. Actual costs depend on responses, so each policy can reach a different set of teams. Everyone else receives ordinary service.

- **Timely offers and meetings** count people in the first four weekly decisions from arrival. Completed pairs include follow-up.
- **Repeated loss** counts a person who misses offers in at least two different weeks where ordinary service would have offered one and they had yet to meet. Another offer that week prevents a loss. Still waiting means no later offer after their last repeat loss.
- **Claims recovered** counts specific escalated obligations that ordinary service left unresolved. This is a subset of the funded decisions used to estimate recovery.
- **Passing** requires fewer repeat losses without reducing timely offers or meetings for later arrivals, completed pairs or exact recoveries. Single-window members and the overlap of both groups must each retain timely offers and meetings without more repeat losses.

### Results by sample

Each link opens the complete results for all eight policies. Differences are Experiment 26 minus Experiment 25. We sum the first seeded staffing order for each headline total. The other orders vary which teams receive outreach at the same cost, reusing the same simulated histories.

| Sample and results | Minutes each | Repeat loss | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered | Orders passing vs 25 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](selective-standard.json) | 24,858 | +2 | −2 | −2 | +3 | +1 | +1 | +4 | 1 / 32 |
| [Replication](selective-replication.json) | 24,897 | −5 | +4 | −7 | +3 | −5 | +1 | −3 | 0 / 32 |
| [Busy](selective-busy.json) | 11,751 | +1 | +4 | +2 | +5 | +5 | +2 | 0 | 2 / 32 |
| [Pressure](selective-pressure.json) | 25,976 | 0 | −4 | −2 | −3 | −2 | −2 | 0 | 0 / 32 |
| [Annual](selective-annual.json) | 48,882 | 0 | +3 | 0 | +3 | 0 | 0 | 0 | 0 / 32 |
| [Annual pressure](selective-annualPressure.json) | 17,878 | 0 | −1 | +1 | 0 | +1 | +1 | 0 | 0 / 32 |

Across 192 sample and staffing-order combinations, Experiment 26 passed the full criteria against Experiments 19 through 25 in 0, 17, 22, 0, 2, 4 and 3 combinations respectively. It passed against all seven together in **0 of 192**. These are sensitivity checks on six samples. The 32 orders in each sample share the same people and events.

Experiment 19 delivered the most timely offers and meetings for later arrivals and single-window members. Experiment 20 had the fewest repeat losses and the most recoveries. Experiment 21 left the fewest people waiting after a repeat loss. Experiment 23 had the most completed pairs.

### Who gained and who lost?

The two numbers in each entry count people or claims with the outcome under Experiment 26 only, then under the comparison policy only. For repeat loss, the first number is harmful. The overlaps capture members who arrived later and had one scheduling window.

| Compared with | Repeat loss | Later offered | Later met | One-window offered | One-window met | Both offered | Both met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Experiment 19 | 190 / 320 | 2,436 / 2,897 | 866 / 1,000 | 1,447 / 1,532 | 380 / 411 | 1,425 / 1,486 | 371 / 395 | 224 / 200 |
| Experiment 20 | 158 / 72 | 1,513 / 1,258 | 495 / 428 | 889 / 709 | 220 / 178 | 871 / 703 | 206 / 177 | 122 / 162 |
| Experiment 21 | 136 / 60 | 1,195 / 1,051 | 388 / 367 | 712 / 560 | 175 / 149 | 698 / 553 | 167 / 147 | 97 / 135 |
| Experiment 22 | 0 / 0 | 2 / 2 | 2 / 1 | 1 / 2 | 2 / 1 | 1 / 2 | 2 / 1 | 0 / 0 |
| Experiment 23 | 43 / 19 | 388 / 357 | 143 / 130 | 237 / 195 | 74 / 59 | 236 / 193 | 74 / 59 | 67 / 48 |
| Experiment 24 | 4 / 8 | 43 / 52 | 25 / 25 | 25 / 24 | 11 / 12 | 25 / 23 | 11 / 12 | 9 / 5 |
| Experiment 25 | 4 / 6 | 49 / 45 | 15 / 23 | 33 / 22 | 10 / 10 | 32 / 22 | 8 / 10 | 8 / 7 |

| Experiment | One-window repeats | Both offered | Both met | Both repeats | Repeats during follow-up |
| --- | ---: | ---: | ---: | ---: | ---: |
| 19 | 193 | 171,203 | 31,841 | 186 | 50 |
| 20 | 126 | 170,974 | 31,788 | 121 | 45 |
| 21 | 132 | 170,997 | 31,797 | 128 | 47 |
| 22 | 159 | 171,143 | 31,816 | 154 | 46 |
| 23 | 152 | 171,099 | 31,802 | 147 | 44 |
| 24 | 161 | 171,140 | 31,818 | 156 | 46 |
| 25 | 161 | 171,132 | 31,819 | 156 | 46 |
| 26 | 159 | 171,142 | 31,817 | 154 | 46 |

Compared with Experiment 25, four people newly experienced repeat loss and six escaped it. Fifteen later arrivals gained timely meetings and 23 lost them. The tie in timely meetings for single-window members hides ten gains and ten losses. Among people in both groups, eight gained and ten lost timely meetings. Aggregate changes cannot certify protection for each person.

### Identical teams

The [pairwise workload check](../../../scripts/matching-research/counterfactual-work.ts) keeps the largest identical set of teams within each block that spends exactly the same total minutes under Experiment 26 and one comparison policy. It can include teams with zero minutes. Differences are Experiment 26 minus the reference.

| Compared with | Samples | Same teams | Minutes each | Repeat loss | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Experiment 19 | 6 | 2,091 | 149,165 | −68 | −377 | −62 | −77 | −14 | −6 | +45 |
| Experiment 20 | 5 | 1,321 | 86,945 | +10 | −1 | −5 | +18 | 0 | −26 | −48 |
| Experiment 21 | 6 | 1,525 | 106,951 | +18 | −34 | −41 | +45 | −9 | −38 | −47 |
| Experiment 22 | 6 | 2,559 | 179,597 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Experiment 23 | 6 | 2,374 | 166,739 | +16 | −23 | +8 | −4 | +4 | +1 | +10 |
| Experiment 24 | 6 | 2,544 | 178,542 | 0 | −8 | 0 | +1 | +1 | 0 | 0 |
| Experiment 25 | 6 | 2,540 | 178,446 | 0 | −3 | +1 | 0 | +1 | +1 | 0 |

Against Experiment 25, 2,540 of 2,560 teams could be kept identical at 178,446 minutes per policy. No individual changed repeat-loss status and no overdue claim changed recovery status. Three later arrivals lost timely offers and none gained one. One later arrival gained a timely meeting. The comparison against Experiment 22 tied on all seven displayed outcomes. Annual pressure had no feasible positive matched workload against Experiment 20.

The stricter [eight-policy check](../../../scripts/matching-research/standby-work.ts) requires positive work under all eight policies on every included team. It matches seven signed cost differences exactly, with ties resolved by a prespecified order. It may exclude teams whose costs changed because of a successful intervention.

### Other workload assumptions

The outcome columns are Experiment 26 minus Experiment 25. Combined cost adds 15 minutes for each routine pair review. Removing advance allowances preserves shift and staffing limits. The prospective comparison offers the same allowance to all teams and permits actual spending to differ.

| Workload check | Minutes for 25 | Minutes for 26 | Repeats | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Outreach | 154,242 | 154,242 | −2 | +4 | −8 | +11 | 0 | +3 | +1 |
| Same teams for all eight | 42,882 | 42,882 | 0 | −1 | 0 | 0 | 0 | 0 | 0 |
| Include routine pair reviews | 13,658,424 | 13,658,424 | 0 | −4 | +2 | +2 | +3 | −9 | +2 |
| No advance allowance | 228,958 | 228,958 | +16 | −5 | +1 | +10 | +5 | −4 | +4 |
| Equal advance allowance | 179,657 | 179,652 | +2 | +2 | +6 | +9 | +5 | +6 | +1 |

Only 634 teams across five samples could be included in the stricter eight-policy comparison. Annual pressure had no common positive set. Changing the cost definition also changed the conclusions. Counting routine reviews eliminated the repeat-loss difference and reversed the pair difference. Removing the advance allowance yielded 16 more people with repeat losses than Experiment 25. Giving all teams the same advance allowance (203,776 minutes available per policy) allowed ten substitutions and produced two more people with repeat losses despite six more timely meetings for later arrivals.

## Recommendation

Retain the existing eligibility, consent and reviewer rules. The direct risk limit removed nearly all substitutions. The result provides no evidence that changing partners improved timely access for those involved. The one schedule group that qualified depended on pooling different operating conditions.

For the next experiment, train on decisions reached **after earlier abstentions**. Estimate whether switching would create a timely offer or meeting for the replacement alongside the claimant’s immediate loss risk. Require independent evidence for the actual staffing and pressure setting. Compare against the same planner with partner changes disabled and against Experiments 19–26 on fresh pools at equal reviewer minutes. Report how often a beneficial switch is possible before considering any change to the thresholds.

[Experiment 27](continuation.md) follows the decisions this policy reaches after an abstention. It estimates gains for replacement partners and requires evidence specific to staffing and operating conditions before changing partners.

## Reproduce and verify

Use the repository’s Node and pnpm versions with dependencies installed. Run these commands from the repository root. The fit command regenerates the five modeling cohorts, including the additional evidence set. Tests follow the repository’s isolated database setup.

```sh
set -eu
pnpm exec tsx scripts/matching-research/benchmark-selective-fit.ts |
  cmp - resources/docs/matching-research/selective-fit.json
for panel in standard replication busy pressure annual annualPressure
do
  pnpm exec tsx scripts/matching-research/benchmark-selective.ts "$panel" |
    cmp - "resources/docs/matching-research/selective-$panel.json"
done
pnpm exec tsx scripts/matching-research/benchmark-selective-support.ts |
  cmp - resources/docs/matching-research/selective-support.json
pnpm test tests/matching-selective-*.test.ts
pnpm typecheck
pnpm exec biome lint scripts/matching-research tests/matching-*.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.ts
```

[Model tests](../../../tests/matching-selective-model.test.ts) cover the immediate label, risk bounds, cohort separation, independent team counts and calibration. [Decision tests](../../../tests/matching-selective-control.test.ts) exercise optimizer selection, abstention, identity checks and forced replays. [Benchmark tests](../../../tests/matching-selective-benchmark.test.ts) check the eight-way cost search by exhaustive enumeration, replay a full block and reconcile the seven previous algorithms, individual outcomes, access conditions and actual minutes.
