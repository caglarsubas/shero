# M1d review · Did a second choice help?

**23 December 2026 · RS-02 · CAP-021/022/043/050/075/163/247/259 · P0-04, P3-01, FG-12, EXT-32 · J05**

[Original test and six-person extension](m1d.md) · [Algorithm’s results at `6b3815c`](../matching-research/permitted.md) · [M1c review](m1c-review.md) · [M1e audit](m1e.md) · [Report checks](verify_m1d.py)

**Keep waiting order.** The search found a different permitted improvement in the constructed cases. In the ordinary returning simulations it found none after seven vetoes. Only one of those seven even had enough wait pairs on their last appearance to try a different pairing. The test demonstrates that the procedure can find an alternative. Its practical benefit remains unestablished.

## How to compare the two studies

Each experiment used **512 independent synthetic pools of 40 entrants**. M1c used indices 1,350,000–1,350,511. M1d used 1,360,000–1,360,511 and ran the earlier rules on these new pools too. Compare M1d with the M1c rule on the **same** pools, calendar, capacity and answers. The two sets of pools can differ by chance. Each set was reused across five answer conditions. A person can belong to multiple subgroups.

M1c vetoes the single strongest proposal when any changed pair could return. M1d keeps every original pair that could return and looks for supported improvements among the rest. Both keep the wait roster. Each changed person’s new lower score bound must reach their previous upper bound. At least one must strictly improve. The synthetic limit on appearances and the assumption that a partner change does not itself alter future availability still apply.

## How often a useful swap survived

Complete answers, ten weekly openings, five review slots under ordinary staffing and two under constrained staffing. Feasible means a different full pairing of the roster exists. A supported proposal meets individual fit protections. A permitted change also preserves every pair that could return. One swap means an opening with any change. A gain means a distinct entrant had a strict improvement in their declared total.

| M1d calendar and staffing | Minutes used | Empty slots | Feasible openings | Supported proposals | Vetoes with fewer than two final wait pairs | Other vetoes without a permitted alternative | Swaps | Gains |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Fixed, ordinary | 353,055 | 2,063 | 115 | 6 | 0 | 0 | 6 | 17 |
| Returning, ordinary | 382,035 | 131 | 144 | 7 | 6 | 1 | 0 | 0 |
| Fixed, constrained | 152,025 | 105 | 12 | 0 | 0 | 0 | 0 | 0 |
| Returning, constrained | 153,600 | 0 | 16 | 2 | 2 | 0 | 0 | 0 |

Both M1c and M1d used the same reviewer minutes as wait. Across all 20 combinations of staffing, calendar and answers, there were **zero skipped permitted improvements and zero additional or lost beneficiaries** relative to the M1c rule on these pools. In the earlier M1c study, 26 people gained under ordinary fixed conditions. The paired comparison here is 17 versus 17. Comparing 17 with 26 would confound the rule with the pool sample.

**Who gained?** In the ordinary fixed panel 17 of 20,480 people gained, or 0.083% with a descriptive 95% interval of 0.012% to 0.154%. Seven others tied. Ten gains occurred on the first offer and seven on repeats. The first-offer count can include a late offer. Five of 10,240 later arrivals gained, including three of 5,176 with a single window. Two of 2,776 initially without options gained. These small overlapping counts cannot establish subgroup benefit. Higher declared totals do not measure meetings, acceptance or relationship quality.

**Missing answers.** Each of the four masked views in the ordinary fixed panel gave five swaps and 14 gains, eight on first offers and six on repeats. All 14 had unchanged answers. No changes survived in the other three panels. There is no evidence that switching benefited a person with hidden answers in these views. Unknown priorities must stay unknown.

## First offers and recovery

The primary comparison is with waiting order. Every person has four weekly openings from arrival for their first offer. A later offer within those four is a delay. Missing all four when wait would have made an offer is a miss. An offer in the four openings after a loss counts as recovery for that person. It leaves the initial loss on record.

**M1d had zero delays and zero misses.** First-offer timing, subsequent offer weeks, eligible pairs, people served, sole options and day-14 waits matched wait, the same rule with complete answers and M1c in every condition. With no first losses there is no recovery rate. This finding says nothing about whether the baseline serves every entrant.

**Why preserve the check?** In the ordinary returning comparison with complete answers, the earlier M1b rule made seven swaps and improved 21 people’s current scores. Six people received an earlier or new timely offer, while four lost timely access relative to wait. A net gain of two conceals one delay and three misses across two pools. Two of the four recovered within the follow-up window. One later single-window entrant missed the deadline without recovering in that window. The same four first losses fell on people with unchanged answers in every masked view. One sole opportunity and seven repeat offers were also lost. These counts overlap.

| Earlier rule against wait | Wait first opening | Actual first opening | What the example shows |
|---|---:|---:|---|
| Pool 1,360,265, person 30, arrived at 2 | 2 | 4 | Delayed 14 days, still within the deadline and recovered |
| Pool 1,360,117, person 9, arrived at 0 | 1 | 4 | Missed the deadline, recovered 21 days after the lost offer |
| Pool 1,360,117, person 19, arrived at 0 | 1 | 6 | Missed the deadline and the recovery window, later received an offer |

These are three saved examples. The recovery count for **first** losses is 2/4. The separate 7/10 recovery count includes people losing later offers. Mixing the denominators would overstate first-offer recovery.

## What the constructed cases establish

- **Four people.** The highest-scoring change would introduce pairs that could return. M1d instead chose AC and BD. A, B and C gained and D tied. If AD returned, waiting order and M1d both chose AD next and E went without that opening. Preserving the baseline can preserve its omissions.
- **Six people.** The highest-scoring change would remove EF, a pair that could return. M1d kept EF and chose AC and BD. This gave three gains and left G’s sole option EG available in both calendars. Under the earlier rule EF could instead take that opening. The same result held whether only removed pairs or both added and removed pairs caused the veto.

All six versions agreed with the predictions. The short examples establish the next offer only. They supply no four-opening recovery estimate or frequency of useful alternatives.

## Uncertainty that matters for the decision

**Which pools were exposed?** With zero timing losses, the one-sided exact 95% upper bound is **0.583% per simulated pool** across 512 pools in a given condition. Among six ordinary fixed switching pools it is **39.3%** with complete answers. Among five switching pools in each masked view it is **45.1%**. There is no corresponding estimate with returns or under constrained staffing. Even the six fixed switches were already available to M1c. There were no naturally occurring switches uniquely attributable to searching after a veto. These are bounds for pools under the simulator’s assumptions. They cannot establish an individual guarantee.

**Two pools cannot establish precise recovery.** In the earlier comparison the two affected pools had the same recovered fraction. The [saved estimate](../matching-research/permitted-ordinary-returning.json) shows a standard error of zero and a 50%–50% interval. That is an artifact of identical observed fractions. Report **two recoveries in four first losses across two pools**. The other 510 pools supplied no first losses to follow. Likewise, an observed zero difference in gains between M1d and M1c cannot establish equivalence.

**Next test.** [M1e](m1e.md) holds all selections fixed. Check whether a higher or tied total hides loss of a confirmed top preference, including for the partner whose total is unchanged. In two constructed comparisons with identical scores, one loses two such agreements and the other loses none. A shuffled synthetic weight cannot establish what a person confirmed. Apply [three reporting checks](m1e.md#reporting-check-after-m1d) to avoid confusing no exposure with zero losses or stable-looking estimates with reliable precision. No reweighting, member data or live change.

## Evidence and checks

Run `python3 -B resources/docs/relationship-science/verify_m1d.py` against the four `permitted-*.json` summaries in `resources/docs/matching-research/`. For a separate lab checkout pass its report folder as the first argument. The read-only check verifies the six hand comparisons, veto accounting, 80 policy and masking combinations, 240 comparisons, subgroup counts, timing examples and reported interval arithmetic. It does not run an allocator or independently estimate standard errors. Algorithm owns simulation, statistical validation and independent replication.
