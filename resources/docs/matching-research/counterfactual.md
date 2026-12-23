# Experiment 19 · Individual counterfactual risk and access for later arrivals

[Research index](README.md) · [Continuous matching](continuous.md) · [Paired replay](../../../scripts/matching-research/counterfactual-pairs.ts) · [Decision rule](../../../scripts/matching-research/counterfactual-policy.ts) · [Model validation](counterfactual-fit.json) · [Reproduce](#reproduce-and-verify)

## Decision

**Keep the individual risk model and the stricter deadline rule in offline testing.** The strongest result came from leaving more room for future arrivals when neither participant in a proposed recovery could still meet by day 28. On 4,096 fresh standard pools at **46,385 outreach minutes per policy**, this rule reduced the number of people missing at least two weekly offers from **259 to 132** versus the shared scheduler. Another **148 later arrivals received a first offer** and **26 more met** by day 28. The previous trajectory model recorded 143 repeated losses and 89 fewer later arrivals meeting than the new rule.

There are three reasons to withhold a rollout.

- The result for later arrivals depends on who gets reviewer time. Only 26 of 32 assignments in the standard follow-up and 30 of 32 under pressure reduced repeated losses without reducing either access measure versus the shared scheduler.
- Gains and losses affected different people. In the standard follow-up, 401 later arrivals gained a meeting by day 28 and 375 lost one versus the shared scheduler. Among all entrants, including follow-up, 18 fewer pairs met.
- The model remains weak at identifying which individual will lose an opportunity. It ranked the affected person first in the equivalent of 19 of 162 added losses in validation, compared with 7.8 expected by chance.

This is a synthetic experiment. The seven decision samples cover 19,456 pools, 1,605,465 entrants during outreach and 362,094 more during follow-up. No member records, external messages, bookings or production policy changes were involved.

## What the model estimates

[Experiment 18](continuous.md) estimated the risk of a loss anywhere in a pool's trajectory. That event could already have happened before the proposed request. Here we ask whether **this particular request changes the outcome for this particular person**.

1. Run the [continuous simulator](../../../scripts/matching-research/continuous-world.ts) for 26 or 52 weeks of outreach and eight additional weeks of ordinary matching. Four pools share one reviewer. Save the decision state immediately before a request is sent.
2. For every approved request, replay the entire four-pool team from the start. Suppress only that request before dispatch, free its reviewer time and let the scheduler reconsider all subsequent work. Check that all prior weeks and the proposed participants agree. Keep admissions, availability shocks, potential replies, withdrawals, cancellations and outcomes fixed between the two paths.
3. Compare each person's offers in both paths against immediate recovery without outreach (`firstDispatch`) on the same events. A missed week is a week with an offer in ordinary service and none on the tested path before that person meets. A different partner in the same week counts as an offer. A person reaches **repeated loss** on missing two distinct weeks. A subsequent offer can end the wait without erasing those losses. **Still waiting** includes those who withdrew without a subsequent offer.
4. Label a repeat as **added** if it occurs only when the request goes ahead, **prevented** if it occurs only when skipped, and **persistent** if it occurs in both paths. A single person can contribute to several request comparisons. The policy benchmarks count each person once.

A day-28 success falls in the first four weekly decisions from admission. **Later arrivals** entered after the initial intake. The model separately estimates a lost first offer or meeting for a later arrival or a person with one schedule window, and a gained meeting for a later arrival participating in the request. These outcomes are evaluated only while their deadline is open. Future entrants have no individual record at dispatch. Two pool-level probabilities cover any added repeat and any day-28 loss among people yet to enter. The model cannot know their identities, future preferences or calendars.

### Fitting and applying the scores

The [decision state](../../../scripts/matching-research/counterfactual-state.ts) includes every enrolled, unmatched person in that pool, even if temporarily absent from the ready list. There are 22 shared and 18 person-specific inputs. They describe the planned horizon and staffing, confirmed reciprocal fit, active connections, prior offers, missed eligible weeks, exposure to earlier requests and time remaining. Person IDs join histories and labels only. The fixture declares the staffing and disruption regime. A field implementation would need observable definitions. No approval, future reply, future edge, ordinary replay outcome or loss label is a feature.

The [seven fits](../../../scripts/matching-research/counterfactual-fit.ts) use logistic regression with an L2 penalty of four and Platt calibration on separate teams. For each person, let `a`, `p` and `b` be the scores for added, prevented and persistent repeats. Divide all three by `max(1, a + p + b)`. The estimated repeat probabilities with and without this request are then `a + b` and `p + b`, with change `a − p`. A high chance of preventing someone else's loss cannot offset an individual's excess added risk.

The [screen](../../../scripts/matching-research/counterfactual-policy.ts) runs before a reviewer or either participant is contacted. It tests four limits. These are research choices based on quantiles of scores on calibration approvals. They provide no individual service guarantee.

| Limit | Calibration percentile | Standard | Busy with disruption | Annual |
| --- | ---: | ---: | ---: | ---: |
| Largest individual added repeat risk | 90 | 1.480% | 0.187% | 1.642% |
| Largest individual day-28 access risk | 92 | 2.950% | 2.244% | 2.383% |
| Any future entrant with an added repeat | 75 | 12.604% | 1.796% | 15.391% |
| Any future entrant losing day-28 access | 88 | 30.922% | 18.288% | 32.763% |

Busy staffing alone uses the standard thresholds. Disruption takes priority over duration. The recovery queue still chooses the claimant using the original deadline and access priorities. The [planner](../../../scripts/matching-research/renewal.ts) compares only permitted alternatives for that claimant. It first rejects proposals crossing any limit, then favors those with an individual meeting gain at or above the 75th percentile of positive maximum gain scores. Within each group it maximizes the sum of later participants' predicted gains less the largest positive individual repeat change. Ties retain the previous order. If no alternative passes, nothing is sent. A preview cannot contact anyone, reset an obligation or clear prior exposure.

Ordinary introductions, confirmed eligibility, permission to contact, limits on repeated requests, one-window protections, response cutoffs and reviewer limits remain binding. The [desk](../../../scripts/matching-research/shared-desk.ts) uses adaptive verification across shifts. A decline, silence or a lapse of availability cannot authorize an introduction. The [independent audit](../../../scripts/matching-research/shared-audit.ts) checks work and reply timing.

### Validation before choosing a schedule

Training used adaptive review with no downstream veto (`openAdaptive`). Whole teams were separated into 12,288 training pools, 4,096 calibration pools and 4,096 validation pools. These yielded 11,493, 3,740 and 3,802 approved requests, or 243,397, 79,012 and 80,723 person-request comparisons. All decision samples are separate. The estimand is conditional on approval in the simulator. Screening all proposals before knowing replies, changing partners and vetoing requests can change the population and subsequent behavior.

| Held-out event | Observed / comparisons | Predicted | Observed | Brier score | Constant training rate Brier |
| --- | ---: | ---: | ---: | ---: | ---: |
| Added repeat | 162 / 80,723 | 0.205% | 0.201% | 0.001999 | 0.002003 |
| Prevented repeat | 26 / 80,723 | 0.015% | 0.032% | 0.000322 | 0.000322 |
| Persistent repeat | 247 / 80,723 | 0.346% | 0.306% | 0.003024 | 0.003051 |
| Current person's lost access | 115 / 32,509 | 0.401% | 0.354% | 0.003506 | 0.003525 |
| Later participant's gained meeting | 545 / 2,954 | 16.59% | 18.45% | 0.148671 | 0.150691 |
| Any future added repeat | 310 / 3,802 | 7.02% | 8.15% | 0.069353 | 0.075052 |
| Any future lost access | 713 / 3,802 | 18.10% | 18.75% | 0.143457 | 0.152381 |

Lower Brier scores indicate smaller squared probability errors. The model predicted 153.5 net added repeats among current people versus 136 observed. Ties for the highest risk split the credit. Under disruption there were only six current individual additions in 987 validation approvals. The apparent precision of the cutoff exceeds the evidence for an individual prediction.

The 310 requests affecting a future entrant accounted for 687 instances of an added repeat. Another 10 additions and 12 preventions occurred in other pools using the same reviewer. These effects are counted in the end-to-end benchmark. The decision rule does not predict individual effects across pools.

## Benchmark at equal workload

Each active policy runs on the same admissions and events. [Workload matching](../../../scripts/matching-research/continuous-workload.ts) uses only realized minutes and a seeded team order. In each block of 32 four-pool teams, a subset calculation finds the largest common positive change from ordinary service up to the cheapest full deployment. Selected teams run a policy throughout. The others receive ordinary service throughout. Every person stays in the denominator. No idle minutes are charged.

The primary comparison counts outreach setup, contacts and verification. A second comparison adds an illustrative 15 minutes per pair offered, including failed offers. These costs are synthetic. Both comparisons are retrospective. The teams selected can differ across policies and costs can depend on outcomes. We therefore also compare identical teams, a budget fixed before intake, uniform coverage matched in expectation and 32 orders for assigning teams. The tables use the first order. Each report retains the full results.

### Initial standard samples

The [standard sample](counterfactual-standard.json) and [replication](counterfactual-replication.json) contain 307,528 people, including 258,376 later arrivals and 154,120 people with a single scheduling window. Each active policy used **47,237 outreach minutes** across 1,024 teams. Ordinary service alone used zero outreach minutes and reached 138,356 later arrivals with an offer and 34,292 with a meeting by day 28. Its repeated loss count is zero by definition. [Earlier algorithms without outreach](continuous.md#earlier-matching-algorithms) have no positive outreach budget to match.

| Policy | Teams using policy | Repeated loss | Still waiting | One-window repeats | Later offered by day 28 | Later met by day 28 | Completed pairs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Per-pool reservation | 536 | 270 | 110 | 89 | 139,368 | 34,563 | 62,908 |
| Per-pool balanced limit | 734 | 199 | 79 | 77 | 139,391 | 34,615 | 62,944 |
| Shared desk with local limits | 719 | 223 | 91 | 92 | 139,354 | 34,594 | 62,929 |
| One shift | 717 | 132 | 56 | 52 | 139,065 | 34,462 | 62,842 |
| Shared scheduler (`together`) | 717 | 221 | 91 | 88 | 139,388 | 34,596 | 62,929 |
| Split verification, coordination first | 685 | 213 | 81 | 83 | 139,335 | 34,576 | 62,918 |
| Split verification, earlier risk model | 685 | 213 | 81 | 83 | 139,335 | 34,576 | 62,918 |
| Split verification without risk limits | 479 | 253 | 98 | 88 | 139,349 | 34,559 | 62,914 |
| Adaptive reservations | 714 | 214 | 88 | 85 | 139,380 | 34,596 | 62,931 |
| Adaptive without loss limits | 494 | 266 | 110 | 95 | 139,369 | 34,576 | 62,927 |
| Trajectory without repeat check | 575 | 264 | 110 | 83 | 139,308 | 34,561 | 62,932 |
| Trajectory | 704 | 147 | 75 | 62 | 139,207 | 34,549 | 62,924 |
| Trajectory plus individual safeguard | 1,024 | 152 | 71 | 62 | 139,209 | 34,559 | 62,922 |
| Current members' limits only | 549 | 255 | 104 | 84 | 139,314 | 34,566 | 62,938 |
| Future arrivals' limits only | 610 | 166 | 80 | 70 | 139,289 | 34,562 | 62,917 |
| All four limits, original partner order | 625 | 154 | 78 | 56 | 139,262 | 34,550 | 62,911 |
| **Individual counterfactual with partner selection** | **601** | **159** | **76** | **61** | **139,466** | **34,598** | **62,929** |

The two safeguards do different work. Future-arrival screening accounted for much of the reduction in repeated losses. Choosing among permitted partners added 204 later offers and 48 later meetings versus the same limits with the original partner order, with five additional repeated losses. Of 14,735 proposals screened, 4,206 used a different partner, including 571 where the original partner would have failed a limit. Passing the screen still required time, replies and verification.

Compared with the shared scheduler, the new rule avoided repeated loss for 149 people and introduced it for 87. It gave 944 later arrivals an offer they would have missed and cost 866 others an offer. The meeting comparison was 358 gains and 356 losses. Against ordinary service, the new rule preserved more existing day-28 meetings but added fewer, with 159 losses and 465 gains versus 213 and 517. Among 21,348 overdue recovery obligations in ordinary service, 205 recovered under the new rule versus 242 with the shared scheduler.

The modest meeting gain was unstable. Averaging the 32 assignments gave **31.9 fewer** later arrivals meeting than the shared scheduler. At **4,873,637 combined minutes**, the first assignment had 136 repeated losses, 139,417 later arrivals offered and 34,539 meeting, versus 194, 139,316 and 34,528 under the shared scheduler. Trajectory recorded 109, 139,175 and 34,507.

### Five initial tests

Each row shows the shared scheduler followed by the individual counterfactual policy. A successful order requires strictly fewer repeated losses and at least as many later arrivals **both offered and meeting**, evaluated as two separate counts. The 32 orders reuse the same admissions.

| Sample | Pools | Outreach minutes | Repeated loss | Later offered | Later met | Completed pairs | Successful orders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](counterfactual-standard.json) | 2,048 | 23,391 | 89 → 79 | 69,879 → 69,877 | 17,327 → 17,311 | 31,497 → 31,488 | 3/32 |
| [Replication](counterfactual-replication.json) | 2,048 | 23,846 | 132 → 80 | 69,509 → 69,589 | 17,269 → 17,287 | 31,432 → 31,441 | 5/32 |
| [Busy reviewer](counterfactual-busy.json) | 2,048 | 23,187 | 121 → 93 | 69,645 → 69,700 | 17,227 → 17,232 | 31,681 → 31,630 | 18/32 |
| [Annual](counterfactual-annual.json) | 1,024 | 33,168 | 281 → 199 | 61,992 → 62,072 | 15,416 → 15,419 | 26,676 → 26,631 | 7/32 |
| [Busy with disruption](counterfactual-pressure.json) | 4,096 | 69,120 | 22 → 12 | 139,684 → 139,803 | 25,907 → 25,913 | 35,525 → 35,511 | 10/32 |

In the annual sample trajectory recorded 198 repeats and 15,393 later meetings. Under disruption it recorded 23 repeats and 25,900 later meetings. The earlier pressure-specific rule recorded 19 and 25,882. The individual rule improved several measures but did not consistently preserve meeting access.

## Fresh test of a stricter deadline rule

We added one rule after seeing the initial results. When **neither** proposed participant is still within the first four weekly decisions, `deadlineReserve` allows only one quarter of the usual future-repeat risk limit. The rule does not bar older claims. If either person can still benefit by day 28 the original limit applies. The other three limits, ordering, models and staffing stay fixed. The factor of one quarter is a design assumption. These two new 26-week samples test it on independent admissions.

| Sample and policy | Outreach minutes | Repeated loss | Still waiting | Later offered | Later met | One-window met | Completed pairs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](counterfactual-confirmation.json) · shared | 46,385 | 259 | 105 | 138,631 | 34,427 | 14,281 | 63,070 |
| Standard · trajectory | 46,385 | 143 | 65 | 138,460 | 34,364 | 14,310 | 63,046 |
| Standard · individual | 46,385 | 149 | 71 | 138,614 | 34,412 | 14,321 | 63,051 |
| **Standard · stricter deadline** | **46,385** | **132** | **54** | **138,779** | **34,453** | **14,326** | **63,052** |
| [Pressure](counterfactual-stressCheck.json) · shared | 69,227 | 27 | 15 | 139,914 | 25,997 | 9,185 | 35,682 |
| Pressure · trajectory | 69,227 | 29 | 17 | 139,898 | 26,054 | 9,219 | 35,725 |
| Pressure · individual | 69,227 | 16 | 11 | 139,969 | 26,006 | 9,203 | 35,658 |
| **Pressure · stricter deadline** | **69,227** | **15** | **10** | **140,099** | **26,041** | **9,218** | **35,663** |

**Individual outcomes matter.** In the standard follow-up, 200 people avoided repeated loss and 73 newly experienced it relative to the shared scheduler. The rule added 1,032 day-28 offers for later arrivals and displaced 884. It gave 401 a meeting and cost 375 others one. Under pressure, 16 avoided repeated loss and four newly experienced it. Meeting gains and losses were 255 and 211. The pressure result had 13 fewer later arrivals meeting than trajectory, even with 201 more later arrivals offered.

The change in standard repeated losses ranged from −149 to −108 across assignments versus shared. For later meetings it ranged from −12 to +76. Across 32 blocks of 128 pools, the first assignment's paired change per pool was −0.0310 repeats with standard error 0.0069 and +0.0063 later meetings with standard error 0.0095. Under pressure, the corresponding changes were −0.0029 (0.0013) and +0.0107 (0.0082). Meeting preservation remains uncertain. Compared with trajectory, the standard repeat difference ranged from −28 to +21. Under pressure, the stricter rule beat the original individual rule on all three measures in only 12 of 32 orders.

Among entrants after week 11, standard repeated losses fell from 176 to 93 and day-28 meetings rose from 17,031 to 17,085 versus shared. For people with a single scheduling window, repeats fell from 94 to 56. Of 21,280 reference obligations outstanding, the stricter rule recovered 206 versus 216 under shared scheduling. During the eight additional weeks, 14 new entrants suffered a repeated loss versus 25 under shared scheduling. Two and three respectively had incomplete day-28 follow-up. Under pressure there were two follow-up repeats versus one. Only entrants with four observable decisions contribute to follow-up access figures. Later consequences remain unknown.

### Changing how reviewer time is allocated

**Equal total time.** Adding 15 minutes per introduction reviewed, the standard comparison used 4,878,530 minutes per policy. The stricter rule recorded 110 repeats versus 234 with shared scheduling, 114 additional later offers and 14 additional later meetings. Under pressure, each policy used 3,573,717 minutes. Repeats were 14 versus 25, with 215 additional later offers and 48 additional later meetings. The joint criterion held in 30 and 31 of 32 orders respectively.

**Same teams and equal minutes.** For each pair of policies, a [second calculation](../../../scripts/matching-research/counterfactual-work.ts) finds the largest subset in each block whose signed minute differences sum to zero. Both policies use outreach on exactly those teams and ordinary service elsewhere. Ties use the first seeded order. This sensitivity check still selects on realized cost. Budgets can differ across comparisons.

| Shared → stricter rule | Common teams / 1,024 | Minutes each | Repeated loss | Later offered | Later met | Completed pairs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Standard outreach | 913 | 59,152 | 336 → 176 | 138,815 → 139,009 | 34,491 → 34,510 | 63,131 → 63,096 |
| Pressure outreach | 914 | 88,803 | 33 → 18 | 140,159 → 140,374 | 26,052 → 26,103 | 35,735 → 35,702 |
| Standard combined | 924 | 4,897,415 | 338 → 186 | 138,886 → 139,042 | 34,498 → 34,516 | 63,121 → 63,089 |
| Pressure combined | 909 | 3,597,627 | 30 → 18 | 140,181 → 140,461 | 26,082 → 26,117 | 35,751 → 35,705 |

The alternative benchmark matters. Matching against trajectory on the same teams at 59,293 outreach minutes yielded 171 repeats versus 172 and 34,486 later meetings versus 34,384. Under pressure the stricter rule used 2 to 73 fewer minutes on **every** team, so that particular same-team outreach comparison has no feasible positive workload. The report labels it unavailable. Only 70 standard and 71 pressure teams could be compared at equal outreach minutes against the original individual rule. This gives little evidence for the incremental effect of tightening the limit.

**Fixed in advance.** Every team receives 12 minutes plus two more per intervention week, or 64 minutes for 26 weeks and 116 for 52. Unspent time rolls forward. Weekly staffing, shifts and the four-week ceiling still bind. The [audit](../../../scripts/matching-research/shared-audit.ts) reconstructs the available balance each week. Work can go unused, so these comparisons match the allowance. Realized work is shown separately.

| Setting and policy | Actual minutes / 65,536 | Repeated loss | Later offered | Later met | Completed pairs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Standard · shared | 55,458 | 339 | 138,796 | 34,493 | 63,098 |
| Standard · trajectory | 55,273 | 188 | 138,631 | 34,396 | 63,070 |
| Standard · stricter deadline | 55,270 | 187 | 139,005 | 34,518 | 63,085 |
| Pressure · shared | 59,996 | 21 | 139,737 | 25,969 | 35,659 |
| Pressure · trajectory | 60,276 | 25 | 139,634 | 25,928 | 35,639 |
| Pressure · stricter deadline | 60,056 | 13 | 139,947 | 25,984 | 35,616 |

The original individual rule in the first two standard samples used 57,508 minutes versus 55,605 with shared scheduling. It recorded 196 repeats versus 291 but reached 22 fewer later arrivals with a meeting. The follow-up results justify testing the stricter rule further. They also show a cost in overall completions.

## Did predictions hold up after screening?

The [selection audit](counterfactual-transfer.json) removes each of 12,332 approved requests once under the evaluated policy, including rerouted requests. The policy runs on every team before any retrospective workload matching. In the first five samples it uses individual counterfactual ranking. The two fresh samples use the stricter deadline rule.

| Sample | Approvals | Current net added repeats, predicted / observed | Future repeat risk, predicted / observed | Future lost access, predicted / observed |
| --- | ---: | ---: | ---: | ---: |
| Standard | 1,247 | 52.9 / 34 | 5.56% / 6.01% | 15.98% / 17.32% |
| Replication | 1,292 | 54.8 / 35 | 5.66% / 5.73% | 16.10% / 17.80% |
| Busy | 1,130 | 47.0 / 66 | 5.74% / 5.31% | 15.92% / 16.64% |
| Annual | 1,467 | 60.1 / 65 | 7.52% / 8.45% | 18.43% / 21.27% |
| Pressure | 2,702 | 14.2 / 7 | 0.81% / 0.67% | 9.29% / 12.07% |
| Fresh standard | 2,071 | 85.1 / 68 | 5.51% / 4.97% | 15.74% / 17.19% |
| Fresh pressure | 2,423 | 12.3 / 7 | 0.78% / 0.54% | 9.01% / 11.39% |

The model underestimated future access losses in all seven samples. Under the stricter rule, the highest-scored person accounted for 11 of 72 added repeats among current members in the fresh standard sample and one of seven under pressure. Several requests can contribute to the same person's loss. Summing predicted changes across requests cannot establish the number of people protected by the policy.

## Next experiment

Use new training teams to estimate effects for **all proposals before replies**, including refusals and expired confirmations. Recalibrate future access under the actual selected policy and track interference across the other three pools. Compare a fixed prospective schedule with shared and trajectory scheduling over a full year. Specify acceptable losses for total meetings, later arrivals and people with overdue recovery claims before running it. A new offer to a different person cannot discharge an existing obligation.

[Experiment 20](proposal.md) follows this plan. It measures the effects of unapproved requests across the shared queue, tests recalibration after selection and compares both exact reviewer minutes and a schedule fixed before intake.

## Reproduce and verify

Use the repository's Node and pnpm versions with the lockfile installed. The model command rebuilds its own paired replays. The decision and selection commands read the saved model. Each command starts parallel team groups. Run one command at a time.

```sh
pnpm exec tsx scripts/matching-research/benchmark-counterfactual-fit.ts |
  cmp - resources/docs/matching-research/counterfactual-fit.json
for panel in standard replication busy annual pressure confirmation stressCheck
do
  pnpm exec tsx scripts/matching-research/benchmark-counterfactual.ts "$panel" |
    cmp - "resources/docs/matching-research/counterfactual-$panel.json" || exit 1
done
pnpm exec tsx scripts/matching-research/benchmark-counterfactual-transfer.ts |
  cmp - resources/docs/matching-research/counterfactual-transfer.json
pnpm test tests/matching-counterfactual*.test.ts tests/matching-shared-audit.test.ts
pnpm typecheck
pnpm exec biome lint scripts/matching-research tests/matching-*.test.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.test.ts
```

The [decision tests](../../../tests/matching-counterfactual.test.ts) cover time visibility, repeat labels, stable identities, grants, individual vetoes and contact-free ranking. The [benchmark tests](../../../tests/matching-counterfactual-benchmark.test.ts) check disjoint samples, exact costs, individual gains and losses, approval denominators, infeasible comparisons and a fresh 128-pool replay. The [staffing tests](../../../tests/matching-shared-audit.test.ts) include a deliberately inflated time balance.
