# Experiment 9 · Choosing forecasts and protecting later arrivals

[Research index](README.md) · [Results and selection scores](adaptive-results.json) · [Selector](../../../scripts/matching-research/outcome-selection.ts) · [Timing rules](../../../scripts/matching-research/adaptive.ts) · [Benchmark](../../../scripts/matching-research/benchmark-adaptive.ts)

**Carry an unused review forward to the first week that can use it.** In the rolling-intake simulation, this rule reached **2,728 of 16,000 people** with a meeting within 28 days. The previous fixed rule with one-window forecast protection reached **2,494**. Keeping a late reserve reached 2,655. The simpler timing rule preserved the ordinary reference places of both protected groups and used the same review budget. The stronger result came from when reviews were available. Choosing different models on its own had little effect.

All inputs, event rates and outcomes were synthetic. Real local models scored the fictional notes. These results do not demonstrate an increase in real meetings or second dates. They leave production eligibility, permissions, review and release unchanged.

[Experiment 10](staffing.md) repeats the first-opening comparison with staff absences, limited transfers and safeguards for members who lose opportunities when a review moves.

## Results with arrivals through week eight

The main comparison covers 95 policies and settings, including all 86 from [Experiment 8](multi-outcome.md). The day-28 columns count people within four weekly rounds of their own arrival. The meetings column counts pairs across the entire 11-week replay. Later arrivals and one-window members overlap. The final two columns count omissions from the ordinary three-slot reference, including reductions in staffing. These are member-week places.

| Rule | Meetings | People by day 28 | Later arrivals | One window | Both groups | Later places omitted | One-window places omitted |
|---|---:|---:|---:|---:|---:|---:|---:|
| Coverage-preserving wait order | 2,041 | 2,489 | 1,581 | 819 | 499 | 0 | 0 |
| Harmonic fit | 2,162 | 3,015 | 2,128 | 981 | 682 | 2,241 | 2,012 |
| Personalized | 2,064 | 2,546 | 1,655 | 847 | 533 | 676 | 359 |
| Hybrid | 2,042 | 2,476 | 1,579 | 824 | 499 | 94 | 54 |
| Dynamic | 2,042 | 2,486 | 1,579 | 823 | 497 | 45 | 18 |
| Proactive | 2,042 | 2,491 | 1,582 | 823 | 501 | 0 | 0 |
| Previous combined model, fixed with one-window floor | 2,045 | 2,494 | 1,584 | 823 | 502 | 1 | 0 |
| Previous combined model, earlier reviews | 1,974 | 2,466 | 1,548 | 814 | 490 | 1,133 | 474 |
| Previous combined model, floating reviews | 2,047 | 2,495 | 1,589 | 823 | 502 | 28 | 10 |
| Selected models, fixed with both safeguards | 2,043 | 2,491 | 1,585 | 820 | 501 | 0 | 0 |
| Selected models, late reserve | 2,136 | 2,655 | 1,746 | 895 | 575 | 0 | 0 |
| Selected models, priority check without reserve | 2,140 | 2,677 | 1,765 | **906** | **584** | 0 | 0 |
| Selected models, first feasible opening | 2,153 | **2,728** | **1,806** | 900 | 578 | 0 | 0 |

Bold counts indicate the best results among the three new timing rules. Harmonic fit produced more meetings by day 28 under looser constraints. It omitted 3,671 overdue places and failed the two-withdrawal continuation test in 2,331 batches. The separately funded control added two slots and reached 2,606 people. No new timing rule received those extra slots.

### Who gained and who lost

Relative to the previous fixed combined model with one-window protection (`stackFloor`), the first-opening rule increased reach from 15.59% to 17.05%. It improved 126 pools, tied in 265 and did worse in nine. The paired gain was 0.585 people per pool with standard error 0.0546. The table compares the same fictional people in the two runs. Each row is a separate view of the pool.

| Cohort | Entrants | Previous | First opening | Gained | Lost |
|---|---:|---:|---:|---:|---:|
| Everyone | 16,000 | 2,494 | 2,728 | 274 | 40 |
| Week one | 4,800 | 910 | 922 | 18 | 6 |
| Later arrivals | 11,200 | 1,584 | 1,806 | 256 | 34 |
| One window | 8,000 | 823 | 900 | 88 | 11 |
| Later and one window | 5,558 | 502 | 578 | 84 | 8 |
| Final three intake weeks | 4,800 | 632 | 706 | 95 | 21 |

The first-opening rule kept all 11,531 later-arrival and 7,860 one-window reference places, including 4,334 in both groups. All 22 partner changes for those protected places passed the three probability checks. The 40 individual losses in the table occurred across different queue histories. Protection at decision time cannot eliminate that longer-term trade-off.

### Timing versus prediction

The first-opening rule saved 747 otherwise unusable reviews and filled 661 of them later. The late-reserve rule saved 736 and filled 606. It released 372 after a successful priority preview and returned 364 at the deadline, of which 234 filled. Its reserve reached 710 people in the final intake group versus 706 for first opening, while reducing total reach by 73. These figures do not establish that holding a reserve helps the final group. If the goal prioritizes one-window members, the priority check without a reserve merits further comparison.

On the same fixed staffing and original safeguards, selecting different models increased the count from 2,493 to 2,496. With the reserve rule held constant, changing from the combined model to selected models increased it from 2,652 to 2,655. The corresponding paired gain was 0.0075 per pool with standard error 0.0156. Neither rolling nor stress runs of the reserve rule displaced anyone from the staffed reference. Timing and partner choice explain its changes on these graphs.

With heavier disruptions, first opening reached 768 of 8,000 people versus 741 under the previous fixed rule. With the original intake schedule it reached 1,129 versus 1,101. In that earlier intake pattern, moving reviews forward reached 1,229 but omitted 221 later-arrival and 163 one-window reference places. The initial supply of spare slots matters.

### Confirmation on fresh pools

After comparing the 95 settings, we froze the first-opening rule for a further check on 200 previously unused rolling pools. The same test wording families were reused. The comparison covers eight settings, including two that change only the probability models under first-opening timing. Across the three main scenarios and confirmation there were **796,600 weekly allocations**.

| Confirmation rule | People by day 28 | Later arrivals | One window | Both groups |
|---|---:|---:|---:|---:|
| Previous fixed combined model with one-window floor | 1,317 | 833 | 441 | 281 |
| Selected models, fixed with both safeguards | 1,312 | 829 | 441 | 281 |
| Selected models, late reserve | 1,398 | 912 | 475 | 314 |
| Selected models, priority check without reserve | 1,424 | 930 | 485 | 319 |
| Selected models, first opening | 1,440 | 943 | 482 | 316 |
| Statistical model, first opening | 1,441 | 944 | 483 | 317 |
| Combined model, first opening | 1,441 | 944 | 483 | 317 |

Changing timing alone with the selected models and identical protections increased day-28 reach by **128 people**, or 0.640 per pool with paired standard error 0.086. Replacing the selected models with the statistical forecasts under the same first-opening rule changed reach by just one person, with 199 pools tied. The first-opening rule also reached 41 more one-window members than the previous fixed rule, while priority-based release reached three more than first opening.

**Recommendation.** Carry first-opening timing with both safeguards into the next offline study. Keep statistical forecasts as the simpler control and evaluate the text forecasts separately on more diverse notes. The extra complexity has yet to produce a clear matching benefit. The simulation assumes reviewer time can move between weeks. A real scheduling trial would need evidence about staffing availability, consent and outcomes under the [evaluation protocol](evaluation.md).

## How the models are chosen

The [previous experiment](multi-outcome.md) produced five calibrated candidates for each outcome. They use structured evidence alone, Laya, SemIf, Decider Flash or a logistic regression combining all three text scores with the structured evidence. The original training and calibration samples remain fixed.

The [selection step](../../../scripts/matching-research/outcome-selection.ts) uses offers and readiness observations from the coverage-preserving wait rule on 200 new ordinary pools and 200 new high-disruption pools. For each target, calculate its mean squared probability error (Brier score) within each condition. Pick the candidate with the smallest unrounded average of the two scores. This gives disruptions half the weight even if they generate fewer observations. Exact ties follow the candidate order above. If either sample contains fewer than 50 labels, five positive events or five negative events for an outcome, use the statistical estimate for that outcome.

The chosen models stay fixed across all test pools and policies. Readiness measures next-week return among confirmed members still waiting, excluding the last week. Mutual acceptance and meeting use all offers. Cancellation uses only mutually accepted offers. For ranking, cap the direct meeting forecast at mutual acceptance probability times the conditional probability of avoiding cancellation. The [ranking weights](multi-outcome.md#what-changed-in-the-matching-algorithm) and eligibility rules remain unchanged.

### Did the choices transfer?

The table compares the average selection loss with the held-out Brier score on identical rolling reference observations. A lower value indicates a better forecast. The other candidates remain visible even if they performed better on the final test.

| Outcome | Selected model | Selection loss | Selected on test | Statistical on test | Best on test |
|---|---|---:|---:|---:|---|
| Readiness | SemIf | .220516 | .257985 | .239837 | Decider Flash .220471 |
| Mutual acceptance | Combined | .205819 | .218227 | .234734 | Combined .218227 |
| Cancellation | Statistical | .239253 | .230387 | .230387 | Combined .228007 |
| Meeting | Combined | .138221 | .153311 | .157577 | Combined .153311 |

**Readiness did not transfer reliably.** On 51,269 held-out readiness observations, SemIf predicted 65.96% renewal against 58.14% observed. Its ten-bin calibration gap was 16.16 percentage points. The selected cancellation model narrowly beat the combined model during selection but placed behind it on the final notes. Neither choice was revised after seeing test scores.

The direct meeting forecast improved Brier score by .004266 versus the statistical model, with a paired pool-level standard error of .000570. Of 10,217 offers, 4,226 were mutually accepted and 2,041 led to meetings. The consistency cap applied to 2,764 offers and gave a meeting Brier of .152909. The [full results](adaptive-results.json) include prediction errors, calibration gaps, paired differences, offer counts and subgroup comparisons.

### Data separation

| Stage | Independent pool indices | Wording families | Schedule |
|---|---|---|---|
| Fit | 12000–12399 | 0–1 | Original |
| Calibrate | 13000–13299 | 2–3 | Original |
| Prior experiment's evaluation | 14000–14399 | 4–5 | Excluded here |
| Choose models | 15000–15199 and 15200–15399 | 6–8 | Rolling, ordinary and stress |
| Test rolling intake | 16000–16399 | 9–11 | Ordinary |
| Test disruptions | 17000–17199 | 9–11 | Stress |
| Test earlier intake pattern | 18000–18199 | 9–11 | Original |
| Confirm timing comparison | 19000–19199 | 9–11 | Rolling, ordinary |

The three local models scored [66 new fictional notes](../../../scripts/matching-research/adaptive-pilot/cases.json) using the four earlier questions. For each model, the 18 readiness prompts and 48 proposals with three prompts each yielded 162 probabilities. Across the 48 proposals, direct meeting scores exceeded the estimated chance of mutual acceptance without cancellation in 33 Laya cases, 20 SemIf cases and 42 Decider cases before fitting. The same note can appear across many synthetic offers. This leaves only nine distinct readiness notes and 24 distinct proposal descriptions in the final evaluation. The simulator assigns event probabilities to the situations the notes describe. Individual model scores never generate labels. Reported sampling errors describe variation between pools with these notes, rates and fitted parameters held fixed.

## How timing changes

In the main replay, 12 members enter in week one and four enter each subsequent week through week eight. Three follow-up weeks give even the last entrants four complete weekly decisions. Each policy has three review slots per week for a total of 24 during intake and nine during follow-up. The old additional-slots comparison alone spends two extra. The original-intake check uses 24 initial members, four per week through week five and eight rounds total. Members return only on renewed availability, and a failed proposal consumes a slot and excludes the pair. Only a simulated meeting closes both queues.

The [timing controller](../../../scripts/matching-research/adaptive.ts) recalculates capacity from the current eligible graph before selection. It can transfer up to two slots during intake and move at most one in any week.

1. **Save an idle review.** Only a week that cannot fill all three slots can release one. A matching of size three must be infeasible even after rearranging partners. Leave at least two slots in every week and enough future weeks to restore every saved slot.
2. **Keep a late reserve.** The main rule holds the last saved slot until week six. A second saved slot can be used sooner.
3. **Check the benefit.** When a fourth pair is possible, preview both allocations on the current graph with the same prior history. A discretionary expansion must add someone who has missed two feasible opportunities, has one available window, or arrived after week one and has estimated renewal below 50% or has waited at least 21 days. It must retain every previously selected person in those broader groups, including all later arrivals. A wait of 21 days or more also includes people already past their day-28 outcome window. The preview cannot write to the opportunity history.
4. **Close the budget.** If remaining intake weeks equal the outstanding balance, restore one review each week even if it goes unused. The protected reference and partner checks still apply. No credit moves into or out of follow-up.

The first-opening control uses a saved slot at the next feasible fourth pair. The access control applies the preview without the late reserve. Selected-only ranking keeps the previous allocation constraints. Selected with safeguards adds both group protections at fixed staffing. Separate variants hold the adaptive timing rule constant and change the model, or apply the new safeguards to the earlier fixed and floating schedules.

## What the safeguards cover

A later arrival is anyone entering after week one. The final intake group enters in weeks six through eight. A less flexible member has one available schedule window. Membership is measured at entry and everyone stays in the outcome denominator, including withdrawals and people with no legal partner.

For later arrivals and one-window members on the reference, the protected rule retains their place. If a partner changes, the historical six-group survival estimate cannot fall, the new conditional cancellation estimate cannot rise, and the capped meeting estimate cannot fall. The expanded group flag affects protection only. It leaves actual schedule features unchanged. Existing safeguards for waiting, one-option members, repeat misses, earlier deferrals, remaining pair capacity and simultaneous withdrawals still apply.

The benchmark reconstructs the ordinary three-slot wait-order reference on each policy's own queue. This detects timing losses even when every place in a reduced staffed batch was protected. Reference places count member-weeks. The intersection of later arrivals and one-window members appears in both totals. These constraints protect options on the current graph. A different offer now can change later queues, and no individual is guaranteed a meeting. The paired comparisons count both people who gain a meeting by day 28 and those who lose one.

## Reproduce and verify

The TypeScript replay consumes checked-in probabilities and needs no model weights or network. From the repository root run the following commands.

```sh
pnpm exec tsx scripts/matching-research/benchmark-adaptive.ts | cmp - resources/docs/matching-research/adaptive-results.json
pnpm test tests/matching-outcome-selection.test.ts tests/matching-adaptive*.test.ts
pnpm typecheck
```

To reproduce inference with the [same environments and pinned local snapshots](multi-outcome.md#reproduce-and-verify), run from `scripts/matching-research/multi-pilot`. Use the provider's Python environment for each of the first two runs. Compare the resulting probabilities with the saved [Laya](../../../scripts/matching-research/adaptive-pilot/laya.json), [SemIf](../../../scripts/matching-research/adaptive-pilot/semif.json) and [Decider](../../../scripts/matching-research/adaptive-pilot/alternative.json) files.

```sh
python -I local.py laya --cases ../adaptive-pilot/cases.json > /tmp/adaptive-laya.json
python -I local.py semif --checkout /path/to/SemIf-OpenJev --cases ../adaptive-pilot/cases.json > /tmp/adaptive-semif.json
uv run --offline --no-project --python 3.12.11 alternative.py --cases ../adaptive-pilot/cases.json > /tmp/adaptive-decider.json
```

[Selection tests](../../../tests/matching-outcome-selection.test.ts) exercise the fallback, ties and independent winners. [Timing tests](../../../tests/matching-adaptive.test.ts) cover all 6,561 eight-week demand paths for each of three timing rules. [Fixture checks](../../../tests/matching-adaptive-fixtures.test.ts) verify the new wording, follow-up and ordinary staffing audit. The [regression test](../../../tests/matching-adaptive-benchmark.test.ts) reruns every policy and verifies budgets, event counts, chosen forecasts and subgroup totals.
