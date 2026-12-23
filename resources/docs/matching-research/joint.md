# Experiment 23 · Choosing partners and allocating reviewer time together

[Research index](README.md) · [Experiment 19](counterfactual.md) · [Experiment 20](proposal.md) · [Experiment 21](arrival.md) · [Experiment 22](standby.md) · [Planner](../../../scripts/matching-research/joint-allocation.ts) · [Benchmark](../../../scripts/matching-research/benchmark-joint.ts) · [Reproduce](#reproduce-and-verify)

## Decision

**Keep joint allocation offline.** A reviewer can sometimes cover both a later arrival and a member with one scheduling window by considering another eligible partner. The planner increased the number of weekly openings covering both groups from **29,529 to 29,976** while retaining every protected person the previous rule would have funded at those same openings. That protection ends at the scheduling decision. It cannot ensure a reply, an offer or a meeting.

Across 10,240 synthetic pools, each policy used **154,518 actual reviewer minutes**. Compared with Experiment 22, Experiment 23 recorded 13 fewer people with repeated opportunity losses and five more completed pairs. It recovered **19 fewer overdue claims**. One fewer later arrival and five fewer single-window members met within four weeks. No staffing order passed all requirements against all four earlier policies in any sample.

| Experiment | Funded teams | Repeat loss | Still waiting | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 2,180 | 635 | 240 | 439,109 | 100,343 | 201,633 | 37,961 | 166,154 | 451 |
| 20 · Proposal risk | 2,433 | 368 | 156 | 438,351 | 100,041 | 201,280 | 37,825 | 166,042 | 483 |
| 21 · Later reservations | 2,334 | 413 | 172 | 438,511 | 100,095 | 201,299 | 37,835 | 166,017 | 461 |
| 22 · Tuesday release and minimum access | 2,233 | 422 | 176 | 438,512 | 100,091 | 201,372 | 37,830 | 166,009 | 421 |
| 23 · Joint allocation | 2,239 | 409 | 175 | 438,490 | 100,090 | 201,350 | 37,825 | 166,014 | 402 |

Experiment 19 produced the most timely meetings in both groups. Experiment 20 had the fewest people with repeated losses and the most exact recoveries. The comparison uses the first seeded staffing order for each sample. Totals include ordinary service for every team outside the funded subset. They describe this mix of simulated conditions and durations. No member was contacted and no live eligibility, scheduling or review rule changed.

## How a decision works

Suppose a team has seven minutes for one renewal. A single-window claimant has two eligible partners. The first entered at intake. The second arrived last week. If the first partner has a flexible schedule and both options pass screening, assigning the second partner can cover both groups without another request. If the first partner also has one window, replacing them would take away their review. The planner keeps the original choice.

1. **Screen the choices.** Each of four pools keeps [Experiment 22’s claimant order and standby rule](standby.md#policy-and-limits). For the first claimant with at least one permitted partner, the [recovery planner](../../../scripts/matching-research/renewal.ts) retains all partners passing the existing eligibility, contact, availability, individual risk, team risk and last-option checks. It can try one standby claimant only if all partners for the first viable claimant fail. It never asks a single-window member to move. It uses no future answers.
2. **Establish the minimum.** Run the [previous allocator](../../../scripts/matching-research/arrival-reservations.ts) on each pool’s highest-ranked permitted partner, the current week’s staffing and the current history. Fund at least as many cases and keep every protected participant in that plan. A person qualifies on either side of a request if they have a single window or entered after intake and are still in their first four weekly decisions. Count each protected participant once, even if they belong to both groups. The same numeric identifier in another pool denotes a different person.
3. **Choose requests and partners together.** The [solver](../../../scripts/matching-research/joint-allocation.ts) searches feasible combinations of at most one partner per submitted claim and at most one funded request per pool. A renewal reserves three minutes of setup and four for verification. Coordination reserves five plus four. Monday setup must fit the rounded-up 55% share of weekly staffing. All commitments must also fit the remaining weekly, rolling and accrued budgets.
4. **Change only for better access.** Maximize groups covered, then distinct protected people, then later arrivals in their final timely week, then people belonging to both groups. Break ties by keeping more original claims, changing fewer partners, losing less partner score and following the rotating queue. For equal access, keep the original plan. Partners identical on these access criteria have the same time cost for a given claim, so only the highest-ranked one needs to be searched after applying individual protections.
5. **Bind once.** The [replay](../../../scripts/matching-research/shared-replay.ts) rechecks the selected proposal before dispatch. An unfunded claim retains its original partner for [Tuesday and Wednesday release](standby.md#release-on-tuesday-at-0900). Only one contact sequence is allowed per pool per week. The [audit](../../../scripts/matching-research/joint-audit.ts) reconciles people, costs, shifts, dispatch and releases with [desk records](../../../scripts/matching-research/shared-audit.ts).

This is an exact search within the submitted claims. It does not search across every claimant, match across pools or optimize with knowledge of future weeks. The reference at a particular opening uses the new policy’s history up to that point. A separate full replay of Experiment 22 can have different claims and budgets by then.

## Which reviews changed?

Of 54,961 submitted claims, 17,683 had multiple eligible partners, adding 24,170 choices. The joint rule changed 2,323 openings. Only **nine** changed which pools got funded. Most changes paired the same claimant with a different partner.

| Sample | Initial conflicts | Both fit with alternatives | Resolved | Both groups before | Both groups after | Reviews with a different partner | Approved | Met | Claims recovered directly |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Standard | 24 | 12 | 0 | 4,211 | 4,326 | 553 | 34 | 8 | 2 |
| Replication | 25 | 12 | 1 | 4,306 | 4,400 | 562 | 33 | 10 | 2 |
| Busy | 5 | 3 | 1 | 2,050 | 2,103 | 270 | 19 | 5 | 0 |
| Pressure | 68 | 32 | 6 | 5,673 | 5,731 | 226 | 10 | 1 | 0 |
| Annual | 36 | 15 | 1 | 9,448 | 9,543 | 662 | 58 | 8 | 2 |
| Annual pressure | 39 | 21 | 3 | 3,841 | 3,873 | 108 | 5 | 1 | 0 |

- **Initial conflicts.** With only the top partner, both groups separately fit the budget but could not fit together in 197 team-weeks. With alternatives, 95 of those could cover both if earlier individual commitments and the case count were ignored. Only **12** could do so while keeping those protections. Another 435 openings gained coverage of both groups because alternatives revealed an affordable option for a group missing from the affordable top choices.
- **Full set of options.** Both groups fit together on time alone in 30,865 team-weeks. Earlier commitments and the case minimum prevented joint coverage in 889 of those openings. Single-window members received a funded review in 34,810 of 35,027 weeks where some option was affordable. Later arrivals received one in 30,777 of 31,593. The wider set of options exposes demand that the original top-choice list could not show.
- **Individual places.** Protected participants in funded requests increased from 77,457 to 79,847. The 2,390 additions comprise 1,087 later arrivals plus 2,104 single-window participants less 801 counted in both. No protected place from the reference plan was removed. A person can be counted again in another week.
- **What followed.** Of 2,381 funded partner changes, 159 became approved introductions, 33 led to a simulated meeting that week and six directly served an original overdue claim. The last two counts can overlap. In 403 changes the selected partner fell below the higher [predicted benefit band](../../../scripts/matching-research/proposal-model.ts). Clearing the safety limits leaves room for differences in expected benefit.

The JSON fields `topConflicts`, `resolvable` and `resolved` track the initial conflict calculation. `limitedPossible` and `laterPossible` use every option. The older `limitedAffordable` and `laterAffordable` fields describe only the final ticket per pool. Likewise, `swaps` tracks partner changes while `alternativeSent` tracks standby **claimants**.

## Equal workload

The [six fresh samples](../../../scripts/matching-research/joint-panels.ts) use 2,560 teams of four pools, 980,414 entrants during outreach and 178,374 more during follow-up. There are 857,534 later arrivals, 490,117 single-window members and 428,747 people in both groups among the people who entered during outreach. The four shorter samples run 26 weeks and the annual ones run 52, each followed by eight weeks of ordinary service. Busy reduces staffed time. Pressure combines scarce time with slower responses, disrupted availability, withdrawals and cancellations. All policies replay the same underlying potential events with earlier calibration and risk limits frozen.

Each team starts with 12 minutes and accrues two per active week. To [match actual expenditure](../../../scripts/matching-research/continuous-workload.ts), divide each sample into blocks of 32 whole teams and find the highest shared spend achievable by every policy in each block. Count setup, prompts and actual verification. Automated screening and unused holds cost zero reviewer minutes. A team uses a given rule for its entire trajectory or stays on ordinary service. Realized costs depend on replies, so this comparison is retrospective and the selected teams can differ.

**Outcome definitions**

- Timely offers and meetings count people at least once in the four weekly decisions starting at arrival. Withdrawals remain in the denominator. Meetings are simulated. Total pairs include follow-up.
- [Repeat loss](../../../scripts/matching-research/continuous-impact.ts) counts a person who missed offers in at least two distinct weeks in which ordinary service offered them a partner and they had yet to meet. A different offer that same week prevents a loss. “Still waiting” counts people with repeated losses and no subsequent offer after the last loss by observation end.
- [Claim recovery](../../../scripts/matching-research/continuous-panels.ts) requires an offer against the same person, opening week and cause as a claim that ordinary service left open and escalated with an absence or week without a feasible partner. The comparison covers 48,863 such claims. This is a different denominator from people with repeated losses.

**Passing requires all eleven conditions from [Experiment 22](../../../scripts/matching-research/standby-work.ts).** Reduce repeat losses strictly. Maintain or improve timely offers and meetings for later arrivals, total pairs met and claims recovered. For single-window members and separately for people in both groups, maintain or improve timely offers and meetings and avoid any increase in repeat losses.

### Two standard samples

The standard simulation and independent replication cover 4,096 pools at 49,082 minutes per policy.

| Experiment | Funded teams | Repeat loss | Still waiting | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 902 | 203 | 74 | 139,449 | 34,653 | 68,371 | 14,266 | 62,990 | 238 |
| 20 · Proposal risk | 996 | 144 | 63 | 139,172 | 34,553 | 68,232 | 14,225 | 62,958 | 238 |
| 21 · Later reservations | 989 | 164 | 69 | 139,240 | 34,578 | 68,223 | 14,230 | 62,946 | 241 |
| 22 · Tuesday release and minimum access | 932 | 168 | 77 | 139,235 | 34,579 | 68,250 | 14,230 | 62,959 | 231 |
| 23 · Joint allocation | 936 | 161 | 75 | 139,205 | 34,581 | 68,224 | 14,222 | 62,960 | 216 |

### Results by sample

Each difference is Experiment 23 minus Experiment 22. The links contain all five policies, individual gains and losses, matched workloads and variation over 32 seeded orders. Those orders reuse the same simulated teams, so they measure sensitivity to staffing order. They do not supply independent replications.

| Sample and results | Minutes each | Repeat loss | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered | Orders passing vs 22 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](joint-standard.json) | 24,531 | −3 | −15 | +7 | −12 | −4 | −6 | +1 | 0 / 32 |
| [Replication](joint-replication.json) | 24,551 | −4 | −15 | −5 | −14 | −4 | +7 | −16 | 0 / 32 |
| [Busy](joint-busy.json) | 11,578 | −2 | −1 | −8 | +2 | −5 | −4 | −6 | 0 / 32 |
| [Pressure](joint-pressure.json) | 26,421 | −1 | +2 | +1 | −6 | 0 | −6 | −2 | 0 / 32 |
| [Annual](joint-annual.json) | 49,784 | −3 | +3 | +1 | +5 | +6 | +12 | +3 | 1 / 32 |
| [Annual pressure](joint-annualPressure.json) | 17,653 | 0 | +4 | +3 | +3 | +2 | +2 | +1 | 0 / 32 |

The annual sample passed against Experiment 22 in one order. None passed against Experiments 19, 20 or 21. Even across all 32 orders, Experiment 23 issued 7–36 fewer timely offers to later arrivals in the standard sample and 1–34 fewer in replication. In the annual sample the change ranged from 16 fewer to 24 more. Replication recovered between four and 17 fewer overdue claims.

### Individual gains and losses

For each comparison the first number counts gains and the second losses for the same people or claims. In the repeat column the first number counts people newly affected and the second counts people spared. “Both” refers to later arrivals with a single window.

| Compared with | Repeat loss | Later offered | Later met | One-window offered | One-window met | Both offered | Both met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Experiment 19 | 203 / 429 | 2,397 / 3,016 | 865 / 1,118 | 1,346 / 1,629 | 341 / 477 | 1,331 / 1,573 | 339 / 461 | 178 / 227 |
| Experiment 20 | 130 / 89 | 1,509 / 1,370 | 515 / 466 | 836 / 766 | 203 / 203 | 830 / 755 | 199 / 199 | 96 / 177 |
| Experiment 21 | 97 / 101 | 1,265 / 1,286 | 421 / 426 | 765 / 714 | 175 / 185 | 755 / 708 | 172 / 181 | 82 / 141 |
| Experiment 22 | 20 / 33 | 328 / 350 | 110 / 111 | 191 / 213 | 49 / 54 | 191 / 212 | 49 / 54 | 36 / 55 |

Compared with Experiment 22, **49 single-window members gained a timely meeting and 54 lost one**. The net loss of five hides those changes. Among later arrivals, 110 gained and 111 lost one. These groups overlap.

| Experiment | One-window repeats | Both offered | Both met | Both repeats | Repeats during follow-up |
| --- | ---: | ---: | ---: | ---: | ---: |
| 19 | 251 | 171,516 | 32,053 | 249 | 62 |
| 20 | 135 | 171,199 | 31,931 | 135 | 40 |
| 21 | 154 | 171,227 | 31,940 | 153 | 47 |
| 22 | 162 | 171,295 | 31,936 | 160 | 50 |
| 23 | 154 | 171,274 | 31,931 | 152 | 45 |

The last column counts people with repeated losses among those entering during follow-up. Their observation time varies. The other columns use entrants during active outreach.

## What changes the result?

### Individual protection versus group counts

Adding three comparison rules to the five policies gives a common spend of 153,798 minutes each. Each row makes its choices against the same top-partner rule at its own openings. “Funding changed” counts openings with a different set of funded pools. Places added and removed count protected people per opening.

| Policy | Partners changed | Funding changed | Places added | Places removed | Repeat loss | Later met | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 22 · Original | — | — | — | — | 427 | 100,098 | 37,835 | 166,017 | 421 |
| Change funded pools only | 0 | 4 | 7 | 0 | 427 | 100,096 | 37,834 | 166,015 | 420 |
| Cover a missing group only | 480 | 3 | 480 | 0 | 419 | 100,082 | 37,827 | 165,994 | 411 |
| Protect group counts only | 5,556 | 962 | 7,170 | 4,195 | 383 | 100,092 | 37,840 | 166,023 | 407 |
| 23 · Protect individuals | 2,382 | 9 | 2,391 | 0 | 414 | 100,093 | 37,824 | 166,012 | 402 |

Changing only reviewer assignments had little effect. Substituting a partner only to cover a missing group still reduced recoveries. Protecting group counts alone allowed 4,195 previously protected review places to be reassigned. That variant achieved fewer repeats, but it would let another person replace someone who already had access. The primary rule rejects such trades.

### Identical teams

A [stricter check](../../../scripts/matching-research/standby-work.ts) selects the largest subset of teams per block with identical total spending across all five policies. It uses only costs and a seeded tie break. This retained 714 teams across five samples at 49,368 minutes each. Annual pressure had no nonempty match. Compared with Experiment 22, the joint policy had seven fewer repeat losses, the same number of recoveries and one fewer timely meeting in each protected group. Selection on realized cost limits how far this comparison generalizes.

Matching Experiment 23 against each earlier policy separately keeps more teams. Values below show changes from that comparison policy. Each row has its own workload and subset.

| Compared with | Samples | Same teams | Minutes each | Repeat loss | Later offered | Later met | One-window offered | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Experiment 19 | 6 | 2,007 | 145,230 | −171 | −436 | −156 | −162 | −106 | −80 | −16 |
| Experiment 20 | 5 | 1,449 | 94,178 | +5 | −18 | +11 | −25 | −11 | −23 | −72 |
| Experiment 21 | 6 | 1,698 | 117,186 | −18 | −111 | −33 | −18 | −22 | −45 | −57 |
| Experiment 22 | 6 | 2,371 | 166,280 | −12 | +22 | +9 | +5 | −4 | +11 | −8 |

The comparison with Experiment 22 retains 2,371 teams. The result for later meetings changes from one fewer to nine more. Single-window meetings still fall by four, and exact recoveries fall by eight. Both rules leave 171 people without another offer after a repeat loss.

### Accounting for other work

Each cell lists Experiments **19 / 20 / 21 / 22 / 23** in order. The second row adds an illustrative 15 minutes per pair offered. The third removes the initial allowance and weekly accrual limit while keeping staffing and rolling limits. The final row lets every team participate with the same advance allowance, 203,776 minutes per policy in total. It shows actual minutes used, which differ.

| Workload basis | Minutes | Repeat loss | Later met | One-window met | Pairs met | Claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Identical teams, five feasible samples | 49,368 each | 152 / 130 / 132 / 118 / 111 | 86,465 / 86,431 / 86,434 / 86,431 / 86,430 | 33,518 / 33,481 / 33,481 / 33,487 / 33,486 | 149,408 / 149,382 / 149,377 / 149,366 / 149,372 | 119 / 147 / 141 / 126 / 126 |
| Including routine pair reviews | 13,649,760 each | 525 / 315 / 350 / 368 / 357 | 100,198 / 99,952 / 99,999 / 99,979 / 100,016 | 37,896 / 37,796 / 37,797 / 37,804 / 37,803 | 166,037 / 165,991 / 165,975 / 165,928 / 165,965 | 417 / 455 / 440 / 400 / 405 |
| No advance allowance | 231,016 each | 746 / 569 / 648 / 669 / 629 | 100,660 / 100,489 / 100,588 / 100,588 / 100,581 | 38,091 / 38,034 / 38,055 / 38,032 / 38,014 | 166,355 / 166,368 / 166,354 / 166,351 / 166,356 | 633 / 641 / 662 / 651 / 607 |
| All teams, equal allowance | 183,502 / 161,684 / 171,974 / 179,014 / 178,615 | 699 / 381 / 422 / 467 / 452 | 100,488 / 100,060 / 100,156 / 100,186 / 100,184 | 38,030 / 37,838 / 37,864 / 37,893 / 37,877 | 166,235 / 166,063 / 166,063 / 166,090 / 166,085 | 512 / 490 / 477 / 472 / 451 |

For that last comparison we also followed the protected individuals involved in changed openings. Among 4,412 distinct people whose places were retained, 18 gained a timely meeting and 43 lost one against the separate Experiment 22 replay. Among 2,695 distinct people added to a review, 20 gained a timely meeting and two lost one. A person can appear in both sets across weeks. Outcomes are measured from arrival and may precede a change. The comparison describes whole histories and cannot isolate the effect of a particular substitution.

## Next experiment

Keep the individual protections. Test whether allowing a partner change only within the same predicted benefit band, with a separate minimum for the original claimant’s forecast recovery, preserves more timely meetings. Compare that rule with the unrestricted eligible choices here on fresh samples. Record the outcomes of the original claimant and both partner candidates separately, including the opportunities they retain in subsequent weeks.

[Experiment 24](claimant.md) tests comparable benefit and claimant-specific recovery forecasts, with a separate replay of each selected substitution.

## Reproduce and verify

Use the repository’s Node and pnpm versions with the frozen lockfile. Each command parallelizes independent groups of whole teams. Run the samples sequentially.

```sh
set -eu
for panel in standard replication busy pressure annual annualPressure
do
  pnpm exec tsx scripts/matching-research/benchmark-joint.ts "$panel" |
    cmp - "resources/docs/matching-research/joint-$panel.json"
done
pnpm test tests/matching-joint-*.test.ts tests/matching-standby-candidates.test.ts
pnpm typecheck
pnpm exec biome lint scripts/matching-research tests/matching-*.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.ts
```

The [allocation tests](../../../tests/matching-joint-allocation.test.ts) compare all four search rules with exhaustive enumeration on 250 small problems and check adversarial cases. [Candidate tests](../../../tests/matching-standby-candidates.test.ts) check consent, standby, stale choices and single dispatch. [Benchmark tests](../../../tests/matching-joint-benchmark.test.ts) replay a complete block, compare the original policies, reconcile each workload calculation and check that individual gains minus losses equal the reported differences.
