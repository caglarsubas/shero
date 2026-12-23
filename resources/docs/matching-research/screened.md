# Experiment 30 · What risks remain after the optimizer and forecasts agree?

**23 December 2026 UTC · Synthetic offline evaluation · Keep the original assignment**

A claimant is a person owed a recovery opportunity. Substituting another eligible partner can help the new partner while costing someone else their first offer. [Experiment 29](immediate.md) described four possible immediate outcomes for the claimant. Its predictions across all nominations did not settle the question that matters for an actual substitution. How often would a proposal that clears every forecast check cause a loss?

In 102 such proposals on 96 new reviewer teams, **six** would have delayed or displaced at least one timely first offer. Changing arrivals after the decision revealed **three more**. Seven proposals had a verified gain for the replacement partner. Five retained that gain without a measured harm on any replay. The fitted rule could not distinguish those five reliably enough to authorize a switch.

At **154,023 reviewer minutes per policy** across 10,240 fresh pools, Experiment 30 retained every original assignment. It tied Experiment 29 on repeat losses (283), recoveries (432), completed pairs (163,864) and every person's observed first-offer date. No first-offer improvement over Experiment 29 was demonstrated. [Compare all twelve policies](#equal-reviewer-workload) or [inspect the effect of bypassing the safeguards](#removing-protections-for-diagnosis).

## What the model knows

The [sampler](../../../scripts/matching-research/screened-sample.ts) starts with the frozen Experiment 29 policy and resumes that same policy after each decision. An earlier refusal can change the next nomination. Only earlier openings on the same team count toward refusal history. Independent reviewers sharing an opening cannot see one another's outcomes.

1. Keep the existing eligibility, permission, readiness, scheduling, review capacity, protected assignments and last-option constraints. Retain the funded claimant and the original priority band. The replacement must be eligible and within 0.05 ranking points.
2. Require an open replacement deadline, at least 1% forecast probability of a verified joint gain, at most 5% immediate claimant loss, at most 10% adverse outcomes and no predicted claimant recovery decline now, next opening, by four decisions or by the end. These are the existing forecast checks.
3. **Fit only on survivors of both steps, before the evidence decision.** Training on completed swaps would supply zero examples. The original policy approved none in any fit or evaluation split. Each proposal gets one training row, even with three arrival paths.
4. Re-estimate risk in this selected population. Check every limit below, then require separate supporting evidence from comparable reviewer teams. Fall back to the original assignment on any veto. No future calendar, realized response, simulated loss or later proposal enters the decision.

### Matched alternatives and uncertain intake

Each four-pool team starts with 12 entrants per pool. An independent seeded assignment chooses either the original weekly cap of three or a new draw of one or five per pool and week, with equal chances. Admissions respect the 40-person concurrent roster. The standard and high-pressure simulations retain their withdrawal, readiness, cancellation and staffing processes. The later arrival paths are scenarios, without assumed population frequencies.

For each qualifying proposal we [replay the decision](../../../scripts/matching-research/continuation-replay.ts) once with each partner on the same potential events. We repeat this comparison under caps of one and five beginning **next week**, while requiring identical nomination histories, features and decisions through the current opening. A changed future can also change the mix of members and subsequent availability draws. Compare identities within each paired replay only. The model learns whether a loss occurs anywhere on the three paths. These scenarios are correlated observations of one proposal.

| Event | Definition per proposed change |
| --- | --- |
| Immediate loss | The same obligation would recover this opening only with the original partner. |
| Harm | The claimant recovers later, including within a shared deadline, or loses a recovery observed on the original path. Also count loss of a timely replacement offer or meeting. |
| Verified gain | The replacement gains a timely offer or meeting without losing either. The same claimant recovers no later than on the original path. Two unobserved recoveries cannot establish a win. |
| First-offer loss | For any member in any of the four pools, a first offer by their fourth opening moves later within the window or disappears from it. Already waiting people count. A gain elsewhere never erases a loss. |
| Future first-offer loss | The affected member entered strictly after the proposal. Track the subset with one scheduling window separately. |
| Any-path first loss | Some member loses a first offer on the observed, thinner or denser path. Count the proposal once. |
| Any-path harm | Either a first-offer loss or harm to claimant or replacement on at least one path. |
| Protected gain | A verified gain on the observed path with no measured harm on any of the three paths. A gain need not recur on all paths. |

The [individual comparison](../../../scripts/matching-research/screened-impact.ts) uses a stable admission identity within each pool. A first offer lost at the reference week still counts if a later offer repairs it. Include follow-up entrants with four observable decisions. In whole-policy comparisons separate observed recovery within the next four openings, unresolved loss with full observation and incomplete follow-up. Exclude incomplete initial windows. The study cannot establish lifelong protection, an individual guarantee or the effect on real dates.

## Fit and independent evidence

[Sampling and evaluation](../../../scripts/matching-research/benchmark-screened-fit.ts) use fresh ranges in five operating settings. Three quarters of teams in expectation have the advance allowance. Each stage assigns equally many pools to each setting and uses disjoint team identifiers. The six workload panels are separate again.

| Stage | First pool | Pools | Nominations | Passed both screens | Distinct exposed teams |
| --- | ---: | ---: | ---: | ---: | ---: |
| Training | 1,200,000 | 20,480 | 4,807 | 185 | 176 |
| Calibration | 1,225,000 | 10,240 | 2,435 | 94 | 90 |
| Approval evidence | 1,240,000 | 40,960 | 9,666 | 364 | 346 |
| Validation | 1,285,000 | 10,240 | 2,531 | 102 | 96 |

The [estimator](../../../scripts/matching-research/screened-fit.ts) averages the binary outcome vector with the same weights for every component. A half-count on a protected gain and a half-count on a joint failure give each event a smoothed overall rate of `(events + 0.5) / (proposals + 1)`. A narrower group receives its own observed counts plus the parent probability times the selected weight. The denominator is the group count plus that weight. The hierarchy uses refusal history, both schedules, exact operating conditions and then the prior immediate risk above or below 2.5%. Common weights preserve subset probabilities and disjoint events.

Mean calibration Brier error across 11 outcomes was 0.10085, 0.09948, 0.09874, 0.09823 and 0.09770 for parent weights of 2, 8, 32, 128 and 512. **Full pooling won at 0.09736.** The [locked model](screened-fit.json) refits the rates on the 279 training and calibration survivors. The selected estimate assigns the same risk to every survivor. It adds no within-group ranking power. Overlapping outcomes receive equal weight in model choice. This objective gives extra emphasis to related safety outcomes.

### Approval safeguards

The [policy](../../../scripts/matching-research/screened-model.ts) reapplies the immediate, overall harm and gain limits. For this experiment we set additional ceilings of 5% on any first loss, 1% on future first loss, 5% on any-path first loss and 10% on any-path harm. Protected gain must reach 1%. These are experimental cutoffs, without live calibration or product approval.

| Selected risk | Fitted | Limit | Result |
| --- | ---: | ---: | --- |
| Immediate claimant loss | 9.82% | ≤5% | Stop |
| Claimant or replacement harm | 9.82% | ≤10% | Pass |
| Verified gain | 7.68% | ≥1% | Pass |
| First loss | 9.11% | ≤5% | Stop |
| Future first loss | 4.82% | ≤1% | Stop |
| Any-path first loss | 10.54% | ≤5% | Stop |
| Any-path harm | 13.04% | ≤10% | Stop |
| Protected gain | 5.18% | ≥1% | Pass |

Even a proposal passing those checks needs at least 30 independent exposed teams after screening in the exact staffing, pressure, duration, pacing, prior refusal and schedule group. Count any team harm before wins. Require the one-sided exact 95% upper bound for any-path harm at most 10%, the corresponding lower bound on wins among decisive teams above 50%, zero teams with an observed first loss on any path and an upper bound on that incidence at most 5%. Even with zero first losses the latter requires 59 teams.

None reached the evidence stage after the new point checks. Before those checks the largest exact group had 53 exposed teams. Among all 346 exposed evidence teams, 28 showed a first loss on some path, 35 showed any harm and 18 showed a protected win without harm. The pooled upper bounds were 10.93% and 13.19% for first loss and any harm. Pooled evidence cannot authorize an exact-group decision.

## Independent validation

All 102 survivors involved a one-window claimant and a flexible replacement. Other schedule combinations lack validation support at this stage. A member arriving later could have only one window even when the replacement was flexible.

| Selected event | Observed | Expected, 30 | Expected, 29 | Brier, 30 | Brier, 29 | Paired difference ± SE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Immediate claimant loss | 5 | 10.02 | 4.21 | 0.049037 | 0.046819 | +0.002218 ± 0.002458 |
| Claimant or replacement harm | 5 | 10.02 | 4.26 | 0.049037 | 0.046817 | +0.002220 ± 0.002439 |
| Verified gain | 7 | 7.83 | 7.29 | 0.063984 | 0.065818 | −0.001833 ± 0.001072 |
| First loss | 6 | 9.29 | — | 0.056403 | — | — |
| Future first loss | 3 | 4.92 | — | 0.028900 | — | — |
| Future one-window first loss | 1 | 3.83 | — | 0.010475 | — | — |
| Any-path first loss | 9 | 10.75 | — | 0.080743 | — | — |
| Any-path harm | 10 | 13.30 | — | 0.089472 | — | — |
| Protected gain | 5 | 5.28 | — | 0.046624 | — | — |

Lower Brier error is better. Differences are Experiment 30 minus 29 on the same survivors. Standard errors cluster paired errors by reviewer team. All three approximate 95% intervals include zero. The new estimate overpredicted immediate losses, while the older model expected 15.10 against 28 observed in the separate evidence set. Sparse outcomes and sensitivity to the split make either direction uncertain. No previous estimates exist for the newly defined endpoints.

| Intake on validation | Screened | Verified gains | Immediate losses | First losses | Future first losses | Any-path first losses | Protected gains |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original cap | 47 | 3 | 4 | 4 | 2 | 5 | 2 |
| Varying cap | 55 | 4 | 1 | 2 | 1 | 4 | 3 |
| After prior refusal, either cap | 65 | 4 | 3 | 2 | 1 | 3 | 4 |

Across the 96 exposed validation teams, nine would have experienced a first-offer loss on at least one path. The one-sided 95% upper bound was 15.79%. Ten teams showed some harm across the scenarios, with an upper bound of 17.03%. Both exceed the study ceilings. These group results apply to proposals passing the earlier forecasts. They do not estimate risk among approved swaps.

### People affected by one decision

The rows below count person-proposal exposures in simulated comparisons. The same member can appear in multiple proposals. Later admissions differ across paths, so these are scenario counts with separate denominators. First gains combine earlier and newly timely offers.

| Path | Proposals with a first loss | Timely reference offers | Delays | Misses | First gains | Future delays / misses | Future single-window misses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Observed | 6 | 7,018 | 1 | 6 | 23 | 1 / 2 | 1 |
| Thin | 4 | 3,295 | 0 | 4 | 18 | 0 / 0 | 0 |
| Dense | 7 | 8,655 | 0 | 8 | 16 | 0 / 4 | 3 |

For example, in training team 1,206,780 both partners recovered the claimant immediately at opening 25, yet a later entrant with one scheduling window missed their first offer. Team 1,210,856 showed no first loss on its original path and a loss with thinner subsequent intake. These are regression cases, excluded from validation.

## Equal reviewer workload

The [benchmark](../../../scripts/matching-research/benchmark-screened.ts) reruns Experiments 19–30 on identical synthetic inputs. The [six panels](../../../scripts/matching-research/screened-panels.ts) contain 10,240 new pools and 2,560 teams. The first four panels run for 26 active weeks and the annual panels for 52. Of these, 1,267 teams have fluctuating intake. There are 974,707 active-period admissions, including 851,827 later arrivals, 487,002 one-window members and 425,638 in both groups. Another 177,619 arrive in the eight follow-up weeks.

Every policy spends **154,023 actual reviewer minutes** on setup, outreach and verification. Each four-pool team starts with a prospective allowance of 12 minutes plus two per active week, within existing shift limits. In each of 80 blocks of 32 teams the [allocation solver](../../../scripts/matching-research/continuous-workload.ts) finds maximum equal realized expenditure. Unfunded teams receive ordinary service. This comparison is retrospective because reply timing affects expenditure. The first pre-drawn order supplies the main comparison. The other 31 orders per panel test sensitivity on the same people.

| Panel and result | First pool | Pools | Minutes each | Nominations | Passed E29 screens | Repeat losses | Recovered claims |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](screened-standard.json) | 1,300,000 | 2,048 | 24,802 | 438 | 0 | 55 | 112 |
| [Replication](screened-replication.json) | 1,303,000 | 2,048 | 24,482 | 407 | 0 | 44 | 109 |
| [Reduced staffing](screened-busy.json) | 1,306,000 | 1,024 | 11,864 | 215 | 3 | 18 | 45 |
| [Reduced staffing under pressure](screened-pressure.json) | 1,309,000 | 2,048 | 26,525 | 175 | 16 | 2 | 15 |
| [Annual](screened-annual.json) | 1,312,000 | 2,048 | 49,177 | 546 | 19 | 162 | 132 |
| [Annual under pressure](screened-annualPressure.json) | 1,315,000 | 1,024 | 17,173 | 76 | 10 | 2 | 19 |

Timely offers and meetings count distinct people in their first four openings. Completed pairs include follow-up. Repeat losses count people who missed ordinary-service offers in at least two separate weeks before completing a meeting. Recoveries count the same obligations out of 49,022 left open by ordinary service. All 12 policies use the same definitions.

| Experiment | Funded teams | Repeat losses | Later offers | Later meetings | One-window offers | One-window meetings | Pairs | Recoveries |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 2,177 | 514 | 430,985 | 98,099 | 198,161 | 37,039 | 163,836 | 414 |
| 20 · Proposal risk | 2,425 | 238 | 430,154 | 97,859 | 197,755 | 36,953 | 163,869 | 466 |
| 21 · Later reservations | 2,335 | 253 | 430,271 | 97,896 | 197,809 | 36,963 | 163,890 | 467 |
| 22 · Tuesday release and minimum access | 2,230 | 283 | 430,329 | 97,905 | 197,869 | 36,973 | 163,864 | 432 |
| 23 · Joint allocation | 2,232 | 261 | 430,342 | 97,872 | 197,870 | 36,963 | 163,816 | 415 |
| 24 · Claimant protection | 2,230 | 284 | 430,330 | 97,904 | 197,864 | 36,971 | 163,846 | 432 |
| 25 · Paired differences | 2,230 | 283 | 430,327 | 97,908 | 197,861 | 36,969 | 163,862 | 431 |
| 26 · Evidence by schedule | 2,230 | 283 | 430,329 | 97,905 | 197,869 | 36,973 | 163,864 | 432 |
| 27 · Evidence by operating conditions | 2,230 | 283 | 430,329 | 97,905 | 197,869 | 36,973 | 163,864 | 432 |
| 28 · Joint gain with partial pooling | 2,230 | 283 | 430,329 | 97,905 | 197,869 | 36,973 | 163,864 | 432 |
| 29 · Four immediate outcomes | 2,230 | 283 | 430,329 | 97,905 | 197,869 | 36,973 | 163,864 | 432 |
| 30 · Risk after screening | 2,230 | 283 | 430,329 | 97,905 | 197,869 | 36,973 | 163,864 | 432 |

### Access and uncertainty

A pass requires fewer repeat losses, no drop in completed pairs, recovered claims or timely offers and meetings for later entrants, and no reduction in timely offers or meetings or increase in repeat losses for one-window members and the later one-window subgroup. The final column counts orders meeting all criteria against one reference, out of 192. These orders do not constitute 192 independent replications.

| Experiment | One-window repeats | Later one-window repeats | Later one-window offers | Later one-window meetings | Orders passed |
| --- | ---: | ---: | ---: | ---: | ---: |
| 19 | 178 | 175 | 167,934 | 30,988 | 0 |
| 20 | 81 | 80 | 167,567 | 30,907 | 1 |
| 21 | 90 | 88 | 167,619 | 30,917 | 0 |
| 22 | 100 | 99 | 167,677 | 30,927 | 0 |
| 23 | 94 | 93 | 167,677 | 30,917 | 0 |
| 24 | 101 | 100 | 167,672 | 30,925 | 1 |
| 25 | 102 | 101 | 167,670 | 30,923 | 3 |
| 26 | 100 | 99 | 167,677 | 30,927 | 0 |
| 27 | 100 | 99 | 167,677 | 30,927 | 0 |
| 28 | 100 | 99 | 167,677 | 30,927 | 0 |
| 29 | 100 | 99 | 167,677 | 30,927 | 0 |
| 30 | 100 | 99 | 167,677 | 30,927 | — |

Changes are Experiment 30 minus the reference. The approximate standard error for the repeat-loss count combines within-panel paired block variances, scaling each reported per-pool standard error by the number of pools. Opposing individual changes count separately even if the net is zero. Each cell with a slash shows gains followed by losses.

| Reference | Δ repeat losses | Approx. SE | Later offers | Later meetings | One-window offers | Later one-window offers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 | -231 | 41.30 | 2,222 / 2,878 | 843 / 1,037 | 1,245 / 1,537 | 1,226 / 1,483 |
| 20 | 45 | 19.20 | 1,361 / 1,186 | 457 / 411 | 768 / 654 | 758 / 648 |
| 21 | 30 | 17.30 | 1,095 / 1,037 | 375 / 366 | 636 / 576 | 629 / 571 |
| 22 | 0 | 0.00 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| 23 | 22 | 9.18 | 384 / 397 | 155 / 122 | 220 / 221 | 220 / 220 |
| 24 | -1 | 3.07 | 37 / 38 | 12 / 11 | 22 / 17 | 22 / 17 |
| 25 | 0 | 2.04 | 39 / 37 | 10 / 13 | 24 / 16 | 23 / 16 |
| 26 | 0 | 0.00 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| 27 | 0 | 0.00 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| 28 | 0 | 0.00 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| 29 | 0 | 0.00 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

### Same reviewers and identical funding

A [separate solver](../../../scripts/matching-research/standby-work.ts) maximizes the number of identical funded teams at equal minutes. Each row compares Experiment 30 to one earlier policy under that stricter restriction. The comparison can change as the funded population changes.

| Reference | Teams | Minutes | Δ repeats | Δ later offers | Δ later meetings | Δ one-window offers | Δ one-window meetings | Δ pairs | Δ recoveries |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 | 2,041 | 145,272 | -171 | -491 | -176 | -242 | -53 | 46 | 43 |
| 20 | 1,416 | 94,021 | 36 | 28 | 15 | 25 | 6 | -6 | -47 |
| 21 | 1,578 | 109,749 | 21 | -54 | -22 | 1 | -11 | -27 | -28 |
| 22 | 2,559 | 179,258 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 23 | 2,394 | 167,505 | 13 | -48 | 1 | -36 | 0 | 16 | 8 |
| 24 | 2,541 | 178,017 | 2 | 4 | 1 | 3 | -1 | 6 | 0 |
| 25 | 2,547 | 178,433 | 1 | 3 | 1 | 1 | 1 | 0 | 0 |
| 26 | 2,560 | 179,311 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 27 | 2,560 | 179,311 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 28 | 2,560 | 179,311 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 29 | 2,560 | 179,311 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

The annual high-pressure panel had no positive allocation that funded the same teams at identical cost within each block for Experiments 20 and 30. This excludes that panel from the comparison with 20 and the joint restriction below. It remains in the primary equal-minutes comparison.

Requiring **all twelve** policies to fund the same teams in the remaining panels left 637 teams and 42,082 minutes each. Counting everyone in those panels, Experiment 30 had 68 repeat losses, compared with 68 under Experiment 29 and 67 under Experiment 23. Excluded teams continue with ordinary service. In the primary comparison none of the 192 panel and order combinations passed every safeguard against all eleven references at once.

Matching aggregate outcomes need not imply identical review decisions. Before funding, team 1,303,456 used 50 minutes in Experiment 22 and 53 in Experiment 30, which sent one extra prompt. The observed access measures agreed. The common-team check therefore excludes that team against Experiment 22. Experiment 26 made six substitutions on the primary funded sample, also with no net difference in the reported outcomes.

### What the forecast survivors would have changed

| Proposals | Count | Gains | Immediate losses | Harm | First losses | Future first losses | Future one-window first losses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All passing 29 | 48 | 0 | 2 | 2 | 2 | 0 | 0 |
| After refusal | 23 | 0 | 0 | 0 | 0 | 0 | 0 |
| Approved | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Each row above counts proposals. A loss means at least one person would have lost access had the proposed change been made. These are single-decision counterfactuals within funded Experiment 30 histories. The arrival stresses were scored in the separate forecast study. Workload panels measure the realized arrival path. Below, counts refer to individual comparisons, with overlap among rows and potentially multiple decisions per person. Recovery only counts observed offers within four subsequent openings.

| Members | Reference first offers | Delays | Misses | Advances or new offers | Observed recoveries |
| --- | ---: | ---: | ---: | ---: | ---: |
| All | 3,296 | 0 | 2 | 3 | 0 |
| Later | 3,296 | 0 | 2 | 3 | 0 |
| One window | 1,279 | 0 | 2 | 1 | 0 |
| Later and one window | 1,279 | 0 | 2 | 1 | 0 |
| Entering after proposal | 2,849 | 0 | 0 | 0 | 0 |
| Future and one window | 1,117 | 0 | 0 | 0 | 0 |
| Other pool | 2,535 | 0 | 0 | 0 | 0 |
| Follow-up entrant | 1,098 | 0 | 0 | 0 | 0 |

### Removing protections for diagnosis

A second equal-workload allocation includes all earlier policies and five controls. The forecasts-only control approves every qualifying Experiment 29 proposal, bypassing both evidence checks and the new risk estimates. It resumes its own decisions after each change. The next three rows add the selected claimant and replacement estimates, the first-offer thresholds and the arrival stress limits in sequence. Only the last row enforces the new evidence rule. These diagnostic controls are ineligible for adoption.

| Control | Swaps | Verified gains | Harm | Repeat losses | Later offers | Later meetings | One-window offers | Recoveries |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Retain | 0 | 0 | 0 | 283 | 430,329 | 97,905 | 197,869 | 432 |
| 29 forecasts only | 48 | 0 | 2 | 283 | 430,325 | 97,904 | 197,867 | 432 |
| Add selected risk | 0 | 0 | 0 | 283 | 430,329 | 97,905 | 197,869 | 432 |
| Add first offers | 0 | 0 | 0 | 283 | 430,329 | 97,905 | 197,869 | 432 |
| Add arrival stress | 0 | 0 | 0 | 283 | 430,329 | 97,905 | 197,869 | 432 |
| Full 30 | 0 | 0 | 0 | 283 | 430,329 | 97,905 | 197,869 | 432 |

Each row spends 154,023 minutes. The pooled immediate-risk estimate alone vetoes every proposal that passed both screens. We cannot identify an incremental effect of later checks from these rows. In particular, zero observed losses among approved changes gives no conditional safety estimate.

The next table compares the resulting **whole trajectories** with Experiment 29. It replays the actual funding choices and compares each person's first offer once, including complete follow-up windows. The diagnostic and main comparisons each use their own common budget.

| Compared with 29 | Funding changed, teams | Loss teams | Delays | Misses | Gains | Recovered | Unresolved | Incomplete follow-up |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full 30 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 29 forecasts only | 4 | 4 | 0 | 6 | 4 | 1 | 5 | 0 |

Across the whole policy comparison, 66,600 entrants lacked four initial observations. A missing first offer by opening four is observed even if there is too little time to determine recovery. Any net differences in the diagnostic reflect both the changed decisions and any changes to the funded teams.

| Whole policy compared with 29 | Reference offers | Delays | Misses | Advances or new offers | Observed recoveries |
| --- | ---: | ---: | ---: | ---: | ---: |
| Full 30 · Later | 486,184 | 0 | 0 | 0 | 0 |
| Full 30 · One window | 219,494 | 0 | 0 | 0 | 0 |
| Full 30 · Later and one window | 189,302 | 0 | 0 | 0 | 0 |
| Full 30 · Follow-up entrants | 55,855 | 0 | 0 | 0 | 0 |
| 29 forecasts only · Later | 486,184 | 0 | 6 | 4 | 1 |
| 29 forecasts only · One window | 219,494 | 0 | 4 | 2 | 0 |
| 29 forecasts only · Later and one window | 189,302 | 0 | 4 | 2 | 0 |
| 29 forecasts only · Follow-up entrants | 55,855 | 0 | 0 | 0 | 0 |

Here later means entering after the first opening. The single-decision analysis above uses the proposal date to identify future entrants. A person may belong to more than one group.

**Where the six misses occurred.** Two were on teams funded under both policies. Both people had one scheduling window. Four were on teams that lost funding, including two more people with one window. One of those four losses recovered. The four gains consisted of two earlier offers and two newly timely offers. That leaves four fewer people with a timely offer. The six misses cannot all be attributed to partner selection alone.

To reproduce that split, use the diagnostic branch of [the timing comparison](../../../scripts/matching-research/benchmark-screened.ts). Group each complete observation by whether the two funding flags differ. In the first group of unchanged flags the misses are on teams 1,309,716 and 1,310,016. Among changed flags there is one miss on team 1,310,000 and three on team 1,313,864. Treat a gain as an advance when the reference offer was already timely.

### Other workload definitions

The combined check adds 15 minutes per reviewed pair. The unpaced comparison removes the advance allowance before matching realized outreach minutes. The prospective check keeps the same advance allowance but allows actual spending to vary.

| Basis | 30 minutes | 29 minutes | Δ repeats | Δ later offers | Δ later meetings | Δ one-window offers | Δ one-window meetings | Δ pairs | Δ recoveries |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Combined | 13,463,630 | 13,463,630 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Unpaced | 228,775 | 228,775 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Prospective | 179,311 | 179,311 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

## Decision and next study

**Retain the original partners.** In the funded comparison 48 of 1,857 nominations passed the earlier screens. The hypothetical changes produced no verified gains for replacement partners and two immediate claimant losses. The 102 validation proposals came from a different sample, with both paced and unpaced teams. Those outcomes should remain separate.

- Experiment 30 matched the main totals for Experiments 22 and 26–29. Against 29 it also kept every first-offer date, including people entering during follow-up. The fitted rule refused all substitutions. The data cannot establish safety after approval or the added protection of the arrival test by itself.
- Experiment 20 had the fewest repeat losses (238). Compared with 20, Experiment 30 had 45 more repeat losses and 34 fewer recovered claims, alongside 175 more timely offers to later arrivals and 114 more to one-window members. The people who lost access still matter. The net gain of 175 later offers includes 1,186 losses.
- Experiment 19 delivered the most later offers but incurred 514 repeat losses. Experiment 21 recorded the most completed pairs and recovered claims. Experiment 23 reduced repeat losses relative to 30, with 48 fewer completed pairs and 17 fewer recoveries. No policy led on every measure.

The next test should compare two eligible alternatives for the **same** claimant and review slot against keeping the original partner. Fix the funded teams before replay and account for any extra minutes separately. Sample more teams that actually clear both screens, including schedule combinations absent here. Record whether a late entrant with one window still has another feasible option. Keep the three arrival scenarios, the original deadlines and independent team evidence. Test any new model on untouched pools before reconsidering the thresholds.

These simulations do not validate real arrival rates, preferences, consent, staffing or relationship outcomes. They change no member-facing behavior.

[Experiment 31](slot.md) compares multiple eligible partners for the same funded claim and opening. It measures first-offer risk for each waiting person and isolates comparisons in which every policy funds the same reviewers.

## Reproduce and verify

Use the repository's Node and pnpm versions, installed dependencies and isolated test database. Run from the repository root. The fit command generates four disjoint samples spanning 81,920 pools. Each workload command generates its own panel. Full simulation is CPU intensive.

```sh
set -eu
pnpm exec tsx scripts/matching-research/benchmark-screened-fit.ts |
  cmp - resources/docs/matching-research/screened-fit.json
for panel in standard replication busy pressure annual annualPressure
do
  pnpm exec tsx scripts/matching-research/benchmark-screened.ts "$panel" |
    cmp - "resources/docs/matching-research/screened-$panel.json"
done
pnpm test tests/matching-screened-*.test.ts
pnpm typecheck
pnpm exec biome lint --error-on-warnings scripts/matching-research tests/matching-*.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.ts
```

[Model tests](../../../tests/matching-screened-model.test.ts) check nested probabilities, evidence, first-offer timing and incomplete observation. [Replay tests](../../../tests/matching-screened-replay.test.ts) vary the future while keeping the past fixed, check an entrant with one window and exercise a controlled approval. [Benchmark tests](../../../tests/matching-screened-benchmark.test.ts) compare the twelve-way solver with exhaustive enumeration, replay a block with every reference, verify the six reports and isolate changes in funded teams.
