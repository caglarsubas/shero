# Experiment 20 · The cost of a recovery request before anyone replies

[Research index](README.md) · [Individual risk](counterfactual.md) · [Paired replay](../../../scripts/matching-research/proposal-pairs.ts) · [Decision rule](../../../scripts/matching-research/proposal-model.ts) · [Model validation](proposal-fit.json) · [Selection audit](proposal-selection.json) · [Reproduce](#reproduce-and-verify)

## Decision

**Keep Experiment 19’s deadline rule as the offline comparison policy.** Counting the effects of unanswered and declined requests improves our understanding of the shared queue. Using those estimates to choose partners and withhold outreach failed to preserve access for later arrivals.

Across two standard samples of 4,096 synthetic pools in total, each policy used **47,513 minutes** of reviewer time for outreach. The new rule reduced the number of people missing at least two weekly offers from **150 to 136** and recovered **208 overdue claims instead of 192**. But **163 fewer later arrivals received an offer and 68 fewer met by day 28**. Six fewer pairs met overall. In the first sample repeated losses increased by 12. In the replication they fell by 26.

We required fewer repeated losses with **no reduction** in any of four outcomes, measured separately against each comparator. These were timely offers to later arrivals, timely meetings for later arrivals, completed pairs and recovery of the exact overdue claims. The new rule failed this joint test against Experiment 19 in **all 32 assignments of reviewer time in each standard sample**. The 32 assignments reuse each sample. They test sensitivity to staffing choices and cannot be counted as independent replications.

This is offline research. No member data, messages, bookings or live eligibility changes were involved.

## What happens before approval

[Experiment 19](counterfactual.md) learned from approved requests. A request can change other people’s prospects much earlier. For example, a request sent on Monday can take the last available reviewer minutes and receive no reply. Even refusing work for lack of time increments the pool’s priority for a future shift.

1. Run [continuous intake](../../../scripts/matching-research/continuous-world.ts) with four pools sharing a reviewer. Each pool begins with 12 entrants and admits up to three more weekly, with at most 40 enrolled at once. Keep arrivals, readiness renewals, withdrawals, calendar disruptions, possible replies and cancellations fixed between runs.
2. Follow the previous deadline rule. For the next claimant with eligible options, capture every permitted partner, including alternatives that the old statistical screen would reject. At most one claimant per pool per week reaches this step. This study does not estimate the effect of changing claimant order.
3. Replay the full team twice for each option. Submit that proposal before staffing on one path. Omit the request for this pool this week on the other. Verify the identical history up to the decision, then let the usual scheduler and policy respond to the changed queue for the remainder of the run. Only the simulated labeling step can override a statistical veto on the focal request. Consent, eligibility, verification, withdrawal and reviewer limits still apply.
4. Compare the same people across both paths, including entrants who arrive after the decision. A **repeated loss** means missing offers from two distinct weeks of ordinary service (`firstDispatch`) before meeting. Any substitute offer that week counts. A later offer ends the wait without erasing the earlier losses. A repeat is added when it occurs only on the submission path.
5. **Later arrivals** join after the initial intake. A timely first offer or meeting occurs in the first four weekly decisions from arrival. **Recovered** means an escalated claim still open under ordinary service because of absence or no eligible partner received an offer on the tested path. The member, opening week and reason must all match. This outcome is separate from how many people with repeated losses are still waiting.

The [validation sample](proposal-fit.json) contained 9,513 decisions and 5,717 alternative partners. The previous rule submitted 6,450 of the chosen proposals. The table shows what happened when we simulated submitting **each** candidate, including those the rule would have skipped. An access event means at least one affected person lost a timely offer or meeting compared with skipping. In the other pools we track later arrivals and members with a single scheduling window.

| Outcome of submission | Proposals | Future entrant lost access in this pool | Access lost in another pool |
| --- | ---: | ---: | ---: |
| Approved | 1,582 | 351 | 151 |
| Declined before cutoff | 1,078 | 25 | 42 |
| Incomplete without a late reply or timely decline | 9,704 | 201 | 474 |
| Late reply | 1,059 | 24 | 55 |
| Availability expired | 128 | 5 | 9 |
| Unreviewed | 1 | 0 | 0 |
| No reviewer capacity | 1,678 | 1 | 38 |
| **Total** | **15,230** | **607** | **769** |

**256 of 607** comparisons with lost access for a future entrant and **618 of 769** with lost access in another pool had no approval. A single person can be affected by several proposed changes. These counts describe comparisons. The policy results below count each affected person once per outcome.

## Probability estimates and selection

The [decision inputs](../../../scripts/matching-research/proposal-state.ts) contain 22 shared features from Experiment 19 plus 16 covering current staffing, remaining minutes, prior workload refusals, urgency, past exposure and earlier model scores. Only opening staffing, the available balance and past refusal counts are available from the [shared desk](../../../scripts/matching-research/shared-desk.ts). The algorithm cannot see who else will submit this week, future arrivals, replies, approvals or simulated counterfactual outcomes. The disruption regime and planned duration are known in this simulation.

The [fit](../../../scripts/matching-research/proposal-fit.ts) uses 13 logistic regressions with an L2 penalty of five and separate Platt calibration. They predict approval, added repeats and lost access in three groups, and increases and decreases in three team totals. The groups are current and future entrants in the focal pool and people in the other three pools. Current and other-pool access concerns later arrivals or people with a single window. The totals are timely later meetings, completed pairs and overdue recoveries. Risk estimates for the other pools do not identify the people affected.

Training, calibration and validation used 3,072, 1,024 and 1,024 disjoint pools with 46,933, 15,948 and 15,230 candidate comparisons. A quarter of teams ran for 52 weeks, the rest for 26. Half had an advance spending allowance. The model distinguishes ordinary staffing, busy staffing, combined pressure, annual runs without pressure and annual pressure. All samples split at the four-pool team level.

| Validation event | Predicted | Observed | Brier score | Constant training rate Brier |
| --- | ---: | ---: | ---: | ---: |
| Approval | 9.973% | 10.387% | 0.089630 | 0.093088 |
| Future entrant loses access | 4.214% | 3.986% | 0.037585 | 0.038269 |
| Access lost in another pool | 4.628% | 5.049% | 0.044583 | 0.048016 |
| Future entrant incurs added repeat | 0.874% | 0.703% | 0.006872 | 0.006977 |
| Fewer completed pairs | 2.366% | 1.957% | 0.019213 | 0.019185 |
| Fewer overdue recoveries | 0.370% | 0.946% | 0.009384 | 0.009366 |

Lower Brier scores mean smaller squared probability errors. Multiplying the old conditional estimate by the new approval probability assumes no effects without approval. It predicted only 1.864% future access loss and scored 0.038261. For future repeats that shortcut did slightly better at 0.006845. Only two validation proposals added a repeat in another pool. There is little evidence to support that prediction.

### Decision variants

All variants keep the four individual and future-entry vetoes of `deadlineReserve`. The [recovery queue](../../../scripts/matching-research/renewal.ts) chooses the claimant. Alternative rankings can only change the partner for that claimant. They cannot authorize contact or close an obligation.

- **Access screen** adds separate limits for access losses and added repeats. Each score sums estimated probabilities across the three groups, capped at one. This sum uses the union bound without assuming independence. Estimation error can still understate risk. Limits are the 95th and 92nd percentiles respectively among affordable calibration options passing the old rule, by regime. Partner order stays unchanged among permitted options.
- **Balanced** also vetoes excess risk of fewer pairs and fewer overdue recoveries, each at the 95th percentile. Within the existing high-benefit priority band and then the remaining band it ranks partners by twice the net probability of gaining pairs, plus 1.5 times that for later meetings and twice that for recoveries (four times when due), less both risk sums. Each net probability is the probability of an increase minus that of a decrease. It says nothing about the size of the change.
- **Recalibrated** is the primary comparison. It adjusts the log odds of each forecast separately by regime using only submissions selected by the balanced rule on a new 256 teams. The 5,590 requests included 563 approvals. Corrections shrink toward zero with penalty 12 and are bounded at ±1.5. The numerical limits and weights are experimental choices. They establish no individual guarantee.

### A failed correction and a fresh audit

Keeping the original numerical cutoffs after adjusting predictions (`fixedCutoffs`) would have blocked 998 of 1,475 previously selected standard requests on recovery risk alone. On 256 separate teams, **50 submitted no requests**, including 48 of 96 standard teams. We retained these teams in the coverage audit. The fixed-cutoff variant remains in the full deployment and advance allowance reports. In both standard decision samples it spent zero minutes under the advance allowance.

Before running the decision comparisons, we changed how the two single-event percentiles move after calibration. We applied the same monotone odds adjustment to each corresponding cutoff. In standard conditions the completed-pair risk limit moved from 4.272% to 3.862% and the recovery loss limit from 0.483% to 1.458%. This preserves the percentile and permits a higher numerical recovery risk. The composite repeat and access ceilings and all prior vetoes stayed fixed.

In a [fresh audit](proposal-selection.json) all 256 teams submitted requests. Both sets of forecasts below use exactly the same 5,508 selected submissions, including 547 approvals.

| Event | Before | Adjusted | Observed | Brier before → adjusted |
| --- | ---: | ---: | ---: | ---: |
| Future access loss | 3.059% | 2.775% | 2.832% | 0.027448 → 0.027548 |
| Access lost in another pool | 2.440% | 2.419% | 1.906% | 0.018141 → 0.018049 |
| Fewer completed pairs | 1.783% | 1.334% | 2.233% | 0.021569 → 0.021602 |
| Fewer overdue recoveries | 0.314% | 0.528% | 1.852% | 0.018355 → 0.018292 |

The average estimate for future access moved closer to the observed rate while its Brier score worsened. The average also hides opposite errors. For the 1,516 standard submissions the corrected forecast was 2.04% against 3.23% observed. For 545 annual pressure submissions it was 4.61% against 2.57% observed.

Recovery risk remained substantially understated. Just 18 teams accounted for all 102 comparisons with fewer recoveries, and **four teams contributed 80**. Repeated interventions make those comparisons highly dependent.

## Benchmark at equal reviewer time

Six fresh samples contain 10,240 pools. Four pools share a reviewer for 26 or 52 weeks and eight more weeks of ordinary matching. Admissions continue during follow-up. Everyone who joins during outreach stays in the denominator even after withdrawal. We separately audit later entrants in follow-up and omit incomplete windows from deadline measures. Pair totals include all meetings through follow-up.

We ran all 18 earlier outreach policies from the [continuous](continuous.md) and [individual](counterfactual.md) benchmarks, plus Experiment 18’s pressure-specific rule only in its supported 26-week pressure setting. That rule rejects an annual horizon. The annual pressure comparison retains the general trajectory model. Ordinary service has zero outreach cost and by definition no repeated losses relative to itself. It remains the reference for all policies.

The [workload calculation](../../../scripts/matching-research/continuous-workload.ts) finds the largest common positive change in actual minutes over ordinary service, up to the cheapest full deployment in each block of 32 teams. It uses only costs and a seeded ordering. Each selected team uses the policy throughout. Every other team retains ordinary service. We charge setup, outreach and verification, with no charge for unused capacity. The tables use the first ordering unless stated otherwise.

Equal realized work is a retrospective comparison. Time depends partly on replies and outcomes, and different teams may receive each policy. We therefore also compare the same teams at exact cost, count time for ordinary pair reviews and test an allowance set before any replies.

### Standard samples

The [initial sample](proposal-standard.json) and [replication](proposal-replication.json) contain 307,891 entrants during outreach, including 258,739 later arrivals and 153,775 people with one scheduling window. These groups overlap. Across both samples ordinary service gave 138,040 later arrivals a timely offer and 34,484 a timely meeting. It left 21,387 escalated claims open for the reasons defined above.

| Policy at 47,513 minutes | Teams using policy / 1,024 | Repeated loss | Still waiting after repeat | Later offered | Later met | One-window met | Pairs | Recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Shared reviewer | 714 | 261 | 126 | 139,013 | 34,759 | 14,251 | 63,187 | 237 |
| Whole trajectory | 716 | 185 | 83 | 138,879 | 34,721 | 14,268 | 63,163 | 208 |
| Individual risk | 602 | 157 | 73 | 139,153 | 34,791 | 14,274 | 63,179 | 191 |
| Individual with deadline reserve | 693 | 150 | 75 | 139,279 | 34,843 | 14,311 | 63,168 | 192 |
| Access screen | 777 | 129 | 60 | 139,164 | 34,800 | 14,306 | 63,169 | 210 |
| Balanced | 780 | 128 | 57 | 139,079 | 34,773 | 14,296 | 63,173 | 212 |
| **Recalibrated** | **762** | **136** | **60** | **139,116** | **34,775** | **14,299** | **63,162** | **208** |

Compared with the deadline reserve, **62 people avoided a repeat and 48 newly experienced one**. Among later arrivals, 412 gained a timely offer and 575 lost one. **155 gained a timely meeting and 223 lost one**. Of the overdue claims, 71 gained recovery and 55 lost it. These groups can overlap. Comparing individual changes prevents the net improvement in recoveries from hiding lost claims.

The simpler access screen did better than the recalibrated rule on all five headline measures here. It still reached 43 fewer later arrivals with a meeting than the deadline reserve. In the recalibrated arm the old individual and future-entry limits accounted for 5,347 final rejections, and the new repeat ceiling accounted for 814. None of the remaining limits was the first recorded reason for a final rejection. These counters exclude partner alternatives rejected during ranking.

### Effects across settings

The six samples include 982,762 people during outreach and 179,374 more in follow-up. Each change below is the recalibrated rule minus the deadline reserve on the first ordering. A negative number in the repeats column means fewer people experienced a repeated loss. The last column counts orderings meeting all five conditions against that comparator.

| Sample | Pools | Minutes | Repeats | Later offered | Later met | One-window met | Pairs | Recovered | Pass / 32 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](proposal-standard.json) | 2,048 | 24,273 | +12 | −60 | −22 | −1 | +5 | +26 | 0 |
| [Replication](proposal-replication.json) | 2,048 | 23,240 | −26 | −103 | −46 | −11 | −11 | −10 | 0 |
| [Busy](proposal-busy.json) | 1,024 | 11,295 | −4 | −36 | −11 | +3 | 0 | +10 | 0 |
| [Pressure](proposal-pressure.json) | 2,048 | 35,057 | −1 | −36 | −8 | −3 | −3 | +5 | 1 |
| [Annual](proposal-annual.json) | 2,048 | 65,077 | −99 | −173 | −63 | −10 | 0 | +7 | 0 |
| [Annual pressure](proposal-annualPressure.json) | 1,024 | 36,775 | 0 | −65 | −1 | −1 | +3 | +7 | 0 |

The new policy reached fewer later arrivals with both an offer and a meeting in **all six first assignments**. Its largest reduction in repeats was over 52 weeks, from 313 to 214. Across all 32 orderings of those annual teams, the reduction ranged from 78 to 131, while the drop in timely later meetings ranged from 14 to 70. In the first ordering, 288 later arrivals gained a timely meeting and 351 lost one.

The next table compares the same rule against the earlier shared scheduler and whole-trajectory model. Each entry gives the change in people with a repeated loss, then the change in later arrivals who met. The pass counts still apply all five conditions.

| Sample | Shared · repeats / meetings | Pass / 32 | Trajectory · repeats / meetings | Pass / 32 |
| --- | ---: | ---: | ---: | ---: |
| Standard | −57 / +29 | 16 | −26 / +51 | 22 |
| Replication | −68 / −13 | 0 | −23 / +3 | 6 |
| Busy | −38 / −23 | 0 | −35 / −13 | 0 |
| Pressure | 0 / +35 | 5 | −5 / +14 | 5 |
| Annual | −321 / −54 | 2 | −190 / +51 | 4 |
| Annual pressure | −6 / +8 | 9 | −8 / +28 | 27 |

### Does the comparison survive changes in staffing?

**Same teams at equal minutes.** Within each block we kept the maximum number of [identical teams](../../../scripts/matching-research/counterfactual-work.ts) with exactly equal total work for each pair of policies. The others received ordinary service. With the deadline reserve comparison, the standard outreach test could keep only 412 of 1,024 teams. The direction of both the repeat and meeting differences reversed. For the annual outreach comparison just 15 of 512 teams could be retained. Neither pressure sample admitted an identical-team comparison at positive outreach minutes against the trajectory rule.

| Standard samples · deadline reserve → recalibrated | Teams | Minutes | Repeated loss | Later offered | Later met | Pairs | Recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Outreach · separate selection | varies | 47,513 | 150 → 136 | 139,279 → 139,116 | 34,843 → 34,775 | 63,168 → 63,162 | 192 → 208 |
| Outreach · same teams | 412 | 25,672 | 60 → 83 | 138,614 → 138,645 | 34,603 → 34,622 | 63,050 → 63,070 | 104 → 121 |
| Combined · separate selection | varies | 4,866,998 | 132 → 126 | 139,224 → 139,079 | 34,787 → 34,732 | 63,131 → 63,136 | 191 → 202 |
| Combined · same teams | 723 | 4,864,590 | 153 → 125 | 139,139 → 139,054 | 34,813 → 34,727 | 63,176 → 63,117 | 191 → 194 |

The combined calculation adds 15 illustrative reviewer minutes per offered pair, including unsuccessful offers. It matches total time and allows different amounts of outreach. These analyses are retrospective. None of these four comparisons met all five conditions.

**Allowance set in advance.** Each team started with 12 minutes and received two more per outreach week. The three shifts, weekly cap and rolling four-week cap still applied, with unused time carried forward. This matches the allowance on the same teams. Actual use varies.

| Sample and policy | Used / allowed minutes | Repeated loss | Later offered | Later met | Pairs | Recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Standard · shared | 55,956 / 65,536 | 330 | 139,290 | 34,861 | 63,214 | 266 |
| Standard · trajectory | 55,887 / 65,536 | 246 | 139,081 | 34,782 | 63,196 | 247 |
| Standard · deadline reserve | 55,802 / 65,536 | 204 | 139,511 | 34,887 | 63,192 | 212 |
| Standard · recalibrated | 50,354 / 65,536 | 115 | 139,045 | 34,751 | 63,191 | 209 |
| Annual · shared | 56,405 / 59,392 | 554 | 124,545 | 31,016 | 53,659 | 150 |
| Annual · trajectory | 56,531 / 59,392 | 406 | 124,325 | 30,921 | 53,679 | 143 |
| Annual · deadline reserve | 56,395 / 59,392 | 332 | 124,809 | 31,030 | 53,613 | 138 |
| Annual · recalibrated | 52,435 / 59,392 | 165 | 124,452 | 30,935 | 53,629 | 134 |
| Annual pressure · shared | 28,278 / 29,696 | 10 | 70,359 | 12,918 | 16,164 | 12 |
| Annual pressure · trajectory | 28,377 / 29,696 | 16 | 70,351 | 12,915 | 16,186 | 15 |
| Annual pressure · deadline reserve | 28,345 / 29,696 | 7 | 70,431 | 12,890 | 16,135 | 18 |
| Annual pressure · recalibrated | 18,194 / 29,696 | 1 | 70,205 | 12,862 | 16,140 | 27 |

A smaller repeat count can reflect fewer interventions. In the two standard samples the recalibrated rule used 5,448 fewer minutes than the deadline reserve. Under annual pressure it used 10,151 fewer minutes. All 256 teams in that setting received some outreach, but only 209 had an approval under the new rule compared with 241 under the deadline reserve. Fewer later arrivals met under the new rule in every setting shown with an advance allowance.

## Next experiment

Test whether **reserving time explicitly for later arrivals** can preserve their access while helping people with existing claims. Use the same teams and the same spending schedule set before intake. Compare a fixed reservation with releasing unused time at the final staffed shift. Include a version of the simpler access screen that retains the previous partner order. Track who lost a timely opportunity, how much time went unused, and whether the same overdue claims were served. Keep the five outcome requirements and report single-window outcomes separately.

For estimation, fit and evaluate with whole teams as the unit of resampling. Test whether limiting the influence of many comparisons involving the same unresolved claim improves recovery forecasts. Confirm performance on independent annual teams before using a forecast to deny a request.

[Experiment 21](arrival.md) tests the fixed reservation and two release schedules, fits risk corrections with equal weight per team and compares all three policies at equal realized workload, including a separate check on identical teams where feasible.

## Reproduce and verify

Use the repository’s Node and pnpm versions with dependencies installed from the lockfile. The [model fitter](../../../scripts/matching-research/benchmark-proposal-fit.ts) generates its own paired comparisons. The [selection replay](../../../scripts/matching-research/benchmark-proposal-selection.ts) loads the fitted model. The [benchmark](../../../scripts/matching-research/benchmark-proposal.ts) reads both artifacts and runs the [policies](../../../scripts/matching-research/proposal-panels.ts) on fresh teams. The commands use parallel workers and can take several minutes each. Run them in sequence.

```sh
pnpm exec tsx scripts/matching-research/benchmark-proposal-fit.ts |
  cmp - resources/docs/matching-research/proposal-fit.json
pnpm exec tsx scripts/matching-research/benchmark-proposal-selection.ts |
  cmp - resources/docs/matching-research/proposal-selection.json
for panel in standard replication busy pressure annual annualPressure
do
  pnpm exec tsx scripts/matching-research/benchmark-proposal.ts "$panel" |
    cmp - "resources/docs/matching-research/proposal-$panel.json" || exit 1
done
pnpm test tests/matching-proposal*.test.ts
pnpm typecheck
pnpm exec biome lint scripts/matching-research tests/matching-*.test.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.test.ts
```

The [decision tests](../../../tests/matching-proposal.test.ts) check timing, eligibility, effects outside the pool, calibration, priority and equivalence to the previous rule when new limits are disabled. The [benchmark tests](../../../tests/matching-proposal-benchmark.test.ts) cover split isolation, coverage, approvals, exact work, individual switches and a new 128-pool replay. Each report contains full policy counts, advance allowances, both workload definitions, same-team feasibility and ranges over 32 assignment orders. The reported standard errors use paired block differences for the first ordering. They do not capture uncertainty in model fitting or the choice of simulator.
