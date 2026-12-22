# Experiment 3 · Reciprocal fit with waiting and access constraints

[Research overview](README.md) · [Prior comparison](personalized.md) · [Optimizer](../../../scripts/matching-research/hybrid.ts) · [Replay](../../../scripts/matching-research/benchmark-hybrid.ts) · [All results](hybrid-results.json)

**Keep the live shortlist unchanged.** The hybrid improved fit and inclusion over today's rule in two sets of changing schedules. Against personalized matching, the small difference in fit changed sign between samples. It consistently served fewer of the longest waits in the first round. For further offline work, carry forward `protectTen` when early access matters and keep `personalized` as the fit comparison. If the identity and timing of every person in the protected queue must stay fixed, use `rosterOnly`.

## What changed for people

The table covers the original 200 changing-schedule pools. Each row is a separate four-week replay of the same inputs. **Included** counts people with a suggestion out of 40. **First** counts how many of the ten longest waits appear in week one. **One option** is the share of the 1,080 people with a single initial option eventually included. **Days** measures additional waiting for the initial ten, including those still waiting at day 28.

| Policy | Pool fit | Included | First | One option | Days |
|---|---:|---:|---:|---:|---:|
| Current shortlist | 26.86 | 33.10 | 7.20 | 71.67% | 2.53 |
| Wait order preserving the full maximum | 27.42 | 34.16 | 6.60 | 76.48% | 2.94 |
| Fewest options first, preserving the full maximum | 28.92 | **35.44** | 3.29 | **94.35%** | 8.80 |
| Maximize weaker-side fit with just the batch size fixed | **45.01** | 32.72 | 3.14 | 66.02% | 10.15 |
| Personalized | 32.24 | 34.11 | 5.91 | 76.30% | 3.54 |
| **Hybrid, at most two displaced** | **31.78** | **34.28** | **5.43** | **78.70%** | **3.85** |
| Hybrid, also protect the first ten | 29.56 | 34.08 | 6.62 | 76.11% | 2.91 |

**Fit** is the lower of the two percentages of stated partner preferences satisfied. For example, a pair with scores 90 and 30 contributes 30 for each person. Pool fit sums those contributions and divides by all 40. An unserved person adds zero opportunity points. Among people actually selected, mean weaker-side fit was 37.08 for the hybrid, 32.46 for the current shortlist and 37.80 for personalized. These numbers measure agreement with generated preferences. Real attraction, acceptance and second dates remain unmeasured.

**Individual consequences.** Against the current shortlist the hybrid included 3.42 new people per pool and omitted 2.24 who previously appeared. Among people in both replays, 4.18 appeared earlier and 7.485 later. Their own preference score improved for 8.645 people and worsened for 6.23. Optimizing total fit can cost an individual a better partner. With the extra first-ten protection, 5.595 people appeared later than with the current shortlist. That rule protects the coverage-preserving reference, which itself differs from today's shortlist.

## The constraints

The [candidate adapter](../../../scripts/matching-research/candidates.ts) accepts an already screened, wait-ordered pool, allowed edges, capacity, current time and explicit limits. It reuses the [eligibility, permission and explanation checks](personalized.md#what-was-implemented). Only index pairs leave the adapter. No staff queue, database write, announcement, or reservation is involved.

1. Compute the uncapped maximum number of disjoint pairs `M` in today's graph. Take the wait-ordered `preserveWait` reference batch of size `k = min(capacity, M)`. This is a feasible starting solution.
2. Require exactly `k` disjoint eligible edges. After removing their endpoints, the residual graph must still contain `M − k` pairs. This preserves current aggregate capacity without looking ahead.
3. Keep the earliest reference member and **every reference member** who has waited at least `protectAfterHours`, has just one eligible edge, was displaced previously, or falls within `protectFirst` leading wait ranks. The optional leading group defaults to zero. Remaining members may change partners. Drop at most `maxDisplaced` people from the reference roster. With five slots and a budget of two, at least eight of ten remain.
4. Use [current, confirmed, matching-enabled preferences](../../../scripts/matching-research/preferences.ts) bound to each person's revision. Both directions need at least one active preference and answers for all active weight. A withdrawn preference leaves the denominator. A missing requested answer leaves the pair unscored. Keep every unscored reference pair intact and exclude unscored challengers from this batch. Such edges still count toward capacity. A confirmed zero remains a usable value. With no scores the result is exactly `preserveWait`. Missingness can still affect access.
5. Maximize the sum of weaker-side scores over the free slots, rounding each fraction to millionths. Break ties by fewer displaced people, then the earliest sorted list of index pairs. This optimizes one batch at a time. Tomorrow's graph and decisions are unknown.

The branch-and-bound search decides whether to pair or skip each reference person, then fills free slots from outside the roster. A bound considers the best remaining edges that bring in zero, one or two new people, respecting their total budget while temporarily ignoring conflicts. The solver checks residual capacity with [general-graph matching](../../../packages/domain/graph.ts). Limits are 40 people, five slots and one million search visits per call. Exhaustion throws `SEARCH_LIMIT` and returns no approximate answer. Every reported run completed.

**A limit on displacement cannot guarantee a date or a maximum wait.** With one slot and edges AB, AC, BC and DE, the reference can pick AB. Picking AC still leaves DE, so total capacity survives. B had two options and now has none. The deferral rule protects B next time B appears on the reference. It cannot create an edge. In the 200 changing pools, 459 people were displaced directly, 420 were suggested later and 39 were still waiting at the end. With first-ten protection, 220 were displaced and 44 were still waiting. These counts compare each choice with its own current reference. Comparing whole policy histories also counts downstream effects.

## How much flexibility helps

Each row changes a single constraint from the main hybrid unless indicated. The three fit columns use the same 200 pool indices for fixed schedules, changing schedules and the contested graph. All other columns describe changing schedules. **At 14 days** counts people whose initial queue age plus time to suggestion or cutoff reaches 336 hours. **Moved** counts distinct people displaced from a same-round reference across four rounds, per pool.

| Policy | Fixed fit | Changing fit | Contested fit | Included | First | At 14 days | Moved |
|---|---:|---:|---:|---:|---:|---:|---:|
| `rosterOnly`, budget 0 | 30.05 | 27.68 | 23.16 | 34.16 | 6.60 | 26.96 | 0 |
| `displaceOne` | 32.26 | 30.38 | 26.19 | 34.20 | 6.04 | 27.04 | 1.19 |
| `hybrid`, budget 2, 14 days | 32.92 | 31.78 | 27.71 | 34.28 | 5.43 | 27.24 | 2.30 |
| `displaceFour` | 33.74 | 33.51 | 29.04 | 34.10 | 4.67 | 27.39 | 3.93 |
| `protectTen` | 31.82 | 29.56 | 24.93 | 34.08 | 6.62 | 27.02 | 1.10 |
| `protectTenAllowFour` | 31.89 | 29.61 | 24.95 | 34.10 | 6.62 | 27.03 | 1.14 |
| `protectWeekOne`, 7 days | 30.55 | 27.88 | 23.70 | 34.09 | 6.61 | 26.96 | 0.25 |
| `protectWeekThree`, 21 days | 33.76 | 34.39 | 30.25 | 34.00 | 5.43 | 26.44 | 4.29 |

Every hybrid variant included 36.64 people on average with fixed schedules and 24 with contested access, the maximum possible in each case on average. Under changing schedules the main hybrid raised fit over its current reference in 272 of 792 nonempty batches and tied in the rest. Whole trajectories diverged. Over four rounds it lost on pool fit to the independent `preserveWait` replay in 24 of 200 pools.

The 21-day cutoff scored highest among these hybrids on changing schedules. It left 0.65 directly displaced people waiting at the end per pool versus 0.195 at 14 days. Counting threshold crossings alone can be misleading. Helping a person just below 14 days can lower that count while leaving someone already past it waiting longer. The [product rule](../Shero_Product_Roadmap.md) calls for personal review at 14 days. The optimizer cutoffs are experimental.

## Fresh-pool check

After observing the first results, we added the first-ten variants and repeated all 26 policies on 200 new changing pools. The table gives differences from the named comparator. The ± values are paired Monte Carlo standard errors over pools. They quantify simulation variability only.

| Comparison | Original fit change | Fresh fit change | Original / fresh change in people included | Original / fresh change in first ten served early |
|---|---:|---:|---:|---:|
| Hybrid vs current | +4.918 ± 0.339 | +4.743 ± 0.358 | +1.18 / +0.65 | −1.77 / −1.70 |
| Hybrid vs personalized | −0.455 ± 0.301 | +0.053 ± 0.308 | +0.17 / −0.04 | −0.480 / −0.535 |
| Protect ten vs protected wait order | +2.143 ± 0.227 | +1.648 ± 0.245 | −0.08 / −0.11 | +0.020 / +0.025 |
| Protect ten vs personalized | −2.675 ± 0.302 | −2.423 ± 0.301 | −0.03 / +0.08 | +0.705 / +0.630 |

Protecting the first ten retained every one of that group's first-round reference places in all 400 changing pools. Allowing four displacements instead of two under this rule changed fit by less than 0.06 points in either sample. [Experiment 4](dynamic.md) tracks displaced members through arrivals, withdrawals and cancellations and tests whether they retain jointly feasible options.

## Reproduce and verify

The [generator](../../../scripts/matching-research/simulate.ts) and [fictional preferences](../../../scripts/matching-research/preference-fixtures.ts) match Experiment 2. Seed 20261220 uses indices 0–199 for the original scenarios and 200–399 for replication. Initial waiting hours for rank `i` starting at zero are `floor((39 − i) × 336 / 40)`. Decisions occur on days 0, 7, 14 and 21. Assume continuous readiness, timely reconfirmation and unchanged grants. A suggestion removes both people. Everyone else remains in the denominator through day 28. The first ten are the original ranks 0–9. The simulator passes all prior displacements in `deferred` using fixed indices. A caller rebuilding the pool must remap deferred identities to current indices.

The [results](hybrid-results.json) include all 18 existing variants, eight hybrid settings, paired differences, waiting metrics and per-setting audits. The 83,200 simulated decisions include 25,600 hybrid calls, of which 23,834 had at least one feasible pair. The benchmark asserts all constraints each round. A separate [exhaustive oracle](../../../tests/matching-hybrid-oracle.test.ts) compares 6,144 five-person cases and 100 larger mixed-evidence cases. [Regression tests](../../../tests/matching-hybrid.test.ts) check dense ties, bad inputs and reproduction of the prior results. [Candidate tests](../../../tests/matching-candidates.test.ts) check time boundaries and permissions. Run from the repository root without a database or external service.

```sh
pnpm exec tsx scripts/matching-research/benchmark-hybrid.ts | cmp - resources/docs/matching-research/hybrid-results.json
pnpm test tests/matching-{research,personalized,intervals,candidates,hybrid,hybrid-oracle}.test.ts tests/graph.test.ts tests/metrics.test.ts
pnpm typecheck
```
