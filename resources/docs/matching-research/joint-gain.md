# Experiment 28 · Timely access for a replacement partner without delaying the claimant

[Research index](README.md) · [19](counterfactual.md) · [20](proposal.md) · [21](arrival.md) · [22](standby.md) · [23](joint.md) · [24](claimant.md) · [25](paired.md) · [26](selective.md) · [27](continuation.md) · [Model and validation](joint-gain-fit.json) · [Benchmark](../../../scripts/matching-research/benchmark-joint-gain.ts) · [Reproduce](#reproduce-and-verify)

## Decision

**Keep partner changes offline.** The scheduler kept the original partner on all 1,860 nominations. No operating group met the evidence requirements. At **154,253 actual reviewer minutes per algorithm**, Experiment 28 reproduced the outcomes of Experiments 22 and 27 across 10,240 new synthetic pools.

The main obstacle appeared before the evidence check. In 76 of 2,408 validation decisions, a switch would have improved the replacement’s timely access without delaying the claimant. **All 76 failed the 5% immediate-loss screen.** Partial pooling improved forecasts over estimating each group separately. A simple rate by prior abstention history was more accurate overall.

| Experiment | Teams selected | Repeat losses | Still waiting | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 2,177 | 536 | 213 | 441,382 | 100,658 | 202,850 | 38,342 | 166,608 | 431 |
| 20 · Proposal risk | 2,436 | 250 | 107 | 440,692 | 100,400 | 202,502 | 38,197 | 166,548 | 455 |
| 21 · Later reservations | 2,341 | 298 | 112 | 440,773 | 100,428 | 202,515 | 38,216 | 166,538 | 441 |
| 22 · Tuesday release and minimum access | 2,231 | 331 | 132 | 440,774 | 100,435 | 202,581 | 38,216 | 166,554 | 410 |
| 23 · Joint allocation | 2,233 | 325 | 127 | 440,807 | 100,419 | 202,604 | 38,211 | 166,523 | 387 |
| 24 · Claimant protection | 2,231 | 326 | 132 | 440,770 | 100,436 | 202,570 | 38,212 | 166,554 | 407 |
| 25 · Paired differences | 2,231 | 325 | 132 | 440,773 | 100,434 | 202,578 | 38,214 | 166,557 | 408 |
| 26 · Evidence by schedule | 2,231 | 331 | 132 | 440,775 | 100,436 | 202,581 | 38,217 | 166,554 | 410 |
| 27 · Evidence by operating conditions | 2,231 | 331 | 132 | 440,774 | 100,435 | 202,581 | 38,216 | 166,554 | 410 |
| 28 · Joint gain with partial pooling | 2,231 | 331 | 132 | 440,774 | 100,435 | 202,581 | 38,216 | 166,554 | 410 |

All ten policies were rerun on the same pools and potential events. The totals cover everyone in the active cohort, including people who received ordinary service. No actual member data, outreach, permission changes or production matching changes were involved.

## What counts as a joint gain

The original claimant has an outstanding recovery obligation and a funded review. A proposed replacement is an eligible alternative to the partner already chosen for that review. The question is whether the switch helps the replacement **and** lets the claimant recover by the same week or sooner.

The [paired replay](../../../scripts/matching-research/continuation-replay.ts) changes one decision while preserving the incoming history, original obligation, other funded claims, reviewer slots and dispatch time. Both paths then resume the same policy with the same external events. Future nominations and abstentions are recomputed on each path.

The [joint label](../../../scripts/matching-research/joint-gain-fit.ts) requires all three conditions.

1. The replacement gains a first offer or a completed meeting within four weekly decisions of their own arrival. An offer that would have happened anyway gives no credit.
2. The replacement loses neither timely outcome. A gain in one cannot offset a loss in the other.
3. The original claimant receives an offer closing the same obligation. It must arrive no later than on the original path. A verified recovery when the first path never recovered counts. Two unresolved paths give no credit.

Exact weeks matter. A change from week one to week two is a delay even when both offers beat the four-decision deadline. Any delay or loss of either replacement outcome counts as harm. An immediate loss occurs when the original partner would have closed the claim in the decision week and the replacement would miss it. Other members’ outcomes and costs are measured separately in the full policy runs.

### Sampling decisions that follow earlier abstentions

The [sampling script](../../../scripts/matching-research/joint-gain-sample.ts) runs the frozen Experiment 27 scheduler and records only the optimizer’s nominated changes. It keeps the eligibility, permission, availability, capacity, last-option and risk screens, the original claimants and protected assignments. Alternatives must be in the same priority band and within 0.05 ranking points of the first partner.

History counts strictly earlier weeks in which this team declined a proposed switch. The model also uses the pool, whether the same claim was affected and time since the team last declined. Simultaneous nominations cannot influence one another’s history. The same claim requires the same pool, claimant and opening week. A new nomination never resets the obligation.

Each stage uses distinct teams of four pools spread across five settings. A seeded draw assigns an advance allowance to three quarters of the teams in expectation. The model is fitted and calibrated before the independent evidence check. A fresh validation cohort measures forecast performance. The policy comparison uses a further six disjoint samples.

| Stage | Pools | Teams | Nominations | After abstention | Same pool | Same claim | Open window | Joint gains | Immediate losses | Any harm |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Train | 20,480 | 5,120 | 4,693 | 1,773 | 638 | 62 | 2,306 | 145 | 496 | 498 |
| Calibrate | 10,240 | 2,560 | 2,347 | 878 | 308 | 24 | 1,200 | 63 | 224 | 224 |
| Evidence | 40,960 | 10,240 | 9,444 | 3,622 | 1,325 | 129 | 4,677 | 260 | 932 | 934 |
| Validate | 10,240 | 2,560 | 2,408 | 942 | 336 | 34 | 1,174 | 76 | 235 | 235 |

“Open window” means the replacement is still within their first four weekly decisions. “Same pool” and “Same claim” are nested subsets of “After abstention”. Counts refer to nominations, so a person may appear more than once.

## Joint model and partial pooling

The [model](../../../scripts/matching-research/joint-gain-model.ts) estimates the probability of a joint gain directly from paired outcomes. It uses information available before dispatch, including the difference between the two partners, the current claim, the proposed partner’s prior offers, remaining time, readiness, eligible links and history of earlier abstentions. Closed windows receive zero probability of timely improvement.

The model separates three mutually exclusive events.

- **Joint gain** is fitted on decisions with an open window.
- **Immediate claimant loss** is fitted among decisions without a joint gain. Its conditional probability is multiplied by the probability of no gain.
- **Other harm** is fitted among decisions with neither outcome above. Its conditional probability is multiplied by the remaining probability mass. Adding immediate loss gives total harm.

Within each event, the model uses the same feature weights across settings. The [fit](../../../scripts/matching-research/joint-gain-fit.ts) uses penalized logistic regression and Platt calibration on a separate cohort. It then estimates successively more specific intercept adjustments for prior abstention, both schedules within that history, and the exact operating group. Each correction fits the remaining calibration error after its parent. The penalty of three on the log-odds correction pulls small groups toward the parent. These are regularized estimates with a fixed penalty, so the uncertainty estimates below omit uncertainty in the fitted model. An empty group inherits the parent unchanged.

A component with fewer than five observations of either class in training or calibration starts from the smoothed training rate, adding half an event and half a non-event. Other harm had only two events in training and none in calibration. It uses that fallback with the same regularized adjustments. The separate four-horizon [recovery estimates](../../../scripts/matching-research/paired-fit.ts) share training examples across histories and retain schedule-specific calibration.

### Decision and approval rules

These are offline research choices. The thresholds were fixed before checking validation outcomes.

1. Require an open window and at least a 1% predicted chance of joint gain.
2. Require immediate claimant loss probability of at most 5% and total harm probability of at most 10%.
3. Require no forecast reduction in recovery of this claim this week, by next week, within four decisions or by the end of follow-up.
4. Require independent evidence specific to the exact conditions. If any check fails, keep the funded claimant, original partner and reviewer slot. There is no second search or extra contact.

### Independent evidence by operating conditions

There are **80 groups**. The five operating settings are crossed with two allowance rules, prior team abstention or none, and a single or multiple scheduling windows for each of the claimant and replacement. The standard replication shares the standard setting. Neither partial pooling nor another team’s history in a different group can supply approval evidence.

Only proposals passing the predictions enter the evidence counts. Count each exposed team once per group. Any harm on that team overrides any joint gain. Require at least 30 distinct teams, a one-sided 95% exact upper bound of at most 10% on the proportion of teams with any harm, and a one-sided 95% exact lower bound above 50% on the win share among teams with a gain or harm. Teams with no change contribute to the harm denominator only. These bounds assume independent teams within each group and provide no simultaneous coverage or individual guarantee.

The evidence cohort was expanded from 15,360 to 40,960 pools. Of 9,444 decisions, 4,677 had an open window and 101 passed the gain and risk thresholds. The four recovery checks left **51 decisions across eight groups**. All occurred before the first abstention. The remaining 72 groups had no exposed teams.

| Setting | Allowance | Claimant windows | Replacement windows | Teams | Harmed teams | Winning teams | Upper harm bound |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Reduced staffing | Yes | Several | Several | 6 | 2 | 0 | 72.87% |
| Pressure | Yes | Several | Several | 1 | 0 | 0 | 95.00% |
| Pressure | Yes | One | Several | 18 | 1 | 0 | 23.77% |
| Pressure | No | Several | Several | 2 | 0 | 0 | 77.64% |
| Pressure | No | Several | One | 1 | 0 | 0 | 95.00% |
| Pressure | No | One | Several | 11 | 0 | 0 | 23.84% |
| Annual pressure | Yes | Several | Several | 4 | 1 | 0 | 75.14% |
| Annual pressure | No | One | Several | 8 | 0 | 0 | 31.23% |

No group had more than 18 teams. The 51 decisions produced four harmed teams and no joint wins. Even if sample size were sufficient, those outcomes could not establish a positive win share. The [evidence file](joint-gain-fit.json) includes all groups, fitted coefficients and calibration counts.

## Independent validation

The [evaluation](../../../scripts/matching-research/benchmark-joint-gain-fit.ts) compares partial pooling with three alternatives on the same held-out decisions. **Shared** omits the group calibration adjustments. **History rate** uses the observed training gain rate for an open window with or without a prior abstention. **Local rate** uses only that exact group’s training observations. Both rates include the half-event correction. All methods assign zero when the window has closed.

Lower Brier scores mean better probability estimates. The last two columns compare partial pooling with the history rate. The standard errors use paired squared-error differences clustered by reviewer team, conditional on the fitted models. Rows overlap.

| Group | Decisions | Predicted gains | Observed | Partial | Shared | History rate | Local rate | Difference | Std. error |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 2,408 | 58.84 | 76 | 0.029828 | 0.029628 | 0.029479 | 0.031610 | 0.000350 | 0.000198 |
| Window open | 1,174 | 58.84 | 76 | 0.061181 | 0.060769 | 0.060464 | 0.064836 | 0.000717 | 0.000406 |
| No earlier abstention | 1,466 | 36.56 | 42 | 0.027090 | 0.026979 | 0.027003 | 0.027436 | 0.000086 | 0.000220 |
| After abstention | 942 | 22.28 | 34 | 0.034091 | 0.033749 | 0.033331 | 0.038106 | 0.000760 | 0.000372 |
| After, window open | 443 | 22.28 | 34 | 0.072491 | 0.071764 | 0.070875 | 0.081028 | 0.001616 | 0.000791 |
| Same pool | 336 | 7.87 | 12 | 0.034006 | 0.033492 | 0.033054 | 0.038334 | 0.000952 | 0.000627 |
| Same claim | 34 | 0.34 | 1 | 0.026529 | 0.026393 | 0.026689 | 0.025066 | −0.000160 | 0.001026 |
| One-window claimant | 2,076 | 45.46 | 66 | 0.029761 | 0.029624 | 0.029671 | 0.030522 | 0.000090 | 0.000208 |
| One-window replacement | 2,092 | 37.65 | 47 | 0.021383 | 0.021323 | 0.021236 | 0.022346 | 0.000147 | 0.000183 |

The model predicted 58.84 gains and the simulations produced 76. It improved over independent local rates, but the shared model and history rate both had smaller errors overall. After a previous abstention it predicted 22.28 gains against 34 observed. Only ten of the 34 same-claim decisions had an open window, with one joint gain. These data cannot establish reliable accuracy for repeat claimants.

All 76 joint gains involved recovery this week. The first partner would have secured the same timing in 19 cases, a later recovery in 41 and no recovery by the end of follow-up in 16. In the independent evidence cohort, 259 of 260 joint gains also involved immediate recovery. This pattern suggests that the immediate outcomes of the two alternatives deserve closer study.

### Immediate risk and access by setting

| Group | Decisions | Joint gains | Predicted immediate losses | Observed losses | 27 Brier | 28 Brier | Passed predictions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 2,408 | 76 | 238.86 | 235 | 0.088090 | 0.087768 | 11 |
| Window open | 1,174 | 76 | 114.78 | 102 | 0.080177 | 0.079465 | 11 |
| No earlier abstention | 1,466 | 42 | 129.89 | 147 | 0.089882 | 0.089982 | 11 |
| After abstention | 942 | 34 | 108.97 | 88 | 0.085301 | 0.084323 | 0 |
| After, window open | 443 | 34 | 52.52 | 39 | 0.081721 | 0.080251 | 0 |
| Standard | 476 | 16 | 49.61 | 51 | 0.096988 | 0.097036 | 0 |
| Reduced staffing | 434 | 14 | 44.52 | 60 | 0.120231 | 0.120192 | 0 |
| Reduced staffing under pressure | 280 | 7 | 21.76 | 18 | 0.062199 | 0.061084 | 7 |
| Annual | 788 | 24 | 90.82 | 76 | 0.085718 | 0.086364 | 0 |
| Annual under pressure | 430 | 15 | 32.15 | 30 | 0.067004 | 0.064735 | 4 |

Immediate-loss Brier error fell slightly overall. Calibration after abstention remained poor, with 108.97 losses predicted and 88 observed. Both errors concern the decision-week loss to the original claimant. Experiment 27 did not directly forecast the stricter joint event.

### Which opportunities the risk check missed

The following diagnostic groups decisions with open windows by predicted immediate loss. These slices were examined after fitting. They did not change the model, its thresholds or the policy comparison.

| Immediate-loss probability | Decisions | Predicted gains | Joint gains | Predicted immediate losses | Immediate losses |
| --- | ---: | ---: | ---: | ---: | ---: |
| Up to 5% | 22 | 1.27 | 0 | 1.05 | 1 |
| Over 5% to 10% | 617 | 31.77 | 40 | 46.88 | 46 |
| Over 10% to 15% | 475 | 22.22 | 27 | 56.14 | 47 |
| Over 15% | 60 | 3.59 | 9 | 10.71 | 8 |

The 1% joint gain threshold passed all 1,174 open-window decisions. The immediate limit excluded 1,152, including every joint gain. The 22 surviving decisions had one immediate loss and no joint gains. The four recovery checks eliminated 11 more, and the remaining 11 lacked local evidence. All 443 open decisions following an abstention failed the immediate check.

In the separate evidence cohort, the 101 open decisions at or below 5% produced **nine immediate losses against 4.81 expected** and two joint gains against 7.16 expected. A larger approval cohort alone would not remedy the model’s ranking of these opportunities. The counts above describe one-at-a-time replays. They cannot be added to whole-policy totals.

## Individual opportunity replays

The primary staffing order selected teams with 1,860 nominations. Each replay asks what would have changed if the scheduler had approved that one switch and resumed Experiment 28. The original and replacement timelines share the same history up to the decision. Every count below concerns a nomination. Several can involve the same people, and changing one decision may change later nominations. The gains and harms cannot be added to the population totals.

| History | Nominations | Open window | Predicted gains | Joint gains | Predicted harm | Observed harm | Immediate losses | Offers gained / lost | Meetings gained / lost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 1,860 | 860 | 42.68 | 53 | 188.67 | 194 | 194 | 51 / 2 | 14 / 0 |
| No prior abstention | 1,219 | 563 | 27.47 | 32 | 105.72 | 133 | 133 | 31 / 1 | 8 / 0 |
| Earlier abstention | 641 | 297 | 15.20 | 21 | 82.95 | 61 | 61 | 20 / 1 | 6 / 0 |
| Same pool | 234 | 113 | 5.72 | 9 | 31.08 | 26 | 26 | 9 / 0 | 3 / 0 |
| Same claim | 29 | 12 | 0.54 | 0 | 3.77 | 2 | 2 | 0 / 0 | 0 / 0 |
| Passed predictions | 10 | 10 | 1.05 | 0 | 0.48 | 2 | 2 | 0 / 0 | 0 / 0 |

The final two columns count timely outcomes for the proposed replacement. A single nomination can improve both measures. A switch counts as a joint gain only once. The following table separates nominations by the first check that stopped them.

| First check | Nominations | Open window | Predicted gains | Joint gains | Predicted harm | Observed harm | Immediate losses | Offers gained / lost | Meetings gained / lost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Window closed | 1,000 | 0 | 0 | 0 | 101.85 | 109 | 109 | 0 / 0 | 0 / 0 |
| Insufficient joint gain | 1 | 1 | 0.01 | 0 | 0.07 | 0 | 0 | 0 / 0 | 0 / 0 |
| Immediate risk above 5% | 846 | 846 | 41.46 | 53 | 86.13 | 83 | 83 | 51 / 2 | 14 / 0 |
| Total harm risk above 10% | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
| Recovery forecast declined | 3 | 3 | 0.16 | 0 | 0.15 | 0 | 0 | 0 / 0 | 0 / 0 |
| Too few teams | 10 | 10 | 1.05 | 0 | 0.48 | 2 | 2 | 0 / 0 | 0 / 0 |
| Harm bound too high | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
| Win bound too low | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
| Accepted | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 | 0 / 0 |

Of 54 switches that improved the replacement’s timely outcomes without a loss on the other endpoint, one delayed the original claim. This left **53 joint gains**, including 21 after an earlier abstention. The immediate screen excluded all 53. Across all replays, 116 switches gained the claimant an immediate offer and 194 lost one. At four decisions, 68 switches gained recovery and 111 lost it. These are changes to the same original claim.

Ten nominations passed the predictions and reached the evidence requirement. None followed an earlier abstention. Their replays produced no joint gains and two immediate claimant losses against 0.48 predicted. Both losses occurred under pressure in the 26-week panel. The evidence check blocked them.

### What changed when checks were removed?

An additional comparison sets a common budget of **154,235 minutes** across 15 policies, including all nine references. Each rule evolves on its own history. Actual switches are replayed individually to measure joint gains and harms. The last five measures are full-policy outcomes.

“Gain alone” uses the 1% threshold on top of the existing eligibility and comparability checks. “Both risk limits” adds the immediate and total harm ceilings. The next two rules also require the four claimant recovery checks. They differ in whether the joint model uses the group adjustments. Experiment 28 then requires independent evidence. The always-retain rule uses the same planner and never substitutes.

| Rule | Switches | After abstention | Joint gains | Harms | Repeat losses | Later met | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Always retain | 0 | 0 | 0 | 0 | 331 | 100,435 | 38,216 | 166,554 | 410 |
| Gain alone | 850 | 175 | 55 | 80 | 346 | 100,425 | 38,209 | 166,536 | 405 |
| Both risk limits | 13 | 0 | 0 | 2 | 330 | 100,433 | 38,214 | 166,552 | 410 |
| All predictions, shared | 0 | 0 | 0 | 0 | 331 | 100,435 | 38,216 | 166,554 | 410 |
| All predictions, partial pooling | 10 | 0 | 0 | 2 | 330 | 100,433 | 38,214 | 166,552 | 410 |
| Also require evidence | 0 | 0 | 0 | 0 | 331 | 100,435 | 38,216 | 166,554 | 410 |

Using the gain threshold alone produced 55 joint gains and 80 harms in 850 individual replays. Of 175 switches after an abstention, nine were joint gains and 14 were harmful. Against full abstention the rule added 15 people with repeat losses, lost ten timely meetings for later arrivals and completed 18 fewer pairs.

With both risk limits and all recovery checks, the shared model cleared no switches. Partial pooling cleared ten, with no gains and two harms. Omitting the independent evidence check led to one fewer person with repeat losses but two fewer completed pairs and two fewer timely meetings each for later arrivals and single-window members. The two groups overlap. These differences give no basis to remove the evidence check.

## Equal reviewer workload

The [six panels](../../../scripts/matching-research/joint-gain-panels.ts) cover 2,560 teams of four pools, with 26 or 52 active weeks and eight weeks of ordinary follow-up. Pressure includes reduced staffing and changes to availability, replies, withdrawals and cancellations. The active cohort comprises **984,374 people**, including 861,494 later arrivals, 492,331 with one scheduling window and 430,558 in both groups. Ordinary service left 48,869 escalated obligations unresolved. A further 179,662 people entered during follow-up.

- **Reviewer minutes.** Each team begins with 12 minutes and accrues two per active week subject to staffing, shift and rolling limits. In each 32-team block the [cost solver](../../../scripts/matching-research/continuous-workload.ts) selects the largest equal actual spend attainable by all ten policies on setup, outreach and verification. It uses only costs and a seeded staffing order. Whole teams receive the intervention or ordinary service. Automated scores, replays and unused reservations consume no reviewer minutes.
- **Interpretation.** Matching on realized cost is retrospective because responses affect staff time. Algorithms can serve different teams. The totals sum the first of 32 staffing orders per sample. The other orders reuse the same histories to check sensitivity.
- **Outcomes.** Timely offers and meetings count people within four weekly decisions from arrival. Later arrivals enter after intake. Completed pairs include follow-up. Recovered claims count exact escalated obligations left unresolved by ordinary service. Repeated loss counts people still without a meeting who missed offers in at least two different weeks when ordinary service would have offered one. Another offer that week prevents a loss. Still waiting means no later offer after the last repeated loss.
- **Access requirements.** Success requires strictly fewer people with repeated losses without reducing later arrivals’ timely offers or meetings, completed pairs or recovered claims. Single-window members and those who also arrived later must each retain timely offers and meetings without more repeat losses.

### Results by sample

Each linked file includes all ten policies. Experiments 27 and 28 had identical outcomes throughout. The final columns show Experiment 28 minus Experiment 26, the most recent reference with evidence permitting a switch.

| Setting | Pools | Minutes each | 28 nominations | After abstention | 26 switches | Repeat losses | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](joint-gain-standard.json) | 2,048 | 24,646 | 452 | 156 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [Replication](joint-gain-replication.json) | 2,048 | 24,692 | 399 | 131 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [Reduced staffing](joint-gain-busy.json) | 1,024 | 11,385 | 185 | 59 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [Reduced staffing under pressure](joint-gain-pressure.json) | 2,048 | 26,634 | 171 | 25 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [Annual](joint-gain-annual.json) | 2,048 | 49,612 | 585 | 251 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [Annual under pressure](joint-gain-annualPressure.json) | 1,024 | 17,284 | 68 | 19 | 5 | 0 | −1 | −1 | 0 | −1 | 0 | 0 |

Experiment 26 switched seven partners. Its individual replays found one immediate claimant recovery gain, one timely replacement offer gain and one timely replacement meeting gain. The counts can overlap. The differences in population totals came from the annual pressure sample. One fewer later arrival received a timely offer under Experiment 28. One fewer later arrival and one fewer single-window member met on time. Of the two later arrivals who lost timely meetings, one had a single window. Total completed pairs, repeat losses and recoveries were unchanged.

### Who gained or lost access?

The overlap covers later arrivals with one scheduling window. The last column counts how often Experiment 28 passed all the requirements against that reference across the 192 sample and staffing order combinations. These are sensitivity checks on six samples, not 192 independent estimates.

| Experiment | One-window repeat losses | Overlap repeat losses | Overlap offered | Overlap met | 28 passes out of 192 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 19 | 228 | 225 | 172,338 | 32,132 | 0 |
| 20 | 106 | 104 | 172,043 | 32,013 | 0 |
| 21 | 120 | 119 | 172,053 | 32,027 | 7 |
| 22 | 133 | 131 | 172,117 | 32,033 | 0 |
| 23 | 138 | 136 | 172,139 | 32,028 | 7 |
| 24 | 132 | 130 | 172,104 | 32,029 | 0 |
| 25 | 131 | 129 | 172,112 | 32,031 | 3 |
| 26 | 133 | 131 | 172,117 | 32,034 | 0 |
| 27 | 133 | 131 | 172,117 | 32,033 | 0 |
| 28 | 133 | 131 | 172,117 | 32,033 | — |

Each cell below counts outcomes unique to Experiment 28 / unique to the comparison policy. For repeated losses, the first number counts newly affected people and the second those spared. Overlapping groups cannot be summed.

| Reference | Repeat losses | Later offers | Later meetings | One-window offers | One-window meetings | Overlap offers | Overlap meetings | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 | 149 / 354 | 2,250 / 2,858 | 808 / 1,031 | 1,273 / 1,542 | 321 / 447 | 1,263 / 1,484 | 319 / 418 | 185 / 206 |
| 20 | 138 / 57 | 1,291 / 1,209 | 441 / 406 | 737 / 658 | 182 / 163 | 719 / 645 | 180 / 160 | 95 / 140 |
| 21 | 97 / 64 | 1,032 / 1,031 | 330 / 323 | 614 / 548 | 137 / 137 | 601 / 537 | 137 / 131 | 75 / 106 |
| 22 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| 23 | 38 / 32 | 410 / 443 | 148 / 132 | 240 / 263 | 63 / 58 | 238 / 260 | 63 / 58 | 61 / 38 |
| 24 | 6 / 1 | 40 / 36 | 12 / 13 | 29 / 18 | 7 / 3 | 29 / 16 | 7 / 3 | 4 / 1 |
| 25 | 6 / 0 | 32 / 31 | 12 / 11 | 18 / 15 | 5 / 3 | 18 / 13 | 5 / 3 | 3 / 1 |
| 26 | 0 / 0 | 0 / 1 | 1 / 2 | 0 / 0 | 0 / 1 | 0 / 0 | 0 / 1 | 0 / 0 |
| 27 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

Experiment 20 recorded the fewest people with repeated losses and the most recovered claims. Compared with it, Experiment 28 had 81 more people with repeat losses and 45 fewer recoveries, alongside 35 more timely meetings for later arrivals and 19 more for single-window members. Experiment 19 delivered the most timely meetings for both groups and the most completed pairs. It also recorded the most repeated losses.

No sample and order combination passed against all nine references. Equal totals can obscure changes in who benefited. Compared with Experiment 26, one later arrival gained a timely meeting and two lost one.

### Identical teams

The [pairwise workload check](../../../scripts/matching-research/counterfactual-work.ts) uses the largest identical set of teams per block with exactly the same realized cost in both policies. Zero-cost teams may be included. Each row shows Experiment 28 minus the reference, at the budget attainable for that comparison.

| Reference | Teams | Minutes each | Repeat losses | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 | 2,032 | 145,444 | −115 | −414 | −97 | −149 | −66 | +28 | +7 |
| 20 | 1,339 | 88,464 | +48 | −31 | −13 | +1 | −1 | −14 | −47 |
| 21 | 1,510 | 106,204 | +26 | −81 | −46 | +8 | −10 | −10 | −41 |
| 22 | 2,560 | 179,301 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 23 | 2,388 | 167,565 | +3 | −26 | −5 | −17 | −6 | +7 | +5 |
| 24 | 2,546 | 178,258 | 0 | −3 | +1 | −1 | +1 | 0 | +1 |
| 25 | 2,547 | 178,332 | 0 | −2 | 0 | −1 | 0 | 0 | 0 |
| 26 | 2,559 | 179,189 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 27 | 2,560 | 179,301 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Against Experiments 22 and 27 all 2,560 teams fit at the same 179,301 minutes. Individual outcomes agreed throughout. Against Experiment 26, the identical-team check omitted one team. At 179,189 minutes the tracked outcomes agreed for the remaining 2,559 teams. This shows how sensitive the small differences are to which teams fit within the budget.

### Other cost assumptions

The [ten-policy comparison](../../../scripts/matching-research/standby-work.ts) requires identical positive-work teams at exactly equal cost across all ten policies. It kept 611 teams from 5 samples. Combined cost adds 15 minutes for every routine pair review. Removing the advance allowance retains the shift limits. The prospective check offers every team the same allowance, totaling 203,776 minutes per policy, with actual spending allowed to vary.

Experiments 27 and 28 remained tied. Differences shown here are Experiment 28 minus Experiment 26.

| Comparison | Minutes for 26 | Minutes for 28 | Repeat losses | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Outreach | 154,253 | 154,253 | 0 | −1 | −1 | 0 | −1 | 0 | 0 |
| Same teams for all ten | 41,208 | 41,208 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Include routine reviews | 13,672,686 | 13,672,686 | 0 | −1 | −2 | −1 | −1 | 0 | +1 |
| No advance allowance | 229,442 | 229,442 | 0 | +1 | −1 | −1 | −1 | +1 | 0 |
| Equal advance allowance | 179,299 | 179,301 | 0 | −1 | −2 | 0 | −1 | −1 | 0 |

There was no common positive-work set for all ten under annual pressure. Adding routine reviews changed the recovery difference against Experiment 26 from zero to one and increased the deficit in timely meetings for later arrivals from one to two. Neither change establishes a durable benefit.

## Recommendation

Keep the current eligibility, permissions and reviewer workflow. The joint target made the trade-off visible, but the model did not identify a supported set of safe changes. The simple history rate remains an important benchmark.

In the next offline experiment, estimate which partner would secure an **immediate offer for the original claimant**. Distinguish both partners, only the original, only the replacement and neither. Within those outcomes estimate the replacement’s timely gain and track later recovery separately. Test whether the model can distinguish safe switches from immediate losses within each staffing and schedule group. Keep the 5% screen, independent approval evidence and equal-workload checks fixed for comparison.

The replay labels are outcomes in a simulator with shared potential events. They cannot establish how real people would respond, authorize contact or justify a change to live matching.

[Experiment 29](immediate.md) followed this recommendation. Its joint four-outcome forecast improved on independent recovery probabilities. The 95 validation proposals that passed all forecast checks still contained twice as many immediate losses as verified gains.

## Reproduce and verify

Use the repository’s Node and pnpm versions and isolated test database setup. Run from the repository root with dependencies installed. The first command regenerates all four modeling cohorts. The loop regenerates the six policy panels.

```sh
set -eu
pnpm exec tsx scripts/matching-research/benchmark-joint-gain-fit.ts |
  cmp - resources/docs/matching-research/joint-gain-fit.json
for panel in standard replication busy pressure annual annualPressure
do
  pnpm exec tsx scripts/matching-research/benchmark-joint-gain.ts "$panel" |
    cmp - "resources/docs/matching-research/joint-gain-$panel.json"
done
pnpm test tests/matching-joint-gain-*.test.ts
pnpm typecheck
pnpm exec biome lint --error-on-warnings scripts/matching-research tests/matching-*.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.ts
```

[Model tests](../../../tests/matching-joint-gain-model.test.ts) check exact-week timing, disjoint outcomes, group shrinkage, team evidence, thresholds and cohort separation. [Replay tests](../../../tests/matching-joint-gain-replay.test.ts) verify original obligations, closed windows, evidence isolation and an approved substitution with controlled evidence. [Benchmark tests](../../../tests/matching-joint-gain-benchmark.test.ts) compare the ten-way workload solver with exhaustive enumeration, replay a block, independently run all nine references and reconcile costs, access and individual outcomes in the saved panels.
