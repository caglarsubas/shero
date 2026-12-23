# M1f review · Which agreement changed?

**23 December 2026 UTC · RS-02 · P0-04/05, FG-12, EXT-31/32 · J04/J05**

[Test proposal](m1f.md) · [Input table](m1e.md#two-cases-with-identical-totals) · [Independent checks](verify_m1f.py) · [Next test](m1g.md)

**Evidence status.** Relationship Science verified the arithmetic of the examples below. At this checkpoint Algorithm had received request 18. No M1f replay or permission test result had been returned. Treat the permission cases as acceptance criteria. Keep waiting order and human review.

## What the total hides

In the constructed example, wait assigns AB and CD. The alternative assigns AC and BD. A, B and C each confirm topic 1 as highest. D explicitly confirms a first-place tie between topics 1 and 2. All four topics are flexible. D’s equal weights alone would be insufficient evidence of that tie.

| Person | Total in either example | Trade-off example, confirmed top topics only | Control, confirmed top topics only |
|---|---|---|---|
| A | 4 → 6 | Loses 1 | Keeps 1 |
| B | 10 → 10 | Keeps 1 | Keeps 1 |
| C | 10 → 10 | Keeps 1 | Keeps 1 |
| D | 5 → 5 | Loses 1 and gains 2 | Keeps 1 and still lacks 2 |

**D had one of two top priorities met both times.** In the trade-off example D retained none of the previously met set, yet still had a top priority met afterward. A ended with none met. Those are different experiences of the proposed exchange. Neither establishes whether someone would welcome or refuse it.

Across five person-topic comparisons, the trade-off example has two losses, one gain and two retained agreements. Two distinct people lost an agreement. D is the only person with a gain on a top topic and also the only person with both a gain and a loss. Counting D twice would overstate the number affected. The control has four retained agreements and one continuing mismatch. Only A’s weighted total rises. Neither new pair has strict increases in both directions.

**Sensitivity.** In the fully authorized example, leaving out topic 1 changes D’s comparison from a tie to 2/7 → 5/7. Leaving out topic 2 gives 5/7 → 2/7. The control stays tied under either omission. Omission tests show which answers drive the comparison. They cannot justify removing a preference or using a withheld value.

## What withdrawal changes

The [lab’s data model](../../../scripts/matching-research/preferences.ts) distinguishes a person’s own answer from their request for a partner. Consider a fresh comparison after B withdraws use of their own answer on topic 1 across both pairings. A’s earlier agreement with B and D’s proposed agreement with B both become unobservable. Keep both transitions unknown. D’s gain on topic 2 is still observable if independently permitted. Never conclude that D only gained.

If B withdraws only their request for a partner on topic 1, B’s own comparison on that topic becomes unavailable. A and D still have observable losses if their permissions and B’s separate answer remain current. These conclusions refer to the controlled fixture. Broader withdrawal or an unavailable firm requirement can prevent the comparison altogether.

Static arithmetic cannot show that a revoked value was never read, an old preview was invalidated or a late result could not reappear. Those checks require evidence from the implementation. Keep defaults, proposed choices, an explicit choice of no priority and unavailable evidence separate. Never silently reassign a tie or infer a reciprocal improvement.

## Uncertainty and next test

These are designed cases, with no independent population sample. In [M1e](m1e-review.md), 30 of 40 earlier views had no partner change and ten lacked the information to measure changes in confirmed topics. Neither the examples nor those views can estimate prevalence, subgroup risk, dissatisfaction or relationship outcomes. No conclusion about how often people accept an exchange is warranted.

[M1g, request 19](m1g.md) tests corrections and withdrawal across both sides of the comparison. Changing D’s accepted answers can reverse the identity of the lost topic while the same two totals and counts persist. Compare both partners using one current authorized version. Require stale results to disappear and the diagnostic itself to change zero decisions.

Run `python3 -B resources/docs/relationship-science/verify_m1e.py` for the prior evidence and omission arithmetic, then `python3 -B resources/docs/relationship-science/verify_m1f.py` for the individual transitions and static M1g predictions. Neither script runs the allocator or accesses a member record.
