# Experiment 29 · Which partner can recover the claim this week?

[Research index](README.md) · [19](counterfactual.md) · [20](proposal.md) · [21](arrival.md) · [22](standby.md) · [23](joint.md) · [24](claimant.md) · [25](paired.md) · [26](selective.md) · [27](continuation.md) · [28](joint-gain.md) · [Fitted model](immediate-fit.json) · [Code](../../../scripts/matching-research/immediate-model.ts) · [Reproduce](#reproduce-and-verify)

## Decision

**Keep the original partner and the current review safeguards.** Modeling the two immediate recovery outcomes jointly improved prediction over treating them as independent. It gave no clear improvement over Experiment 28 at predicting which switches would help a replacement without delaying the claimant.

On fresh validation teams, **95 proposals passed every forecast check**. Switching would have produced three verified gains and six immediate claimant losses. None of 80 operating groups qualified on independent evidence. On the separate equal-work benchmark, Experiment 29 declined all **1,843 nominations**, matching Experiments 22, 27 and 28 at **155,245 reviewer minutes per policy**.

All outcomes below come from fictional people and simulated events. This study only changes the offline comparison. Eligibility, member permissions, staffing decisions and production matching remain unchanged.

| Experiment | Teams funded | Repeat losses | Still waiting | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 2,190 | 492 | 193 | 438,653 | 99,963 | 200,978 | 37,687 | 165,819 | 389 |
| 20 · Proposal risk | 2,435 | 379 | 156 | 438,125 | 99,786 | 200,754 | 37,616 | 165,821 | 452 |
| 21 · Later reservations | 2,341 | 391 | 163 | 438,188 | 99,837 | 200,750 | 37,618 | 165,830 | 444 |
| 22 · Tuesday release and minimum access | 2,243 | 390 | 154 | 438,147 | 99,848 | 200,796 | 37,645 | 165,843 | 426 |
| 23 · Joint allocation | 2,243 | 373 | 142 | 438,200 | 99,826 | 200,842 | 37,645 | 165,820 | 400 |
| 24 · Claimant protection | 2,241 | 395 | 155 | 438,153 | 99,848 | 200,800 | 37,648 | 165,852 | 428 |
| 25 · Paired differences | 2,242 | 392 | 155 | 438,148 | 99,844 | 200,796 | 37,643 | 165,840 | 422 |
| 26 · Evidence by schedule | 2,243 | 390 | 154 | 438,147 | 99,848 | 200,796 | 37,645 | 165,843 | 426 |
| 27 · Evidence by operating conditions | 2,243 | 390 | 154 | 438,147 | 99,848 | 200,796 | 37,645 | 165,843 | 426 |
| 28 · Joint gain with partial pooling | 2,243 | 390 | 154 | 438,147 | 99,848 | 200,796 | 37,645 | 165,843 | 426 |
| 29 · Four immediate outcomes | 2,243 | 390 | 154 | 438,147 | 99,848 | 200,796 | 37,645 | 165,843 | 426 |

## Four immediate outcomes

An original claimant already has a funded recovery review. The optimizer may nominate an eligible replacement for the original partner. For the same claimant, pool and obligation opening, we compare the first week of recovery with each partner. **Immediate** means that the offer closes the claim in the week of the proposed change.

The [replay](../../../scripts/matching-research/continuation-replay.ts) changes just this nomination. It preserves the incoming history, protected assignments, funded claims, shift and external events. Both paths then resume their own policy. A different subsequent decision is a consequence of the change. A second nomination cannot reset the claim clock.

| State | Original recovers now | Replacement recovers now | When a replacement improvement counts as a joint gain |
| --- | --- | --- | --- |
| Both | Yes | Yes | Always |
| Original only | Yes | No | Never. The claimant loses an immediate offer. |
| Replacement only | No | Yes | Always |
| Neither | No | No | Only with verified later recovery no later than on the original path. Two unresolved paths receive no credit. |

The replacement is the **same person** on both paths. An improvement requires a new timely first offer or first completed meeting without losing either outcome. Each deadline is four weekly decisions from that person's arrival. A person gaining both counts once. A claim recovered on the replacement path while the original path remained unresolved counts as on time. Any exact-week delay or loss of a timely replacement outcome counts as harm, including a one-week delay inside a common deadline.

### Estimation

The [training code](../../../scripts/matching-research/immediate-fit.ts) uses the known state on paired synthetic examples. At review time, the [forecast](../../../scripts/matching-research/immediate-model.ts) knows neither recovery outcome. It uses pre-dispatch differences between partners, the replacement's remaining time and prior offers, earlier abstentions and staffing conditions. Simultaneous decisions do not enter history.

1. Estimate *A*, the probability that either path recovers now. Among those cases estimate *D*, the probability that only one path does. Among disagreements estimate *W*, the probability that the replacement wins. The probabilities for both, original only, replacement only and neither are `A(1−D)`, `AD(1−W)`, `ADW` and `1−A`. The same distribution determines both immediate loss risk and the signed immediate recovery difference.
2. In each state estimate *G*, the probability of a timely improvement for the replacement. Conditional on improvement estimate the offer share *O*, then the additional meeting share *M* among offer gains. The marginal probabilities within the state are `G × O` for an offer and `G × (1−O + O × M)` for a meeting. A previous offer sets *O* to zero. A closed window sets *G* to zero.
3. Apply the state-specific claimant test above. For neither, multiply *G* by the chance of verified on-time recovery given improvement. Original only assigns harm probability one. In the other states estimate the chance of harm conditional on no joint gain. Weight the state-specific gains and harms by the four probabilities. This keeps a joint gain and a harm mutually exclusive.
4. Use penalized logistic models and held-out Platt calibration. Residual intercepts shrink toward their parent across prior abstention, the two schedules and exact operating conditions. [Experiment 28](joint-gain.md#joint-model-and-partial-pooling) supplies the same penalties, sparse fallback and evidence rules.

**Sparse cases matter.** With fewer than five positives or negatives in either training or calibration, the base forecast is the training rate with a half-event in each class. Empty calibration groups inherit the parent. Among open training decisions, improvements numbered 50/73 for both, 0/233 for original only, 79/119 for replacement only and 0/1,914 for neither. No training case informed the final recovery fraction conditional on improvement in neither. Its base value of 0.5 is entirely prior-driven. Likewise, offer and meeting shares with zero examples describe the smoothing assumption. They do not establish that those opportunities exist.

## Separate cohorts

The [sampler](../../../scripts/matching-research/immediate-sample.ts) takes the optimizer's actual nominations under the frozen Experiment 28 policy. Each reviewer team serves four pools. Each stage is evenly split across five operating settings. A seeded draw assigns the advance allowance to three quarters of teams in expectation. No team appears in two stages. The fit and the approval evidence are fixed before validation. The six policy panels use further distinct teams.

| Stage | First pool | Pools | Teams | Proposals | After abstention | Same claim | Open | Joint gains | Immediate losses | Any harm |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Train | 950,000 | 20,480 | 5,120 | 4,773 | 1,870 | 74 | 2,339 | 129 | 493 | 495 |
| Calibrate | 975,000 | 10,240 | 2,560 | 2,414 | 940 | 25 | 1,210 | 64 | 253 | 253 |
| Evidence | 990,000 | 40,960 | 10,240 | 9,697 | 3,761 | 148 | 4,787 | 277 | 995 | 997 |
| Validate | 1,035,000 | 10,240 | 2,560 | 2,459 | 964 | 28 | 1,195 | 72 | 254 | 254 |

## Independent validation

The [held-out evaluation](../../../scripts/matching-research/benchmark-immediate-fit.ts) includes 2,459 proposals from 1,469 teams with at least one proposal. The first table separates observed state counts from the expected counts summed over **all** proposals. The offer, meeting and improvement columns count the observed outcomes and the sum of conditional forecasts **only among cases in that realized state**. The last column sums the forecast of a verified gain weighted by the probability of the state over all 2,459 proposals. It is the contribution available to a decision made in advance.

| State | Observed | Expected | Open | Offers observed / expected | Meetings observed / expected | Improvements observed / expected | Verified gains | Weighted expected gains |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Both | 72 | 68.55 | 43 | 33 / 29.03 | 10 / 7.93 | 37 / 31.46 | 37 | 28.65 |
| Original only | 254 | 255.76 | 111 | 0 / 0.15 | 0 / 0.26 | 0 / 0.32 | 0 | 0.00 |
| Replacement only | 107 | 114.52 | 59 | 33 / 30.38 | 9 / 10.46 | 35 / 37.01 | 35 | 39.78 |
| Neither | 2,026 | 2020.18 | 982 | 0 / 0.10 | 0 / 0.19 | 0 / 0.24 | 0 | 0.12 |

Of 72 verified gains, 37 would have recovered the claim immediately with either partner and 35 only with the replacement. Thirteen replacements gained both an offer and a meeting. No verified gains occurred in neither. This is a property of these simulations. It does not justify setting the probability of a later gain to zero.

### Predicting the state and predicting a safe gain

Multiclass Brier scores sum four squared errors per nomination. Log loss uses natural logs. Smaller is better for both. The independence control multiplies two separately fitted immediate probabilities using the same information. The history control uses only the four training frequencies by previous abstention with a half-event correction per state. The shared control omits group offsets. Differences are the joint model minus each comparator. Standard errors pair both predictions within a nomination and cluster the centered differences by reviewer team.

| Four-state forecast | Brier | Difference | Std. error | Log loss | Difference | Std. error |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Joint with offsets | 0.306462 | 0.000000 | 0.000000 | 0.629258 | 0.000000 | 0.000000 |
| Independent marginals | 0.308249 | -0.001787 | 0.000833 | 0.648547 | -0.019290 | 0.004511 |
| History frequencies | 0.307651 | -0.001190 | 0.001425 | 0.635131 | -0.005873 | 0.004078 |
| Joint without offsets | 0.305532 | 0.000929 | 0.001027 | 0.626701 | 0.002557 | 0.002393 |

The joint model improved the state Brier score by 0.001787 versus independence. The approximate paired 95% interval for joint minus independent is −0.003420 to −0.000154. The comparison with simple history frequencies remains uncertain. Omitting group offsets produced the lowest point estimate of state prediction error.

For the **binary verified gain**, Experiment 28 predicts it directly. Experiment 29 combines the four component probabilities. Their difference was +0.000098 with an approximate 95% interval from −0.000371 to +0.000566. Immediate-loss Brier changed by −0.000066 with standard error 0.000470. Neither comparison establishes an improvement. These are descriptive intervals conditional on fitted models. They exclude refitting uncertainty and give no simultaneous coverage across subgroups.

| Overlapping group | Proposals | Forecast gains | Gains | Lost now | 29 Brier | 28 Brier | Difference | Std. error |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 2,459 | 68.54 | 72 | 254 | 0.027609 | 0.027512 | 0.000097 | 0.000239 |
| Window open | 1,195 | 68.54 | 72 | 111 | 0.056812 | 0.056612 | 0.000201 | 0.000492 |
| After abstention | 964 | 26.42 | 28 | 116 | 0.027742 | 0.026979 | 0.000764 | 0.000425 |
| Same claim revisited | 28 | 0.64 | 1 | 1 | 0.035993 | 0.033186 | 0.002807 | 0.001455 |
| One-window claimant | 2,134 | 55.40 | 54 | 200 | 0.024249 | 0.024309 | -0.000060 | 0.000211 |
| One-window replacement | 2,114 | 38.99 | 52 | 229 | 0.023190 | 0.023047 | 0.000143 | 0.000193 |
| Later replacement | 2,364 | 68.54 | 72 | 245 | 0.028719 | 0.028617 | 0.000101 | 0.000248 |
| Later and one window | 2,019 | 38.99 | 52 | 220 | 0.024281 | 0.024132 | 0.000150 | 0.000203 |
| Passed forecast checks | 95 | 6.81 | 3 | 6 | 0.032670 | 0.031739 | 0.000931 | 0.001437 |

## Access safeguards and independent evidence

The nomination must preserve eligibility, permissions, readiness, availability, staffing, last options, protected assignments and the original claimant. Partners must share a priority band and be within 0.05 ranking points. The replacement's window must remain open. The forecast must give at least 1% joint gain, at most 5% immediate loss and at most 10% total harm. The signed recovery differences must be nonnegative now, next week, within four decisions and at follow-up. Later deadlines use the paired recovery model. No threshold was adjusted after seeing outcomes.

Of 1,195 open validation proposals, 101 met the risk and gain cutoffs. These contained four gains and seven immediate losses. Six further proposals failed the recovery deadlines. In the remaining **95**, the forecast expected 6.81 gains and 3.90 immediate losses. The simulations gave **three gains and six losses**. A low predicted risk did not reliably identify safe changes.

The independent evidence cohort counts a team once in each exact combination of staffing, pressure, duration, allowance, prior abstention and both schedules. A harm overrides every win on that team. The [approval check](joint-gain.md#independent-evidence-by-operating-conditions) requires at least 30 teams, a one-sided exact 95% upper harm bound of at most 10%, and a corresponding lower win bound above 50% among non-tied teams. Prediction estimates can borrow information across groups. Approval counts stay local.

Of 9,697 evidence proposals, 388 passed all forecast screens. Eighteen groups had any evidence. Only the five below reached 30 teams. All five involved a claimant with one window and a replacement with several. All five exceeded the harm bound. The validation columns show independent outcomes under the frozen screen.

| Setting / allowance / history | Teams | Wins | Harmed | Upper harm | Lower win | Validation teams | Wins | Harmed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| annual / paced / after | 55 | 11 | 2 | 11.01% | 58.99% | 18 | 0 | 2 |
| annualPressure / unpaced / after | 51 | 4 | 5 | 19.52% | 16.88% | 6 | 0 | 0 |
| pressure / paced / initial | 49 | 2 | 3 | 15.07% | 7.64% | 16 | 1 | 0 |
| annualPressure / paced / initial | 43 | 0 | 5 | 22.91% | 0.00% | 10 | 1 | 2 |
| annualPressure / unpaced / initial | 43 | 3 | 2 | 13.93% | 18.93% | 7 | 0 | 0 |

The annual group after abstention came closest. Eleven winning teams and two harmed teams gave an upper harm bound of 11.01%. On 18 new validation teams the same screen produced zero wins and two harms. This comparison is exploratory. Selecting the most favorable group after the fact can exaggerate apparent gains.

## Equal reviewer workload

The [six panels](../../../scripts/matching-research/immediate-panels.ts) cover **10,240 new pools, 2,560 teams and 982,942 active members**. There are 860,062 later arrivals, 491,085 people with one window and 429,758 in both groups. The six samples use 26 or 52 active weeks and eight follow-up weeks. Another 179,251 people arrive during follow-up. Pressure combines reduced staffing with changes to availability, response, withdrawal and cancellation.

All eleven algorithms run on the same people and potential events. Each team receives 12 initial minutes and two more per active week within existing shift and rolling limits. The [workload solver](../../../scripts/matching-research/continuous-workload.ts) finds the maximum common actual minutes for setup, outreach and verification in each of 80 blocks of 32 teams. It selects entire teams using cost and a seeded staffing order. Other teams retain ordinary service. Automated forecasts, simulations and unused reservations cost no reviewer minutes.

This is retrospective. Responses affect spending, and the teams funded can differ by policy. The first table uses the first staffing order. The remaining 31 orders per panel check sensitivity on the same people. The identical-team check below isolates the effect of changing who receives service.

Timely offers and meetings count distinct people during the first four decisions since entry. Pairs include follow-up. Recovered claims are the same obligations that ordinary service left unresolved, out of 48,449. Repeat losses count people still without a meeting who missed ordinary-service offers in two or more distinct weeks without a substitute offer that week. Still waiting counts those with no later offer after the last such loss.

| Sample and data | First pool | Pools | Minutes each | Nominations | Passed forecasts | Potential joint gains | Immediate losses | Repeat losses | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](immediate-standard.json) | 1,050,000 | 2,048 | 24,805 | 429 | 1 | 8 | 48 | 75 | 113 |
| [Replication](immediate-replication.json) | 1,053,000 | 2,048 | 25,147 | 415 | 0 | 6 | 42 | 67 | 90 |
| [Reduced staffing](immediate-busy.json) | 1,056,000 | 1,024 | 11,776 | 184 | 3 | 9 | 15 | 31 | 54 |
| [Reduced staffing under pressure](immediate-pressure.json) | 1,059,000 | 2,048 | 26,452 | 160 | 19 | 3 | 12 | 6 | 26 |
| [Annual](immediate-annual.json) | 1,062,000 | 2,048 | 49,261 | 574 | 20 | 11 | 57 | 208 | 132 |
| [Annual under pressure](immediate-annualPressure.json) | 1,065,000 | 1,024 | 17,804 | 81 | 7 | 2 | 5 | 3 | 11 |

### Access and uncertainty

The access test requires fewer repeated losses, no reduction in timely offers or meetings for later arrivals, and no reduction in completed pairs or recovered claims. People with one window, including those who also arrived later, must retain timely offers and meetings without more repeat losses. Experiment 29 passed against **all ten references together in 0 of 192 panel and staffing-order combinations**. Equality on repeat losses cannot count as an improvement.

The following table includes the two overlapping access groups. The final column counts orders passing every criterion against that row's policy. It is a sensitivity count, not an independent sample.

| Experiment | One-window repeats | Later, one-window repeats | Later, one-window offers | Later, one-window meetings | Orders passed / 192 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 19 | 172 | 160 | 170,706 | 31,717 | 0 |
| 20 | 137 | 128 | 170,519 | 31,656 | 16 |
| 21 | 138 | 130 | 170,520 | 31,658 | 4 |
| 22 | 140 | 133 | 170,561 | 31,685 | 0 |
| 23 | 136 | 129 | 170,607 | 31,685 | 0 |
| 24 | 141 | 135 | 170,564 | 31,688 | 7 |
| 25 | 140 | 134 | 170,560 | 31,683 | 1 |
| 26 | 140 | 133 | 170,561 | 31,685 | 0 |
| 27 | 140 | 133 | 170,561 | 31,685 | 0 |
| 28 | 140 | 133 | 170,561 | 31,685 | 0 |
| 29 | 140 | 133 | 170,561 | 31,685 | — |

Differences below are Experiment 29 minus the reference. Approximate standard errors for aggregate repeat-loss differences combine the six independent within-panel variances, using each panel’s paired 32-team blocks and its pool count. Each JSON report includes per-pool standard errors and order ranges. The intervals are descriptive and conditional on this simulation and trained policy.

| Versus | Repeat losses | Std. error | Later offered | Later met | One-window offered | One-window met | Pairs met | Recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 | -102 | 38.36 | -506 | -115 | -182 | -42 | +24 | +37 |
| 20 | +11 | 24.03 | +22 | +62 | +42 | +29 | +22 | -26 |
| 21 | -1 | 21.45 | -41 | +11 | +46 | +27 | +13 | -18 |
| 22 | 0 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0 |
| 23 | +17 | 15.61 | -53 | +22 | -46 | 0 | +23 | +26 |
| 24 | -5 | 5.27 | -6 | 0 | -4 | -3 | -9 | -2 |
| 25 | -2 | 4.51 | -1 | +4 | 0 | +2 | +3 | +4 |
| 26 | 0 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0 |
| 27 | 0 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0 |
| 28 | 0 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0 |

### Same people and same teams

The [eleven-policy solver](../../../scripts/matching-research/standby-work.ts) maximizes the number of identical teams with positive work while matching actual spend in each block. It retained **706 teams** at **45,677 minutes** across 5 panels. The pairwise check below uses a separate maximum common roster for each comparison. Every unselected team receives ordinary service. The larger rosters make small differences easier to interpret.

| Versus | Shared teams | Minutes each | Repeat losses | Later offered | Later met | One-window offered | One-window met | Pairs met | Recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 | 2,066 | 147,573 | -64 | -345 | -62 | -42 | -19 | +36 | +44 |
| 20 | 1,371 | 89,351 | -3 | -46 | +28 | 0 | +21 | -18 | -28 |
| 21 | 1,582 | 109,713 | -17 | -76 | -15 | +8 | +5 | -36 | -42 |
| 22 | 2,560 | 179,583 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 23 | 2,369 | 166,142 | +6 | -45 | +18 | -45 | -5 | +3 | +4 |
| 24 | 2,541 | 178,151 | 0 | -3 | -2 | 0 | -3 | -2 | -3 |
| 25 | 2,546 | 178,597 | 0 | -2 | -1 | 0 | -1 | -1 | 0 |
| 26 | 2,560 | 179,583 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 27 | 2,560 | 179,583 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 28 | 2,560 | 179,583 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

The [individual replay audit](../../../scripts/matching-research/benchmark-immediate.ts) found the same assignment changes in Experiments 22, 27, 28 and 29 on every team under the allowance. Experiment 26 also matched the primary access and recovery totals despite seven switches. The individual audit found no recipient changes on the tracked access outcomes against Experiment 26. Annual pressure had no positive-work set common to all eleven policies, so that panel contributes only to the pairwise comparison here.

Experiment 20 recovered the most claims, 452 versus 426 for Experiment 29. Experiment 23 had the fewest repeat losses, 373 versus 390. Against Experiment 20 the repeat-loss difference changed from 11 more on equal minutes to three fewer on identical teams. The trade-off in recovery remained, with 28 fewer claims recovered on the 1,371 shared teams.

## Individual opportunities behind the decision

Each row below replays one proposal at a time under the funded Experiment 29 policy. These opportunities cannot all be realized together. Changing one partner can change subsequent history, workload and nominations. Of 1,843 proposals, 833 had an open window. Of those, 50 passed the forecasts. The evidence check declined them all.

| Group | Proposals | Expected gains | Gains | Expected harms | Harms | Claimant gains now | Claimant losses now | Gains by four | Losses by four |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 1,843 | 51.41 | 39 | 200.17 | 180 | 93 | 179 | 64 | 105 |
| Initial | 1,227 | 34.40 | 32 | 130.98 | 114 | 66 | 114 | 47 | 71 |
| After abstention | 616 | 17.01 | 7 | 69.19 | 66 | 27 | 65 | 17 | 34 |
| Same pool | 222 | 7.25 | 1 | 23.82 | 26 | 12 | 25 | 10 | 13 |
| Same claim | 32 | 0.91 | 0 | 3.45 | 2 | 2 | 2 | 1 | 1 |
| Passed forecasts | 50 | 3.13 | 7 | 2.10 | 3 | 6 | 3 | 5 | 2 |
| Passed after abstention | 22 | 1.60 | 2 | 0.89 | 2 | 3 | 2 | 2 | 1 |

| Funded proposals by state | Cases | Timely improvements | Verified gains | Harms | Gains for later replacements | Gains for one-window replacements | Gains at the intersection |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Both | 47 | 9 | 9 | 1 | 9 | 6 | 6 |
| Original only | 179 | 0 | 0 | 179 | 0 | 0 | 0 |
| Replacement only | 93 | 30 | 30 | 0 | 30 | 22 | 22 |
| Neither | 1,524 | 0 | 0 | 0 | 0 | 0 | 0 |

### What if the checks were removed?

The [policy runs](../../../scripts/matching-research/benchmark-immediate.ts) compare these variants at **155,225 actual minutes each**. All keep the original eligibility, staffing, claimant and nomination restrictions. The gain-only rule drops both risk limits, deadline forecasts and independent evidence. Risk limits restore the two caps. The next three variants also enforce deadlines, using joint probabilities without group offsets, independent immediate probabilities with offsets or the full joint forecasts. Only the final rule uses independent approval evidence. Gains and harms in this table are one-switch replays on each variant's own path.

| Variant | Switches | After abstention | Verified gains | Harms | Repeat losses | Later met | One-window met | Pairs met | Recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Keep original | 0 | 0 | 0 | 0 | 388 | 99,847 | 37,645 | 165,843 | 427 |
| Gain only | 840 | 143 | 38 | 85 | 383 | 99,844 | 37,642 | 165,835 | 423 |
| Risk limits | 52 | 21 | 7 | 5 | 392 | 99,844 | 37,645 | 165,847 | 427 |
| Shared estimates | 1 | 1 | 0 | 0 | 388 | 99,847 | 37,645 | 165,843 | 427 |
| Independent paths | 1 | 0 | 0 | 0 | 388 | 99,847 | 37,645 | 165,843 | 427 |
| Joint forecasts | 50 | 20 | 7 | 3 | 392 | 99,846 | 37,645 | 165,847 | 427 |
| With evidence | 0 | 0 | 0 | 0 | 388 | 99,847 | 37,645 | 165,843 | 427 |

Dropping only the independent evidence requirement allowed 50 switches. Seven produced verified gains in individual replays and three caused harm. The full run increased repeated losses from 388 to 392, with one fewer timely meeting for a later arrival and no additional recovered claims. These comparisons have a common budget 20 minutes below the main benchmark because all diagnostic variants must reach it.

### Workload sensitivity

The combined accounting adds 15 minutes for every routine pair review. Unpaced removes the advance allowance while keeping shift limits. The prospective comparison offers all teams the same total allowance of 203,776 minutes per policy and lets actual use vary. The differences below are against Experiment 26. Experiment 28 matched Experiment 29 in each comparison.

| Comparison | Minutes for 26 | Minutes for 29 | Repeat losses | Later offered | Later met | One-window offered | One-window met | Pairs met | Recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Outreach | 155,245 | 155,245 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| All eleven on identical teams | 45,677 | 45,677 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Add routine reviews | 13,663,867 | 13,663,867 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| No advance allowance | 229,238 | 229,238 | -1 | -6 | -5 | -2 | -4 | -6 | -1 |
| Prospective allowance | 179,583 | 179,583 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Removing the allowance also separated Experiments 22 and 29 under annual pressure. Without any partner switch, the joint allocator funded one extra prompt on the team starting at pool 1,065,400, spending 180 minutes versus 177. With 39,131 minutes matched across policies, Experiment 29 recorded one more repeat loss and one fewer timely meeting for a later arrival in that panel. The differences disappeared on the same 255 teams. The main comparison with the allowance in place had no such funding difference.

## Recommendation and limits

The four-state decomposition helps distinguish a claimant loss from a replacement benefit. It still overestimated gains and underestimated immediate losses among the proposals that passed the validation forecasts. The strongest evidence group did not replicate. Keep the approval limits and the original partner. A useful next test is to estimate uncertainty after the optimizer and forecast screens have selected a proposal. Predefine the candidate groups, check calibration on a new time period, and compare the simplest shared model with the group adjustments before considering any switch.

This is a mathematical and statistical test of the proposed mechanism. Relationship Science supplies research hypotheses and caveats through Session Manager. The lab returns the evidence, uncertainty and subgroup outcomes for review. Neither simulated recovery nor an apparent fit advantage establishes attraction, permission to contact someone or approval for a product change.

[Experiment 30](screened.md) estimates risk specifically among proposals that passed these forecasts. It tests whether first offers survive thinner and denser intake after a decision.

## Reproduce and verify

Use the repository’s Node and pnpm versions and isolated test database setup. Run from the repository root with dependencies installed. The first command regenerates all four modeling cohorts. The loop regenerates the six policy panels.

```sh
set -eu
pnpm exec tsx scripts/matching-research/benchmark-immediate-fit.ts |
  cmp - resources/docs/matching-research/immediate-fit.json
for panel in standard replication busy pressure annual annualPressure
do
  pnpm exec tsx scripts/matching-research/benchmark-immediate.ts "$panel" |
    cmp - "resources/docs/matching-research/immediate-$panel.json"
done
pnpm test tests/matching-immediate-*.test.ts
pnpm typecheck
pnpm exec biome lint --error-on-warnings scripts/matching-research tests/matching-*.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.ts
```

[Model tests](../../../tests/matching-immediate-model.test.ts) check all four outcomes, endpoint overlap, probability normalization, group evidence, calibration counts and cohort isolation. [Replay tests](../../../tests/matching-immediate-replay.test.ts) check the original claim, as-of inputs, evidence isolation and a controlled acceptance. [Benchmark tests](../../../tests/matching-immediate-benchmark.test.ts) compare eleven-way equal cost with exhaustive enumeration, independently rerun all references and reconcile the published results.
