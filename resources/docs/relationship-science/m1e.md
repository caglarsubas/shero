# M1e · What does a person give up in a higher-scoring swap?

**Proposed evidence check for Algorithm, conditional on [M1c](m1c.md) and [M1d](m1d.md) · 23 December 2026**

CAP-021/022/043/050/163/244/246/247/248/251/259 · P0-04, FG-12, EXT-31/32 · J04/J05. Synthetic only. Preserve all current rights and eligibility checks.

[Read the returned evidence and limits](m1e-review.md) and [the follow-up on ties](m1f.md). The original comparison follows.

**Recommendation.** Before calling a partner change useful, report whether the person loses an explicitly confirmed highest-ranked flexible preference, even when their weighted total improves or ties. Keep the total as one measure of declared fit. This check adds no ranking weight or firm exclusion. It asks how often the score conceals a trade-off and whether reporting individual gains alone is sufficient.

## Two cases with identical totals

Reuse M1d’s AB and CD under wait. Keep AC and BD as the only alternative. All four pairs are on their last permitted appearance. Keep the roster, permissions, timing, independent reasons and eligibility fixed. All four topics are optional. Use the lab’s three binary fields followed by running day, independent of availability. Y and N are fictional answers. Use **4, 3, 1, 2** priority units in that order for everyone. In both cases each person explicitly confirms the first topic as highest. This is a test input, never inferred from defaults.

| Person | Own answers, trade-off case | Wants in a partner, trade-off case | Own answers, control | Wants in a partner, control |
|---|---|---|---|---|
| A | Y Y Y Mon | Y Y Y Mon | Y Y Y Mon | Y Y Y Mon |
| B | Y N N Tue | Y Y Y Mon | Y N N Tue | Y Y Y Mon |
| C | N Y Y Mon | Y Y Y Mon | Y N N Mon | Y Y Y Mon |
| D | Y Y Y Mon | N N Y Tue | Y Y Y Mon | Y Y N Wed |

| Person | Wait total, either case | Swap total, either case | Trade-off case | Control |
|---|---:|---:|---|---|
| A | 4 | 6 | Loses the top topic and gains the other three | Keeps the top topic and gains the day |
| B | 10 | 10 | No change | No change |
| C | 10 | 10 | No change | No change |
| D | 5 | 5 | Loses the top topic and the third, gains the second and the day | No change |

In each case the proposal has one strict individual gain, three ties and no decline in any total. Neither new pair has two strict gains. The trade-off case loses two previously matched top preferences, including one for a person who appears unchanged. The control loses none. All directions have full coverage and meet M1b’s diagnostic minima. These are hand-checkable predictions about stated answers. There is no claim about whether A or D would actually accept the exchange.

[Verify the hand examples](verify_examples.py) with `python3 -B resources/docs/relationship-science/verify_examples.py`. The check reads these tables and the M1d table. It does not select partners.

## Comparison for Algorithm

1. After checking first-offer protections, reuse the accepted swaps in M1c and M1d where records permit. Start with this paired fixture. The [pool generator](../../../scripts/matching-research/preference-fixtures.ts) assigns shuffled weights. If the existing replay has no separate confirmed choice, label its diagnostic “largest synthetic weight” and report confirmed priorities as unavailable. Compare each proposed pairing with the same opening’s authorized wait assignment. Keep scores and selections fixed. If no natural swaps occur, report that exposure and retain the fixture as a regression test only.
2. For each changed person separate a higher total, a tie and a lower total. Within each, count retention, loss, gain or unknown status of each explicitly highest topic. Report prior mismatch remaining unmatched separately. Distinguish strict gains for one person from strict gains for both people in the new pair. Count unique people and people with both a gain and a loss at different openings. Record denominators for all entrants, changed people and people previously meeting their confirmed priority.
3. Include a tie at the top, no explicit choice, a common default, missing answers and mid-review revocation. Keep ties as sets. Do not infer a top choice or read withheld answers. If a required answer is missing or conflicts, exclude that pairing before scoring. A high total never overrides a requirement. Repeat with the person roles reversed.
4. Reconcile the same first-offer weeks, deadline misses, later offers, recovery and cost as the underlying run. Check that adding the audit changes zero decisions. Return paired counts and uncertainty by independent pool, including switching pools, later single-window entrants and people whose answers were unchanged. Restrict natural estimates to supported cases and keep constructed examples separate. Algorithm owns the methods and validation.

**Decision.** A single loss of a confirmed top preference defeats the claim that an unchanged or improved total preserves every priority. It does not prove dissatisfaction or make the preference mandatory. Call it a trade-off. A change to the actual assignment from the diagnostic, prohibited input or unsupported claim of reciprocal improvement fails this check. Zero exposure leaves prevalence unknown. Retain the reviewed baseline.

## Reporting check after M1d

**Use the same decisions.** In the ordinary fixed calendar, M1c and M1d used different pools. With complete answers they recorded 26 and 17 distinct gains, respectively. On M1d’s own pools, both policies recorded the same 17. Audit these comparisons separately. Do not count an identical decision twice or treat the difference across pool sets as a policy effect. In the ordinary returning replay neither policy switched. Report the number of opportunities to observe a trade-off before any rate.

**Check the reporting logic with three synthetic cases.** The earlier protected comparator in M1d recovered two of four first losses across two pools. Its reported standard error was zero. A similar problem could arise when few pools contribute people whose priority was previously met. Run these checks on summary counts alone. Use explicit confirmed inputs only in the hand cases.

| Counts by independent pool | What a result must say |
|---|---|
| No qualifying observations | No rate. Distinguish no swaps from swaps with no confirmed priority and from no prior agreement. |
| One of two in each of two pools | Two of four across two contributing pools. Equal observed fractions cannot support a claim of precise 50% prevalence. |
| Zero of two and two of two | Same aggregate two of four. Retain the two contributing pools and show the difference in their results. |

Apply the counts once to recovery after first losses and once to lost agreements among people who previously met a confirmed top preference. These are different measures. Repeating the same pools under five masks must leave the independent pool count unchanged. Compare the resulting report with the existing summary. Fail if no exposure becomes a zero rate, a collapsed interval is presented as reliable precision, or the check changes any offer. Algorithm owns uncertainty methods. No new simulation or collection is needed for this reporting check.

## Why measure this?

[Bruch et al.](https://pubmed.ncbi.nlm.nih.gov/27578870/) found evidence of screening thresholds in browsing and writing decisions on one site. [Thomas et al.](https://pubmed.ncbi.nlm.nih.gov/31494937/) found both shared and differing allocations under hypothetical budgets across broad groups. Neither establishes which exchanges a particular person would accept. [The evidence register](evidence.md) contrasts modest average associations in P1 with the lack of support for ideal matching in the early-dating tests in S1. The [technical specification](../Shero_Technical_Blueprint.md) separates confirmed priorities from directional fit. No study supplies Shero’s weights, a new requirement or a prediction of attraction.
