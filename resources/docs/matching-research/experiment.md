# Experiment 1 · Can today's shortlist leave room for tomorrow's?

[Research overview](README.md) · [Algorithm notes](allocation.md) · [Aggregate data](results.json) · [Code](../../../scripts/matching-research/simulate.ts)

**Question.** Given the same admissible pairs and five staffed slots, how many distinct people can appear in four successive shortlists? How many gain an opportunity, lose one or wait longer when selection changes?

**Scope.** The benchmark isolates allocation. It has no member data, provider calls, interviews, approvals, acceptances or dates. These results measure simulated suggestions. They cannot estimate 28-day member reach, relationship compatibility or a production effect.

## Reproduce

From the repository root with the project's Node 24 and pnpm dependencies installed, run

```sh
pnpm exec tsx scripts/matching-research/simulate.ts
pnpm test tests/matching-research.test.ts tests/graph.test.ts tests/metrics.test.ts
pnpm typecheck
pnpm exec biome lint scripts/matching-research tests/matching-research.test.ts
```

The first command emits JSON to standard output. The [regression test](../../../tests/matching-research.test.ts) compares the complete rerun to [results.json](results.json). Change the version, document the reason and rerun the checks if changing experimental assumptions. Keep the prior comparison available.

## Design

We ran **200 seeds × 3 scenarios × 10 policies × 4 rounds**. Policies see only the current round and use the same generated inputs. People are ordered by a fictional wait rank from 0 to 39. Each selection removes two people for the rest of the simulation. Everyone stays in the denominator. Four rounds give enough capacity to cover all 40 in the ideal case.

| Scenario | Construction | What it tests |
|---|---|---|
| Fixed | Consider every unordered pair for a non-time edge with probability 0.24. Draw one of six windows for each person and a distinct second one for 20 randomly assigned people. Require at least one common window. | A favorable case for protecting future opportunities. Scheduling assumptions follow the [existing pool exercise](../Shero_Market_Research_and_Engineering_Guide.md#73-original-experiment--a-second-feasible-window). |
| Changing | Start with the identical fixed graph. Before each later round, each person has a 50% chance of redrawing their windows, retaining their number of windows. Non-time edges stay fixed. | Options can disappear or reappear. Resampling can produce the same windows. No policy knows future draws. |
| Contested | Four disjoint complete 3-by-7 groups, with roles shuffled across wait ranks. No other edges. | All 40 people have options. Only 12 pairs fit, regardless of capacity beyond 12. The sides encode fictional scarcity. |

All 780 pairs receive two independent synthetic utility draws from integers 0 to 100. They do not represent measured preferences, probabilities, suitability or actual outcomes. Zero is a known toy value. The generator has no missing inputs. This deliberate simplification tests the ordering effect in isolation.

For reproducibility, the generator uses seed 20261220 and derives blocks of eight unsigned 32-bit draws from a SHA-256 counter per pool. The three scenarios for a given index share generated roles and utilities. The 600 scenarios are paired variants of 200 worlds. The first exploratory run used linearly spaced seeds with a linear generator, producing correlated edge draws. We replaced that generator before recording these results and added a two-batch comparison after observing the delay trade-off. Treat these findings as exploratory.

## What each policy optimizes

The [implementation](../../../scripts/matching-research/allocator.ts) accepts only numeric synthetic vertices, canonical unique pairs and scores. A lower index means a longer wait. Each round uses `k = min(5, maximum disjoint pairs)`. Except for the greedy control, all policies fill exactly `k` slots from the supplied graph. The [allocation note](allocation.md#preserving-options) explains when that assumption makes sense.

| Policy key | Ordering and constraint |
|---|---|
| `batchWait` | Sort edges by the two endpoints' wait ranks, longest first. Protect enough pairs to fill this batch. This mirrors the existing shortlist on identical inputs. |
| `twoBatchWait` | Same order. Protect up to two batches' worth of disjoint pairs using today's graph. Recalculate every round. |
| `preserveWait` | Same order. Require that the selected edges can belong to a maximum matching of the whole current graph. |
| `preserveFewest` | Same full protection. Prioritize the smaller of the two endpoint option counts at the start of the round, then wait order. |
| `greedyHarmonic` | Sort by harmonic mean, then wait order. Take disjoint edges until capacity or exhaustion. |
| `preserveHarmonic` | Same order as greedy, with full protection. |
| `mean`, `minimum`, `product`, `harmonic` | Maximize the total [combined utility](reciprocal.md#a-diagnostic-that-distinguishes-the-objectives) for this batch using exact branch and bound. Ties retain the first optimal set in descending edge score, then wait order. |

Combined scores use integer units from 0 to 10,000. For inputs x and y they are `50(x+y)`, `100 min(x,y)`, `xy` and `round(200xy/(x+y))` respectively, with harmonic zero for two zeros. The search stops with an error beyond one million recursive visits. No run exhausted the limit.

## Results

Values in the first three columns are average distinct people included across four rounds. The next column is the fraction included among **1,080** initially single-option people across the changing pools. The final column is the mean lower of the two artificial directional utilities among selected round-one pairs, on the same starting graphs for the fixed and changing scenarios. It measures how the toy objective selects its own inputs.

| Policy | Fixed / 40 | Changing / 40 | Contested / 40 | One option, changing | Weaker side, first round / 100 |
|---|---:|---:|---:|---:|---:|
| Current wait order | 31.37 | 33.10 | 24 | 71.67% | 33.24 |
| Two batches | 32.32 | 33.38 | 24 | 72.04% | 33.24 |
| Full protection, wait order | 36.64 | 34.16 | 24 | 76.48% | 33.92 |
| Full protection, fewest options | 36.64 | 35.44 | 24 | 94.35% | 33.23 |
| Greedy harmonic | 30.22 | 32.53 | 24 | 62.69% | 79.02 |
| Full protection, harmonic | 36.64 | 33.72 | 24 | 70.00% | 73.18 |
| Exact mean | 30.66 | 32.82 | 24 | 64.39% | 78.41 |
| Exact minimum | 30.65 | 32.86 | 24 | 63.61% | 79.70 |
| Exact product | 30.61 | 32.84 | 24 | 64.26% | 78.81 |
| Exact harmonic | 30.59 | 32.87 | 24 | 64.26% | 79.10 |

**Separating scoring from allocation.** Holding the exact allocator fixed, changing the scoring formula moved average inclusion by only 0.05 people in the changing scenario. Holding the harmonic formula fixed, switching from greedy to full protection moved it by 1.19 people. This comparison depends on the chosen random scores. In the contested scenario every policy includes 24 people, yet exact harmonic replaces an average of 6.83 of the people in the baseline. Equal totals can mask different treatment.

### Who waited or missed out?

All differences below use the current shortlist as the comparator on the **same changing pool**. Columns count people per pool. A person included only under the alternative is a gain. A person included only under the current rule is a loss. Earlier and later compare rounds only for people included under both policies.

| Alternative | Gained | Lost | Earlier | Later | Net ± Monte Carlo SE | More / same / fewer people across 200 pools |
|---|---:|---:|---:|---:|---:|---:|
| Two batches | 0.715 | 0.435 | 0.245 | 0.520 | +0.28 ± 0.071 | 36 / 155 / 9 |
| Full protection, wait order | 2.890 | 1.830 | 2.605 | 4.905 | +1.06 ± 0.134 | 102 / 72 / 26 |
| Full protection, fewest options | 5.245 | 2.905 | 8.390 | 11.390 | +2.34 ± 0.182 | 140 / 43 / 17 |
| Full protection, harmonic | 4.945 | 4.325 | 9.570 | 10.260 | +0.62 ± 0.172 | 89 / 56 / 55 |

The Monte Carlo standard error equals the sample standard deviation of the paired differences divided by √200. It describes variation under this generator. It excludes uncertainty about how people actually behave, future composition and drift. Rounds are ordering steps without actual service timestamps. No wait in days can be inferred.

## Verification and limitations

- **Baseline parity.** A separate local check compared the original pure `shortlist` and `pairKey` from [pairing.ts](../../../packages/db/pairing.ts) with `batchWait`. It compared ordered selections at capacities 0–5 across all 33,868 simple graphs on zero through six labeled vertices, plus 100 sampled graphs per size from 7–40 in two input orders. All 244,008 comparisons matched. Both implementations use the same underlying graph code. This check excludes database loading, reviewer decisions and release.
- **Independent small oracle.** The checked-in tests enumerate feasible subsets for every five-person graph at capacities one and two. They verify the exact weighted optima, wait order and full-protection prefixes. The tests also cover a triangle, an isolate, a removed edge, zero capacity, noncanonical edges and invalid utilities. The simulator checks disjointness, admissibility, accounting identities and attainment of the full static maximum under each full-protection policy.
- **Structural upper bound.** The fixed starting graphs allow 36.64 people on average. Full protection attains this by construction. The current rule loses 1.205 possible pairs on average in the first round alone relative to this bound. Changing schedules can repair an earlier missed opportunity or destroy a later one.
- **Limits on transfer.** No new arrivals, voluntary returns, pauses, short-lived grants, differential departure rates, profile edits, correlated tastes or missed replies are modeled. All supplied edges are assumed suitable. An actual suggestion can still be vetoed. Actual slots can reopen. The experiment cannot establish a winner on [the service outcome](evaluation.md).
