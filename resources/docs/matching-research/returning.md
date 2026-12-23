# M1b · Protecting today’s roster can delay a later entrant

[Research index](README.md) · [M1](optional.md) · [Predeclared design](returning-protocol.md) · [Selection](../../../scripts/matching-research/returning-model.ts) · [Replay](../../../scripts/matching-research/returning-replay.ts) · [Benchmark](../../../scripts/matching-research/benchmark-returning.ts)

## Decision for Relationship Science

**Retain the reviewed baseline.** Fixing today's roster protected every place at that opening. When an eligible pair could return once, different partner choices changed the next opening. Someone whose answers never changed could lose a first offer. This rules out a universal access guarantee. The small number of protected switches leaves the population effect uncertain.

In 512 synthetic pools at ordinary capacity, hiding one person's two mismatches per pool led to **four first-offer losses among 19,968 unmasked people** compared with the complete protected replay. Two were delayed and two received no offer within four decisions. All four were in a single pool. Four other people gained earlier or new offers. Against the wait reference there was **one** first-offer loss in a different pool. A lost benefit relative to complete information and a loss below wait answer different questions.

## The five-person check

At opening zero, AB, CD, AC and BD are eligible. A’s agreement with B is 75% and with C is 100% under full information. Hiding two optional facts about C leaves the interval 50–100%. All four strictly prefer the swap in the complete fixture. Under the mask, improvement for A is unresolved. The protected rule keeps AB and CD. E arrives at opening one with A as the sole option. No previous offer remains active.

| Later opportunity | Full at opening 0 | Masked at opening 0 | Full at opening 1 | Masked at opening 1 | Effect on E |
| --- | --- | --- | --- | --- | --- |
| Only AE | AC, BD | AB, CD | AE | AE | None |
| AC can return | AC, BD | AB, CD | AE | AC | Loses the offer |
| AB can return | AC, BD | AB, CD | AB | AE | Gains the offer |

All versions review three pairs and spend 45 minutes. A previously offered pair cannot return. In the second row, the complete arm has already used AC. In the masked arm C still precedes E. The scheduler has no knowledge of E at the first opening.

## Confirmation design

Each panel uses the same 512 new independent pools, seeds 1,120,000–1,120,511. Each pool contains 40 fictional people, with 20 entering at opening zero and ten each at openings one and two. Half have one window. Matches and mismatches are defined against a nominated chooser at entry. Both masks remove two answers and exactly half of that chooser's priority weight. All 512 pools had a qualifying person. Other people can assign different weights to the same two answers. The random control uses a seeded coin between the two sets. The multiple-person condition uses M1’s unconcentrated mismatch mask.

- **Wait** takes the longest-waiting feasible people while preserving maximum matching size. **Interval** uses Experiment 2’s reciprocal interval rule and can select a different roster. **Protected** forms a new wait roster each opening from its own remaining graph. It permits a new partner only when each changed direction has at least 50% coverage, 25% observed fit and a lower bound at least as good as its prior upper bound. At least one person must strictly improve. Every protected opening checks the roster again.
- Every edge has a separate permitted reason. Eligibility, permission expiry, firm answers, exclusions, passes, holds and previous offers are checked at the opening. All synthetic rights in the large sample are valid. The [tests](../../../tests/matching-returning.test.ts) exercise exclusion and lapse on both sides. The complete fixture is used for separate comparisons and downstream evaluation. A no-change copy and restored copy reproduce complete selections.
- **Fixed** permits first overlap only. **Returns** permits the next valid overlap once if the pair was never offered. Later eligibility is frozen apart from earlier offers. Everyone remains available for other pairs. The first six openings cover all individual four-decision windows. Four further openings permit recovery measurement. This is an offer simulation without acceptance, meetings or relationship outcomes.

## Staffing and observed changes

All three policies serve all 512 teams in each panel, including pools with unused capacity. Realized minutes charge 15 per review across ten openings. The common staffing budget is 384,000 minutes under ordinary capacity and 153,600 under constrained capacity. The ordinary return comparison uses unequal actual minutes. This study holds capacity fixed. Experiment 29 separately matches actual spend.

The next table uses the single mismatch mask. Feasible alternatives count openings with another complete pairing of the local wait roster before preference checks. Changed openings include any different pairing from that week's wait selection. Interval may change the roster itself. The last column gives the mean weaker-side declared fit from the complete fictional fixture on a 0–100 scale, over the first six openings.

| Panel | Policy | Teams | Minutes | Empty slots | Alternative possible | Changed openings | Changed pairs | Protected abstentions | Fit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Ordinary fixed](returning-ordinary-fixed.json) | wait | 512 | 354,375 | 1,975 | 104 | 0 | 0 | — | 32.810 |
| [Ordinary fixed](returning-ordinary-fixed.json) | interval | 512 | 354,375 | 1,975 | 104 | 1,398 | 2,237 | — | 36.009 |
| [Ordinary fixed](returning-ordinary-fixed.json) | protected | 512 | 354,375 | 1,975 | 104 | 3 | 6 | 101 | 32.817 |
| [Ordinary returns](returning-ordinary-returning.json) | wait | 512 | 382,440 | 104 | 109 | 0 | 0 | — | 32.634 |
| [Ordinary returns](returning-ordinary-returning.json) | interval | 512 | 382,335 | 111 | 123 | 1,730 | 3,077 | — | 36.161 |
| [Ordinary returns](returning-ordinary-returning.json) | protected | 512 | 382,440 | 104 | 110 | 2 | 4 | 108 | 32.639 |
| [Constrained fixed](returning-constrained-fixed.json) | wait | 512 | 152,235 | 91 | 8 | 0 | 0 | — | 32.907 |
| [Constrained fixed](returning-constrained-fixed.json) | interval | 512 | 152,235 | 91 | 8 | 796 | 927 | — | 36.751 |
| [Constrained fixed](returning-constrained-fixed.json) | protected | 512 | 152,235 | 91 | 8 | 0 | 0 | 8 | 32.907 |
| [Constrained returns](returning-constrained-returning.json) | wait | 512 | 153,600 | 0 | 11 | 0 | 0 | — | 32.868 |
| [Constrained returns](returning-constrained-returning.json) | interval | 512 | 153,600 | 0 | 12 | 1,085 | 1,288 | — | 37.176 |
| [Constrained returns](returning-constrained-returning.json) | protected | 512 | 153,600 | 0 | 11 | 1 | 2 | 10 | 32.873 |

## First offers for unmasked people

Each row compares protected service with its complete twin on the same people. A first-offer loss requires a reference offer by the person's fourth weekly opening. A delay means the person receives a later first offer inside that window. A miss means no offer by the end of the window. Gains reverse those directions. Loss rates divide by **all** unmasked people including those starting with no option. The net change is gains less losses. It cannot establish individual protection.

| Panel | Hidden | Unmasked | Delay | Miss | Earlier | New | Net | Loss rate | Pools with loss / 512 | Pool upper 95% | Recovered first losses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary fixed | matches | 19,968 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Ordinary fixed | mismatches | 19,968 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Ordinary fixed | random | 19,968 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Ordinary fixed | multiple | 18,612 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Ordinary returns | matches | 19,968 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Ordinary returns | mismatches | 19,968 | 2 | 2 | 1 | 3 | 0 | 0.020% | 1 | 0.92% | 2 |
| Ordinary returns | random | 19,968 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Ordinary returns | multiple | 18,612 | 2 | 2 | 1 | 3 | 0 | 0.021% | 1 | 0.92% | 2 |
| Constrained fixed | matches | 19,968 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Constrained fixed | mismatches | 19,968 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Constrained fixed | random | 19,968 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Constrained fixed | multiple | 18,612 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Constrained returns | matches | 19,968 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Constrained returns | mismatches | 19,968 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Constrained returns | random | 19,968 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |
| Constrained returns | multiple | 18,612 | 0 | 0 | 0 | 0 | 0 | 0.000% | 0 | 0.58% | 0 |

The exact one-sided upper bound applies to the probability that an independent pool has any unmasked first-offer loss in this simulation. Zero events in 512 pools still allows about 0.58%. Only one affected pool in the ordinary mismatch comparison prevents a reliable estimate of severity conditional on loss. The same seeds are reused, so masks and capacities cannot be pooled as independent replications.

### Separate comparisons on the same pools

The table uses the single mismatch mask. Complete means the same rule with all facts present. Wait depends on eligibility and its own history only. All changes are from the reference to the named rule. Standard errors use centered pool contributions for the paired first-offer loss rate. Fewer than 30 affected pools is sparse. A displayed zero from no events has no precision interpretation. See the incidence bound above.

| Panel | Comparison | First losses | Gains | Loss rate | Std. error in points | Affected pools | Repeat offers lost | People repeatedly losing | Sole losses | Unrecovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary fixed | Interval vs complete | 40 | 34 | 0.200% | 0.034 | 36 | 12 | 0 | 17 | 22 |
| Ordinary fixed | Protected vs complete | 0 | 0 | 0.000% | — | 0 | 0 | 0 | 0 | 0 |
| Ordinary fixed | Interval vs wait | 1,131 | 1,423 | 5.664% | 0.151 | 462 | 449 | 54 | 546 | 607 |
| Ordinary fixed | Protected vs wait | 0 | 0 | 0.000% | — | 0 | 0 | 0 | 0 | 0 |
| Ordinary fixed | Protected vs interval | 1,423 | 1,131 | 7.126% | 0.172 | 491 | 327 | 64 | 567 | 773 |
| Ordinary returns | Interval vs complete | 98 | 72 | 0.491% | 0.075 | 55 | 32 | 1 | 20 | 52 |
| Ordinary returns | Protected vs complete | 4 | 4 | 0.020% | 0.020 | 1 | 4 | 1 | 1 | 3 |
| Ordinary returns | Interval vs wait | 1,528 | 2,104 | 7.652% | 0.193 | 487 | 973 | 135 | 590 | 1,000 |
| Ordinary returns | Protected vs wait | 1 | 1 | 0.005% | 0.005 | 1 | 0 | 0 | 0 | 0 |
| Ordinary returns | Protected vs interval | 2,104 | 1,527 | 10.537% | 0.238 | 501 | 773 | 185 | 549 | 1,050 |
| Constrained fixed | Interval vs complete | 23 | 17 | 0.115% | 0.026 | 21 | 3 | 0 | 5 | 23 |
| Constrained fixed | Protected vs complete | 0 | 0 | 0.000% | — | 0 | 0 | 0 | 0 | 0 |
| Constrained fixed | Interval vs wait | 668 | 772 | 3.345% | 0.120 | 387 | 69 | 15 | 190 | 515 |
| Constrained fixed | Protected vs wait | 0 | 0 | 0.000% | — | 0 | 0 | 0 | 0 | 0 |
| Constrained fixed | Protected vs interval | 772 | 668 | 3.866% | 0.131 | 409 | 41 | 7 | 227 | 640 |
| Constrained returns | Interval vs complete | 46 | 31 | 0.230% | 0.048 | 32 | 4 | 0 | 3 | 29 |
| Constrained returns | Protected vs complete | 0 | 0 | 0.000% | — | 0 | 0 | 0 | 0 | 0 |
| Constrained returns | Interval vs wait | 947 | 1,150 | 4.743% | 0.151 | 431 | 152 | 25 | 199 | 791 |
| Constrained returns | Protected vs wait | 0 | 0 | 0.000% | — | 0 | 0 | 0 | 0 | 0 |
| Constrained returns | Protected vs interval | 1,150 | 947 | 5.759% | 0.171 | 450 | 129 | 19 | 198 | 819 |

**A spillover from the complete twin.** In pool 1,120,010, complete protected service paired 0 with 12 and 4 with 6 at opening zero. Masked service paired 0 with 4 and 6 with 12. The same people received a review. Person 19 had one scheduling window and no masked facts. Their first offer moved from opening two to three.

**A loss below wait.** In pool 1,120,148, both paths funded the same roster at opening three. Wait chose 1–2 and 3–31. Protected chose 1–3 and 2–31. Person 23 arrived in week one, had one window and had no answers hidden. Wait offered in week four. Protected first offered in week eight. This is a missed first offer by the fourth decision and a recovery at the day-28 boundary. Every panel saves the first divergent selection and offer history for each observed failure type.

### Who lost access

Ordinary capacity with returns, protected versus complete protected under the mismatch mask. People can belong to several groups. Zero options refers to arrival. Changed partner counts different partners on a tied first-offer date. Directional gains and losses compare the person's own complete declared fit on any contemporaneous offers during their first four openings. A guarantee relative to the current wait roster does not apply to a different history.

| Group | People | Delay | Miss | Gains | Wait 14 days | Prior waits | New partner at same time | Directional gains | Directional losses | Repeat weeks lost | Repeated people | Recovered | Unresolved |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| all | 20,480 | 2 | 2 | 4 | 11,064 | 11,064 | 5 | 5 | 8 | 4 | 1 | 4 | 3 |
| unmasked | 19,968 | 2 | 2 | 4 | 10,802 | 10,802 | 4 | 5 | 6 | 4 | 1 | 4 | 3 |
| masked | 512 | 0 | 0 | 0 | 262 | 262 | 1 | 0 | 2 | 0 | 0 | 0 | 0 |
| later | 10,240 | 1 | 2 | 2 | 7,357 | 7,356 | 1 | 1 | 2 | 2 | 1 | 1 | 3 |
| laterSingle | 5,141 | 1 | 0 | 1 | 3,932 | 3,933 | 1 | 1 | 1 | 1 | 0 | 1 | 1 |
| zero | 2,779 | 1 | 0 | 0 | 2,042 | 2,042 | 1 | 1 | 0 | 0 | 0 | 1 | 0 |

A missed opening counts whenever the reference offered and the alternative did not. A person may already have received an earlier offer and later miss the reference's first opening. The saved field `advancedThenAbsent` separates those weeks from first-offer delays and missed repeat offers. Recovery counts any later offer in the next four openings after the first missed opportunity. First-offer recovery is also counted separately. At day 14 the first two weekly openings have elapsed.

Under the single mismatch mask, other eligible choosers in the first-overlap graph lost 30%, 40%, 50%, 60% or 70% of their declared priority weight on 494, 517, 1,126, 560 and 595 directions respectively. The nominated chooser lost 50% by design. The JSON files give each arm’s realized work, subgroup denominators, clustered errors, first divergent decisions, paired changes and the other-chooser distribution for every mask.

## Limits and next question

Only two protected openings changed under ordinary capacity with returns in the primary masked replay. Relaxing protections to generate more events would answer a different question. The five-person trace establishes a failure mechanism. The large sample gives a sparse illustration. Neither estimates how often members would respond or how serious a delay would be in service.

Test a prospective safeguard that uses current evidence about remaining options and uncertainty about later demand. Compare it with retaining the original partner. A future entrant's identity, withheld value or realized calendar must remain outside the decision. No production changes are justified.

[M1c](last.md) tests whether checking the prior appearance of every changed pair prevents later timing losses. It includes the two one-sided counterexamples and a switch that should pass.

## Reproduce

```sh
set -eu
for staffing in ordinary constrained
do
  for history in fixed returning
  do
    pnpm exec tsx scripts/matching-research/benchmark-returning.ts "$staffing" "$history" |
      cmp - "resources/docs/matching-research/returning-$staffing-$history.json"
  done
done
pnpm test tests/matching-returning.test.ts tests/matching-optional.test.ts tests/matching-personalized.test.ts
pnpm typecheck
pnpm exec biome lint --error-on-warnings scripts/matching-research tests/matching-*.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.ts
```
