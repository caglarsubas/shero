# Experiment 33 · Can we predict first-offer losses for future arrivals?

**24 December 2026 UTC · Synthetic study · Keep the reviewed assignments**

**Keep Experiment 32's safeguards and retain the original partner.** Allowing the risk estimate to vary by staffing and intake brought the predicted number of losses closer to the observed count when comparing two open alternatives. It widened the shortfall when comparing a qualified alternative with keeping the original partner. Neither comparison showed a clear improvement in prediction error. Under the existing protections, both rules retained every assignment at equal reviewer time.

The separate annual sample found **nine teams with two qualified partners**. Their original arrival schedules revealed no future losses between these partners. Sixteen new schedules per team revealed 13 loss cases in 288 comparisons, concentrated on two teams. In the equal-workload benchmark both guarded rules recorded 309 people with repeated losses and 406 recovered claims on 2,560 teams at 179,455 outreach minutes each.

[Research index](README.md) · [Experiment 32](loss.md) · [Model and validation](intake-fit.json) · [Additional arrival paths](intake-redraw.json) · [Equal workload](intake-work.json) · [Reproduction](#reproduce-and-verify)

## What the experiment measures

For the same claimant and funded reviewer slot, would choosing partner A over B delay or remove the first timely offer of **anyone arriving after the decision**? Would choosing A over the original partner do so? The distinction matters. A comparison of two replacements can look harmless when both would disadvantage the same person relative to retaining the original.

The [simulation](../../../scripts/matching-research/intake-sample.ts) holds the decision history, original claimant, other assignments, staffing, reservations and dispatch order fixed. It changes one partner and lets subsequent events evolve. The [replay](../../../scripts/matching-research/slot-replay.ts) keeps the eligibility, comparability and claimant protections. An **open** alternative is still inside its deadline. A **qualified** alternative also passes the [Experiment 29 forecasts](immediate.md). Both are evaluated before the additional first-offer safeguards. An expired option cannot become a target or a choice.

- Join a person by pool and stable admission within each path. Compare the first offer during the four weekly openings starting at admission. A later offer within the window counts as a delay. Moving outside the window or receiving no offer counts as a miss. Later recovery does not erase a loss.
- Count a directional case once if at least one future arrival loses on the original path or on either of two paths with subsequent intake capped at one or five people per pool per week. Require an identical visible state through dispatch. Each path uses the same future for the two actions being compared. No attempt is made to identify the same future person across different intake paths.
- Report the original path separately. Count both directions for A vs B, and only the substitution direction against retaining. A loss in either direction may affect several people. Neither the number of directions nor the number of simulated futures measures the number of independent teams.
- An **existing** member arrived by dispatch. A **later** member entered after the initial cohort and may already be waiting at dispatch. **Single-window** refers to schedule flexibility and can overlap either group.

The inputs are fictional and structured. No real member text, audio, images or identity data enter this experiment. The [input review](loss.md#what-enters-the-model) describes where confirmed facts, speech recognition and photo display appear elsewhere.

## Separate teams for calibration, evidence and testing

Each reviewer team covers four pools. Each pool starts with 12 people and holds up to 40 concurrent enrollments. Steady intake allows up to three per week. Variable intake draws a cap of one or five per pool each week. Five settings cross with both intake types. Standard and reduced staffing run for 26 active weeks. The pressure scenario adds tighter schedules and more correlated disruptions to reduced staffing. Annual panels run for 52 weeks with standard staffing or reduced staffing under pressure. All include eight follow-up weeks.

| Split | First pool | Teams | All slots | ≥2 open | ≥2 qualified | Replayed slots | Teams replayed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Calibration | 1,800,000 | 7,680 | 5,894 | 332 | 4 | 1,147 | 1,035 |
| Evidence | 1,840,000 | 2,560 | 2,001 | 106 | 3 | 78 | 77 |
| Validation | 1,860,000 | 5,120 | 3,988 | 221 | 1 | 1,840 | 1,533 |
| Annual challenge | 1,900,000 | 8,192 | 10,337 | 322 | 9 | 9 | 9 |

The [sampling rule](../../../scripts/matching-research/intake-data.ts) uses the menu visible at dispatch. Calibration includes all slots with multiple open alternatives, all with a qualified partner and a deterministic one-in-four sample of the remaining single-open slots. Weight those sampled slots by four. This gives 2,310 directional observations with 105 losses, equivalent to 4,050 weighted observations with 207 weighted losses. Weighting increases representation, never the number of independent cases.

Freeze coefficients before the evidence check. Freeze the entire rule before examining validation outcomes. The evidence split takes every slot with a qualified alternative. The untouched validation split takes **every open slot**, without sampling weights. The separate annual challenge screens for multiple qualified partners under variable intake. This was a promising setting in Experiment 32. Its results stay separate from validation, fitting, approval and the six workload panels. The four stages and the workload panels cover 104,448 distinct synthetic pools.

## How recalibration works

The [model](../../../scripts/matching-research/intake-model.ts) begins with Experiment 32's frozen directional future-loss probability. Fit two ridge logistic regressions with penalty four and unpenalized intercepts. The first predicts the event on any of the three paths. The second estimates how often such an event appears on the original path, conditional on it occurring. Multiply the two for the original-path forecast. Only the first forecast enters the rule.

1. **Pooled calibration** uses the previous log odds, whether the comparison is between replacements, whether several alternatives are open, whether the compared alternatives qualify and the interaction of qualification with comparison type. Constrain the slope on the earlier log odds to be nonnegative for the three-path prediction.
2. **Conditional calibration** also uses reduced staffing, pressure, annual duration and variable intake, plus deviations for each of the ten settings and intake combinations. Allow these effects to differ between partner comparisons and comparisons against retaining. Regularization shrinks sparse estimates toward the shared fit. The prior score already reflects the dispatch context. The pooled control tests whether the added distinctions help beyond recalibration alone.

The [decision rule](../../../scripts/matching-research/intake-rule.ts) changes only the future component of the [existing comparison](../../../scripts/matching-research/loss-rule.ts). It leaves individual and existing-team risks unchanged. For each qualified option, compare against retaining and every other qualified alternative. On each comparison add future risk to the larger of the existing-team estimate and the sum of individual risks, capped at one. Take the worst value for each limit. These estimates guide decisions and carry uncertainty.

Keep the 1% individual, 1% future, 5% total first-offer, 5% immediate claimant and 10% harm ceilings, and the 1% minimum protected gain. Rank passing options by the largest fraction of the individual, future and total first-offer limits, then by lower total risk, higher protected gain and original order.

The first option to clear the limits must also pass [independent evidence checks](../../../scripts/matching-research/slot-model.ts) in its exact prior approval group **and** intake regime. Evidence cannot transfer between steady and variable intake. Require at least 30 teams, one-sided 95% harm upper bound at most 10%, lower win bound above 50% among decisive outcomes, zero first-offer losses and upper first-loss bound at most 5%. That last requirement needs at least 59 teams with no losses. A veto ends consideration. Each team may switch at most once.

Of 81 qualified alternatives in the evidence split, the individual ceiling rejected 39. The unchanged future ceiling applied to the recalibrated estimates rejected the remaining 42. Experiment 32 rejected 41 of those on future risk and one on immediate claimant risk. Neither rule produced a candidate for approval. There are **no authorized groups**.

## Untouched validation

The 5,120 teams produced 221 slots with multiple open alternatives, but only one with several qualified alternatives. The tables show observed future-loss cases and the sum of predicted probabilities. Qualified rows are subsets of the open rows.

| Comparison | Cases | Teams | Observed | E32 | Pooled | Conditional | Involving a future single-window member |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Open A vs B | 542 | 219 | 25 | 11.70 | 20.44 | 18.52 | 14 |
| Qualified A vs B | 2 | 1 | 0 | 0.02 | 0.05 | 0.03 | 0 |
| Open vs retain | 2,086 | 1,533 | 143 | 132.43 | 110.01 | 108.98 | 92 |
| Qualified vs retain | 160 | 155 | 14 | 7.44 | 6.83 | 6.74 | 6 |

Of 25 partner comparisons with future losses, 14 involved a future member with a single window. The 25 came from 15 teams. Conditional calibration closed part of the gap from 11.70 predicted to 18.52, while simpler pooled calibration predicted 20.44. On the original path alone there were 13 losses against forecasts of 7.15, 12.99 and 11.68 respectively. When a qualified alternative was compared with retaining the original partner, conditional calibration predicted only 6.74 of 14 three-path loss cases.

### Where predictions miss

The first six numeric columns describe comparisons between open alternatives across 219 teams. The last column shows a separate comparison of each qualified option against retaining. A dash means no such observations.

| Setting and intake | Teams | Cases | Observed | E32 | Pooled | Conditional | Qualified vs retain, observed / cases |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Standard, steady | 30 | 80 | 2 | 2.31 | 3.74 | 2.12 | — |
| Standard, variable | 17 | 38 | 0 | 1.02 | 1.67 | 1.35 | — |
| Reduced staffing, steady | 33 | 82 | 5 | 1.67 | 3.13 | 2.90 | 2 / 11 |
| Reduced staffing, variable | 22 | 52 | 2 | 1.13 | 2.08 | 4.48 | 1 / 4 |
| Reduced under pressure, steady | 17 | 38 | 4 | 0.26 | 0.78 | 0.45 | 0 / 22 |
| Reduced under pressure, variable | 19 | 52 | 7 | 0.39 | 1.11 | 1.15 | 1 / 25 |
| Annual, steady | 29 | 72 | 2 | 2.75 | 3.84 | 1.89 | 2 / 27 |
| Annual, variable | 16 | 36 | 1 | 1.39 | 1.98 | 2.77 | 3 / 16 |
| Annual under pressure, steady | 17 | 42 | 1 | 0.35 | 0.95 | 0.57 | 1 / 31 |
| Annual under pressure, variable | 19 | 50 | 1 | 0.43 | 1.17 | 0.85 | 4 / 24 |

With 26 weeks of reduced staffing under pressure, the two intake groups together had **11 losses in 90 directions** against a conditional expectation of 1.59, computed before rounding the two rows. With reduced staffing and variable intake outside that pressure scenario, the model expected 4.48 and observed two. The error changes direction across conditions. The groups are small and their outcomes correlated.

### Prediction error and the decision threshold

Lower Brier scores mean lower average squared probability error. Differences subtract the comparison model's score from the conditional score. Approximate 95% intervals use paired differences clustered by reviewer team. We suppress an interval below ten teams with positive outcomes. These intervals describe the frozen fit on fresh teams and omit uncertainty from refitting it.

| Comparison | E32 | Pooled | Conditional | Difference from E32 [95% interval] | Difference from pooled [95% interval] |
| --- | ---: | ---: | ---: | ---: | ---: |
| Open A vs B | 0.045042 | 0.044507 | 0.044839 | -0.000204 [-0.001417, +0.001009] | +0.000331 [-0.000491, +0.001153] |
| Qualified A vs B | 0.000095 | 0.000528 | 0.000215 | +0.000121 [sparse] | -0.000313 [sparse] |
| Open vs retain | 0.063446 | 0.063425 | 0.063378 | -0.000068 [-0.000861, +0.000726] | -0.000047 [-0.000407, +0.000312] |
| Qualified vs retain | 0.078469 | 0.079961 | 0.079142 | +0.000672 [-0.001205, +0.002550] | -0.000820 [-0.001996, +0.000357] |

None of the reported intervals excludes zero. At or below the 1% future ceiling, Experiment 32 had **7 losses in 158** open partner directions across 63 teams. Conditional calibration left only **16 directions across eight teams**, with no observed losses. Pooled calibration left none. In the overlapping 0.5% to 1.5% range the conditional model saw four losses in 84 directions. A small, selected set with zero events cannot establish safety at 1%. No qualified substitution against retaining scored at or below 1% under any model.

Before enforcing the screens the two rankings differed on 18 of the 221 validation slots. On the original path the conditional choice cost one future arrival a timely offer relative to the older choice. In the reverse comparison the older choice cost five existing members a timely offer. These are separate slot replays. The rules agreed in the only slot with multiple qualified partners. Both rejected 81 qualified options on individual risk and 79 on future risk.

## Additional qualified partners

The separate annual challenge screened **10,337 slots on 8,192 variable-intake teams**. Of 322 slots with multiple open alternatives, nine on nine different teams had two qualified partners. That gave 18 qualified A vs B directions. The original paths alone showed no future losses between those partners. Including both fixed intake caps exposed two directions with losses on one team. Experiment 32 expected 0.76, pooled calibration 0.95 and conditional calibration 1.40. Against retaining, four of 18 substitutions showed a future loss, all involving a single-window member. The conditional model expected 1.14.

Both models preferred the same qualified partner on all nine teams before applying risk limits. That choice would have affected future arrivals on two teams relative to retaining, including one on the original path. Both rules rejected 16 alternatives on individual risk and two on future risk.

### Changing only the future intake draws

The [additional replays](../../../scripts/matching-research/intake-redraw.ts) draw 16 more weekly intake sequences per team after the decision. The original and all 16 new admission schedules were distinct for each team. The visible state at dispatch and all earlier decisions must agree. The new admissions can change who interacts, withdraws, receives an offer or meets. We compare the original-path probability with each of the new paths. These observations neither update the fit nor count toward approval.

| Contrast | Directions × draws | Loss cases | Involving a single window | E32 expected | Conditional expected | E32 Brier | Conditional Brier |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Qualified A vs B | 18 × 16 | 13 | 6 | 7.42 | 16.95 | 0.041823 | 0.040789 |
| Qualified vs retain | 18 × 16 | 19 | 14 | 15.75 | 12.76 | 0.057704 | 0.059399 |

Only **two of the nine teams** produced these future losses. On synthetic team 1,920,168, choosing the first qualified option over the second disadvantaged a future arrival on seven draws. Reversing the choice cost a future arrival on three draws and an existing member on all 16. The same reviewer slot can carry risks in both directions. The 288 observations per row share only nine independent teams. They cannot establish that the conditional estimate is better or safe for other operating conditions.

## Equal workload

The [benchmark](../../../scripts/matching-research/benchmark-intake.ts) reruns the current rule and conditional calibration on the same six fresh panels, independent of all earlier splits. Both use the same admissions, readiness, cancellations, withdrawals, shift limits and potential responses. Outreach has a budget of 12 minutes plus two per active week for each team. The [funding comparison](../../../scripts/matching-research/intake-work.ts) maximizes the identical set of funded teams at exactly equal realized minutes within each of 80 blocks of 32 teams. Costs and a fixed tie order determine funding. Realized costs can depend on responses, so this is a retrospective comparison.

**Both guarded rules produced these same outcomes.** A repeat loss is a person missing at least two different weekly offers relative to [the no-outreach reference](continuous.md). The offer and meeting columns count active-period entrants. Recovery counts claims.

| Panel | Teams | Outreach minutes | Repeat losses | Recovered claims | Offered by day 28 | Met by day 28 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Standard | 512 | 26,684 | 62 | 99 | 83,796 | 21,069 |
| Repeat standard | 512 | 26,978 | 67 | 98 | 84,636 | 21,299 |
| Reduced staffing | 256 | 12,967 | 18 | 45 | 42,100 | 10,662 |
| Reduced under pressure | 512 | 29,706 | 14 | 30 | 81,795 | 14,806 |
| Annual | 512 | 55,039 | 144 | 123 | 138,356 | 34,590 |
| Annual under pressure | 256 | 28,081 | 4 | 11 | 75,810 | 14,026 |
| All | 2,560 | 179,455 | 309 | 406 | 506,493 | 116,452 |

Among 975,746 active-period entrants, 852,866 arrived later, 487,813 had one scheduling window and 426,288 met both descriptions. Repeat losses affected 303, 118 and 115 of those groups respectively. Of the 309 people with repeat losses, 129 had no subsequent offer by the end. Each rule used 888,750 pair reviews. Charging 15 minutes per pair review in addition to outreach gave identical totals of **13,510,705 minutes**. All 32 tie orders retained all 2,560 teams at 179,455 outreach minutes.

Across 2,119 slots, 123 had multiple open choices and only one had multiple qualified choices. Of 67 qualified alternatives, the new rule rejected 37 on individual risk and 30 on future risk. The first-offer audit includes 1,087,306 people with complete observation windows, including 111,560 entering in follow-up. It excludes 66,695 whose four openings were incomplete. No person's first offer changed between the guarded rules. Identical actions explain the tie. It supplies no evidence about safety after a switch.

### What changes before the safeguards?

These diagnostic comparisons each use their own matched set and identical outreach minutes within that set. Each compares the conditional choice to Experiment 32, except the last row which uses pooled calibration as its reference. Changes count teams where decisions differed **between** the rules. The forecast-only comparison made the same 63 substitutions on each side.

| Comparison | Teams | Outreach minutes | Changes of partner | Existing losses | Future losses | Earlier or new offers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All safeguards | 2,560 | 179,455 | 0 | 0 | 0 | 0 |
| Before evidence | 2,560 | 179,455 | 0 | 0 | 0 | 0 |
| Forecasts only | 2,560 | 179,470 | 0 | 0 | 0 | 0 |
| Open deadlines only | 2,557 | 179,223 | 19 | 4 | 7 | 6 |
| Pooled vs conditional, open deadlines | 2,559 | 179,339 | 3 | 0 | 0 | 0 |

When both rankings could choose freely among open alternatives, they each selected 116 replacements on the funded teams and differed on 19. Relative to Experiment 32, the conditional choice delayed one first offer and removed ten from the four-opening window across four teams. It advanced three and created three. All 11 losses affected later arrivals. Six involved a single-window member, including two who arrived after dispatch. Five losses resolved within four openings of the original offer, four remained unresolved and two lacked enough follow-up to assess recovery. Gains for others do not restore a lost opportunity.

This comparison matched outreach only. Conditional choices used one fewer pair review. Day-28 offers fell by six and meetings by two. The diagnostic illustrates the risk of removing safeguards. It does not estimate what a qualifying, approved substitution would have done.

## Recommendation

Keep the reviewed assignment and the individual and future-arrival limits. Test the pressure setting next. Generate independent 26-week reduced-staffing teams with steady and variable arrivals, then vary post-decision capacity and correlated availability as well as intake. Separate comparisons against retaining from comparisons between partners. Evaluate a conservative estimate against pooled calibration on new teams near the 1% limit. Keep any targeted sample separate from the representative test. Repeated futures cannot replace independent evidence for an approval group.

## Reproduce and verify

Run from the repository root with project dependencies and the isolated test database configured. These simulations are CPU intensive. Each command recomputes the named archive. No production inputs, external models or devices are needed.

```sh
pnpm exec tsx scripts/matching-research/benchmark-intake-fit.ts |
  cmp - resources/docs/matching-research/intake-fit.json
pnpm exec tsx scripts/matching-research/benchmark-intake.ts |
  cmp - resources/docs/matching-research/intake-work.json
pnpm exec tsx scripts/matching-research/benchmark-intake-redraw.ts |
  cmp - resources/docs/matching-research/intake-redraw.json
pnpm exec vitest run tests/matching-intake-*.test.ts
pnpm typecheck
```

The [model tests](../../../tests/matching-intake-model.test.ts) check sample separation, weighting, limits, sparse evidence and abstention. The [replay tests](../../../tests/matching-intake-replay.test.ts) check the dispatch prefix, multiple qualified choices, expired deadlines and repeated arrivals. The [benchmark tests](../../../tests/matching-intake-benchmark.test.ts) recompute a fresh block and check exact funding, loss accounting, threshold denominators and repeated-path counts.
