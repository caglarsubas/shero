# Experiment 5 · Matching under uncertainty

[Research overview](README.md) · [Dynamic matching](dynamic.md) · [Follow-up on calibration and access](protected.md) · [Optimizer](../../../scripts/matching-research/uncertainty.ts) · [Forecast](../../../scripts/matching-research/forecast.ts) · [All 45 policies and controls](uncertainty-results.json)

**Keep the existing dynamic rule as the fit comparison.** Use the two-withdrawal safeguard when preserving displaced members’ remaining choices is the priority. The new rule preserved joint coverage after any two departures in all 38 batches that displaced someone across 400 pools with shared disruptions. In the actual following week only 26 of those groups still had a feasible matching. Missed renewals caused most of the difference.

The stricter rule changed 28-day access by only −0.058 people per pool against dynamic matching, while pool fit fell by 1.04 points. A simpler variant with just the two-withdrawal safeguard achieved nearly identical access and fit. There is little evidence here for adding a cancellation penalty to live ranking. All inputs and outcomes are fictional.

## What the benchmark measured

The [replay](../../../scripts/matching-research/dynamic.ts) starts with 24 people and adds four per week until 40 have entered. Each policy sees the same potential events in eight weekly decisions. A permanent withdrawal takes effect before selection. A missed renewal temporarily removes someone, preserving queue age and any pending deferral. A cancellation consumes the current slot, prevents a repeat of that pair and allows either member to return after their next renewal. An uncancelled offer ends participation. There is no feedback from real offers, meetings or dates.

**Access** counts people with an uncancelled offer in the four observed weeks beginning at each person’s entry. Everyone stays in the denominator. **Pool fit** credits each of those people with the lower of their pair’s two percentages of requested weight satisfied, then divides by 40. **Early** counts the ten longest initial waits selected in the first week. **Cancelled** is the share of all offers cancelled over eight weeks.

The table combines two disjoint sets of 200 correlated pools with five slots a week. The last column counts batches in which the displaced people could lose joint coverage after zero, one or two departures, divided by all batches with a displacement. A failure can occur even if everyone has a remaining edge. Each policy produces its own affected group.

| Policy | Access / 40 | Pool fit | Early / 10 | Cancelled | Vulnerable batches / moved batches |
|---|---:|---:|---:|---:|---:|
| Current shortlist | 25.09 | 20.15 | 6.13 | 29.08% | 298 / 298 |
| Coverage-preserving wait order | 25.08 | 20.13 | 6.05 | 29.63% | 0 / 0 |
| Fewest options first | 25.33 | 20.42 | 4.84 | 29.39% | 683 / 689 |
| Maximize weaker-side fit | 24.92 | 26.42 | 4.25 | 30.01% | 1,197 / 1,197 |
| Personalized | 24.99 | 21.67 | 5.79 | 30.28% | 533 / 536 |
| Earlier hybrid | 25.19 | 21.90 | 5.40 | 29.58% | 393 / 403 |
| Dynamic | 25.14 | 21.50 | 5.42 | 29.53% | 294 / 304 |
| Dynamic with one backup | 25.02 | 20.76 | 5.68 | 29.81% | 139 / 158 |
| Dynamic with one backup and first-ten protection | 25.06 | 20.45 | 6.06 | 29.59% | 24 / 30 |
| Cancellation weighting alone | 25.13 | 21.47 | 5.38 | 29.14% | 297 / 308 |
| Two-exit check alone | 25.09 | 20.48 | 5.94 | 29.75% | 0 / 42 |
| **Uncertainty-aware** | **25.08** | **20.46** | **5.96** | **29.79%** | **0 / 38** |
| Uncertainty-aware, one exit | 25.04 | 20.84 | 5.69 | 29.66% | 139 / 155 |
| Uncertainty-aware, three exits | 25.05 | 20.37 | 6.04 | 29.75% | 0 / 5 |

**Protection has a cost.** Dynamic matching displaced 554 people in 304 batches. The main new rule displaced 59 in 38 batches. Of the 59, 52 later received an uncancelled offer, four withdrew and three were still waiting at the end. Under dynamic matching those counts were 429, 69 and 56. The lower number still waiting is partly due to far fewer displacements. We cannot interpret it as a recovery effect on the same people.

The first 200 pools showed a change against dynamic of −0.085 ± 0.121 people and −1.110 ± 0.212 fit points. The second 200 showed −0.030 ± 0.101 people and −0.976 ± 0.177 points. These are paired Monte Carlo standard errors. The small net difference hides turnover. Across both samples the new rule newly reached 1.245 people per pool and missed 1.303 others relative to dynamic.

### What happened a week later

For each batch that displaced someone, look for a single matching covering **all** those people in the next pre-selection graph. This check includes new edges and arrivals. When more than one cause applies, count a withdrawal first, then missing readiness, then a lack of compatible options. The numbers below are batches across the two correlated samples.

| Policy | Observed | All still coverable | Withdrawal | Missed renewal | No joint option |
|---|---:|---:|---:|---:|---:|
| Dynamic | 304 | 131 | 24 | 70 | 79 |
| Dynamic with one backup | 158 | 71 | 12 | 36 | 39 |
| Two-exit check alone | 42 | 27 | 2 | 9 | 4 |
| **Uncertainty-aware** | **38** | **26** | **1** | **8** | **3** |
| Uncertainty-aware, one exit | 155 | 74 | 9 | 33 | 39 |
| Uncertainty-aware, three exits | 5 | 1 | 0 | 4 | 0 |

The structural guarantee applies to the surviving displaced members on today’s graph. The following-week test also requires the displaced people themselves to remain in the pool and renew. Even on today’s graph, 35 of the main rule’s 38 batches were vulnerable to some set of three departures. The three-exit setting avoided that exposure by moving people in only five batches.

## How a choice is made

1. The [candidate bridge](../../../scripts/matching-research/candidates.ts) screens the current allowed graph for eligibility, fresh matching evidence and explainable cards. It removes expired edges from the forecast too. Synthetic benchmark runs start at the already eligible graph. Each complete pair gets weaker-side fit `f` between zero and one from confirmed preferences. Incomplete reference pairs stay fixed. A forecast cannot introduce a new partner.
2. Estimate `p`, the chance neither endpoint cancels, using independent personal probabilities and one shared shock per distinct scheduling group. The main score is `p × (1 + f) / 2`. This gives equal weight to an uncancelled opportunity and its fit. The weights and probabilities are experimental choices. No private score or group label is returned with the index pairs.
3. Apply the [dynamic priorities](dynamic.md#what-changed) and preserve the full maximum pair count. Keep the earliest reference member and reference members with at least 336 hours of waiting, a single option or a prior deferral. At most two reference members may move. Protect recoverable earlier deferrals and prioritize serving them before optimizing the new score.
4. For the newly displaced group, [check joint coverage](../../../scripts/matching-research/opportunity.ts) after **every possible loss of up to two remaining people**. Rewiring is allowed. If one of the displaced people withdraws, the requirement still applies to the others. The solver supports budgets from zero through three. It can reject low degree immediately. For larger protected groups it branches on current partners, since removing people outside a witness cannot destroy that witness.
5. Separately generate 48 possible next-week graphs from today’s edges. A displacement passes only if the entire group remains jointly coverable in at least 12 draws after removing the selected endpoints. An absent displaced person fails that draw. This is a finite simulation threshold. It gives no lower bound on future success. The structural and sampled checks both have to pass.
6. The [branch-and-bound search](../../../scripts/matching-research/hybrid.ts) keeps the earliest optimal batch after breaking score ties by fewer displacements. All runs completed within the existing one-million-visit limit. The supported maximum is 40 people and five slots per decision.

## Separating the effects

All 13 new settings use the dynamic order of priorities. `riskOnly` applies cancellation weighting alone. `twoExitsOnly` and `scenariosOnly` add one check each to the earlier dynamic rule. `noRiskWeight`, `noExitGuard` and `noScenarioGuard` remove one component from the main configuration. `oneExit` and `oneExitNoRisk` test a less restrictive budget with and without risk weighting. `threeExits` raises the budget, `protectTenUncertain` retains reference places for the current ten longest waits, `expectedFit` uses `p × f` and `halfScenarios` requires 24 of 48 draws.

- **Two exits did most of the work.** With the two-exit check alone, access was 25.09 and fit was 20.48. The full rule changed access in only 14 of the 400 pools against that variant. Removing the sampled check alone changed access in two pools.
- **Cancellation weighting can shift access.** With only the risk weight added to dynamic matching, cancellations fell from 29.53% to 29.14%. People assigned the tighter schedules received 11.03 uncancelled offers per 20 versus 11.15 under dynamic. The more flexible group went from 13.99 to 14.10. Under the full rule the two counts were 11.21 and 13.87. These synthetic schedule groups were assigned independently of preferences and wait rank. Their labels are unavailable in the live product.
- **A tighter forecast threshold rarely permitted moves.** Requiring half the draws left just 12 displacing batches. Nine remained jointly feasible the following week. These selected groups are too small and too different to establish that a higher threshold improves recovery.

## Inputs and stress tests

The [fixture generator](../../../scripts/matching-research/uncertainty-fixtures.ts) assigns eight groups of five people and independently assigns 20 tighter and 20 more flexible schedules. Everyone confirms on entry. After a renewed week, renewal probabilities are 78% and 95% respectively. After a gap they are 50% and 72%. A group-wide availability disruption removes all incident edges for the week with 12% probability, on top of the previous changing-window process.

After entry, a permanent exit occurs with a 2% personal or 3% group shock. Cancellation occurs with a 20% or 4% personal shock respectively, or a shared 5% group shock. A pair in the same group faces that shared event once. The independent control draws the same group-event probabilities separately for every person. Stress lowers both renewal rates by ten percentage points, increases availability disruption to 24%, uses 4% personal and 7% group exit risk, and raises the cancellation risks to 32%, 9% and 10% respectively.

The forecast uses different random streams and never receives future outcomes or the regime. It assumes 20% or 6% missed renewals for currently ready members, 2% personal and 3% group exits, 12% group disruption and a conservative loss of current incident edges on a 25% individual redraw. It assumes 18% or 5% personal cancellation and 5% group cancellation. New edges are absent from the forecasts. For speed, the benchmark caches current-week random draws by stable ID and projects them onto each policy’s own active graph. Tests compare projections to direct local forecasts.

| Scenario, 200 pools each | Weeks with ≥5 exits¹ | Forecast / realized cancellations¹ | Access, dynamic | Access, uncertainty-aware | Fit, uncertainty-aware |
|---|---:|---:|---:|---:|---:|
| Independent disruptions | 25 | 28.06% / 28.86% | 25.38 | 25.43 | 21.01 |
| Shared disruptions | 158 | 27.96% / 27.91% | 25.19 | 25.10 | 20.56 |
| Shared, second sample | 183 | 27.70% / 27.85% | 25.09 | 25.06 | 20.35 |
| Shared, three slots | 158 | 27.96% / 27.91% | 20.59 | 20.66 | 17.12 |
| Higher disruption rates | 350 | 27.79% / 46.40% | 16.58 | 16.61 | 14.02 |

¹ There are 1,600 potential pool-weeks per row. These diagnostics use the generated events and all potentially ready pairs before policy-specific removals. Cancellation rates in the first table instead describe selected offers. The Brier score for cancellation on potential pairs in the first shared sample was 0.1934 versus 0.2014 for a constant forecast. Under stress it rose to 0.2732 and forecasts substantially understated cancellations. In the first shared sample 6,972 weekly renewals were missed and 3,064 renewals followed a gap. The independent sample had 6,844 and 3,009 respectively.

## Reproduce and verify

The [benchmark](../../../scripts/matching-research/benchmark-uncertainty.ts) runs 32 prior policies and 13 new settings on five sets of 200 pools over eight weeks, giving **360,000 weekly decisions**. The seed is 20261220. Pool indices 0–199 drive the controlled comparisons and 200–399 the second shared sample. The one-exit variants were added after examining both samples. Treat this as exploratory research. Most fields in the [results](uncertainty-results.json) are per-pool means. `batchTotals` and `nextWeekTotals` are counts across a sample. The cancellation rate uses the sum of cancellations divided by the sum of attempts.

```sh
pnpm exec tsx scripts/matching-research/benchmark-uncertainty.ts | cmp - resources/docs/matching-research/uncertainty-results.json
pnpm test tests/matching-{research,personalized,intervals,candidates,hybrid,hybrid-oracle,opportunity,dynamic*,forecast,uncertainty*}.test.ts tests/graph.test.ts tests/metrics.test.ts
pnpm typecheck
```

[Forecast tests](../../../tests/matching-forecast.test.ts) cover reindexing and joint probabilities. [Independent graph enumeration](../../../tests/matching-opportunity.test.ts) checks simultaneous exits, including contested partners. [Solver tests](../../../tests/matching-hybrid-oracle.test.ts) enumerate 25,576 comparisons. [Integration tests](../../../tests/matching-uncertainty.test.ts) check the scoring and evidence boundaries, and [replay tests](../../../tests/matching-uncertainty-benchmark.test.ts) reproduce the full record. No database, training labels, live decisions or real member data are involved.
