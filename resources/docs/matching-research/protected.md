# Experiment 6 · Two withdrawals, calibrated risk and individual access

[Research overview](README.md) · [Experiment 5](uncertainty.md) · [Proactive follow-up](proactive.md) · [Optimizer](../../../scripts/matching-research/protected.ts) · [Calibration](../../../scripts/matching-research/calibration.ts) · [Replay](../../../scripts/matching-research/benchmark-protected.ts) · [Results for all 52 policies](protected-results.json)

**Use the individual safeguard for further offline tests.** Across 400 fresh synthetic pools the rule kept all 6,899 places held by one-window members on the weekly wait-order reference. No partner change lowered any of those members’ estimated chances of an uncancelled offer. Protecting the group total alone allowed 10 such losses. All 23 batches that displaced someone retained joint matching opportunities for the surviving displaced members after any two withdrawals.

**The remaining access gap is large.** Within 28 days, an average 9.925 of 20 one-window members received an uncancelled offer, compared with 15.470 of 20 two-window members. The rule protects people who already have a feasible place. It cannot create a compatible partner, secure a renewal or guarantee a successful offer. In this experiment the larger calibration model performed about as well as the earlier hand-set estimates. There is no evidence here to justify using synthetic probabilities in live allocation.

## What changed

1. **Define flexibility from usable choices.** The [candidate adapter](../../../scripts/matching-research/candidates.ts) counts distinct weekly windows compatible with approved availability and the current 14-day calendar. A Saturday window adds no flexibility for someone confirmed available only on weeknights. The adapter uses the existing eligibility and card checks before scoring. Scheduling groups are fictional inputs keyed by stable ID. No personal text, location or cancellation history is used to assign them.
2. **Fit cancellation risk from past offers.** The [calibrator](../../../scripts/matching-research/calibration.ts) counts one outcome per offered pair under coverage-preserving wait order. Cancellations by either or both people count once. It uses six combinations of the number of one-window endpoints and whether their scheduling group is shared. In each combination the estimate is `(cancelled + 1) / (offered + 2)`. Empty combinations use the smoothed rate across all training offers. The model sees no future shocks, unoffered labels or evaluation outcomes.
3. **Keep the existing access and waiting rules.** Start from a wait-ordered batch that preserves the full maximum pair count. Keep the first reference member, people on that reference with a single option, a prior deferral or at least 336 hours of waiting, and all pairs with incomplete preference evidence. Retain the dynamic rule’s priority for previous deferrals. At most two reference people can move. The [joint coverage check](../../../scripts/matching-research/opportunity.ts) permits rewiring after any zero, one or two departures from the remaining graph. Everyone newly displaced who survives must be coverable simultaneously. No future slot is reserved.
4. **Keep each one-window person’s place and forecast.** Compare each proposed batch to the reference computed on that policy’s current screened queue. A constrained person on the reference must still be included. Their new offer must have at least the reference probability of avoiding cancellation, measured in millionths. This also applies when the same people swap partners. The group variant keeps the same people but compares the sum over all selected one-window members, including additional entrants. The [solver](../../../scripts/matching-research/hybrid.ts) enforces these constraints during search. The original reference always satisfies them.
5. **Rank feasible alternatives.** After deferral priority, maximize the sum of `p × (1 + f) / 2`. Here `p` is the pair’s estimated probability of avoiding cancellation and `f` is the lower of the two confirmed directional preference scores, each on a zero-to-one scale. Prefer fewer displacements on ties, then earlier wait order. The experiment retains the two-withdrawal check without the previous sampled continuation threshold. The search supports at most 40 people, five slots and one million visits per decision.

## Comparison on fresh pools

The main comparison uses 400 pools with shared disruptions, 40 entrants per pool and five slots per week. **Access** counts people with an uncancelled offer in their first four observed weeks. All entrants remain in the denominator, including withdrawals and readiness lapses. **Fit** credits each reached person with the weaker preference score of the pair as a percentage, assigns zero to everyone else and averages across all 40. **Cancelled** divides all cancelled offers by all attempted offers over eight weeks. **Vulnerable** counts batches that can lose joint coverage with up to two departures, divided by all batches that displaced someone.

| Policy | One window / 20 | Two windows / 20 | Access / 40 | Fit | Cancelled | Vulnerable |
|---|---:|---:|---:|---:|---:|---:|
| Current shortlist | 9.74 | 15.60 | 25.34 | 20.51 | 27.52% | 321 / 322 |
| Coverage-preserving wait order | 9.92 | 15.49 | 25.40 | 20.55 | 27.57% | 0 / 0 |
| Fewest options first | 10.14 | 15.42 | 25.56 | 20.68 | 27.93% | 686 / 691 |
| Maximize weaker-side fit | 9.59 | 15.44 | 25.03 | 27.10 | 28.11% | 1,209 / 1,209 |
| Personalized | 9.82 | 15.49 | 25.30 | 22.04 | 28.17% | 606 / 610 |
| Hybrid | 9.87 | 15.35 | 25.22 | 21.89 | 27.93% | 391 / 402 |
| Dynamic | 9.87 | 15.40 | 25.26 | 21.74 | 27.79% | 305 / 316 |
| Uncertainty-aware | 9.91 | 15.47 | 25.38 | 20.89 | 27.81% | 0 / 36 |
| Two withdrawals only | 9.90 | 15.47 | 25.37 | 20.84 | 27.88% | 0 / 45 |
| Two withdrawals + calibrated ranking | 9.90 | 15.47 | 25.37 | 20.90 | 27.86% | 0 / 42 |
| **Plus individual access safeguard** | **9.93** | **15.47** | **25.40** | **20.77** | **27.73%** | **0 / 23** |

Against two-withdrawal protection alone, the new rule changed one-window access by **+0.025 ± 0.024** people, total access by **+0.028 ± 0.029** and fit by **−0.073 ± 0.059** per pool. These are paired differences with one Monte Carlo standard error. The one-window count improved in 16 pools, was unchanged in 371 and fell in 13. Across all 400 pools, 42 one-window people gained an uncancelled offer and 32 lost one relative to that comparison. The immediate safeguard does not protect the later experience of the same person across different simulated queues.

The first and second halves of the comparison reached 9.735 and 10.115 one-window members respectively, versus 9.725 and 10.075 under two-withdrawal protection alone. Under the new rule, 12.983 of 20 one-window people received any offer within 28 days. The mean time to a first offer was 13.61 days, counting no offer as 28 days. An average 8.22 had no offer by day 14, including withdrawals.

### Which safeguard matters

Each row below uses two-withdrawal protection. Places count one-window appearances on that policy’s weekly reference, so one person can appear several times. Lost places and riskier offers are separate counts. Every row is audited against the same larger calibration model. The pilot and prior variants also passed checks using their own respective models during allocation.

| Variant in results | Reference places | Lost places | Retained with worse predicted odds | Batches with lower group total | One-window access / 20 |
|---|---:|---:|---:|---:|---:|
| `twoExitsOnly` | 6,902 | 18 | 35 | 27 | 9.900 |
| `calibratedOnly` | 6,922 | 27 | 33 | 34 | 9.900 |
| `protectPlaces` | 6,899 | 0 | 32 | 15 | 9.920 |
| `protectGroup` | 6,899 | 0 | 10 | 0 | 9.923 |
| **`protected`** | **6,899** | **0** | **0** | **0** | **9.925** |
| `protectedFit` | 6,895 | 0 | 0 | 0 | 9.920 |
| `protectedPrior` | 6,900 | 0 | 0 | 0 | 9.925 |
| `protectedSmall` | 6,897 | 0 | 10 | 9 | 9.930 |

`protectedFit` keeps the calibrated individual floor and ranks by fit alone. `protectedPrior` and `protectedSmall` use the earlier hand-set forecast and pilot fit respectively for both ranking and individual protection. The main rule displaced 32 distinct people, of whom 28 later received an uncancelled offer, two withdrew and two were still waiting. In 19 of 23 displacing batches the next week’s actual graph could still cover the whole displaced group. One group lost a member to withdrawal, one missed a renewal and two lacked a joint option. On the original graph 21 of 23 groups could lose coverage after some three withdrawals.

## How well did the forecasts transfer?

A pilot trained on 7,880 offers from 400 pools performed worse than the hand-set forecast on 7,790 separate wait-order offers. Its Brier score was 0.196663 versus 0.195692. The smallest bin had 199 training offers. We kept that result, froze the estimator and increased the training sample to 4,000 different pools with 79,133 offers and 22,528 cancellations. The final comparison used fresh pools. Both fitted models were evaluated on the **same 7,736 held-out wait-order offers**, of which 2,133 were cancelled.

| Forecast | Predicted cancellations | Brier ↓ | Log loss ↓ | Mean absolute gap across strata ↓ |
|---|---:|---:|---:|---:|
| Constant larger training rate | 28.47% | 0.199781 | 0.589068 | 6.66 pp |
| Earlier hand-set forecast | 27.73% | 0.192671 | 0.570915 | 0.92 pp |
| 400-pool fit | 28.09% | 0.193357 | 0.572593 | 2.01 pp |
| **4,000-pool fit** | **28.27%** | **0.192686** | **0.570917** | **1.02 pp** |

The larger fit’s Brier difference against the earlier forecast was +0.000015 ± 0.000199. Against the constant training rate it was −0.007094 ± 0.000907. The [diagnostics](../../../scripts/matching-research/calibration-metrics.ts) use mean squared probability error, natural-log loss and absolute differences between predicted and realized rates within the six strata, weighted by offer counts. The benchmark estimates paired standard errors by pool, so shared shocks and repeated offers within a pool stay together. Estimates condition on the frozen training samples. Sampling variation affects the gaps, especially in small strata.

| One-window endpoints | Shared schedule group | Training offers | Fitted risk | Test offers | Observed risk |
|---|---|---:|---:|---:|---:|
| 0 | No | 19,885 | 16.75% | 1,978 | 17.39% |
| 0 | Yes | 2,783 | 12.64% | 297 | 12.46% |
| 1 | No | 36,318 | 30.56% | 3,508 | 29.73% |
| 1 | Yes | 4,931 | 26.88% | 511 | 23.48% |
| 2 | No | 13,451 | 42.41% | 1,266 | 41.55% |
| 2 | Yes | 1,765 | 40.75% | 176 | 35.80% |

On the new rule’s own 7,746 offers, the larger model predicted 28.26% cancellations and 27.73% occurred. Its Brier score was 0.193662 versus 0.193613 for the hand-set forecast. The model predicts a pair’s cancellation event. It cannot identify who cancelled.

## Sensitivity checks

The [fixture generator](../../../scripts/matching-research/uncertainty-fixtures.ts) retains the [earlier arrival, renewal, withdrawal, shared disruption and cancellation processes](uncertainty.md#inputs-and-stress-tests). Starting with 24 people, four arrive weekly until all 40 have entered. Twenty people have one usable window and twenty have two. The one-window group also has lower readiness renewal and higher cancellation rates by construction. The earlier version assigned windows independently of that signal. The comparison below reuses indices 8000–8199 for each change. The first row is the corresponding half of the main run.

| Scenario, 200 pools each | Less flexible / 20 | Overall access / 40 | Fit | Joint options next week / displacing batches |
|---|---:|---:|---:|---:|
| Shared disruptions, first half | 9.74 | 25.38 | 21.22 | 14 / 15 |
| Independent disruptions | 9.91 | 25.62 | 21.45 | 9 / 10 |
| Higher disruption rates | 5.53 | 16.52 | 13.44 | 2 / 5 |
| Weekly capacity reduced to three | 7.77 | 20.96 | 17.35 | 15 / 18 |
| Window count independent of the signal | 11.20 | 25.25 | 21.20 | 3 / 3 |

Under higher disruption rates the fitted forecast predicted 27.24% cancellations on fixed wait-order offers and 46.33% occurred. Neither the calibration nor the current-graph guarantee protects against this change in conditions. This is an offline simulation with invented risks and no actual introductions, meeting outcomes or human acceptance data.

## Reproduce and verify

The seed is 20261220. Pilot fitting used indices 1000–1399 and the initial check used 2000–2399. The larger fit used 4000–7999. The main evaluation used 8000–8399. The four sensitivity checks reuse the first 200 evaluation indices, each holding its event stream fixed across all policies. The [full record](protected-results.json) covers 45 previous policies plus seven new settings across 1,200 pool scenarios and eight weeks, or **499,200 evaluation decisions**. Training and pilot checks are separate. Results include paired policy differences, access and displacement counts, both calibration samples and the two 200-pool splits.

```sh
pnpm exec tsx scripts/matching-research/benchmark-protected.ts | cmp - resources/docs/matching-research/protected-results.json
pnpm test tests/matching-{research,personalized,intervals,candidates,hybrid,hybrid-oracle,opportunity,dynamic*,forecast,uncertainty*,calibration*,protected*}.test.ts tests/graph.test.ts tests/metrics.test.ts
pnpm typecheck
```

The [independent solver oracle](../../../tests/matching-hybrid-oracle.test.ts) covers 32,320 small and mixed graph comparisons including 6,744 access cases. [Calibration tests](../../../tests/matching-calibration.test.ts) reconstruct training labels and enforce sample separation. [Scoring tests](../../../tests/matching-calibration-metrics.test.ts) verify held-out diagnostics. [Matching tests](../../../tests/matching-protected.test.ts), [candidate checks](../../../tests/matching-candidates.test.ts) and [replay tests](../../../tests/matching-protected-benchmark.test.ts) cover access constraints, missing permissions, usable windows and benchmark reproducibility.
