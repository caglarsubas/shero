# Experiment 31 · Who could lose a first offer if the partner changes?

**23 December 2026 UTC · Synthetic offline study · Keep the original assignment**

[Experiment 30](screened.md) checked the one replacement the optimizer nominated. This experiment holds the claimant, opening and reviewer assignment fixed and compares **every comparable eligible replacement in that slot**. A separate forecast estimates the risk to each person still waiting for a first offer in that pool. Unknown future entrants and other pools have a separate risk estimate.

**The wider search found choices, but the evidence does not support using them.** On 106 held-out slots with at least two open alternatives, minimizing the highest individual risk and maximizing predicted benefit chose different partners 27 times. Both rules exposed the same eight slots to a first-offer loss on at least one arrival path. Only one slot had two replacements that cleared the earlier forecast checks. Neither rule established an advantage there.

Across **2,560 teams at 179,958 outreach minutes per policy**, Experiments 30 and 31 retained the original partners. Both recorded 415 people with repeat losses and 455 recovered claims. No timely first offer moved. In the stricter [13-policy comparison](#equal-workload) the common funded set was smaller. Experiment 20 recorded 110 repeat losses and Experiment 31 recorded 128. This is insufficient evidence to change the reviewed baseline.

## Holding the slot fixed

A claimant is someone owed another opportunity after displacement. The original partner is the initial eligible choice. The nominee is the replacement preferred by the previous optimizer before its forecast and evidence checks. Keeping the original remains an option throughout.

1. The [replay](../../../scripts/matching-research/slot-replay.ts) starts with the existing eligibility, confirmed preferences, permission, readiness, availability, sole-option protections and shared staffing rules. Keep all protected original partners. A replacement must be protected by a single window or a recent arrival, be in the same priority band and be within 0.05 rank points of the original.
2. Take every such partner in an optimizer-nominated slot before the optimizer discards equivalent alternatives. Check the same pool, person and claim opening. Hold the other tickets, queue order, reserved time, setup and dispatch minute fixed. Simulate one substitution at a time. The subsequent schedule can respond to actual changes in replies, withdrawals, cancellations and recoveries.
3. Preserve [Experiment 29](immediate.md)'s forecast checks. The replacement must have an open four-decision window, predicted gain of at least 1%, at most 5% immediate claimant loss and 10% harm, with no predicted recovery decline now, next opening, by four decisions or by the end. This study replaces the pooled estimate from Experiment 30 with the individual and residual estimates below.
4. Of the alternatives passing all limits, minimize the largest individual risk, then total first-offer risk, then favor higher protected gain. Break remaining ties by original partner order. Require independent team evidence for the selected option. Check at most one such proposal per team, at the first qualifying slot. After either an approval or an evidence veto, retain original partners for subsequent claims. This limits inference to one intervention on an otherwise unchanged policy.

For example, [a training replay](../../../tests/matching-slot-replay.test.ts) in team 1,400,408, pool 2, week 12 holds claimant 37 and the claim opened in week 11 fixed. Relative to partner 11, choosing 47 advances or creates seven timely first offers, delays one and removes one from its window. Choosing 43 leaves all timely first offers unchanged. Both alternatives fail the earlier forecast checks. This constructed example shows why a net gain cannot certify that nobody lost access.

## Individual forecasts

For every alternative the [sampler](../../../scripts/matching-research/slot-sample.ts) compares switching with keeping the original on three matched arrival paths. The original path uses a weekly admission cap of three or a seeded sequence of one and five. Two stress paths change the cap to one or five **strictly after the decision**. Each path has its own matched original. Assertions check that every preview through the decision is identical. Future rosters, responses and outcomes are unavailable to the ranking rule.

A first-offer loss means a first offer in someone's first four weekly openings arrives later or disappears from that window. A repair still counts as a delay. We join outcomes by pool and admission identity. The [model](../../../scripts/matching-research/slot-model.ts) uses the two current previews to score every present person in that pool who has time left and no earlier offer, including bystanders. It uses observed waiting history, deadlines, schedule flexibility, readiness, available links, changes in connections and earlier forecasts. An identity joins the previews and outcomes and never enters the fitted features.

| Estimate | Construction and use |
| --- | --- |
| Individual | For each visible person, predict loss on any of the three paths. Multiply by the conditional probability of loss on the original path for a separate original-path forecast. Veto when any person's three-path estimate exceeds 1%. |
| Other people | Estimate any loss among people outside the individual scores, including later admissions and other pools. Estimate the fraction involving a future entrant conditional on this event. All 127 residual positives in calibration involved a future entrant. The fitted rule therefore charges the entire residual to the 1% future limit. |
| Any first offer | Add the individual estimates and the residual, capped at one. Apply a 5% ceiling. This sum can count simultaneous losses more than once. It assumes no independence and is a planning score, without a statistical guarantee. |
| Claimant and replacement | Estimate immediate claimant loss separately. Add the risk of a delay or timely replacement loss without a first-offer loss to the preceding score. Use at least the immediate estimate. Retain the 5% immediate and 10% overall limits. |
| Protected gain | At least 1% estimated chance of a timely offer or meeting gain for the replacement without a decline in either, verified claimant recovery no later on the original path, and no measured harm on any path. |

All limits are research assumptions. The [seven regularized logistic models](../../../scripts/matching-research/slot-fit.ts) use a fixed penalty of four and separate monotone Platt calibration. Training covers all comparable alternatives to learn from rare events. We assess the narrower forecast-qualified population separately. Repeated people and alternatives share a team and are dependent.

The independent evidence check separates schedule combinations, operating conditions, prior abstention, single versus multiple alternatives, and nominee versus another choice. It requires at least 30 distinct teams, a one-sided 95% upper limit on harm of at most 10%, a lower limit above 50% for wins among decisive outcomes, zero first-offer losses and a first-loss upper limit of at most 5%. Even zero losses need at least 59 independent teams for that last limit. Sparse or inconsistent evidence retains the original.

## Independent validation

The [frozen fit and assessments](slot-fit.json) use disjoint four-pool teams across five staffing, duration and pressure settings. Each stage allocates an equal number of pools per setting. The policy benchmark uses a further 10,240 disjoint pools. The three arrival paths supply labels for a single proposal and never multiply the sample size.

| Stage | First pool | Pools | Teams | Slots | Multiple options | Alternatives | Pass prior forecasts | Person predictions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Training | 1,400,000 | 15,360 | 3,840 | 3,033 | 853 | 4,090 | 141 | 21,816 |
| Calibration | 1,420,000 | 7,680 | 1,920 | 1,463 | 376 | 1,936 | 57 | 10,138 |
| Evidence | 1,430,000 | 20,480 | 5,120 | 3,901 | 1,056 | 5,204 | 204 | 27,279 |
| Validation | 1,460,000 | 10,240 | 2,560 | 1,959 | 526 | 2,627 | 83 | 13,662 |

**Why there were no switches.** Of 204 alternatives reaching the new limits in the evidence sample, 107 first exceeded the individual limit. The remaining 97 exceeded the future-arrival limit. On validation the corresponding counts were 32 and 51. These are sequential veto reasons. No alternative reached the independent evidence check. The support table is empty by design in this run. The approval branch has synthetic tests only.

### How accurate were the individual estimates?

The table compares the [Brier score](../../../scripts/matching-research/slot-assessment.ts) with always predicting the corresponding training prevalence. Lower is better. A prediction is one person under one proposed substitution. The 13,662 validation predictions cover 10,101 distinct people. All were later arrivals, so these scores cannot validate estimates for the initial cohort. A direct participant is the claimant or either partner.

| Population and event | Predictions | Predicted losses | Observed | Model | Constant |
| --- | ---: | ---: | ---: | ---: | ---: |
| All, original path | 13,662 | 115.38 | 103 | 0.0070617 | 0.0074845 |
| All, any path | 13,662 | 117.76 | 111 | 0.0076441 | 0.0080610 |
| Single window, any path | 8,326 | 94.93 | 82 | 0.0093179 | 0.0097517 |
| Direct participants, any path | 1,876 | 97.18 | 90 | 0.0445008 | 0.0471435 |
| Bystanders, any path | 11,786 | 20.58 | 21 | 0.0017775 | 0.0018401 |
| Passed prior forecasts, any path | 603 | 2.29 | 3 | 0.0050171 | 0.0049720 |

Across all predictions the relative error reduction was 5.6% on the original path and 5.2% across the three paths. Approximate paired 95% intervals for model minus constant, clustering errors by reviewer team, were −0.000707 to −0.000139 and −0.000698 to −0.000136 respectively. These describe synthetic prediction error. The comparison after prior screening was slightly worse and had only three teams with losses. We suppress its interval. There is no evidence of improved prediction in the group that could actually change the decision.

Calibration also varied by risk level. For three-path scores up to 1%, 23 losses occurred in 12,643 predictions against 21.61 expected. For scores over 2.5% through 5%, 10 occurred in 82 predictions against 3.47 expected. Above 10%, 34 occurred in 431 predictions against 53.54 expected. A low score is not assurance of individual safety.

### Comparing partners within the same decision

There were 526 slots with multiple comparable alternatives. In 106 slots across 103 teams at least two had open deadlines. Both benefit and risk scores distinguished alternatives in all 106. The following comparisons deliberately bypass the later gates to study how ranking behaves.

| Choice on those 106 slots | Non-nominee | Immediate claimant losses | Verified gains | Protected gains | Delayed people | Missed people | Slots with any-path first loss |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Highest earlier forecast benefit | 57 | 7 | 4 | 1 | 3 | 13 | 8 |
| Lowest maximum individual risk | 38 | 8 | 2 | 0 | 4 | 13 | 8 |

The two rankings disagreed on 27 slots. Neither prevented an any-path first loss that occurred under the other. The zero difference has no informative uncertainty interval. These are isolated comparisons on the same histories. A team can contribute multiple comparisons.

Across all 1,959 slots, 68 nominees and 15 additional partners passed the earlier forecasts. In 14 slots only a different partner made it through. Just **one** slot had two passing alternatives. The new choices produced two immediate claimant losses, two proposals affecting first offers of single-window members and zero verified gains. Among all 83 passing alternatives there were seven original-path first-loss proposals and nine across all paths. Two produced a protected gain. The final rule also rejected those two. Looking back across all 526 multi-option slots, three had a protected gain available only outside the nominee. None of those extra gains cleared the earlier forecasts.

## Equal workload

The [benchmark](../../../scripts/matching-research/benchmark-slot.ts) runs [the published policies](../../../scripts/matching-research/slot-references.ts) on exactly the same synthetic arrivals, timing, availability and potential responses. Each team manages four pools, with 12 initial entrants per pool, 26 or 52 active weeks and eight follow-up weeks. The pacing allowance is 12 minutes plus two per active week under the same shift limits. Setup, outreach and verification consume actual minutes. A fixed slot can still change later workload.

For the primary comparison, the [funding solver](../../../scripts/matching-research/slot-work.ts) maximizes the number of teams funded in common within each of 80 blocks of 32 teams. **Every policy funds the very same teams and spends the same total minutes in each block.** Both constraints matter. Actual minutes on a particular team can vary. The solver sees only realized costs and a seeded priority order. Reply timing affects those costs, so this is a retrospective comparison. Other teams receive ordinary service in every arm. The tables below count only funded teams unless indicated otherwise.

| Panel | First pool | Pools | Teams funded across 13 policies | Outreach minutes each | E31 repeat losses |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Standard](slot-standard.json) | 1,500,000 | 2,048 | 108 | 6,113 | 15 |
| [Replication](slot-replication.json) | 1,503,000 | 2,048 | 120 | 6,722 | 17 |
| [Reduced staffing](slot-busy.json) | 1,506,000 | 1,024 | 20 | 1,106 | 4 |
| [Reduced staffing under pressure](slot-pressure.json) | 1,509,000 | 2,048 | 344 | 20,090 | 3 |
| [Annual](slot-annual.json) | 1,512,000 | 2,048 | 153 | 16,927 | 89 |
| [Annual under pressure](slot-annualPressure.json) | 1,515,000 | 1,024 | 0 | — | — |
| Total | | 10,240 | **745** | **50,958** | **128** |

Only 29.1% of teams enter this comparison. In the last panel Experiment 20 spent between 4 and 72 fewer minutes than Experiment 31 on **every** team. No nonempty common set could equalize their outreach costs. That panel supplies no evidence to the primary comparison.

### All thirteen policies

Outcomes cover 265,902 active-period admissions, including 230,142 later arrivals, 133,975 people with one scheduling window and 116,012 in both groups. Timely offers and meetings count people within four openings. Repeat losses count people missing at least two ordinary-service offers in different weeks before meeting. Recovered claims come from the same 13,721 outstanding ordinary-service claims. Completed pairs include follow-up.

| Experiment | Swaps | Repeat losses ↓ | Timely offers | Timely meetings | Completed pairs | Recovered claims |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadlines | 0 | 144 | 136,830 | 31,086 | 42,605 | 103 |
| 20 · Proposal risk | 0 | 110 | 136,740 | 31,058 | 42,608 | 128 |
| 21 · Later reservations | 0 | 119 | 136,788 | 31,048 | 42,609 | 123 |
| 22 · Tuesday release | 0 | 128 | 136,769 | 31,044 | 42,579 | 117 |
| 23 · Joint allocation | 633 | 125 | 136,772 | 31,043 | 42,575 | 117 |
| 24 · Claimant protection | 34 | 128 | 136,769 | 31,044 | 42,579 | 117 |
| 25 · Paired differences | 28 | 128 | 136,769 | 31,044 | 42,579 | 117 |
| 26 · Evidence by schedule | 2 | 128 | 136,769 | 31,044 | 42,579 | 117 |
| 27 · Operating conditions | 0 | 128 | 136,769 | 31,044 | 42,579 | 117 |
| 28 · Joint gain | 0 | 128 | 136,769 | 31,044 | 42,579 | 117 |
| 29 · Four immediate outcomes | 0 | 128 | 136,769 | 31,044 | 42,579 | 117 |
| 30 · Risk after screening | 0 | 128 | 136,769 | 31,044 | 42,579 | 117 |
| **31 · Same-slot comparison** | **0** | **128** | **136,769** | **31,044** | **42,579** | **117** |

Relative to Experiment 20, Experiment 31 reached 29 more people with timely offers and 15 more single-window people. It also had 18 more repeat losses, 14 fewer people meeting on time and 11 fewer recoveries. The previous advancement criteria require fewer repeat losses while maintaining later and single-window access, completed pairs and recoveries. Experiment 31 fails to improve on the baseline.

### Access by individual

For each funded person with four observable openings, compare their first offer under Experiment 31 against that same person's first offer under the reference. This adds 35,228 fully observed follow-up entrants and excludes 21,132 incomplete windows. The columns for delays, misses, new offers and advances count people. Later and single-window losses overlap.

| Reference | Later inside window | Missed window | Newly timely | Earlier | Losses among later arrivals | Losses with one window | Losses in both |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 | 317 | 929 | 866 | 312 | 1,225 | 574 | 554 |
| 20 | 152 | 415 | 444 | 163 | 560 | 263 | 257 |
| 21 | 133 | 381 | 357 | 147 | 506 | 243 | 236 |
| 22 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 23 | 15 | 62 | 64 | 16 | 77 | 49 | 49 |
| 24 | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| Each of 25–30 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

The single delay against Experiment 24 would be invisible in the totals. Experiment 31 and Experiment 30 also agree across **all 1,086,133 complete first-offer windows** when every team is funded. Their shared workload there was 179,958 outreach minutes and each completed 163,565 pairs. With the same up-front limits on all teams, actual outreach varied from 162,747 to 183,843 minutes across policies. Those totals are a separate budget sensitivity.

### Uncertainty and alternative workload definitions

[Thirty-two priority orders](slot-orders.json) keep 745 funded teams each, replacing up to 48 relative to the first order. Common spend ranges from 50,887 to 50,966 minutes. Experiment 31 has 11–27 fewer repeat losses than Experiment 19, 14–20 more than Experiment 20 and 5–11 more than Experiment 21. These are tie-breaking sensitivities on shared simulated people.

Approximate 95% intervals for the primary difference in repeat losses are −61 to +29 against Experiment 19, −10 to +46 against 20 and −16 to +34 against 21. The [aggregation](../../../scripts/matching-research/slot-totals.ts) adds variance estimates for the paired block totals within each independent panel. Intervals require at least ten blocks with a nonzero difference. They are descriptive, conditional on synthetic assumptions and realized spending, with no multiple-comparison adjustment. Sparse or identical results do not establish equivalence.

We also maximized the common funded set separately for each pair of policies. Each row has its own population. The combined sensitivity adds 15 minutes per pair review and includes ordinary-service work for the remaining teams. The differences below are Experiment 31 minus the reference. Negative means fewer repeat losses.

| Reference | Teams | Equal outreach minutes | Repeat difference | Teams at equal combined work | Combined minutes | Repeat difference |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 | 2,056 | 147,550 | −108 | 2,223 | 13,465,937 | −115 |
| 20 | 1,410 | 92,708 | +7 | 1,944 | 13,424,374 | +71 |
| 21 | 1,643 | 114,751 | +6 | 2,182 | 13,454,386 | +59 |
| 22 | 2,560 | 179,958 | 0 | 2,560 | 13,493,193 | 0 |
| 23 | 2,398 | 168,945 | −1 | 2,308 | 13,469,458 | +2 |
| 24 | 2,548 | 179,018 | 0 | 2,545 | 13,491,564 | −1 |
| 25 | 2,549 | 179,242 | −2 | 2,546 | 13,492,129 | −3 |
| 26 | 2,559 | 179,846 | 0 | 2,559 | 13,493,066 | 0 |
| Each of 27–30 | 2,560 | 179,958 | 0 | 2,560 | 13,493,193 | 0 |

## What changes when the limits are removed?

These offline diagnostics hold the same 2,472 teams and 173,699 outreach minutes per policy fixed. Each allows at most one substitution per team. The first two rows use the first slot with an open eligible replacement and bypass the forecast checks. Later rows use the first qualifying slot for that rule. Each replay includes subsequent scheduling effects. Gains are verified replacement gains. First-offer changes are measured against retaining the original assignment.

| Diagnostic | Swaps | Outside nomination | Immediate claimant losses | Gains | Delayed people | Missed people | Earlier or new offers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Open, highest predicted benefit | 699 | 53 | 20 | 23 | 14 | 40 | 86 |
| Open, lowest peak risk | 699 | 43 | 20 | 24 | 15 | 41 | 89 |
| Prior forecasts, nominee only | 48 | 0 | 0 | 0 | 0 | 0 | 0 |
| Prior forecasts, highest benefit | 54 | 6 | 0 | 0 | 1 | 1 | 3 |
| Prior forecasts, lowest peak risk | 54 | 6 | 0 | 0 | 1 | 1 | 3 |
| Add individual and team limits | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Add evidence check, full Experiment 31 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

The six additional choices after prior screening produced no verified replacement gain. Both ranking rules delayed one later arrival and pushed another beyond their initial deadline. Both received an offer within four openings of the displaced offer. The delay and miss remain losses. Without the prior screens, minimum predicted individual risk still cost 56 people a timely first offer, including 30 with one window. Of those 56 losses, 28 were repaired within four openings, 27 remained unresolved and one had incomplete follow-up.

## Decision and next test

Keep reviewed assignments unchanged. The main constraint is the scarcity of slots with more than one credible alternative. A personal prediction can distinguish options without reliably predicting **which choice changes the outcome**. Most risk to future entrants also sits outside the present roster. No result here validates real-world harm rates, actual dates or an automatic right to substitute a partner.

Next, collect targeted synthetic replays of slots with two or more forecast-qualified partners. Estimate, for the same claimant and opening, the probability that only one choice costs a specific person a timely offer. Estimate future-arrival losses separately from losses among known people in the other pools. Preserve the current limits, test on a fresh naturally occurring sample and report insufficient support if fewer than the required teams qualify.

[Experiment 32](loss.md) follows up with paired loss estimates for existing people and a separate future-arrival forecast. Only one new validation slot had multiple forecast-qualified alternatives. The guarded policy kept the original partners.

## Reproduce and verify

Run at the repository root with the pinned Node and pnpm versions, installed dependencies and isolated test database. The [fit](../../../scripts/matching-research/benchmark-slot-fit.ts), [panel](../../../scripts/matching-research/benchmark-slot.ts) and [priority](../../../scripts/matching-research/benchmark-slot-orders.ts) commands regenerate the simulations and can take considerable CPU time. The totals command reads the archived summaries without resimulation.

```sh
set -eu
pnpm exec tsx scripts/matching-research/benchmark-slot-fit.ts |
  cmp - resources/docs/matching-research/slot-fit.json
for panel in standard replication busy pressure annual annualPressure
do
  pnpm exec tsx scripts/matching-research/benchmark-slot.ts "$panel" |
    cmp - "resources/docs/matching-research/slot-$panel.json"
done
pnpm exec tsx scripts/matching-research/benchmark-slot-orders.ts |
  cmp - resources/docs/matching-research/slot-orders.json
pnpm exec tsx scripts/matching-research/slot-totals.ts
pnpm exec vitest run tests/matching-slot-*.test.ts
pnpm typecheck
```

[Replay tests](../../../tests/matching-slot-replay.test.ts) check the fixed decision, unseen arrivals and agreement with all published references. [Model tests](../../../tests/matching-slot-model.test.ts) check calibration, ordering, evidence and abstention. [Benchmark tests](../../../tests/matching-slot-benchmark.test.ts) check the equal-cost solver against exhaustive enumeration, recompute one block and reconcile the archived results. No live allocation, data collection or member contact is part of the experiment.
