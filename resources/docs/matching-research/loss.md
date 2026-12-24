# Experiment 32 · Which partner would cost someone a timely first offer?

**23 December 2026 UTC · Offline simulation · Retain the reviewed assignments**

**Keep the current reviewer decisions.** Direct comparisons improved one measure of individual risk prediction, but missed much of the risk to future arrivals. Across 252 directional comparisons of alternatives still within their deadlines, replay found 17 cases affecting a future arrival. The model expected 5.22. Only one validation slot had multiple partners that cleared the earlier forecasts.

The guarded model made **zero substitutions**. In the direct comparison with Experiment 31, both recorded 422 people with repeat losses and 439 recovered claims across 2,560 teams at 179,418 outreach minutes each. On the smaller set where all 14 policies could spend exactly the same amount, Experiment 20 had 58 repeat losses and Experiment 32 had 72. This study provides no evidence to replace the reviewed baseline.

[Research index](README.md) · [Previous study](slot.md) · [Fitted model and validation](loss-fit.json) · [Equal workload](#equal-workload) · [Data inputs](#what-enters-the-model) · [Reproduction](#reproduce-and-verify)

## Comparing two partners directly

[Experiment 31](slot.md) asked how much risk each substitution introduced relative to retaining the original partner. Two replacements can have the same risk relative to that original and still affect different people. This study asks, for each person already waiting, **would choosing A instead of B delay or remove their first offer?** It separately asks whether anyone arriving after dispatch would lose a timely offer. The future group has no known individual identities at decision time.

For example, on [training team 1,600,312](../../../tests/matching-loss-replay.test.ts), pool 1, week 25, the reviewer has one funded slot for claimant 66. Choosing eligible partner 75 over 73 costs 73 a first offer within four openings. Choosing 73 over 75 delays 75 within the same window. Each choice can disadvantage someone. Both alternatives are still inside their deadlines, and neither clears the earlier forecast checks. This illustrates the diagnostic, with no permission to switch.

1. The [sampler](../../../scripts/matching-research/loss-sample.ts) holds claimant, claim opening, reviewer slot, staff reservations, other assignments and dispatch order fixed. It reuses the [eligibility and replay rules](../../../scripts/matching-research/slot-replay.ts). Only comparable alternatives that satisfy the existing partner protections in an optimizer-nominated slot enter the comparison. Retaining the original is always an option.
2. On a common synthetic timeline, run each single change to the end. Subsequent reviews, responses, withdrawals and cancellations can diverge. Compare the recorded first offer of each admission in both directions for each unordered partner pair, including comparisons with the original. The same numeric admission in another pool is a different person. An offer is timely in the admission opening or the next three weekly openings. A move within that period counts as a delay. Moving outside it or losing the offer counts as a miss. Later repair does not erase a loss.
3. Repeat with intake capped at one and at five after the decision. The decision prefix and visible waiting list must agree across all three timelines. The main target is a loss on **any** of these paths. Separately report the original path. We never link an unknown future person across arrival scenarios. We join the two branches within a path, then take the union of future-loss events.
4. An **existing** person arrived by dispatch and still has an open first-offer window. Cover all four pools, excluding withdrawals and prior recipients. A **future** arrival enters strictly after dispatch. A **later** arrival in the workload tables entered after the initial cohort and may already be waiting at dispatch. Each observation needs four visible openings. Report right-censored admissions separately. A single window is a schedule constraint, independent of these time categories.

## What enters the model

This study uses synthetic structured data only. The [stream](../../../scripts/matching-research/continuous-world.ts) reuses fictional states associated with prior note experiments. The [paired features](../../../scripts/matching-research/loss-features.ts) include schedule constraints, waiting time, readiness, available links, exposure, earlier forecasts and staffing. Admission identifiers join replays and never enter the fitted vectors. No real member conversations, recordings or pictures were used for fitting, calibration or benchmarking.

In the application code, [recognized speech](../../../packages/db/voice.ts) can supply text. The [microphone test](../../../apps/web/app/ask-microphone.tsx) evaluates transcription separately. The [candidate loader](../../../packages/db/candidates.ts) checks source wording, confirmation and active permissions. Matching receives permitted facts such as intent, schedule and travel constraints. Disclosure has its own permission checks. [Reciprocal eligibility](../../../packages/domain/candidates.ts) and [review queue ordering](../../../packages/db/pairing.ts) use those checks, waiting time and available capacity. Cleared photos can appear on an approved card. We found no ranking from raw chat, vocal characteristics, faces or image similarity in this path. These are repository findings, with no claim about a running deployment.

[Experiment 8](multi-outcome.md) tested language-based probability estimates from **fictional free text**, including SemIf, Laya and Decider Flash. The direct comparisons here do not call those language models. Mentioning a preference or asking for options does not grant matching, disclosure or booking permission.

## Paired probabilities

Fit three [models](../../../scripts/matching-research/loss-model.ts) for a specified person, any existing person on the team and any future arrival. A person in another pool has waiting and schedule features but no local partner links. Future risk uses the state known at dispatch. No feature reads an eventual first-offer date, future arrival list or alternative outcome.

- For one unordered pair, model the probability `u` of loss in either direction with regularized logistic regression on shared context, feature means and absolute differences. Estimate the direction `d` among exclusive losses from signed differences. Mirror those examples with double the regularization penalty and zero intercept so reversing the order exchanges the predictions. Fit monotone Platt calibration on separate teams. The training penalty is four before mirroring.
- Let `q` be the training proportion of two-sided losses among disagreements, with half a count added to each outcome. The four probabilities are `1 − u` for neither, `u(1 − q)d` for A only, `u(1 − q)(1 − d)` for B only and `uq` for both. A team can lose different people in opposite directions. A single person can lose in opposite directions on different arrival paths only.
- For a single-path estimate, multiply each exclusive and shared component by its smoothed training fraction visible on the original path. Cap the shared fraction at one half per direction for one person. These fractions and `q` are pooled within each target. The model does not estimate a separate shared-loss fraction for every staffing group.

The [rule](../../../scripts/matching-research/loss-rule.ts) keeps the [Experiment 29](immediate.md) forecast checks on claimant recovery, gain and harm. In each slot it compares a surviving option with retaining and with every other surviving option. On each comparison take the larger of the existing-team estimate and the sum of individual risks, add the future estimate and cap at one. This conservative planning score can count overlapping events. The fitted probabilities carry estimation error. It is not a guarantee.

Use the worst comparison against each threshold. The existing limits are 1% for any individual, 1% for future arrivals, 5% for first-offer loss, 5% for immediate claimant loss, 10% for harm and at least 1% protected gain. Retain Experiment 31's estimates of immediate loss, additional harm and protected gain against the original. Rank passing options by their largest fraction of the individual, future or first-offer limit, then lower first-offer risk, higher gain and original partner order.

At the first passing slot require [independent evidence](../../../scripts/matching-research/slot-model.ts) matching operating conditions, schedules, prior abstention, number of alternatives, nominee status and whether several alternatives cleared the forecasts. Require at least 30 teams, a one-sided 95% upper harm limit no greater than 10%, a lower win limit above 50% among decisive outcomes, zero first-offer losses and an upper first-loss limit at most 5%. Zero losses require at least 59 teams for that last check. The test concerns the proposed change against the original assignment. A veto ends consideration for this team. Each team can change at most one slot.

## Independent validation

We generated 35,840 synthetic pools across five combinations of staffing, pressure and horizon. Each stage uses separate four-pool teams. The [fit](../../../scripts/matching-research/loss-fit.ts) was frozen before applying the evidence check and the complete policy was locked before validation. The six workload panels use another 10,240 pools. No benchmark result fed back into selection or calibration.

| Stage | First pool | Pools | Slots | Unordered pairs | Person comparisons | Slots with ≥2 open | Slots with ≥2 qualified |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Train | 1,600,000 | 10,240 | 1,998 | 3,713 | 85,958 | 124 | 2 |
| Calibrate | 1,620,000 | 5,120 | 954 | 1,689 | 40,532 | 60 | 1 |
| Evidence | 1,630,000 | 10,240 | 1,877 | 3,338 | 76,716 | 97 | 0 |
| Validate | 1,650,000 | 10,240 | 1,929 | 3,376 | 80,010 | 112 | 1 |

**Where the data run out.** Of 1,929 validation slots, 506 offered multiple comparable replacements. At 112 of these, at least two still had an open deadline. Only one had two alternatives pass the forecast screens. Neither direction incurred a loss in that one comparison. The independent evidence stage had no such slot. One example cannot establish a safe ranking in that population.

Among 82 validation alternatives clearing the forecasts, replay against the original found five with a first-offer loss on at least one path. Two affected existing members and four affected future arrivals, with one overlap. All four future events involved someone with a single window. On the original path there were three delayed and six missed offers across five proposals. Four alternatives would have produced a protected gain. The guarded policy passed over those gains as well as the losses.

The first veto was individual risk for 48 and future risk for 34. In the evidence stage it was individual risk for 49 and future risk for 35. No proposal reached independent certification. Support is empty. The positive approval path was exercised with constructed tests only.

### Accuracy by target

The [scoring code](../../../scripts/matching-research/loss-assessment.ts) counts both directions for two replacements, and only the direction of the change for a switch versus retaining. A person can appear in several comparisons. These are prediction counts, not distinct people. Lower Brier error is better. The constant uses the directional loss rate in training for that target. The table covers loss on any of the three arrival paths.

| Comparison and target | Predictions | Teams with losses | Observed | Expected | Paired Brier | Constant Brier |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Any two replacements · Per person | 38,584 | 48 | 100 | 85.35 | 0.0024261 | 0.0025855 |
| Any two replacements · Single window | 21,426 | 35 | 74 | 62.00 | 0.0032347 | 0.0034442 |
| Any two replacements · Local person | 8,542 | 48 | 99 | 79.49 | 0.0108417 | 0.0115490 |
| Any two replacements · Any existing | 1,610 | 48 | 75 | 65.39 | 0.0438595 | 0.0444833 |
| Any two replacements · Any future | 1,610 | 27 | 67 | 46.20 | 0.0401813 | 0.0400049 |
| Both open · Per person | 7,128 | 14 | 29 | 21.95 | 0.0037582 | 0.0040565 |
| Both open · Single window | 3,996 | 12 | 23 | 15.25 | 0.0053045 | 0.0057373 |
| Both open · Local person | 1,898 | 14 | 29 | 20.94 | 0.0141137 | 0.0152243 |
| Both open · Any existing | 252 | 14 | 19 | 12.76 | 0.0700801 | 0.0710925 |
| Both open · Any future | 252 | 9 | 17 | 5.22 | 0.0647343 | 0.0631287 |
| Qualified vs original · Per person | 2,199 | 2 | 2 | 4.72 | 0.0008861 | 0.0009097 |
| Qualified vs original · Single window | 1,155 | 2 | 2 | 3.91 | 0.0016851 | 0.0017286 |
| Qualified vs original · Local person | 545 | 2 | 2 | 4.32 | 0.0035753 | 0.0036593 |
| Qualified vs original · Any existing | 82 | 2 | 2 | 2.56 | 0.0234552 | 0.0239873 |
| Qualified vs original · Any future | 82 | 4 | 4 | 4.31 | 0.0439683 | 0.0464159 |

Across the 112 slots with multiple open partners, 126 unordered comparisons yielded 252 directions. For a waiting person in the local pool, paired error fell **4.5%** from 0.0147808 to 0.0141137 relative to a proxy using the two Experiment 31 marginal forecasts, `risk(A vs original) × (1 − risk(B vs original))`. The paired difference was −0.0006671, approximate 95% interval −0.0012833 to −0.0000508. This proxy assumes independence and does not recover the joint event in general. Experiment 31 never directly estimated this comparison. Against the original across all 2,571 replacements, local error was 0.0079035 versus 0.0079140 for Experiment 31 itself, with an interval for the difference spanning zero.

**Future risk was understated when several replacements remained open.** The model expected 5.22 directional future-loss events and observed 17 on the three paths. On the original path the corresponding numbers were 3.19 and 12. It also underestimated individual losses (21.95 versus 29 on the three paths). The local prediction improvement does not establish accurate risk levels. On forecast-qualified changes against retaining, future risk totaled 4.31 expected versus four observed. This is a different prediction population.

The following counts check individual thresholds in isolation for the two-open subset. The existing-team check uses the 5% first-offer ceiling as a reference. The full decision also uses the sum of personal scores, the future term, all other comparisons and the retained assignment.

| Target | Limit | At or below | Losses | Expected | Above | Losses | Expected |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Per person | 1% | 6,802 | 0 | 3.63 | 326 | 29 | 18.32 |
| Single window | 1% | 3,740 | 0 | 2.15 | 256 | 23 | 13.10 |
| Any existing | 5% | 157 | 10 | 4.84 | 95 | 9 | 7.92 |
| Any future | 1% | 88 | 1 | 0.51 | 164 | 16 | 4.71 |

For qualified replacements compared with retaining, none of the 82 future forecasts was at or below 1%. The 34 future vetoes above count only the cases left after the individual check. Observing zero losses in one low-risk subgroup is insufficient to establish a safety guarantee. Error intervals cluster paired observations by reviewer team, with no interval for fewer than ten positive teams. Only nine teams contributed future losses to the open subset.

### Direct comparisons on validation slots

Force a choice among multiple open replacements for diagnostic purposes. This compares the actual partners that each rule would choose within the same slot. A loss can occur in both directions for different people or different future paths. The denominator of the first three columns after the ranking is all 112 slots on 107 teams. The remaining columns compare only disagreements. Counts cover all three paths.

| Other ranking | Differ | Paired loses vs retain | Other loses vs retain | Paired hurts existing | Future | Either | Other hurts existing | Future | Either |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Predicted gain | 76 | 12 | 10 | 2 | 5 | 6 | 5 | 3 | 6 |
| E31 peak risk | 84 | 12 | 9 | 4 | 7 | 8 | 4 | 5 | 7 |
| Existing risk only | 14 | 12 | 13 | 2 | 2 | 2 | 1 | 1 | 2 |

For example, against the E31 peak-risk ranking, the two rules disagreed on 84 slots. The paired choice hurt existing people in four slots and future arrivals in seven, with three overlapping. The reverse choice hurt existing people in four and future arrivals in five, with two overlapping. Neither choice dominates. These comparisons include slots that the guarded policy would decline.

## Equal workload

The [benchmark](../../../scripts/matching-research/benchmark-loss.ts) reruns Experiments 19–31 on fresh synthetic arrivals, using the same potential responses, calendars, withdrawals, cancellations and staffing for all 14 policies. Each team serves four pools with 12 initial members per pool, 26 or 52 active weeks and eight follow-up weeks. Each has 12 minutes plus two per active week for outreach, subject to shift limits. Setup, outreach and verification consume time.

The [funding solver](../../../scripts/matching-research/loss-work.ts) maximizes the number of identical funded teams with equal realized outreach minutes across all arms within each of 80 blocks of 32 teams. It uses costs and a fixed priority order, with no access to outcomes. Reply patterns affect realized costs, so the comparison is retrospective. Spending can differ by team within the same block. These tables report outcomes on the common funded teams.

| Panel | First pool | Pools | Common teams | Minutes each | E32 repeat losses |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Standard](loss-standard.json) | 1,700,000 | 2,048 | 99 | 5,473 | 11 |
| [Replication](loss-replication.json) | 1,703,000 | 2,048 | 122 | 6,896 | 18 |
| [Reduced staffing](loss-busy.json) | 1,706,000 | 1,024 | 14 | 782 | 0 |
| [Reduced staffing under pressure](loss-pressure.json) | 1,709,000 | 2,048 | 323 | 18,928 | 2 |
| [Annual](loss-annual.json) | 1,712,000 | 2,048 | 107 | 11,802 | 41 |
| [Annual under pressure](loss-annualPressure.json) | 1,715,000 | 1,024 | 0 | — | — |
| Total |  | 10,240 | 665 | 43,881 | 72 |

The common set covers 665 of 2,560 teams (26.0%). Under annual pressure Experiment 20 used 4 to 70 fewer minutes than Experiment 32 on every team, making a nonempty all-policy comparison impossible in that panel. The pairwise and all-team checks below address different populations.

### Results on the same teams

There were 233,012 active admissions, including 201,092 later arrivals, 117,345 with one available window and 101,357 in both groups. Repeat losses count people missing at least two ordinary-service offers on different weeks before meeting. Timely offers and meetings count people in their first four openings. Recovered claims are measured against 12,405 ordinary-service claims. Completed pairs include follow-up.

| Experiment | Swaps | Repeat losses ↓ | Timely offers | Timely meetings | Completed pairs | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 0 | 80 | 118,353 | 26,589 | 36,417 | 73 |
| 20 · Proposal risk | 0 | 58 | 118,235 | 26,572 | 36,431 | 112 |
| 21 · Later reservations | 0 | 72 | 118,274 | 26,570 | 36,427 | 110 |
| 22 · Tuesday release | 0 | 72 | 118,218 | 26,557 | 36,411 | 91 |
| 23 · Joint allocation | 533 | 73 | 118,217 | 26,559 | 36,414 | 90 |
| 24 · Claimant protection | 9 | 72 | 118,218 | 26,557 | 36,411 | 91 |
| 25 · Paired differences | 17 | 72 | 118,219 | 26,557 | 36,411 | 91 |
| 26 · Evidence by schedule | 1 | 72 | 118,218 | 26,557 | 36,411 | 91 |
| 27 · Operating conditions | 0 | 72 | 118,218 | 26,557 | 36,411 | 91 |
| 28 · Joint gain | 0 | 72 | 118,218 | 26,557 | 36,411 | 91 |
| 29 · Four immediate outcomes | 0 | 72 | 118,218 | 26,557 | 36,411 | 91 |
| 30 · Risk after screening | 0 | 72 | 118,218 | 26,557 | 36,411 | 91 |
| 31 · Same-slot comparison | 0 | 72 | 118,218 | 26,557 | 36,411 | 91 |
| 32 · Paired first-offer risk | 0 | 72 | 118,218 | 26,557 | 36,411 | 91 |

**Experiment 20 recorded the fewest repeat losses here.** Experiment 32 had 14 more repeat losses, 17 fewer timely offers, 15 fewer timely meetings, 20 fewer completed pairs and 21 fewer recoveries. The approximate 95% interval for the repeat-loss difference was −11.2 to +39.2. The 32 preassigned tie orders replaced up to 49 teams and gave +4 to +14 repeat losses against Experiment 20 and −16 to −1 against Experiment 19. Every order tied Experiment 31. These orders check sensitivity to selection and do not supply independent replications.

We use paired differences in repeat counts per block, with variance estimated within each panel and summed across panels. Intervals require at least ten changed blocks and a nonzero standard error. They are descriptive, with no adjustment for the multiple comparisons. The advancement rule requires fewer repeat losses while preserving later and single-window access, pairs and recovery. Experiment 32 does not meet it across the benchmarks.

### Who lost a timely opportunity?

The [timeline audit](../../../scripts/matching-research/slot-work.ts) includes follow-up arrivals with four visible openings. Of 283,499 total admissions, 264,373 have that much observation and 19,126 are censored. A gain never cancels a different person's loss in this table. Later, single-window and both columns count affected people and overlap.

| E32 relative to | Delayed | Missed | Later | Single | Both | Earlier | New | Repaired | Unresolved | Incomplete |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 | 234 | 757 | 974 | 453 | 439 | 189 | 632 | 422 | 549 | 20 |
| 20 | 124 | 367 | 487 | 217 | 215 | 116 | 354 | 229 | 250 | 12 |
| 21 | 98 | 311 | 405 | 174 | 171 | 82 | 249 | 186 | 215 | 8 |
| 22 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 23 | 7 | 47 | 54 | 31 | 31 | 7 | 49 | 18 | 33 | 3 |
| 24 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 25 | 0 | 1 | 1 | 0 | 0 | 1 | 1 | 0 | 1 | 0 |
| 26 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Each of 27–31 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Relative to Experiment 20 there were 491 individual losses in 227 teams, including 215 later arrivals with one window. Of those 491, 229 received a first offer within four openings after the reference date, 250 remained unresolved and 12 lacked full follow-up. The 470 earlier or new offers went to other people. This comparison spans whole policies, so the counts cannot be attributed to partner changes alone.

### Equal workload in each head-to-head comparison

Each pair uses its own maximum common set. Positive differences mean more people with repeated losses under Experiment 32. Combined minutes include 15 assumed minutes per pair review and ordinary service for unfunded teams. Each cost is identical on both sides of that comparison. Do not rank two rows by raw totals when their funded teams differ.

| Reference | Outreach teams | Outreach min | Δ repeat | Combined teams | Combined min | Δ repeat |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 | 2,029 | 146,241 | -108 | 2,243 | 13,489,903 | -187 |
| 20 | 1,420 | 92,826 | +30 | 1,985 | 13,450,397 | +73 |
| 21 | 1,635 | 113,596 | -1 | 2,206 | 13,479,788 | +44 |
| 22 | 2,559 | 179,359 | 0 | 2,559 | 13,515,679 | 0 |
| 23 | 2,381 | 166,920 | +6 | 2,287 | 13,490,027 | +4 |
| 24 | 2,544 | 178,327 | +2 | 2,541 | 13,514,029 | 0 |
| 25 | 2,544 | 178,379 | 0 | 2,544 | 13,514,474 | 0 |
| 26 | 2,559 | 179,307 | 0 | 2,559 | 13,515,657 | 0 |
| Each of 27–31 | 2,560 | 179,418 | 0 | 2,560 | 13,515,783 | 0 |

Against Experiment 31 all 2,560 teams have identical assignments and outcomes, including 422 repeat losses, 439 recoveries and no individual first-offer changes. Against Experiment 20 the outreach difference was +30 (approximate 95% interval −13.4 to +73.4) and the combined difference was +73 (+25.1 to +120.9). Against Experiment 19 the outreach difference was −108 (−178.6 to −37.4). At the same prospective allowance for every team, spend was unequal. Experiment 20 used 162,703 outreach minutes and had 333 repeat losses. Experiment 32 used 179,418 minutes and had 422. This last comparison is a budget check only.

## What if a switch were required?

The [diagnostic](../../../scripts/matching-research/loss-ledger.ts) compares eight rules at 176,562 outreach minutes each on the same 2,520 teams. Before cost matching there were 2,100 slots, 122 with multiple deadline-open replacements. There were 66 forecast-qualified alternatives, just one slot with at least two, and zero alternatives clearing the new limits.

In the first four rows force a change at the team's first slot with multiple deadline-open replacements. Keep eligibility and the reviewer slot fixed but bypass the forecast and evidence screens. The existing-only ranking minimizes peak individual risk and then aggregate existing risk. The full paired ranking uses the worst share of the three risk limits. The difference between these two rules includes the ranking method as well as the future term. The next row permits a single forecast-qualified alternative. The final rows reinstate the limits and evidence checks. Losses below are relative to retaining on the same team.

| Diagnostic | Changes | Claimant delays | Teams losing first offers | Of those, future | People delayed | People missed | Single-window losses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Predicted gain | 88 | 3 | 4 | 2 | 1 | 3 | 2 |
| E31 peak individual risk | 88 | 3 | 4 | 2 | 1 | 3 | 2 |
| Paired, existing only | 88 | 3 | 4 | 2 | 1 | 3 | 2 |
| Paired, including future | 88 | 3 | 3 | 2 | 1 | 2 | 1 |
| Paired after forecasts | 51 | 0 | 1 | 1 | 1 | 1 | 1 |
| With risk limits | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| E32 with evidence | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

**Directly comparing the chosen partners** on the 88 common slots reveals changes hidden by aggregate counts. Relative to ranking by predicted gain the full paired ranking changed 50 choices, delayed one existing member and one future single-window arrival, advanced one existing member and restored another existing member's timely offer. Relative to E31's peak-risk ranking it changed 55 choices, delayed one existing member and restored one existing single-window member's offer. Relative to existing-only ranking it changed nine choices, with one existing delay and one existing single-window offer restored. Neither of the last two comparisons changed a future arrival's first offer on the original path.

These are small, selected comparisons. Even the full paired diagnostic delayed three claimants. Fewer affected teams in one run cannot establish individual protection or authorize forced changes.

## Decision and next test

Retain existing assignments, access limits and human review. Do not relax the future-arrival threshold to produce more changes. The pooled estimates for two-sided loss and original-path visibility, sparse qualified choices, synthetic event generator, single intervention per team and restricted equal-cost population limit transfer. These results do not estimate satisfaction, real-world meeting rates or the safety of repeated substitutions.

Next, deliberately sample more slots with two forecast-qualified partners, recording the probability of inclusion. Fit a separate future-arrival model for these decisions with partial pooling over staffing and intake. Use repeated arrivals after a fixed decision to measure variation. Evaluate the corrected estimates on an untouched population sample with the original frequency of rare cases. Require evidence of calibration around the 1% limit and no loss of earlier access before considering a change.

[Experiment 33](intake.md) completed this test. The condition-specific forecast reduced the shortfall for open partner comparisons, but underestimated losses under pressure and failed to establish safety near the 1% limit. Both rules retained every assignment at equal workload.

## Reproduce and verify

Run at the repository root with the pinned Node and pnpm versions, installed dependencies and an isolated test database. The [model run](../../../scripts/matching-research/benchmark-loss-fit.ts) and [six-panel run](../../../scripts/matching-research/benchmark-loss.ts) use separate seed ranges. The [summary](../../../scripts/matching-research/loss-totals.ts) reads all six archived panels. Replaying the full study is CPU intensive.

```sh
set -eu
pnpm exec tsx scripts/matching-research/benchmark-loss-fit.ts |
  cmp - resources/docs/matching-research/loss-fit.json
for panel in standard replication busy pressure annual annualPressure
do
  pnpm exec tsx scripts/matching-research/benchmark-loss.ts "$panel" |
    cmp - "resources/docs/matching-research/loss-$panel.json"
done
pnpm exec tsx scripts/matching-research/loss-totals.ts
pnpm exec vitest run tests/matching-loss-*.test.ts
pnpm typecheck
```

[Model tests](../../../tests/matching-loss-model.test.ts) cover reversal, direction, identity, calibration, thresholds and abstention. [Replay tests](../../../tests/matching-loss-replay.test.ts) include people in another pool, changes in the future population and attempts to read later decisions. [Benchmark tests](../../../tests/matching-loss-benchmark.test.ts) check the solver against exhaustive search, reproduce a fresh block, verify separation of samples and reconcile archived costs and outcomes.
