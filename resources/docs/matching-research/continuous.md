# Experiment 18 · Continuous matching and repeated opportunity losses

[Research index](README.md) · [Shared reviewers](shared.md) · [Scheduling](../../../scripts/matching-research/continuous-reservations.ts) · [Risk model](../../../scripts/matching-research/continuous-risk.ts) · [Workload comparison](../../../scripts/matching-research/continuous-workload.ts) · [Reproduce](#reproduce-and-verify)

## Decision

**Keep adaptive reservations for further testing. Keep the trajectory model offline.** In the two standard 26-week samples, reserving a verification slot when all replies were in cut the average wait for a completed check from **443 to 124 minutes** at equal outreach time. Changing the schedule alone did little to prevent repeated losses.

Adding a forecast of losses over the whole run reduced the number of people who missed at least two weekly offers from **248 to 152** compared with the previous shared scheduler, a 38.7% reduction. The trade-off was **56 fewer later arrivals meeting by day 28** and 27 fewer completed pairs overall. With simultaneous staffing pressure, slow replies, withdrawals and availability shocks, the model underestimated risk and failed to reduce repeated losses. A separate threshold for those conditions also failed a fresh test.

These are synthetic results. The experiment used no real profiles, sent no messages and made no bookings. It changes no production eligibility, consent, ranking or review rules.

## What counts as a loss

The reference is [immediate recovery](clock.md) without outreach (`firstDispatch`), replayed on identical admissions, readiness, withdrawals, pair outcomes and staffing. Every person has a permanent ID. For each week in which the reference offered that person an introduction, the [audit](../../../scripts/matching-research/continuous-impact.ts) checks whether they also received an offer under the tested rule. A different partner in the same week counts. After a successful meeting, later reference offers no longer count against them. A cancelled or declined introduction still used an opportunity.

- **Repeated loss** counts each person missing at least two distinct reference weeks once. These weeks need not be consecutive. A later offer can provide recovery without erasing the original loss.
- **Still waiting** counts repeated losses with no further offer after the last missed week by the end of observation. It includes subsequent withdrawals. A future offer beyond observation is unknown.
- **Access loss** counts each pool once if a later arrival or a member with a single scheduling window lost a first offer or a meeting by day 28. The window covers the first four weekly decisions from admission. The groups overlap.
- **Later arrivals** entered after the initial intake. **After week 11** is the subset entering from week 12 onward. Day-28 outcomes count people. Completed pairs include introductions throughout the run and its follow-up.

Missing a particular weekly offer and missing the day-28 deadline measure different things. A person who receives another offer in time can satisfy the deadline and still have lost two weeks of opportunity.

## Equal reviewer work

The [standard sample](continuous-standard.json) and [replication](continuous-replication.json) together cover 4,096 pools, 307,998 measured entrants, 258,846 later arrivals and 153,768 people with one scheduling window. Of these entrants, 135,984 joined after week 11. Each row below consumes **47,356 actual outreach minutes**. The reference with no outreach had 34,544 later arrivals meeting by day 28 and 63,112 completed pairs.

| Policy | Teams using outreach | Approved offers | Repeated loss | Still waiting | One-window repeated loss | Access loss, pools | Later arrivals met by day 28 | Completed pairs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Per-pool reservation | 528 | 1,581 | 274 | 113 | 97 | 239 | 34,800 | 63,312 |
| Per-pool balanced limit | 722 | 1,563 | 239 | 87 | 82 | 228 | 34,832 | 63,308 |
| Shared desk with local limits | 708 | 1,501 | 200 | 78 | 66 | 217 | 34,824 | 63,315 |
| One shift | 703 | 1,059 | 145 | 55 | 45 | 158 | 34,722 | 63,224 |
| Previous shared scheduler | 705 | 1,577 | 248 | 97 | 84 | 232 | 34,822 | 63,305 |
| Split check, coordination first | 676 | 1,495 | 217 | 82 | 73 | 213 | 34,815 | 63,310 |
| Same with earlier risk estimates | 676 | 1,495 | 217 | 82 | 73 | 213 | 34,815 | 63,310 |
| Split check without loss limits | 474 | 1,561 | 275 | 105 | 104 | 233 | 34,777 | 63,293 |
| Adaptive reservations, previous limits | 704 | 1,573 | 244 | 94 | 83 | 234 | 34,834 | 63,309 |
| Adaptive without loss limits | 492 | 1,618 | 269 | 107 | 102 | 237 | 34,796 | 63,312 |
| Trajectory without the repeat check | 570 | 1,498 | 229 | 94 | 75 | 204 | 34,771 | 63,282 |
| **Trajectory** | **709** | **1,431** | **152** | **64** | **54** | **166** | **34,766** | **63,278** |
| Trajectory plus individual safeguard | 1,024 | 1,408 | 176 | 77 | 59 | 177 | 34,794 | 63,329 |

The previous scheduler is Experiment 17’s joint, multi-shift check (`together`). The trajectory rule preserved more later arrivals' existing meetings. Relative to the no-outreach reference, 152 later arrivals lost a day-28 meeting, down from 232. But new gains also fell from 510 to 374, explaining the net decrease of 56. Among the post-week-11 entrants, the number experiencing repeated loss fell from 182 to 122 and day-28 meetings rose from 17,025 to 17,026. The one-shift rule recorded even fewer repeated losses than the trajectory rule, with 44 fewer later arrivals meeting and 54 fewer completed pairs.

The 145,982 people whose reference recovery was blocked by missing readiness or an eligible edge form a retrospective group. The trajectory rule reached 4,727 by day 28, compared with 4,785 for the previous scheduler. Of 20,899 blocked claims still overdue at the end of the reference replay, 205 received an offer under the trajectory rule and 237 under the previous scheduler. A recovery must match the same person, opening week and cause.

### Counting ordinary introduction reviews too

This second comparison adds an illustrative 15 reviewer minutes for each pair offered, including failed introductions. All 13 active policies spend **4,870,771 total minutes each**. These minutes are a sensitivity assumption. They do not establish actual Shero handling times.

| Policy | Outreach minutes | Pair reviews | Repeated loss | Still waiting | Later arrivals met by day 28 | Completed pairs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous shared scheduler | 44,611 | 321,744 | 212 | 77 | 34,781 | 63,292 |
| Adaptive, previous limits | 44,416 | 321,757 | 203 | 72 | 34,766 | 63,273 |
| Trajectory | 45,391 | 321,692 | 140 | 57 | 34,723 | 63,258 |
| Trajectory plus individual safeguard | 46,771 | 321,600 | 163 | 68 | 34,772 | 63,301 |

### How the budget is matched

Every team of four pools is simulated under every policy and ordinary service. Within each block of 32 teams, a [signed subset sum](../../../scripts/matching-research/continuous-workload.ts) selects the largest common positive change in time feasible for every active policy, bounded by the cheapest full deployment. A team runs a complete policy or receives ordinary service throughout. All entrants and follow-up weeks stay in the analysis. The algorithm receives only minute differences and a seeded team order. No idle time is billed. An earlier meeting can eliminate enough later reviews to make a team's change in combined minutes negative.

This comparison is retrospective. Which teams receive outreach can vary, and realized costs can depend on outcomes. It cannot be used to assign teams prospectively or to estimate a causal effect. The reports include full deployment, 32 pre-drawn team orders, paired changes and standard errors across 128-pool blocks, and uniform random coverage matched in expectation. The table uses the first order. The ranges describe sensitivity to assignment.

Across orders, the mean number with repeated losses at equal outreach time was 250.2 for the previous scheduler and 170.3 for trajectory. Uniform coverage in expectation gave 250.8 and 168.0. At equal combined minutes the means were 216.8 and 152.8, versus 247.1 and 167.6 under uniform coverage. The difference shows that selecting on realized combined cost affects the counts. The sign of the reduction held in each standard sample under all 32 orders for both budgets.

## Other conditions

Each row compares the previous shared scheduler with trajectory in that order. Each sample has its own exactly matched outreach budget. All seven decision samples together cover 16,384 pools and 1,386,659 measured entrants, including 698,575 admitted after week 11.

| Sample | Pools | Weeks of outreach | Minutes | Repeated losses | Still waiting | Later arrivals met by day 28 | Completed pairs | Change in repeated losses across orders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](continuous-standard.json) | 2,048 | 26 | 23,578 | 146 → 84 | 59 → 39 | 17,514 → 17,476 | 31,669 → 31,642 | −62 to −20 |
| [Replication](continuous-replication.json) | 2,048 | 26 | 23,778 | 102 → 68 | 38 → 25 | 17,308 → 17,290 | 31,636 → 31,636 | −53 to −18 |
| [Busy reviewer](continuous-busy.json) | 2,048 | 26 | 23,295 | 123 → 96 | 54 → 41 | 17,045 → 17,043 | 31,360 → 31,382 | −56 to −14 |
| [Annual](continuous-annual.json) | 1,024 | 52 | 33,080 | 237 → 174 | 70 → 56 | 15,369 → 15,357 | 26,707 → 26,684 | −102 to −38 |
| [Combined pressure](continuous-pressure.json) | 1,024 | 26 | 17,422 | 3 → 7 | 2 → 7 | 6,485 → 6,478 | 9,032 → 9,041 | −1 to +6 |
| [Pressure replication](continuous-stressReplication.json) | 4,096 | 26 | 68,573 | 34 → 38 | 14 → 14 | 25,796 → 25,793 | 35,441 → 35,442 | −9 to +12 |
| [Pressure follow-up](continuous-stressHoldout.json) | 4,096 | 26 | 69,016 | 16 → 20 | 9 → 9 | 25,967 → 25,937 | 35,867 → 35,842 | −3 to +10 |

The annual sample also favored the individual safeguard. It recorded 159 repeated losses, 54 still waiting, 15,371 later arrivals meeting and 26,704 completed pairs. In the standard samples the safeguard had more repeated losses than trajectory alone but completed 51 more pairs. It is not an individual guarantee.

## How the stream and the reviewer work

[Continuous intake](../../../scripts/matching-research/continuous-world.ts) starts with 12 people. Up to three enter weekly, subject to 40 concurrent enrollments. Exogenous exits release enrollment places. A completed meeting removes both people from matching permanently while keeping intake identical across policies. This can leave fewer than 40 active candidates. The solver still operates on at most 40 locally reindexed people. The [event log](../../../scripts/matching-research/dynamic.ts) uses permanent IDs for withdrawals, failed pairs and completed meetings.

The generator uses fictional confirmed preferences with grants issued at intake and expiring after 104 weeks. It simulates irregular readiness, single or multiple scheduling windows, correlated disruptions, simultaneous withdrawals, cancellations, declined offers, missed meetings and response delays. The stress setting combines more disruption with tight staffing, busy reviewer limits and slower replies. The model can see the announced scenario, never a future shock. Actual conditions would need an observable definition before use.

The [replay](../../../scripts/matching-research/continuous-trial.ts) keeps each member's waiting history, recovery obligations, prior contacts, failures and approvals through week 11. It retains the original one-time opportunity to transfer idle ordinary reviews in the first eight weeks. Ordinary capacity subsequently stays at two or three reviews per pool per week. There is no extra grant at a block boundary. The previous additive loss budgets age over a rolling 11 weeks. Prior approval counts persist. Earlier forecasts use their last ongoing-intake bin after week seven so an approaching study endpoint cannot make an intervention look risk-free.

Eight additional weeks keep ordinary admissions, matching and recovery open after new outreach stops. Everyone admitted during the intervention period has a full day-28 observation window. Repeat losses for those people use the full observation period, including follow-up. The separate follow-up audit includes even the final arrivals in observed weekly losses and limits day-28 measures to entrants with four observable decisions.

In the two standard samples another 61,364 people arrived during follow-up. At equal outreach minutes, 486 missed at least one reference week and 30 missed two or more under the previous scheduler. Under trajectory the counts were 419 and 25. Five and four of the repeated cases, respectively, had incomplete day-28 observation. Among the 38,274 people with four decisions, 87 lost a day-28 meeting and 91 gained one under the previous scheduler. Under trajectory, 69 lost and 79 gained one. Later effects beyond the follow-up remain unknown.

### Adaptive verification

The [shared desk](../../../scripts/matching-research/shared-desk.ts) reserves worst-case time at admission. Setup costs one minute per case plus two per person asked. A joint verification costs four minutes. A normal four-pool team can use up to 40 minutes per week and 64 per rolling four weeks. A busy team has up to 28 and 44 respectively. Short-staffed weeks reduce the weekly limit. The per-pool comparison keeps time separate. Consent, contact limits, declines, existing introductions and the right to withdraw remain binding.

The previous scheduler waits for fixed review periods. The new [reservation rule](../../../scripts/matching-research/continuous-reservations.ts) gives a completed confirmation set the earliest continuous four minutes after setup and the last required reply. A single reviewer works Monday and Tuesday 09:00–17:00 and Wednesday 08:00–09:00. Verification must finish before the 48-hour cutoff. Unused shift allocations can move forward within the week. A lapse before work starts releases the time. A lapse during or after verification still costs reviewer time and prevents the extra offer. Silence and declines cannot approve a case. The [independent audit](../../../scripts/matching-research/shared-audit.ts) reconstructs reply visibility, shift overlap, rolling limits, reservations, costs and approvals.

For fully deployed teams in the two standard samples, fixed and adaptive scheduling with the previous limits completed 63,425 pairs each. The fixed schedule used 68,005 minutes for 2,346 completed checks and the adaptive schedule used 68,063 minutes for 2,362. Mean time from last required reply to verification finish fell from 430 to 119 minutes, including completed checks that later expired. This excludes cases that never completed verification. Both recorded 359 repeated losses. Almost all the time improvement came from earlier starts. Neither used extra carried shift minutes in these two samples.

## Estimating risk across the whole trajectory

At a proposed dispatch, the [history](../../../scripts/matching-research/continuous-history.ts) supplies 19 bounded inputs, including elapsed time, planned duration, prior approvals, wait, past missed edges, unresolved exposure, scheduling flexibility and staffing conditions. Training retains snapshots for approved offers from adaptive scheduling without loss limits. The simulator supplies labels only after completing the entire path with subsequent interventions. Four regularized logistic regressions estimate whether the pool experiences any lost day-28 offer, lost day-28 meeting, access loss or repeated loss relative to ordinary service.

The score estimates the whole path conditional on an approval and the behavior used to generate training data. It can reflect losses already incurred. It does not identify the incremental effect of this proposal. No future reply, later edge, reference outcome or realized loss enters the decision. The gate screens proposals before replies are known. The effect of rejecting one cannot be inferred from forecast accuracy alone.

[Training, calibration and validation](continuous-risk.json) use 4,800, 1,600 and 1,600 separate synthetic pools, split by whole teams. Logistic fits use an L2 penalty of four. Platt calibration uses independent teams, and separate 26- and 52-week cutoffs use the 95th percentile for offer and meeting losses, 90th for access and 75th for repetition. A forecast above any cutoff vetoes outreach. These operating points are research assumptions. The comparison without the repetition check keeps the other three limits.

| Whole-path event | First approval, predicted / observed | Brier, model / comparator | Second approval, predicted / observed | Brier, model / comparator |
| --- | ---: | ---: | ---: | ---: |
| Lost offer | 19.99% / 20.97% | 0.1521 / 0.1765 | 30.50% / 31.38% | 0.2103 / 0.2340 |
| Lost meeting | 12.52% / 14.37% | 0.1167 / 0.1291 | 21.05% / 21.34% | 0.1625 / 0.1789 |
| Access loss | 21.68% / 23.11% | 0.1646 / 0.1885 | 33.79% / 34.52% | 0.2218 / 0.2426 |
| Repeated loss | 11.03% / 12.72% | 0.1040 / 0.1117 | 18.24% / 19.46% | 0.1487 / 0.1584 |

Validation scores each pool once per approval position. There were 1,030 first approvals and 478 second approvals. Smaller Brier scores indicate lower mean squared probability error. The first three comparators sum Experiment 17 charges to that point, capped at one. Those charges were designed as limits. The earlier model had no repeat outcome, so its comparator here is the training event frequency across approved checkpoints. The new model improved all eight scores but underestimated all eight event rates on these validation paths.

Each sample's `onPolicy` section also checks predictions on paths actually selected under each rule before workload matching. At first approval, the trajectory rule predicted 9.02% repeat risk versus 6.86% observed in the standard sample and 11.78% versus 13.46% in the annual sample. Under combined pressure the corresponding figures were 1.18% versus 1.83%, then 1.25% versus 2.10% in replication. The operating point transferred poorly. In those two samples, omitting the repeat check resulted in the same number of risk refusals and the same workload-matched outcomes.

### Individual safeguard and pressure follow-up

The additional safeguard (`protectedPath`) declines a proposal if a still-unserved person had a prior eligible edge to a proposed participant and that person has a single window, missed at least two eligible weeks or was already exposed by an approval. The prior edge must still connect active people without a recorded pair failure. A real offer clears this pending exposure. Earlier compatibility cannot authorize a new introduction. This rule blocked 6,989 proposals in the two standard samples and allowed zero flagged exposures. A new entrant can still lose an opportunity through a future connection that was invisible at dispatch.

After observing the weak pressure results, we added **one secondary test**. In the [fresh pressure sample](continuous-stressHoldout.json), `pressurePath` keeps all fitted probabilities and the other three thresholds. It takes the same 75th percentile from 278 approvals in 312 stressed 26-week calibration pools. This moves the repeat cutoff from 16.24% to 2.79%. Only one such calibration pool experienced the event. The percentile uses predicted scores and provides no independent proof of calibration.

At 69,016 outreach minutes, the new cutoff produced 20 repeated losses, equal to the original trajectory rule and four above the previous scheduler. Day-28 meetings for later arrivals fell to 25,921 from 25,937 for trajectory and 25,967 for the previous scheduler. At 3,579,399 combined minutes, the respective repeat counts were 21, 18 and 11. Keep the previous scheduler as the pressure comparator. The sparse events and variation across team orders leave the size and direction of a pressure effect uncertain.

## Earlier matching algorithms

The [earlier-policy replay](continuous-controls.json) covers the first 256 standard pools, with 19,187 measured admissions. All use zero outreach minutes and the same base roster. Ordinary introductions and review transfers vary, so this table is separate from the equal-total-time comparison. Repeated losses here also use immediate recovery as the reference, which gives it zero by construction.

| Algorithm | People met by day 28 | Later arrivals met | Repeated loss | Pair reviews | Completed pairs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Reciprocal product | 3,555 | 2,985 | 2,453 | 19,580 | 4,175 |
| Hybrid | 2,759 | 2,181 | 126 | 20,067 | 3,959 |
| Dynamic | 2,736 | 2,155 | 81 | 20,092 | 3,944 |
| Uncertainty | 2,741 | 2,158 | 55 | 20,065 | 3,957 |
| Two withdrawals | 2,735 | 2,152 | 46 | 20,072 | 3,954 |
| Proactive access | 2,735 | 2,152 | 46 | 20,072 | 3,954 |
| Stacked outcomes | 2,746 | 2,164 | 42 | 20,058 | 3,953 |
| Selected outcomes and safeguards | 2,741 | 2,159 | 22 | 20,053 | 3,956 |
| Protected opening | 2,775 | 2,190 | 25 | 20,117 | 3,966 |
| Adaptive risk budget | 2,761 | 2,179 | 7 | 20,099 | 3,959 |
| Individual obligations | 2,765 | 2,183 | 0 | 20,100 | 3,963 |
| Immediate recovery | 2,765 | 2,183 | 0 | 20,101 | 3,963 |

The reciprocal product achieved the highest meeting count here but omitted 10,487 people from weekly reference batches, counting each week separately. The newer outreach rules preserve the original introductions at the time of intervention. Their remaining issue is the later sequence of opportunities.

## Next experiment

Estimate the change in each affected person's risk by replaying alternative future paths with and without a proposed intervention, using only information available at dispatch. Choose workload coverage prospectively. Require evidence that any reduction in repeated losses also preserves later arrivals' day-28 access. Keep a separate test for high disruption, incomplete follow-up, real reviewer availability and the cost of interrupting other work.

[Experiment 19](counterfactual.md) tests individual counterfactual risk, a stricter limit for older recovery requests and a reviewer budget set before intake.

## Reproduce and verify

Use the repository's Node and pnpm versions with the lockfile installed. The saved results are deterministic. The model command reads the previous research artifacts. The decision commands then read the checked-in model. Each command runs independent team groups in parallel.

```sh
pnpm exec tsx scripts/matching-research/benchmark-continuous-risk.ts |
  cmp - resources/docs/matching-research/continuous-risk.json
pnpm exec tsx scripts/matching-research/benchmark-continuous-controls.ts |
  cmp - resources/docs/matching-research/continuous-controls.json
for panel in standard replication busy annual pressure stressReplication stressHoldout
do
  pnpm exec tsx scripts/matching-research/benchmark-continuous.ts "$panel" |
    cmp - "resources/docs/matching-research/continuous-$panel.json" || exit 1
done
pnpm test tests/matching-continuous*.test.ts tests/matching-shared-audit.test.ts
pnpm typecheck
```
