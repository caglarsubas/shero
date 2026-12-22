# Experiment 7 · Reaching members who repeatedly miss the shortlist

[Research overview](README.md) · [Protected matching](protected.md) · [Allocation code](../../../scripts/matching-research/proactive.ts) · [Decision models](decision-models.md) · [Full benchmark](proactive-results.json)

**Move review capacity earlier when there is a usable opportunity.** In 400 fictional pools with scarce capacity, 1,457 people were ready, had a compatible partner and missed the wait-order shortlist in each of the first two weeks. At the same budget of 24 pair reviews per pool, 622 received an uncancelled offer within 28 days under the previous protected rule, 745 under flexible scheduling and 756 with two slots moved to weeks three and four in advance.

Priority by itself left access unchanged. Moving the slots in advance reached more people overall, but the flexible schedule kept more places available near the end and left fewer repeat misses without any offer. Carry both schedules into a longer simulation with continuing arrivals. The eight-week horizon, declining pool and early deadline favor moving slots forward.

## What counts as underserved

The [history](../../../scripts/matching-research/underserved.ts) tracks people by stable ID. A miss requires fresh readiness, at least one legal edge and no offer. An edge means the person had a possible partner. Several people can compete for that same partner. An outside miss additionally requires absence from the coverage-preserving wait-order shortlist. A ready week with no edge is counted separately. A lapse in readiness pauses the count. Any offer resets it, even if that offer later cancels. An earlier deferral remains protected by its own rule.

The optimizer uses only prior observations. Starting at two misses, each person earns one priority unit for each missed week, capped at 100. Credited people already on the current reference keep their places. Earlier deferrals have first priority, followed by the total credits served and then cancellation-adjusted reciprocal fit. The [search](../../../scripts/matching-research/hybrid.ts) retains the original capacity, eligibility, evidence, 14-day wait, one-window and two-withdrawal protections. The [candidate adapter](../../../scripts/matching-research/candidates.ts) accepts history keyed by member ID after screening. Neither a delay nor a model score can add a missing edge.

### How reviews move

- **Steady.** Staff three pair reviews every week. We tested thresholds of one, two and three misses, outsiders alone, one-window members alone and a broader count including ready weeks without an option.
- **Earlier by schedule.** Staff 3, 3, 4, 4, 3, 3, 2, 2 reviews. Run both the earlier protected optimizer and the new priority rule with that schedule.
- **Flexible timing.** Make one slot from each of the last two weeks movable. Starting in week three, compare today's protected selections with and without a fourth slot. Move a slot if doing so reaches another person with at least two outside misses and retains every such person already chosen. Keep unused slots for the final weeks. The decision sees no future calendar or cancellation outcome. A separate comparison funds two extra reviews, for 26 total.
- **Direct reassignment sensitivity.** After the initial comparison, we tested earmarking the fourth pair in weeks three and four for a repeat outsider. This variant can relax the 14-day rule on the last pair. It preserves the first three reference pairs on a reassignment, one-window places and odds, earlier deferrals, credited places and maximum pair capacity. One version enforces two departures. A deliberately weaker control requires only joint coverage today. Neither exception is part of the recommended allocation.

Protection applies against the reference computed at **actual staffed capacity**. Fewer scheduled slots can shrink that reference. A separate audit recomputes the ordinary three-slot reference on the same queue to count the people omitted in weeks with only two slots. These are person-week occurrences. They are distinct from a permanent loss of access.

## Comparison at scarce capacity

All algorithms use the same protected rule in weeks one and two before diverging. This fixes the evaluation group before the intervention. Everyone stays in its denominator, even if they withdraw, fail to renew or never regain a compatible option. Group offers and uncancelled offers cover each member's first four weekly decisions. Pool access counts all entrants with an uncancelled offer in that window, out of 40. Fit credits the weaker directional score for each reached person, with zero for everyone else. The final column counts batches vulnerable to up to two withdrawals among batches that displaced anyone, including the shared first two weeks.

| Policy | Group offered / 1,457 | Group uncancelled / 1,457 | Group access | Pool access | Fit | Vulnerable batches |
|---|---:|---:|---:|---:|---:|---:|
| Current shortlist | 819 | 647 | 44.41% | 21.00 | 17.43 | 284 / 328 |
| Fewest options first | 751 | 580 | 39.81% | 20.87 | 17.23 | 566 / 613 |
| Maximize weaker-side fit | 720 | 564 | 38.71% | 21.10 | 22.15 | 1,122 / 1,162 |
| Personalized | 772 | 610 | 41.87% | 21.08 | 18.21 | 384 / 428 |
| Hybrid | 793 | 622 | 42.69% | 20.97 | 17.50 | 48 / 89 |
| Dynamic | 793 | 622 | 42.69% | 20.96 | 17.45 | 25 / 66 |
| Uncertainty-aware | 791 | 622 | 42.69% | 20.96 | 17.39 | 0 / 41 |
| Protected | 791 | 622 | 42.69% | 20.96 | 17.38 | 0 / 41 |
| Priority at steady capacity | 791 | 622 | 42.69% | 20.96 | 17.38 | 0 / 41 |
| **Flexible timing** | **926** | **745** | **51.13%** | **21.78** | **18.05** | **0 / 41** |
| **Earlier by schedule** | **934** | **756** | **51.89%** | **22.55** | **18.70** | **0 / 41** |
| Direct reassignment with two departures | 935 | 757 | 51.96% | 22.55 | 18.71 | 0 / 42 |
| Direct reassignment with joint coverage only | 934 | 758 | 52.02% | 22.53 | 18.71 | 11 / 52 |
| Flexible timing, 26 funded slots | 926 | 745 | 51.13% | 21.85 | 18.11 | 0 / 41 |

**Which component helped?** All six steady priority settings reached 622 group members. The earlier schedule alone with the previous optimizer also reached 756. The strict rule could not promote a repeat outsider beyond the current reference in these pools. A [controlled graph](../../../tests/matching-proactive.test.ts) shows a promotion is possible when two pair changes keep the overdue incumbents and leave enough fallback partners. In the separate direct reassignment test, relaxing overdue protection reached one more group member and omitted one overdue reference member. Further relaxing withdrawal protection gained just one additional outcome in the group and exposed 11 batches.

### Who gained and who lost?

| Outcome across 400 pools | Protected | Flexible timing | Earlier by schedule |
|---|---:|---:|---:|
| Slots moved before week seven | 0 | 276 | 800 |
| One-window group reached within 28 days / 589 | 176 | 219 | 222 |
| Group members who gained an uncancelled offer vs protected | — | 127 | 143 |
| Group members who lost an uncancelled offer vs protected | — | 4 | 9 |
| Group reached by week eight | 998 | 1,036 | 1,033 |
| Group with no offer by week eight | 321 | 278 | 286 |
| Later three-slot reference places omitted | 0 | 50 | 106 |
| Of those, one-window places omitted | 0 | 23 | 46 |
| Attempted pairs / 9,600 funded reviews | 7,181 | 7,230 | 7,306 |

Flexible timing raised overall 28-day access by **0.818 ± 0.074** people and group access by **0.308 ± 0.031** people per pool versus steady protection. The earlier fixed schedule raised them by **1.585 ± 0.093** and **0.335 ± 0.035**. These are paired differences with one Monte Carlo standard error across pools. On the two disjoint halves, the group counts were 311 and 311 under protected, 374 and 371 under flexible timing, and 383 and 373 under the earlier schedule. The extra funded slots matched the flexible rule's 28-day group count and retained ordinary late capacity.

Under heavier disruptions, 64 of 264 repeat misses received an uncancelled offer under protected, versus 75 under either timing policy. At five steady slots from week one, both protected and proactive matching reached 25.515 of 40 entrants. In that separate replay, 290 distinct people had at least two outside misses and 206 later received an offer. The group is policy-dependent there, so this count is descriptive.

## Reproduce and verify

The [benchmark](../../../scripts/matching-research/benchmark-proactive.ts) runs all 52 previous policies, six priority settings and eight decision-model rankings. The two scarce scenarios include six additional timing and reassignment comparisons. There are 400 main pools, 200 stress pools and 200 five-slot pools. With eight weeks per replay that makes **451,200 weekly decisions**. Seed 20261220 drives indices 10000–10399. Stress and five-slot checks reuse the first 200 indices. The outcome model uses training pools 4000–7999 and the pilot uses 1000–1399. These are synthetic, exploratory comparisons. No member data or live allocation was used.

```sh
pnpm exec tsx scripts/matching-research/benchmark-proactive.ts | cmp - resources/docs/matching-research/proactive-results.json
pnpm test tests/matching-{research,personalized,intervals,candidates,hybrid,hybrid-oracle,opportunity,dynamic*,forecast,uncertainty*,calibration*,protected*,underserved,decision-calibration,proactive*}.test.ts tests/graph.test.ts tests/metrics.test.ts
pnpm typecheck
```

[History tests](../../../tests/matching-underserved.test.ts) check gaps, cancellations and reindexing. The [independent oracle](../../../tests/matching-hybrid-oracle.test.ts) covers 37,028 graph comparisons including 4,708 with priority credits. [Benchmark checks](../../../tests/matching-proactive-benchmark.test.ts) replay the complete evidence and verify common groups, slot totals, risk floors and coverage.
