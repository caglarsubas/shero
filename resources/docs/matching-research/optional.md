# M1 · Can missing answers make an option look better?

[Matching research](README.md) · [Experiment 2](personalized.md) · [Protocol](optional-protocol.md) · [Benchmark](../../../scripts/matching-research/benchmark-optional.ts) · [Results](optional-results.json) · [Ordinary weight check](optional-weight-ordinary.json) · [Constrained weight check](optional-weight-constrained.json)

## Decision for Relationship Science

**Keep the reviewed baseline.** Hiding two fictional mismatches reversed 1,107 candidate comparisons under observed-only scoring at a 50% coverage floor. Strict interval comparisons eliminated reversals, yet a return to wait order could still cost someone their only offer. Increasing the coverage floor to 75% forced every affected comparison to defer to ordinary review. That also changed who received offers.

The selective masks are synthetic tests of the denominator. This is evidence about ranking and access under specified rules. It provides no evidence of misconduct, hidden preferences, attraction or relationship success. There is no change to live matching, permissions or member priorities. A missing answer cannot authorize a new inference or a change in weight.

## One candidate, two ways to hide evidence

A asks for four equally weighted optional attributes. B meets two and C meets three. Both meet all requirements and have the same complete reverse fit. B precedes C in wait order. With complete information C wins on fit. The [review fixture](../../../scripts/matching-research/optional-fixtures.ts) changes only what is visible about B.

| Facts visible for B | Observed fit | Coverage | Permitted interval | Observed 50 | Separated 50 | Observed 75 |
| --- | ---: | ---: | ---: | --- | --- | --- |
| All | 2/4 | 100% | 50–50% | C | C | C |
| Hide mismatches | 2/2 | 50% | 50–100% | B | B by wait | B by wait |
| Hide matches | 0/2 | 50% | 0–50% | C | C | B by wait |
| Restored | 2/4 | 100% | 50–50% | C | C | C |

Only one direction falls below 75%. Reversing the comparison leaves that side at 50% coverage and the other at 100%. A coverage abstention permits ordinary review. It gives no evidence that B strictly outranks C. In particular, the reverse direction cannot compensate for the shortfall.

Expiration at the exact boundary and revocation between preview and review both preserved the two eligible edges and changed C to B under the observed rule after recomputing. Removing an answer to a separate firm requirement removed the affected edge. Direct tests reject using an excluded edge or an unavailable fact. The fictional workflow checks eligibility and a separate permitted reason before optional scoring. A preview confers no permission to release an offer.

## Paired design

- The [prespecified protocol](optional-protocol.md) fixes 512 independent pools per setting, each with 40 fictional people. The first half enter at week zero, ten in week one and ten in week two. Half have one scheduling window. The potential calendar fixes the first eligible shared opening of each pair. Everyone stays available for distinct future opportunities. No acceptance or withdrawal is modeled in this test.
- Each pool has a dedicated reviewer team. Every policy uses the same feasible number of slots in every week. Each reviewed pair costs 15 minutes. The equal-workload and identical-team comparisons therefore coincide, including all eight weeks. Each panel audits offers in the first four openings, then observes four additional weeks. There is no staffing-order selection.
- The [ranker](../../../scripts/matching-research/optional-model.ts) uses existing maximum-matching feasibility and the longest-waiting feasible claimant. Wait ignores optional fit. Interval is Experiment 2. Observed takes the harmonic mean of the two observed directional fits. Separated keeps the reciprocal interval and requires a strict gap to establish dominance. The suffix gives the minimum percentage of authorized priority weight observed separately in each direction. Fit and coverage adds a diagnostic 25% observed-fit minimum in each direction to Observed 50.
- The fixture assigns one fictional chooser to each masked person among eligible partners at entry who match two of four answers. It hides two global facts per person. Other choosers can have different preferences. Anyone, one-window and sole-option masks use equal numbers of people in each pool. Matches and mismatches refer only to the nominated chooser. The complete fictional profiles are used for construction and evaluation. Only visible, permitted inputs reach the scorer.
- The [replay](../../../scripts/matching-research/optional-replay.ts) counts a missed offer if the reference served that person at this opening and the alternative did not. Any contemporaneous substitute prevents a loss. Recovery means a subsequent offer in one of the next four openings. At weekly spacing this is exactly day 28 inclusive. The JSON also reports recovery within four decisions counting the loss week, which allows only three subsequent openings. The first missed offer starts the clock. Repeated losses require at least two missed weeks.
- Intervals are descriptive paired 95% normal intervals clustered by pool. For a ratio the contribution of each pool is its numerator minus the overall rate times its denominator. Reported rates use the sum of denominators. Fewer than 30 exposed pools or pools with losses triggers a sparse flag. No adjustment for multiple comparisons or inference to real members is intended.

| Setting | Pool seeds | Weekly capacity | Teams | Minutes each | People | Later | One window | Sole at arrival | Zero at arrival | Masked per condition | No balanced target |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary | 1,100,000–1,100,511 | 5 | 512 | 298,320 | 20,480 | 10,240 | 10,240 | 5,113 | 2,848 | 1,929 | 8 |
| Constrained | 1,101,000–1,101,511 | 2 | 512 | 122,700 | 20,480 | 10,240 | 10,240 | 5,084 | 2,803 | 1,871 | 14 |

## Selective missingness

The next tables hide the two mismatches in the unconcentrated sample. For the first four openings we count all candidate comparisons sharing the same earlier endpoint before residual feasibility pruning. A reversal requires strict preference in opposite directions before and after the mask. A missing score or overlap leading to abstention never counts as a reversal. The separate overlap column counts point preferences despite overlapping reciprocal intervals.

Directional coverage averages all eligible edges, including unaffected pairs. A and B denote the earlier and later endpoints in wait order. The left and right abstention columns count a failure **only** on that side. Both counts a simultaneous failure. For Fit and coverage these include the observed-fit condition.

| Setting and rule | Edges | A to B | B to A | Left only | Right only | Both | Comparisons | Reversals | Strict on overlap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary · Interval | 57,064 | 94.25% | 95.32% | 0 | 0 | 0 | 32,824 | 0 | 0 |
| Ordinary · Observed 50 | 57,064 | 94.25% | 95.32% | 2,099 | 1,732 | 73 | 32,824 | 596 | 1,644 |
| Ordinary · Observed 75 | 57,064 | 94.25% | 95.32% | 5,957 | 4,710 | 611 | 32,824 | 0 | 0 |
| Ordinary · Separated 50 | 57,064 | 94.25% | 95.32% | 2,099 | 1,732 | 73 | 32,824 | 0 | 0 |
| Ordinary · Separated 75 | 57,064 | 94.25% | 95.32% | 5,957 | 4,710 | 611 | 32,824 | 0 | 0 |
| Ordinary · Fit and coverage | 57,064 | 94.25% | 95.32% | 10,575 | 10,146 | 3,349 | 32,824 | 291 | 818 |
| Constrained · Interval | 56,865 | 94.47% | 95.60% | 0 | 0 | 0 | 32,536 | 0 | 0 |
| Constrained · Observed 50 | 56,865 | 94.47% | 95.60% | 2,048 | 1,594 | 50 | 32,536 | 511 | 1,516 |
| Constrained · Observed 75 | 56,865 | 94.47% | 95.60% | 5,753 | 4,508 | 516 | 32,536 | 0 | 0 |
| Constrained · Separated 50 | 56,865 | 94.47% | 95.60% | 2,048 | 1,594 | 50 | 32,536 | 0 | 0 |
| Constrained · Separated 75 | 56,865 | 94.47% | 95.60% | 5,753 | 4,508 | 516 | 32,536 | 0 | 0 |
| Constrained · Fit and coverage | 56,865 | 94.47% | 95.60% | 10,551 | 10,041 | 3,221 | 32,536 | 238 | 743 |

The first table counts *rankings*. The next counts *people*. We compare each rule to its own complete version. Every missed person-week is paired with a gained person-week because every rule fills the same number of reviews. Unique recipients can still change. The weaker-side score is the lower directional declared fit of the reviewed pair on the complete fictional fixture, scaled to 0–100. A higher number is better agreement with expressed priorities.

| Setting and rule | Distinct | Wait at 14 days | Sole missed | Fit | Fit change [95%] | New recipients | Lost recipients | People missing an offer | Repeated | Recovered | Unresolved |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary · Wait | 11,742 | 10,522 | 3,008 | 32.52 | +0.00 [+0.00, +0.00] | 0 | 0 | 0 | 0 | 0 | 0 |
| Ordinary · Interval | 12,026 | 10,192 | 3,011 | 36.02 | -0.26 [-0.33, -0.18] | 90 | 131 | 198 | 1 | 124 | 74 |
| Ordinary · Observed 50 | 12,023 | 10,206 | 3,009 | 35.86 | -0.41 [-0.51, -0.31] | 140 | 184 | 286 | 1 | 166 | 120 |
| Ordinary · Observed 75 | 11,972 | 10,265 | 3,008 | 35.32 | -0.95 [-1.09, -0.81] | 227 | 322 | 477 | 6 | 262 | 215 |
| Ordinary · Separated 50 | 12,006 | 10,224 | 3,011 | 35.83 | -0.45 [-0.55, -0.35] | 132 | 193 | 283 | 2 | 161 | 122 |
| Ordinary · Separated 75 | 11,972 | 10,265 | 3,008 | 35.32 | -0.95 [-1.09, -0.81] | 227 | 322 | 477 | 6 | 262 | 215 |
| Ordinary · Fit and coverage | 11,861 | 10,401 | 3,003 | 33.26 | -0.11 [-0.18, -0.04] | 83 | 90 | 163 | 0 | 97 | 66 |
| Constrained · Wait | 5,460 | 16,295 | 4,293 | 32.86 | +0.00 [+0.00, +0.00] | 0 | 0 | 0 | 0 | 0 | 0 |
| Constrained · Interval | 5,530 | 16,136 | 4,275 | 37.30 | -0.29 [-0.39, -0.18] | 70 | 76 | 86 | 0 | 17 | 69 |
| Constrained · Observed 50 | 5,520 | 16,136 | 4,279 | 37.12 | -0.46 [-0.59, -0.33] | 79 | 95 | 103 | 0 | 21 | 82 |
| Constrained · Observed 75 | 5,517 | 16,161 | 4,282 | 36.45 | -1.14 [-1.37, -0.91] | 152 | 171 | 193 | 0 | 45 | 148 |
| Constrained · Separated 50 | 5,522 | 16,148 | 4,280 | 37.02 | -0.57 [-0.72, -0.42] | 99 | 113 | 124 | 0 | 24 | 100 |
| Constrained · Separated 75 | 5,517 | 16,161 | 4,282 | 36.45 | -1.14 [-1.37, -0.91] | 152 | 171 | 193 | 0 | 45 | 148 |
| Constrained · Fit and coverage | 5,484 | 16,226 | 4,287 | 33.54 | -0.11 [-0.19, -0.03] | 37 | 49 | 54 | 0 | 14 | 40 |

Two hidden facts remove 30% to 70% of a chooser’s weight. With priorities 1, 2, 3 and 4, even the two highest visible weights sum to 70%. Observed 75 and Separated 75 therefore abstain on every affected edge. Zero reversals in those rows reflect a loss of scored comparisons.

### Equal removed weight

The [additional weight check](../../../scripts/matching-research/benchmark-optional-weight.ts) follows Relationship Science’s design review. It is a sensitivity analysis requested after the initial protocol. The distribution below counts masked people by the weight their nominated chooser loses. Columns are percentages of the original ten priority units. The files also store the distribution over all affected directed edges.

| Setting | Two hidden facts | 30% | 40% | 50% | 60% | 70% |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary | random | 349 | 312 | 635 | 315 | 318 |
| Ordinary | matches | 325 | 314 | 639 | 339 | 312 |
| Ordinary | mismatches | 312 | 339 | 639 | 314 | 325 |
| Constrained | random | 305 | 291 | 675 | 299 | 301 |
| Constrained | matches | 309 | 332 | 615 | 314 | 301 |
| Constrained | mismatches | 301 | 314 | 615 | 332 | 309 |

Restrict to people for whom the two matches and the two mismatches each carry exactly five units for the nominated chooser. The random control chooses one of those complementary sets by a seeded coin. Other choosers can still lose unequal weight. The strict comparison count further requires equal directional coverage on both candidate pairs under both masks, with at least one affected direction. Access and fit use the entire balanced replay, including spillovers to other choosers.

| Setting | Hidden | People | Pools without target | Equal-coverage comparisons | Reversals | Fit change [95%] | Missed | Recovered | Unresolved |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary | matches | 623 | 154 | 1,185 | 314 | -0.16 [-0.21, -0.10] | 105 | 59 | 46 |
| Ordinary | mismatches | 623 | 154 | 1,185 | 147 | -0.14 [-0.20, -0.09] | 100 | 69 | 31 |
| Constrained | matches | 607 | 155 | 1,167 | 282 | -0.29 [-0.40, -0.18] | 48 | 9 | 39 |
| Constrained | mismatches | 607 | 155 | 1,167 | 156 | -0.17 [-0.25, -0.09] | 35 | 5 | 30 |

Even with equal directional coverage on both candidates, hiding mismatches reversed 303 of 2,352 affected comparisons at the 50% floor. Two people with the same amount of observed evidence can have very different missing information. The eligible subset is smaller and more selective than the initial sample.

## Concentration and recovery

Observed 50 results below compare each mask against complete answers. In each pool, all three types of mask within a scope use exactly the same people. Sole and single refer to one available partner at arrival and one scheduling window, respectively. The two groups can overlap. The last columns track all later arrivals with one window who missed a previously offered opportunity, whether their own evidence changed or someone else's did.

| Setting | Scope / hidden | Rank reversals | Person-weeks each way | Repeated | Sole gained | Sole lost | Recovered / missed | Later single recovered / missed | Later single unresolved |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary | everyone/random | 584 | 310 | 3 | 40 | 35 | 169 / 307 | 35 / 62 | 27 |
| Ordinary | everyone/matches | 814 | 330 | 3 | 47 | 48 | 170 / 327 | 39 / 75 | 36 |
| Ordinary | everyone/mismatches | 596 | 287 | 1 | 41 | 39 | 166 / 286 | 43 / 66 | 23 |
| Ordinary | single/random | 503 | 231 | 2 | 33 | 26 | 131 / 229 | 41 / 75 | 34 |
| Ordinary | single/matches | 710 | 273 | 2 | 39 | 41 | 147 / 271 | 55 / 106 | 51 |
| Ordinary | single/mismatches | 467 | 223 | 2 | 31 | 26 | 126 / 221 | 40 / 69 | 29 |
| Ordinary | sole/random | 412 | 250 | 3 | 40 | 52 | 124 / 247 | 38 / 68 | 30 |
| Ordinary | sole/matches | 567 | 276 | 1 | 42 | 84 | 142 / 275 | 44 / 75 | 31 |
| Ordinary | sole/mismatches | 382 | 249 | 2 | 44 | 40 | 131 / 247 | 38 / 62 | 24 |
| Constrained | everyone/random | 519 | 107 | 0 | 1 | 10 | 24 / 107 | 8 / 30 | 22 |
| Constrained | everyone/matches | 764 | 121 | 0 | 6 | 16 | 33 / 121 | 9 / 39 | 30 |
| Constrained | everyone/mismatches | 511 | 103 | 0 | 3 | 15 | 21 / 103 | 8 / 30 | 22 |
| Constrained | single/random | 472 | 97 | 0 | 5 | 11 | 25 / 97 | 10 / 40 | 30 |
| Constrained | single/matches | 724 | 111 | 1 | 9 | 20 | 29 / 110 | 12 / 50 | 38 |
| Constrained | single/mismatches | 461 | 97 | 0 | 6 | 11 | 22 / 97 | 7 / 39 | 32 |
| Constrained | sole/random | 416 | 108 | 0 | 12 | 15 | 20 / 108 | 9 / 38 | 29 |
| Constrained | sole/matches | 586 | 112 | 0 | 23 | 34 | 21 / 112 | 7 / 33 | 26 |
| Constrained | sole/mismatches | 389 | 101 | 0 | 15 | 16 | 22 / 101 | 11 / 37 | 26 |

### Access under the mismatch mask

For the unconcentrated mismatch mask, changes below are Observed 50 minus complete Observed 50 in percentage points. Positive wait differences indicate more people still waiting at day 14. Zero and sole are assessed at arrival. A person with no options at entry may become eligible later. A dash marks a missing denominator. The sparse marker flags recovery measured in fewer than 30 pools with a loss.

| Setting | Group | People | Distinct change [95%] | Wait change [95%] | Pools with loss | Missed | By fourth opening | By 28 days | Unresolved | Sparse |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary | all | 20,480 | -0.21 [-0.33, -0.10] | +0.31 [+0.20, +0.42] | 187 | 286 | 138 | 166 | 120 | No |
| Ordinary | later | 10,240 | -0.32 [-0.52, -0.12] | +0.42 [+0.22, +0.62] | 120 | 138 | 72 | 86 | 52 | No |
| Ordinary | single | 10,240 | -0.27 [-0.48, -0.07] | +0.40 [+0.18, +0.62] | 101 | 125 | 58 | 78 | 47 | No |
| Ordinary | laterSingle | 5,105 | -0.47 [-0.79, -0.15] | +0.63 [+0.29, +0.96] | 63 | 66 | 33 | 43 | 23 | No |
| Ordinary | masked | 1,929 | -0.67 [-1.66, +0.31] | +0.78 [-0.23, +1.79] | 70 | 78 | 31 | 41 | 37 | No |
| Ordinary | sole | 5,113 | -0.06 [-0.40, +0.28] | +0.22 [-0.11, +0.54] | 63 | 75 | 32 | 41 | 34 | No |
| Ordinary | zero | 2,848 | +0.14 [-0.20, +0.48] | -0.04 [-0.32, +0.25] | 14 | 14 | 7 | 8 | 6 | Yes |
| Constrained | all | 20,480 | -0.08 [-0.13, -0.02] | +0.13 [+0.07, +0.18] | 85 | 103 | 15 | 21 | 82 | No |
| Constrained | later | 10,240 | -0.34 [-0.46, -0.22] | +0.32 [+0.21, +0.44] | 62 | 70 | 9 | 13 | 57 | No |
| Constrained | single | 10,240 | -0.07 [-0.20, +0.06] | +0.09 [-0.04, +0.22] | 40 | 47 | 8 | 13 | 34 | No |
| Constrained | laterSingle | 5,135 | -0.23 [-0.45, -0.02] | +0.23 [+0.04, +0.43] | 28 | 30 | 5 | 8 | 22 | Yes |
| Constrained | masked | 1,871 | -0.11 [-0.92, +0.71] | +0.43 [-0.34, +1.20] | 33 | 35 | 4 | 7 | 28 | No |
| Constrained | sole | 5,084 | -0.10 [-0.32, +0.12] | +0.18 [-0.01, +0.36] | 24 | 27 | 4 | 6 | 21 | Yes |
| Constrained | zero | 2,803 | +0.07 [-0.15, +0.29] | -0.04 [-0.19, +0.12] | 4 | 4 | 1 | 2 | 2 | Yes |

In the ordinary interval arm, 74 people lacked a subsequent offer by day 28 after losing an opportunity. **52 of the 74 had no answers masked themselves.** These are losses against the complete interval twin. The Observed 50 totals above use a different selector.

**Example of a spillover.** In ordinary pool 1,100,014, person 23 arrived in week one with one scheduling window. Their own answers were unchanged. With full evidence they received offers in weeks two and five. When other profiles were masked they received only the week-five offer. The missed opportunity recovered three weeks later.

**Example of a sole option lost.** In constrained pool 1,101,018, person 24 arrived in week one with one scheduling window and exactly one option. Their week-one offer disappeared under the mismatch mask. They had other eligible options in weeks two, three and five but received no offer through the end of follow-up.

## Comparison with wait

The following comparisons use the same weekly minutes and wait-only service as the reference. Complete interval and complete Observed 50 agree. Each additional row uses the unconcentrated mismatch mask. The fit change is in points of weaker-side declared agreement. Positive fit changes can coexist with missed opportunities for particular people.

| Setting | Rule | Fit change [95%] | New recipients | Lost recipients | Extra waits | Extra missed sole | Repeated | Recovered / missed | Later single unresolved |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary | Complete interval | +3.76 [+3.50, +4.02] | 1,061 | 736 | -379 | 3 | 68 | 966 / 1,538 | 94 |
| Ordinary | Interval | +3.50 [+3.25, +3.76] | 952 | 668 | -330 | 3 | 54 | 866 / 1,383 | 84 |
| Ordinary | Observed 50 | +3.35 [+3.10, +3.60] | 952 | 671 | -316 | 1 | 54 | 880 / 1,391 | 83 |
| Ordinary | Observed 75 | +2.81 [+2.57, +3.04] | 794 | 564 | -257 | 0 | 42 | 719 / 1,152 | 75 |
| Ordinary | Separated 50 | +3.31 [+3.06, +3.56] | 900 | 636 | -298 | 3 | 48 | 832 / 1,319 | 80 |
| Ordinary | Separated 75 | +2.81 [+2.57, +3.04] | 794 | 564 | -257 | 0 | 42 | 719 / 1,152 | 75 |
| Ordinary | Fit and coverage | +0.75 [+0.60, +0.89] | 403 | 284 | -121 | -5 | 7 | 403 / 626 | 38 |
| Constrained | Complete interval | +4.72 [+4.27, +5.17] | 671 | 595 | -185 | -26 | 14 | 218 / 733 | 85 |
| Constrained | Interval | +4.44 [+4.00, +4.88] | 609 | 539 | -159 | -18 | 10 | 200 / 664 | 75 |
| Constrained | Observed 50 | +4.26 [+3.84, +4.68] | 599 | 539 | -159 | -14 | 10 | 193 / 661 | 77 |
| Constrained | Observed 75 | +3.58 [+3.21, +3.95] | 523 | 466 | -134 | -11 | 6 | 173 / 572 | 62 |
| Constrained | Separated 50 | +4.16 [+3.74, +4.57] | 577 | 515 | -147 | -13 | 9 | 185 / 632 | 74 |
| Constrained | Separated 75 | +3.58 [+3.21, +3.95] | 523 | 466 | -134 | -11 | 6 | 173 / 572 | 62 |
| Constrained | Fit and coverage | +0.68 [+0.48, +0.87] | 244 | 220 | -69 | -6 | 0 | 82 / 276 | 28 |

## Interpretation and next test

A stricter coverage rule changes how often staff fall back to waiting order. Interval dominance avoids claiming superiority on overlapping evidence. Neither measure alone preserves each protected opportunity. The stress replay is especially important. With missing mismatches, Observed 50 recovered just 21 of 103 first losses at reduced capacity, leaving 82 people without another offer by day 28. Twenty-two of them were later arrivals with a single window.

Keep permission, bilateral requirements, staff review and ordinary access unchanged. A future offline test could hold the wait roster fixed, allow changes only with strict improvements under every permitted completion and veto any lost sole option or delayed recovery. Test the null effect of duplicating a fact before comparing weights. A suggestion to review a preference must stay separate from member approval to change it.

The simulation intentionally fixes eligibility, including independent explanation rights. It does not estimate real rates of missingness or what would happen if an offer led to acceptance, withdrawal or a change in future availability. Recovery here is restoration of a missed offer in a controlled replay. Experiment 29 tracks the original escalated obligation in a different dynamic simulation. Counts from these studies cannot be combined.

[M1b](returning.md) tests whether fixing the roster protects future first offers when an eligible pair can return.

## Reproduce and verify

Run at the repository root with the standard test database setup. The first command regenerates both main panels, then the loop reproduces the equal-weight sensitivity. The [tests](../../../tests/matching-optional.test.ts) check missing and stale evidence, mirror symmetry, preserved graph eligibility, both baseline selectors, workload accounting, day-28 recovery, the distribution of removed weight and all saved subgroup totals.

```sh
set -eu
pnpm exec tsx scripts/matching-research/benchmark-optional.ts |
  cmp - resources/docs/matching-research/optional-results.json
for panel in ordinary constrained
do
  pnpm exec tsx scripts/matching-research/benchmark-optional-weight.ts "$panel" |
    cmp - "resources/docs/matching-research/optional-weight-$panel.json"
done
pnpm test tests/matching-optional.test.ts tests/matching-personalized.test.ts
pnpm typecheck
pnpm exec biome lint --error-on-warnings scripts/matching-research tests/matching-*.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.ts
```
