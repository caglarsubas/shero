# Experiment 25 · Comparing eligible partners for the same claimant

[Research index](README.md) · [19](counterfactual.md) · [20](proposal.md) · [21](arrival.md) · [22](standby.md) · [23](joint.md) · [24](claimant.md) · [Model and validation](paired-fit.json) · [Benchmark](../../../scripts/matching-research/benchmark-paired.ts) · [Reproduce](#reproduce-and-verify)

## Decision

**Keep the paired model offline.** At 153,629 reviewer minutes per policy, Experiment 25 recovered two more overdue claims than Experiment 24. Two fewer people experienced repeated losses and four more pairs met. Those differences disappeared when we held the set of teams fixed. One more single-window member experienced repeated losses in the primary comparison.

The new model asks whether changing the partner will help or hurt the **same person on the same open claim**. The scheduler selected 81 substitutions. Four claimants gained recovery within four decisions and none lost it when we replayed those substitutions individually. Three still lost an offer in the decision week. On a separate validation sample, the screen alone allowed more four-decision losses than gains. A nonnegative prediction cannot guarantee an individual recovery.

| Experiment | Funded teams | Repeat loss | Still waiting | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 2,171 | 556 | 212 | 438,562 | 99,869 | 201,518 | 37,789 | 166,242 | 407 |
| 20 · Proposal risk | 2,415 | 309 | 139 | 438,060 | 99,626 | 201,310 | 37,684 | 166,170 | 440 |
| 21 · Later reservations | 2,318 | 346 | 154 | 438,129 | 99,672 | 201,279 | 37,703 | 166,172 | 449 |
| 22 · Tuesday release and minimum access | 2,212 | 335 | 150 | 438,127 | 99,705 | 201,355 | 37,709 | 166,200 | 422 |
| 23 · Joint allocation | 2,216 | 325 | 144 | 438,130 | 99,717 | 201,372 | 37,714 | 166,208 | 402 |
| 24 · Claimant protection | 2,212 | 337 | 150 | 438,123 | 99,706 | 201,351 | 37,709 | 166,197 | 420 |
| 25 · Paired differences | 2,213 | 335 | 150 | 438,131 | 99,707 | 201,355 | 37,709 | 166,201 | 422 |

All seven policies ran on the same 10,240 new synthetic pools. Experiment 19 delivered the most timely offers, timely meetings and completed pairs. Experiment 20 had the fewest repeated losses. Experiment 21 recovered the most overdue claims. Experiment 25 passed all requirements against all six alternatives in **0 of 192** sample and staffing-order combinations. The 32 orders reuse the histories within each sample. No live matching, permission, outreach or booking behavior changed.

## One claim, two eligible partners

[Experiment 24](claimant.md) estimated the chance of recovery with each partner separately. Two similar probabilities can mask substantial changes for individuals. For example, if changing partners gains an offer in 5% of cases and loses one in 5%, the average difference is zero. One in ten decisions still changes the outcome.

1. **Fix the decision.** The [sampler](../../../scripts/matching-research/paired-sample.ts) starts with Experiment 22’s funded first choices under the current staffing state. It retains all funded claimants and excludes a protected first partner, meaning someone with one scheduling window or a later arrival still within four weeks of entry.
2. **Form the comparison.** For each funded claim, take every other eligible, permitted partner in the same priority band and within 0.05 ranking points of the first choice. This is a benefit tolerance in the [existing ranking](../../../scripts/matching-research/proposal-model.ts). It has no probability interpretation.
3. **Replay one change.** Start from the same simulated events and history. Keep the claim, reviewer allocation, dispatch time, remaining tickets and decision order fixed. Change just the partner and resume the same first-choice policy. Later decisions can diverge as availability, responses and workload change. Identify the original obligation by pool, person, opening week and reason. A later unrelated claim cannot count as recovery.
4. **Measure the difference.** An offer that closes that claim counts as recovery. At each deadline record +1 for recovery only with the alternative, −1 for recovery only with the first choice and zero for a tie. Unresolved claims and withdrawals without an offer remain unrecovered. The deadlines are this week, through next week, through four weekly decisions and the end of follow-up.
5. **Decide before responses.** The [screen](../../../scripts/matching-research/paired-control.ts) uses only inputs known at the opening. All four predicted differences must be nonnegative. Then the [joint solver](../../../scripts/matching-research/joint-allocation.ts) can choose an admissible alternative to improve access. If none qualifies, the first choice stays. The safeguards on eligibility, individual access, consent, risk, reviewer shifts, reserves, release and one contact sequence still apply.

The primary rule replaces Experiment 24’s four marginal comparisons with paired comparisons. It keeps the benefit limit and incumbent protections. A stricter variant requires both sets of recovery forecasts to agree.

## Estimation and calibration

The [model](../../../scripts/matching-research/paired-model.ts) estimates the probability that recovery changes by each deadline and, given a change, the probability that the alternative wins. Multiplying gives the probability of a gain. Multiplying the change probability by the complementary win probability gives the probability of a loss. Subtracting loss from gain gives the expected recovery difference. Ties have the remaining probability.

The [fit](../../../scripts/matching-research/paired-fit.ts) uses regularized logistic regression. The change models use shared claimant and staffing conditions, signed partner feature changes, the rank gap and frozen Experiment 24 predictions. The direction model uses signed contrasts and the horizon-specific difference from Experiment 24. Reversing each training contrast and its win label constrains the uncalibrated direction score to reverse with the comparison. Calibration uses the actual first-choice orientation. No simulated responses, labels or subsequent workload enter a prediction.

A development run with separate direction models by deadline rejected all 3,137 comparisons on pools starting at 490,000. At the two later deadlines the fitted calibration slopes for the direction of change were zero. We therefore shared direction evidence across deadlines, retaining separate probabilities of a change and all four vetoes. The revised rule passed 573 of those development comparisons. We excluded the development pools from the reported validation and policy tests.

**Single-window calibration.** We fit a pooled Platt transform, then a regularized adjustment to the log odds for each claimant schedule group. Within each group, a second adjustment distinguishes a single-window from a flexible replacement. A sparse cell shrinks toward its parent and an empty cell inherits it. The pooled variant omits both adjustments. The reference partner is always flexible because a single-window incumbent is protected.

| Sample | First pool | Pools | Four-pool teams | Funded claim decisions with alternatives | Paired examples | With single-window claimant |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Train | 460,000 | 15,360 | 3,840 | 4,184 | 5,870 | 5,083 |
| Calibrate | 480,000 | 7,680 | 1,920 | 1,995 | 2,869 | 2,481 |
| Validate | 500,000 | 7,680 | 1,920 | 2,087 | 3,028 | 2,627 |

Each stage covers standard, busy, pressure, annual and annual pressure conditions. A seeded team draw applies the advance allowance with probability 0.75. A decision with several comparable partners contributes several comparisons. A pair can differ at several deadlines. The direction calibration has 1,209 such discordant deadline observations, including 1,023 for single-window claimants. The [saved fit](paired-fit.json) reports counts and adjustments, group errors, gain and loss rates and three-outcome Brier scores.

### Held-out differences

The target is the signed change in recovery. Lower mean squared error (MSE) is better. The change column compares the schedule-calibrated model with Experiment 24’s probability difference on each pair before averaging. Standard errors (SE) cluster comparisons by reviewer team, conditional on the fitted model. They exclude variation from refitting.

| Recovery deadline | Actual difference | Experiment 24 MSE | Pooled MSE | By schedule MSE | Change vs 24 | Team SE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Decision week | -5.09% | 0.149180 | 0.149640 | 0.149353 | 0.000172 | 0.000229 |
| Through next week | -4.49% | 0.131148 | 0.131327 | 0.131127 | -0.000021 | 0.000339 |
| Through four decisions | -3.24% | 0.100072 | 0.100010 | 0.099912 | -0.000160 | 0.000293 |
| End of follow-up | -2.05% | 0.053356 | 0.053165 | 0.053146 | -0.000210 | 0.000168 |

At four decisions, MSE fell by 0.000160 versus Experiment 24 with a standard error of 0.000293. For the 2,627 single-window claimant comparisons, the corresponding reduction was 0.000106 with a standard error of 0.000307. Neither comparison establishes a reliable improvement. Experiment 24 was more accurate in the decision week.

The next table shows four-decision differences as percentages of comparisons. Positive means the alternative helps on average. The final column measures uncertainty in the schedule-calibrated forecast minus the observed difference. The last three rows overlap.

| Claimant / replacement | Pairs | Gained | Lost | Actual | Experiment 24 | Pooled | By schedule | Team SE of bias |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 3,028 | 104 | 202 | -3.24% | -3.46% | -2.15% | -2.15% | 0.71% |
| One window / any | 2,627 | 95 | 174 | -3.01% | -3.40% | -2.16% | -2.01% | 0.77% |
| Flexible / any | 401 | 9 | 28 | -4.74% | -3.82% | -2.08% | -3.05% | 1.80% |
| One window / flexible | 790 | 41 | 49 | -1.01% | 0.17% | -1.35% | 0.24% | 1.27% |
| One window / one window | 1,837 | 54 | 125 | -3.86% | -4.94% | -2.51% | -2.97% | 0.86% |
| Flexible / flexible | 111 | 5 | 6 | -0.90% | 0.28% | -1.26% | -1.19% | 3.00% |
| Flexible / one window | 290 | 4 | 22 | -6.21% | -5.39% | -2.40% | -3.76% | 2.04% |
| Passed all four paired checks | 565 | 24 | 36 | -2.12% | 0.32% | -1.19% | 0.43% | 1.43% |
| Passed all four Experiment 24 checks | 332 | 11 | 22 | -3.31% | 1.31% | -1.30% | 0.05% | 1.72% |
| Passed both rules | 215 | 6 | 16 | -4.65% | 1.26% | -1.20% | 0.39% | 2.16% |

**Selection matters.** All 565 alternatives passing the paired screen involved a single-window claimant. The forecast averaged a gain of 0.43 percentage points. The observed effect was a loss of 2.12 points across 438 teams. Even the stricter intersection lost 16 recoveries while gaining six. These comparisons precede the optimizer’s access test. The pooled model admitted none. Separate calibration changed decisions substantially, and calibration in the selected cases remains uncertain.

## What the scheduler selected

The following counts use the primary equal-workload allocation. The first two numeric columns count alternatives. Multiple options can belong to one claim. Expected gains and losses sum the model probabilities for selected substitutions through four decisions. Actual gains and losses come from the paired replay of each selected decision.

| Claimant / replacement | Comparable | Passed | Selected | Expected gains | Expected losses | Gained | Lost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| One window / flexible | 749 | 554 | 81 | 4.01 | 3.83 | 4 | 0 |
| One window / one window | 1,954 | 0 | 0 | 0.00 | 0.00 | 0 | 0 |
| Flexible / flexible | 99 | 0 | 0 | 0.00 | 0.00 | 0 | 0 |
| Flexible / one window | 237 | 0 | 0 | 0.00 | 0.00 | 0 | 0 |

All 81 substitutions involved a single-window claimant and a flexible replacement. The rule retained all 43,615 first-choice funded claims and all protected people at their openings. The final plans added 83 protected review places for recent arrivals and zero additional single-window places. A place can recur in another week. Eleven substitutions received approval. One replacement met in the decision week. These counts describe different steps from an offer closing the original claim.

### Recovery after changing one partner

For each selected substitution, the [evaluation replay](../../../scripts/matching-research/claimant-probe.ts) restores the original partner at that opening and resumes the policy under test. Other choices at the opening remain fixed. This measures one decision’s consequences on its own history. Each policy selects a different set of cases. Future workload is free to change in these diagnostic replays. Full policy comparisons below enforce equal total minutes.

| Experiment | Deadline | Changes tested | Recovered with original | Recovered with replacement | Gained | Lost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 23 | Decision week | 2,306 | 319 | 181 | 109 | 247 |
| 23 | Through next week | 2,306 | 601 | 489 | 94 | 206 |
| 23 | Through four decisions | 2,306 | 1,015 | 942 | 72 | 145 |
| 23 | End of follow-up | 2,306 | 1,658 | 1,629 | 33 | 62 |
| 24 | Decision week | 116 | 11 | 14 | 10 | 7 |
| 24 | Through next week | 116 | 27 | 28 | 6 | 5 |
| 24 | Through four decisions | 116 | 50 | 54 | 5 | 1 |
| 24 | End of follow-up | 116 | 79 | 81 | 2 | 0 |
| 25 | Decision week | 81 | 7 | 11 | 7 | 3 |
| 25 | Through next week | 81 | 16 | 20 | 6 | 2 |
| 25 | Through four decisions | 81 | 34 | 38 | 4 | 0 |
| 25 | End of follow-up | 81 | 52 | 55 | 3 | 0 |

The paired rule predicted about four gains and four losses by the fourth decision. We observed four gains and zero losses. The small sample and the three immediate losses argue against inferring safety. A later recovery can still come too late for a member’s first four weeks.

### Effects on the three people

These counts use the first four decisions after **arrival**, separately for each person in a substitution. The original partner is outside the protected arrival window by construction. A person can appear in several replays. The full-policy comparison below counts individuals once per outcome.

| Policy | Role | Timely offers gained | Timely offers lost | Timely meetings gained | Timely meetings lost |
| --- | ---: | ---: | ---: | ---: | ---: |
| 23 | Claimant | 52 | 115 | 24 | 33 |
| 23 | Original partner | 0 | 0 | 0 | 0 |
| 23 | Replacement partner | 64 | 2 | 21 | 0 |
| 24 | Claimant | 6 | 3 | 1 | 1 |
| 24 | Original partner | 0 | 0 | 0 | 0 |
| 24 | Replacement partner | 4 | 1 | 2 | 0 |
| 25 | Claimant | 6 | 3 | 1 | 0 |
| 25 | Original partner | 0 | 0 | 0 | 0 |
| 25 | Replacement partner | 2 | 1 | 2 | 0 |

## Equal workload

The [six panels](../../../scripts/matching-research/paired-panels.ts) start at pools 510,000 through 525,000, spaced 3,000 apart. Across 2,560 teams they include 982,217 entrants during active service, 859,337 later arrivals, 491,371 single-window members and 429,981 in both groups. Another 180,184 enter during follow-up. Four panels run for 26 active weeks and two for 52, each followed by eight weeks of ordinary service. Busy reduces staffing. Pressure adds disrupted availability, withdrawals, delayed replies and cancellations. Every policy faces the same potential events.

Teams receive 12 minutes initially and accrue two per active week. The [workload comparison](../../../scripts/matching-research/continuous-workload.ts) finds the largest attainable common spend for all seven policies within each block of 32 teams. It counts realized reviewer minutes for setup, outreach and verification. Unused reserves and automated scoring consume no reviewer minutes. A seeded order selects whole histories based on costs. Replies affect those costs, so different sets of teams may receive outreach. Other teams retain ordinary service. The headline sums the first order across all panels.

- **Timely offers and meetings** count members during their first four decisions after arrival. Completed pairs include follow-up.
- **Repeated loss** counts a person who misses offers in two or more different weeks when ordinary service would have offered one and the person had yet to meet. Another offer that week prevents a loss. Still waiting means no subsequent offer after the last such loss.
- **Claims recovered** counts the exact escalated obligations among 48,298 left unresolved by ordinary service. The paired model covers all eligible funded decisions because the planner cannot know which obligations ordinary service would eventually leave unresolved.
- **Passing** the [eleven requirements](../../../scripts/matching-research/standby-work.ts) means fewer repeated losses without reducing later arrivals’ timely offers or meetings, completed pairs or original-claim recoveries. Single-window members and the overlap group must each retain timely offers and meetings without an increase in repeated losses.

### Results by sample

The figures below are Experiment 25 minus Experiment 24. Each sample link opens the full results for all seven policies, including costs and 32 seeded assignment orders.

| Sample and results | Minutes each | Repeat loss | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered | Orders passing vs 24 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](paired-standard.json) | 24,577 | −1 | −5 | +1 | −1 | 0 | 0 | +2 | 1 / 32 |
| [Replication](paired-replication.json) | 24,842 | −1 | −1 | −3 | −3 | −1 | +1 | 0 | 0 / 32 |
| [Busy](paired-busy.json) | 11,749 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 32 |
| [Pressure](paired-pressure.json) | 26,073 | 0 | +3 | +1 | +3 | 0 | +1 | −1 | 0 / 32 |
| [Annual](paired-annual.json) | 48,974 | 0 | +12 | +2 | +5 | +1 | +2 | +1 | 0 / 32 |
| [Annual pressure](paired-annualPressure.json) | 17,414 | 0 | −1 | 0 | 0 | 0 | 0 | 0 | 0 / 32 |

Across the two standard samples each policy spent 49,419 minutes. The paired rule recovered two more claims, with two fewer repeated losses, two fewer timely meetings for later arrivals and one fewer timely meeting for a single-window member. The aggregate across all panels therefore depends on conditions. Against Experiments 19 through 24 in order, the new rule met all requirements in 5, 0, 1, 1, 1 and 1 of 192 comparisons per policy.

### Who gained and who lost

Each entry gives the number gaining the recorded outcome under Experiment 25 followed by the number losing it. For repeated loss, the first number is harmful. Each comparison includes the entire population, including members whose team received ordinary service. The recovery column counts obligations.

| Compared with | Repeat loss | Later offered | Later met | One-window offered | One-window met | Both offered | Both met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Experiment 19 | 158 / 379 | 2,473 / 2,904 | 864 / 1,026 | 1,391 / 1,554 | 341 / 421 | 1,376 / 1,500 | 337 / 407 | 221 / 206 |
| Experiment 20 | 114 / 88 | 1,414 / 1,343 | 482 / 401 | 798 / 753 | 199 / 174 | 787 / 739 | 195 / 171 | 130 / 148 |
| Experiment 21 | 70 / 81 | 1,106 / 1,104 | 357 / 322 | 657 / 581 | 149 / 143 | 646 / 574 | 146 / 142 | 97 / 124 |
| Experiment 22 | 0 / 0 | 21 / 17 | 8 / 6 | 11 / 11 | 2 / 2 | 11 / 11 | 2 / 2 | 2 / 2 |
| Experiment 23 | 35 / 25 | 386 / 385 | 122 / 132 | 208 / 225 | 54 / 59 | 204 / 224 | 54 / 59 | 58 / 38 |
| Experiment 24 | 5 / 7 | 60 / 52 | 18 / 17 | 32 / 28 | 5 / 5 | 30 / 27 | 5 / 5 | 6 / 4 |

Compared with Experiment 24, five single-window members gained a timely meeting and five lost one. Repeated loss rose from 140 to 141 in this group and from 137 to 138 among people who also arrived later. The unchanged total of single-window meetings masks different outcomes for individuals.

| Experiment | One-window repeats | Both offered | Both met | Both repeats | Repeats during follow-up |
| --- | ---: | ---: | ---: | ---: | ---: |
| 19 | 213 | 171,180 | 31,698 | 207 | 44 |
| 20 | 125 | 171,008 | 31,604 | 122 | 42 |
| 21 | 134 | 170,984 | 31,624 | 131 | 48 |
| 22 | 141 | 171,056 | 31,628 | 138 | 42 |
| 23 | 135 | 171,076 | 31,633 | 132 | 42 |
| 24 | 140 | 171,053 | 31,628 | 137 | 42 |
| 25 | 141 | 171,056 | 31,628 | 138 | 42 |

## Which restriction changed the result?

These variants also spent 153,629 reviewer minutes each. “Declines under 24” counts selected changes for which Experiment 24’s recovery estimate fell at one or more deadlines. Added protected places compare the funded plan with its own first choices at each opening. Joint allocation can add a place even when no partner changes.

| Policy | Swaps | Declines under 24 | Added protected places | Repeat loss | Later met | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 22 · First choice | — | — | — | 335 | 99,705 | 37,709 | 166,200 | 422 |
| 23 · Joint allocation | 2,306 | 2,211 | 2,312 | 325 | 99,717 | 37,714 | 166,208 | 402 |
| 24 · Marginal floor | 116 | 0 | 118 | 337 | 99,706 | 37,709 | 166,197 | 420 |
| Paired, pooled calibration | 0 | 0 | 2 | 335 | 99,705 | 37,709 | 166,200 | 422 |
| Both recovery checks | 48 | 0 | 50 | 335 | 99,707 | 37,709 | 166,201 | 422 |
| 25 · By schedule | 81 | 33 | 83 | 335 | 99,707 | 37,709 | 166,201 | 422 |

The paired model allowed 33 substitutions that Experiment 24’s probability check would have rejected. Requiring both checks left 48 substitutions. It produced the same headline recoveries, repeated losses and completed pairs as Experiment 25. Its local replays showed one gain and zero losses by four decisions, with two same-week losses. Pooled calibration produced no substitutions, with headline outcomes matching Experiment 22.

### Identical teams

The [pairwise check](../../../scripts/matching-research/counterfactual-work.ts) finds the largest common set of teams in each block with exactly equal realized minutes for Experiment 25 and one reference. Teams with zero spend can be included. The table reports Experiment 25 minus each reference. Annual pressure lacked a positive equal-workload set against Experiment 20.

| Compared with | Samples | Same teams | Minutes each | Repeat loss | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Experiment 19 | 6 | 2,050 | 147,163 | −158 | −295 | −138 | −67 | −66 | −46 | +31 |
| Experiment 20 | 5 | 1,359 | 89,888 | +20 | +8 | +37 | +24 | +11 | −8 | −18 |
| Experiment 21 | 6 | 1,564 | 110,264 | −1 | −84 | −21 | +21 | −5 | +3 | −44 |
| Experiment 22 | 6 | 2,550 | 179,118 | 0 | +1 | 0 | 0 | 0 | +1 | +1 |
| Experiment 23 | 6 | 2,370 | 166,432 | +5 | −26 | −15 | −24 | −10 | −9 | +11 |
| Experiment 24 | 6 | 2,537 | 177,992 | 0 | −1 | 0 | 0 | 0 | 0 | 0 |

Against Experiment 24, 2,537 common teams spent 177,992 minutes under each rule. The same claims recovered and the same members experienced repeated losses. Timely meeting outcomes in both groups were unchanged for each individual. One later arrival gained a timely offer and two lost one. The number of completed pairs also tied. Against Experiment 22, the paired policy recovered one additional claim and one more pair met.

The [seven-policy check](../../../scripts/matching-research/standby-work.ts) requires the same teams with positive work in every policy. It matched 679 teams at 45,964 minutes each across five panels. Annual pressure had no such set. Experiment 25 and Experiment 24 again tied on recoveries, repeated losses, timely meetings and completed pairs.

### Other workload assumptions

Values within each row follow Experiments 19, 20, 21, 22, 23, 24 and 25. Combined cost adds 15 minutes for each routine pair review. Removing the advance allowance retains shift and staffing limits. The final row gives every team access under the same prospective allowance of 203,776 minutes. Actual spending then varies by policy.

| Workload basis | Minutes | Repeat loss | Later met | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Identical teams, five feasible samples | 45,964 each | 131 / 68 / 81 / 89 / 87 / 89 / 89 | 86,271 / 86,230 / 86,242 / 86,227 / 86,234 / 86,227 / 86,227 | 33,347 / 33,342 / 33,345 / 33,343 / 33,346 / 33,343 / 33,343 | 149,596 / 149,604 / 149,587 / 149,576 / 149,583 / 149,576 / 149,576 | 100 / 112 / 116 / 96 / 95 / 96 / 96 |
| Including routine pair reviews | 13,653,551 each | 454 / 264 / 299 / 284 / 269 / 283 / 286 | 99,718 / 99,560 / 99,618 / 99,616 / 99,623 / 99,618 / 99,617 | 37,747 / 37,652 / 37,675 / 37,685 / 37,683 / 37,682 / 37,684 | 166,128 / 166,117 / 166,123 / 166,144 / 166,137 / 166,145 / 166,136 | 381 / 413 / 427 / 399 / 384 / 402 / 403 |
| No advance allowance | 230,246 each | 653 / 512 / 546 / 557 / 525 / 549 / 558 | 100,264 / 100,084 / 100,102 / 100,150 / 100,203 / 100,145 / 100,155 | 37,968 / 37,904 / 37,898 / 37,913 / 37,941 / 37,898 / 37,908 | 166,522 / 166,457 / 166,473 / 166,513 / 166,524 / 166,493 / 166,520 | 597 / 586 / 590 / 586 / 579 / 595 / 594 |
| All teams, equal allowance | 183,943 / 162,201 / 172,748 / 179,774 / 179,521 / 179,774 / 179,775 | 618 / 316 / 358 / 373 / 364 / 373 / 373 | 100,012 / 99,657 / 99,747 / 99,772 / 99,782 / 99,775 / 99,775 | 37,859 / 37,700 / 37,742 / 37,752 / 37,757 / 37,753 / 37,752 | 166,324 / 166,190 / 166,216 / 166,248 / 166,248 / 166,248 / 166,249 | 466 / 448 / 473 / 456 / 436 / 456 / 457 |

Including routine reviews reverses the direction of the repeated-loss comparison against Experiment 24, with three more people affected. Without the advance allowance, nine more people suffer repeated losses. The primary result is sensitive to how workload is counted. Cost matching can also exclude teams whose outcomes changed. Under the prospective allowance, all teams could use outreach and the two policies differed in actual spending by just one minute. Two obligations gained recovery and one lost it versus Experiment 24. One single-window member gained a timely meeting and two lost one.

## Next experiment

Focus on the cases the solver would actually change. Generate paired training histories at those access-improving openings, keeping a separate untouched evaluation set. Estimate the chance of **losing an immediate offer** separately from expected net recovery. Test abstaining when the selected schedule group has little evidence or substantial loss risk. Retain Experiment 24’s individual floor as a control and require equal minutes on the same teams. Track members who gain or lose a timely meeting, especially in the single-window and later-arrival overlap.

[Experiment 26](selective.md) follows up by training only on the optimizer’s chosen replacements, estimating immediate loss directly and keeping the first choice when too few independent teams support a change.

## Reproduce and verify

Use the repository’s Node and pnpm versions with dependencies installed. The model command regenerates independent training, calibration and validation teams. Each panel command simulates the seven policies, ordinary service and two additional controls. Tests use the repository’s isolated test database setup.

```sh
set -eu
pnpm exec tsx scripts/matching-research/benchmark-paired-fit.ts |
  cmp - resources/docs/matching-research/paired-fit.json
for panel in standard replication busy pressure annual annualPressure
do
  pnpm exec tsx scripts/matching-research/benchmark-paired.ts "$panel" |
    cmp - "resources/docs/matching-research/paired-$panel.json"
done
pnpm test tests/matching-paired-*.test.ts
pnpm typecheck
pnpm exec biome lint scripts/matching-research tests/matching-*.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.ts
```

[Model tests](../../../tests/matching-paired-model.test.ts) cover variation in recovery deadlines, calibration, clustered errors, stage separation and deterministic replay. [Decision tests](../../../tests/matching-paired-control.test.ts) exercise protected partners, benefit limits, funding and a case where the models disagree. [Benchmark tests](../../../tests/matching-paired-benchmark.test.ts) compare the seven-way cost search with exhaustive enumeration, replay a complete 32-team block, check the six prior policies and reconcile individual effects.
