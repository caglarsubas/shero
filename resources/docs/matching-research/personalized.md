# Experiment 2 · Personalized reciprocal matching

[Research overview](README.md) · [Scoring rationale](reciprocal.md) · [Experiment 1](experiment.md) · [Results for all 18 variants](preference-results.json)

**Decision.** Keep personalized matching offline. With changing schedules the new rule included 34.11 people per 40 and the current shortlist included 33.10. The new rule also delayed 7.375 people per pool who appeared under both policies. [Experiment 3](hybrid.md) now compares explicit limits on how many people can be displaced while optimizing reciprocal fit.

**What personalization alone contributed.** On the same allocator and the same eligible pairs, individual weights improved the pool-wide preference measure by **0.59 points out of 100** over equal weights. The larger 5.37-point difference versus the current shortlist includes the effects of preserving options and using explicit partner preferences at all. No outcome labels, private member records or live services were used.

## What was implemented

- [Preferences](../../../scripts/matching-research/preferences.ts) separate each confirmed self-answer from the acceptable answers and importance the person explicitly chose for a partner. The research interface supports marriage, children, exclusivity and running day. We limited it to discrete values the current rehearsal understands. These four topics and weights 1–5 are experimental choices. The app has no partner-weight intake field.
- [Candidate checks](../../../scripts/matching-research/candidates.ts) accept a wait-ordered fictional snapshot and an explicit list of allowed pairs. They check current source and grant dates, confirmation, required answers, sharing evidence and approved wording, then reuse Shero's [bilateral eligibility and card generation](../../../packages/domain/candidates.ts). Only pairs with a valid card in both directions enter selection. No preference can widen the input graph.
- [Allocation](../../../scripts/matching-research/personalized.ts) returns pairs of wait-order indices. It never returns a private score, explanation or preference to another person. The numeric lower and upper bounds are internal research outputs. No score reaches staff or members.
- [The benchmark](../../../scripts/matching-research/benchmark-preferences.ts) uses [fictional profiles](../../../scripts/matching-research/preference-fixtures.ts) on the original graphs. Separate tests exercise the candidate checks with supported fictional interview statements. The 40-person runs start from admissible edges, so they do not measure extraction, permission failures, reviewer decisions or delivery.

A caller of `suggestForCandidates` must supply freshly screened candidates and current exclusions. The bridge cannot reconstruct deleted or withdrawn records from a stale snapshot. Database projection remains responsible for source validation, grant ownership, account eligibility and sharing decision times. Blocks, prior passes, occupied slots, disputes, reviewer holds and staffing remain upstream. Matching and sharing are separate. A confirmed matching-only answer may inform fit, but never supplies a public reason. A stale preference sheet loses scoring authority. A missing essential or unresolved requirement stops the affected pair.

### How a partner is chosen

1. For A considering B, include only A's current partner preferences bound to A and their current profile revision. Compare each accepted set with B's current matching-enabled self-answer. The reverse calculation uses B's priorities and A's answers. No desired trait is inferred from describing oneself.
2. If active weight totals W, matched weight totals M and weight lacking a partner answer totals U, the directional interval is `[M/W, (M+U)/W]`. Evidence coverage is `(W−U)/W`. A revoked preference contributes no weight at all. A revoked self-answer is unknown to someone who asks about it. The source or grant expiring exactly now is already invalid.
3. Combine the directional lower endpoints and upper endpoints separately using the harmonic mean. If either direction lacks any observed answer or any usable request, abstain from scoring that pair. It stays eligible for selection by wait order.
4. Keep choices extendable to a maximum disjoint matching on today's remaining graph. Take the longest-waiting feasible member first. Among their feasible partners eliminate a scored option only when another option's lower bound exceeds its upper bound by more than `1e-12`. Keep unscored options. Break unresolved ties by wait order. Repeat after removing both chosen people, up to five pairs. No one is reserved for the future.

**Example.** A gives marriage weight 3 and children weight 1. B satisfies only the second request and C only the first. Suppose B and C each have full agreement in the other direction. The reciprocal scores are 0.40 for AB and about 0.86 for AC. Reversing A's priorities reverses the choice. If B withdraws their marriage answer, A's fit for B lies between 0.25 and 1. The reciprocal intervals now overlap. If B has waited longer and both choices preserve capacity, AB goes first. If marriage is a firm requirement, unknown evidence holds the pair before scoring.

## Design and measurement

We reused the [three scenarios and generator from Experiment 1](experiment.md#design), replacing only the random edge utilities. Each of 200 pool seeds supplies the same 40 people and starting graph to every policy. Each of four rounds has up to five pairs. Selected people leave the exercise. Fixed and changing schedules share the initial choices. Contested pools have four independent groups of three and seven. They can include at most 24 people. The clock for optional evidence is fixed. Only the scheduling graph changes between rounds. The original ten policies and eight additional variants yield 43,200 simulated batch decisions.

For each of the three binary topics, draw a self-answer and a separate desired answer with equal probability. For running, draw a day and separately select three acceptable days out of seven. Randomly permute weights 1, 2, 3 and 4 for each person. They sum to ten, so the ten prior policies can use whole-number directions on a 0–100 scale without rounding error. The four wait and scarcity baselines reproduce their previous inclusion counts, longest-wait results and one-option service rates. The other six prior policies use the same new personalized directions. Their results should be compared within this experiment.

The evaluator computes each person's percentage of requested weight satisfied from the original synthetic records. For a suggested pair, **weaker-side fit** is the lower of the two values. A pair scoring 90 and 30 contributes 30 for each of the two included people. **Pool points** sum these contributions and divide by all 40 ready people. An unserved person adds no opportunity points and receives no rejection label. We also show weaker-side fit among selected pairs alone and counts of people in pairs where both score at least 50. These are preference measurements, with arbitrary diagnostic thresholds. The [product outcome](evaluation.md) requires actual dates and independent replies.

## Results by policy

The first three columns show pool points out of 100. The remaining columns describe **changing schedules**. “Oldest” counts the ten longest-waiting people included in round one. “Both ≥50” counts people, up to 40. Means use all 200 pools in the scenario.

| Policy | Fixed | Changing | Contested | Included | Oldest | Selected fit | Both ≥50 |
|---|---:|---:|---:|---:|---:|---:|---:|
| `batchWait` | 25.75 | 26.86 | 19.66 | 33.10 | 7.20 | 32.46 | 9.61 |
| `twoBatchWait` | 26.47 | 27.04 | 19.66 | 33.38 | 7.20 | 32.40 | 9.73 |
| `preserveWait` | 29.85 | 27.42 | 19.66 | 34.16 | 6.60 | 32.10 | 10.01 |
| `preserveFewest` | 30.01 | 28.92 | 19.66 | 35.44 | 3.29 | 32.64 | 10.33 |
| `greedyHarmonic` | 38.60 | 44.50 | 37.10 | 32.57 | 2.68 | 54.65 | 23.10 |
| `preserveHarmonic` | 35.16 | 42.26 | 37.10 | 33.61 | 2.56 | 50.29 | 21.29 |
| `mean` | 37.53 | 42.98 | 35.67 | 32.55 | 2.89 | 52.81 | 21.54 |
| `minimum` | 38.98 | 45.01 | 37.55 | 32.72 | 3.14 | 55.03 | 23.26 |
| `product` | 38.50 | 44.23 | 36.81 | 32.70 | 2.64 | 54.10 | 22.70 |
| `harmonic` | 38.75 | 44.60 | 37.16 | 32.81 | 2.69 | 54.37 | 23.00 |
| **Personalized** | **33.61** | **32.24** | **28.24** | **34.11** | **5.91** | **37.80** | **13.33** |
| Equal priorities | 33.20 | 31.64 | 27.03 | 34.07 | 5.99 | 37.15 | 13.02 |
| Shuffled priorities | 32.79 | 31.17 | 26.36 | 33.97 | 5.90 | 36.71 | 12.55 |
| One hidden answer each | 31.45 | 29.88 | 23.57 | 34.11 | 6.36 | 35.04 | 11.60 |
| One person opts out | 33.35 | 32.00 | 27.57 | 34.16 | 5.94 | 37.47 | 13.08 |
| Same current batch | 25.95 | 27.10 | 22.13 | 33.10 | 7.20 | 32.75 | 9.77 |
| Same protected batch | 30.01 | 27.59 | 22.13 | 34.16 | 6.60 | 32.30 | 10.10 |
| Individually protected swaps | 25.83 | 26.96 | 20.71 | 33.10 | 7.20 | 32.58 | 9.67 |

**No single policy led on every measure.** Exact minimum maximized the same weaker-side quantity used in evaluation within each batch. It scored highest on pool points in all three scenarios. It included only 3.14 of the ten longest waits in round one in the changing scenario. Fewest-options-first included the most people there and 94.35% of people with just one initial option. The personalized rule included 76.30% of that group, versus 71.67% under the current rule.

### Separating personal weights from allocation

Each row compares the personalized rule with the indicated alternative on the same changing pools. Standard errors measure variation of paired differences across these simulated pools only.

| Comparator | Change in pool points ± SE | Higher / tied / lower pools | Change in people included | People with a different partner¹ |
|---|---:|---:|---:|---:|
| Current wait order | +5.373 ± 0.374 | 166 / 5 / 29 | +1.01 | 18.345 |
| Protected wait order | +4.818 ± 0.328 | 164 / 14 / 22 | −0.05 | 13.705 |
| Equal weights | +0.593 ± 0.189 | 73 / 84 / 43 | +0.04 | 5.230 |
| Weights shuffled within person | +1.063 ± 0.227 | 97 / 57 / 46 | +0.14 | 6.615 |

¹ Average among all 40, counting someone only if included in both policies. Against the current rule the new selection newly included 3.875 people and left out 2.865 others. Of the people included by both, 4.205 appeared earlier and 7.375 appeared later. A round is an ordering step without a fixed duration.

Equal and shuffled controls leave the acceptable answers, self-answers, allocator and original evaluation weights fixed. Under a sensitivity check that **evaluates** all four topics equally instead, personalized scores 33.24 and equal priorities scores 33.46. The advantage is specific to honoring stated weights. No part of this test validates their ability to predict attraction.

### Missing information and timing

- **Hide one self-answer per person** by revoking a random optional fact. The pool-wide score fell 2.355 points while inclusion remained 34.11 on average. Different people benefited. The selector only receives authorized answers and eligible edge indices. The evaluator has the complete fictional record, a comparison unavailable with genuine withheld data.
- **Opt out one person per pool** by removing their entire soft sheet and all optional answers. Rotate the person across all 40 wait ranks. Compared with their full-information run, 5 of 200 gained inclusion and 2 lost it. Of those included in both, 9 appeared earlier and 8 later. The opt-out affected who was selected despite the fallback rule. Check broader missingness patterns before using any such policy.
- **Freeze each baseline batch** and run the personalized selector within it. Every person's round stays fixed. Under current wait order only 0.71 people per changing pool received a different partner. Pool points improved in 24 pools and declined in 7. The same test on the protected wait roster changed partners for 0.53 people per pool.
- **Protect each individual as well.** Retain the original batch and allow a change only if each person's worst supported new fit is at least their best supported original fit. Leave anyone with insufficient evidence in place. Among possible complete pairings, maximize the count of strict individual improvements. This changed partners for only 0.10 people per changing pool. No individual lost preference points or changed rounds. One contested pool still lost weaker-side points because combining people differently can change the sum of pair minima. These follow-up variants were added after examining the first results.

## Reproduce and verify

From the repository root with the project's dependencies installed, run

```sh
pnpm exec tsx scripts/matching-research/benchmark-preferences.ts
pnpm test tests/matching-personalized.test.ts tests/matching-candidates.test.ts tests/matching-intervals.test.ts tests/matching-research.test.ts tests/graph.test.ts tests/metrics.test.ts
pnpm typecheck
```

The first command prints the complete aggregate record. Seed 20261220 uses separate streams for the original graph, fictional preferences and controls. The [regression tests](../../../tests/matching-personalized.test.ts) reproduce the saved data and check revoked-answer mutation, expiry, grant failure, weight changes, abstention, invalid pairs and guarded swaps. The [interval oracle](../../../tests/matching-intervals.test.ts) independently enumerates 15,625 four-person configurations at two capacities. The [candidate tests](../../../tests/matching-candidates.test.ts) cover reciprocal requirements, schedule, travel, stale and missing grants, identity, current approved wording and excluded edges.

**Limit of inference.** Independent, uniformly drawn answers, four handpicked topics, one suggestion per person, permanent removal and no feedback simplify the problem substantially. Realistic returns, cancellations and changing grants remain open research questions. Keep any evaluation of actual dates behind the [separate approval and outcome protocol](evaluation.md).
