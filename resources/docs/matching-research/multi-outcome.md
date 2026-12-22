# Experiment 8 · Can forecasts from natural language improve matching?

[Research index](README.md) · [Follow-up on selection and timing](adaptive.md) · [All results and coefficients](multi-results.json) · [Benchmark](../../../scripts/matching-research/benchmark-multi.ts) · [Matching code](../../../scripts/matching-research/multi-outcome.ts) · [Synthetic notes](../../../scripts/matching-research/multi-pilot/cases.json)

**Keep the current protected allocation as the reference.** Combining structured evidence with three language models improved forecasts of mutual acceptance, cancellation and meetings. In 400 simulated pools with three weekly reviews, it brought **2,141 of 16,000 entrants** to a meeting within 28 days. The previous proactive rule reached **2,139**. The difference is too small to support changing the allocation rule. The combined model also made worse readiness predictions than the structured baseline.

All people, notes, labels and probabilities used to generate events are fictional. The three model runs used real local checkpoints. We used no interviews, private reports, live member data or hosted inference. A simulated meeting establishes neither chemistry nor the two independent requests for a second date that Shero's product metric requires.

## What the models read

Each model saw the same free text and one question at a time. For example, one member wrote “I'm enjoying this. Tuesday's still free next week and I'll be back on the app Sunday night.” Pair notes combine two first-person statements about a proposed activity, scheduling risks and travel. They describe the specific proposal and can differ across pairs. No ID, outcome label, simulator rate or schedule group is in the model prompt.

| Target | Unit and event | Held-out positives / observations |
|---|---|---:|
| Readiness | A ready member who is still waiting confirms again next week | 28,257 / 48,295 |
| Mutual acceptance | Both people agree to an offered introduction | 3,526 / 8,663 |
| Cancellation | Either cancels after both accept | 1,369 / 3,526 |
| Meeting | Both actually attend this week, measured over all offers | 1,653 / 8,663 |

Each target has its own probability model and its own calibration. The event definitions determine which observations enter each estimate. The reference replay also recorded 504 no-shows after acceptance without cancellation. Declines are excluded from the cancellation sample. A completed member leaves the readiness sample. Next-week withdrawal counts as no renewal. We omit the last week's readiness labels because follow-up ends.

### Local decision models

- [Perplexity Decider Flash v1.3](https://huggingface.co/perplexity-ai/pplx-decider-flash-v1.3) replaced Jev. Its Apache-2.0 checkpoint was already cached. We used the separate-question binary API on CPU and the shipped temperature. The [runner](../../../scripts/matching-research/multi-pilot/alternative.py) checks the pinned release files. The tokenizer differed from the release manifest, so the runner checks the [exact revision's LFS record](https://huggingface.co/perplexity-ai/pplx-decider-flash-v1.3/raw/3df8d577c17facbdc995536bfb65785f1582a1e6/tokenizer.json) separately. The [results](../../../scripts/matching-research/multi-pilot/alternative.json) record the local PyTorch and torchvision versions, which differ from the CUDA setup. Across 162 outputs, the maximum absolute CPU versus Apple GPU difference was 0.00000618.
- [SemIf](https://github.com/TheoLeeCJ/SemIf-OpenJev/blob/23cf1f39fc9534fe81437200959b6dfc7106e45a/src/semif_phase1/direct.py) used Qwen3.5-4B, fixed options No then Yes, and the probability on Yes conditional on those two choices. The [scoring notes](https://github.com/TheoLeeCJ/SemIf-OpenJev/blob/master/docs/CALIBRATION.md) explain why calibration needs task-specific validation. Five CPU checks of the [Apple GPU results](../../../scripts/matching-research/multi-pilot/semif.json) differed by less than 0.000006 in probability.
- [Laya](https://huggingface.co/convaiinnovations/laya) used its English binary head on CPU at the shipped temperature. All [162 scores](../../../scripts/matching-research/multi-pilot/laya.json) reproduced in reverse order. The [joint runner](../../../scripts/matching-research/multi-pilot/local.py) uses separate pinned environments for Laya and SemIf.

Other Apache-2.0 candidates reviewed were the smaller [Kev 0.8B adapter and head](https://github.com/jaredpalmer/kev/blob/main/docs/model-cards/kev-0.8b.md) and the larger [Cloudflare Clef-Flash](https://huggingface.co/Cloudflare/clef-flash). Neither contributed scores. Decider was the local alternative with a direct binary interface and a verified checkpoint available for this run.

There are 18 readiness notes and 48 pair notes with three questions each. That gives 162 outputs per model and **486 scores** across the three models. The [reader](../../../scripts/matching-research/multi-language.ts) binds each file to the exact input digest, questions, model revision and target set. Repeated occurrences reuse verified results by exact text. A separate smoke test scored two new fictional notes using all three runners. The benchmark itself uses only the saved 66 states.

## Prediction results

All estimates in the table were measured on **the same offers and pending members** from the coverage-preserving wait rule. Each cell gives raw → recalibrated Brier score, the mean squared error of a probability. Lower is better. The constant is the training event rate. The direct meeting prediction is evaluated before the consistency cap used by the optimizer.

| Estimator | Readiness | Mutual acceptance | Cancellation | Meeting |
|---|---:|---:|---:|---:|
| Constant | .242759 | .241378 | .237520 | .154414 |
| Statistical | .239688 → .239701 | .232479 → .232521 | .234713 → .235210 | .152281 → .152273 |
| Laya | .205146 → **.204340** | .279805 → .242881 | .355286 → .237544 | .179901 → .154982 |
| SemIf | .288675 → .216933 | .298569 → .216547 | .291471 → .235032 | .160672 → .149840 |
| Decider Flash | .222841 → .204487 | .287518 → .216682 | .307794 → .232262 | .221221 → .148125 |
| Statistical + all three | .287482 → .251308 | .204778 → **.204905** | .234151 → **.229837** | .146312 → **.146026** |

The combined model's meeting Brier difference from the recalibrated statistical model was **−.006247** with a paired standard error of **.000618**. Its log loss was .461597 versus .480293. Its calibration gap was **1.21 percentage points** versus **0.33** for statistics alone. This gap is the weighted absolute difference between predicted and observed rates in ten equal-width bins. Better overall prediction still left larger errors in some probability ranges. The full results include log loss, event rates, calibration gaps and paired differences for each outcome.

**Readiness needs separate treatment.** Laya and Decider had nearly identical Brier scores. The combined model transferred poorly to the six unseen readiness notes, with a 10.62-point calibration gap. There are only six distinct training notes for this target. Repeated simulation reduces sampling noise for a fixed set of sentences but cannot establish transfer to new language. Laya's cancellation calibration had zero slope, reducing it to a constant. No single language model led on every outcome.

**Control with unrelated notes.** Replacing the visible intent and pair situations independently while keeping every potential event fixed worsened the combined meeting Brier to .156669. The statistical model stayed at .152273. This reversal shows how much the improvement depends on the simulator's assumption that text carries relevant evidence. In the separate stress scenario, the combined model still improved meeting forecasts (.122517 versus .128806) but lost its cancellation advantage (.262079 versus .258855).

## What changed in the matching algorithm

[The statistical implementation](../../../scripts/matching-research/multi-statistics.ts) fits ridge logistic regressions with an unpenalized intercept and penalty 1. Readiness uses a one-window indicator. Acceptance uses the lower and higher directional fit from confirmed evidence. Cancellation uses the number of one-window members and whether both share a scheduling group. Meeting uses all four pair features. The combined model appends the three native scores for the corresponding target in Laya, SemIf, Decider order. A second sample fits an intercept and a nonnegative slope up to 20 on each model's log odds. Every parameter is frozen before the test replay.

Independent questions can yield contradictory estimates. Direct meeting probability exceeded mutual acceptance on 17 of 48 Laya cases, 21 SemIf cases and 23 Decider cases. It exceeded the chance of acceptance without cancellation on 37, 25 and 35 cases respectively. Even after fitting, the combined score required a cap on 1,388 of the 8,663 reference offers. The capped meeting Brier was .145756.

For each already eligible pair, the ranking uses these quantities.

- `U = P(both accept) × (1 − P(cancel | both accept))`
- `M = min(P(meet | offer), U)`
- `urgency = 1 − mean(P(renew A), P(renew B))`
- `utility = (0.65 + 0.10 × urgency) × M + 0.15 × U + 0.10 × weaker confirmed fit`

The weights are experimental choices. Meeting is estimated directly per offer, so multiplying it through the earlier stages again would double-count risk. A lower renewal estimate can add urgency. It cannot make someone eligible or remove a member. Disabling the urgency term left 28-day reach unchanged at 2,141.

The [protected optimizer](../../../scripts/matching-research/protected.ts) still preserves the full residual matching capacity, previous feasible deferrals, the oldest reference member, one-option and overdue reference members, repeat-miss priority, and joint coverage for surviving displaced members after up to two withdrawals. Incomplete reference pairs remain fixed. The one-window protection retains staffed reference places and the previous six-group survival floor. That historical floor covers one particular risk estimate. It cannot guarantee an actual meeting.

## Allocation results

The main replay ran **86 policies and settings** including all 72 from [Experiment 7](proactive.md), now under the expanded event definitions. Each rule started in week one. Each offer consumed one slot. A decline, cancellation or no-show excluded that pair and allowed both people to return after confirmation. Only a meeting closed both queues. Each row below used the same 24 funded slots per pool. Counts span 400 pools of 40 people.

| Rule | Offers | Accepted | Cancelled | No-show | Meetings in eight weeks | People meeting by day 28 | Of those, one-window |
|---|---:|---:|---:|---:|---:|---:|---:|
| Wait order preserving capacity | 8,663 | 3,526 | 1,369 | 504 | 1,653 | 2,128 | 720 |
| Harmonic fit | 8,502 | 4,093 | 1,579 | 580 | 1,934 | 2,800 | 923 |
| Personalized | 8,636 | 3,652 | 1,455 | 512 | 1,685 | 2,227 | 750 |
| Hybrid | 8,659 | 3,574 | 1,368 | 502 | 1,704 | 2,192 | 746 |
| Dynamic | 8,656 | 3,579 | 1,364 | 503 | 1,712 | 2,205 | 751 |
| Uncertainty-aware | 8,666 | 3,550 | 1,379 | 507 | 1,664 | 2,131 | 726 |
| Protected and proactive, each | 8,661 | 3,532 | 1,360 | 506 | 1,666 | 2,139 | 729 |
| Statistical | 8,660 | 3,533 | 1,358 | 505 | 1,670 | 2,142 | 733 |
| Laya | 8,666 | 3,536 | 1,366 | 507 | 1,663 | 2,131 | 731 |
| SemIf | 8,660 | 3,545 | 1,377 | 500 | 1,668 | 2,148 | 735 |
| Decider Flash | 8,663 | 3,535 | 1,368 | 499 | 1,668 | 2,144 | 730 |
| Combined | 8,660 | 3,539 | 1,370 | 502 | 1,667 | 2,141 | 729 |
| Combined with stricter one-window rule | 8,664 | 3,531 | 1,366 | 501 | 1,664 | 2,134 | 724 |
| Previous rule with two earlier reviews | 8,757 | 3,557 | 1,393 | 504 | 1,660 | 2,337 | 799 |
| Combined with two earlier reviews | 8,756 | 3,571 | 1,407 | 498 | 1,666 | 2,343 | 804 |
| Previous rule with flexible timing | 8,754 | 3,583 | 1,400 | 508 | 1,675 | 2,188 | 738 |
| Combined with flexible timing | 8,749 | 3,589 | 1,407 | 504 | 1,678 | 2,193 | 739 |

The day-28 measure counts individuals within their own first four weekly rounds, starting at arrival. It can count only one member of a pair when arrival dates differ. The meeting column counts pairs over the whole replay. These counts cannot be compared directly to earlier experiments that measured an uncancelled offer.

**Where the apparent gains came from**

- At fixed staffing the combined rule gained **0.005 people per pool** over proactive matching, with paired standard error .0438. It did better in 15 pools, tied in 377 and did worse in eight. SemIf's +.0225 had standard error .0424. With five slots the combined rule reached 1,571 versus 1,577 people in 200 pools. Under stress it reached 735 versus 733.
- Harmonic fit reached the most people by day 28. It also removed 2,663 one-window places from the staffed wait-order reference and omitted 4,282 overdue places. In 2,336 batches it failed the two-withdrawal continuation test. It is an informative comparison under looser constraints.
- At fixed capacity the combined model retained all 6,549 staffed one-window places and the historical risk floor. Of 40 partner changes affecting those places, 11 raised the new cancellation estimate and six lowered the bounded meeting estimate. The extra `stackFloor` sensitivity, added after inspecting these changes, allowed 19 changes with zero violations of either forecast limit. It reached 724 one-window members versus 729. The stricter guard is exploratory and protects estimates only.
- Moving two reviews from weeks seven and eight to weeks three and four raised the combined rule's day-28 count by 202, even though it produced one fewer meeting over eight weeks. Under identical early staffing the advantage over the previous rule was just six people, or .015 per pool with standard error .0334. Compare both schedules against an ordinary three-slot reference on each policy's own late queue. Early staffing omitted 920 later places, including 351 one-window places. Flexible staffing with the combined model omitted 324, including 119 one-window places. All these omissions affected waits of at least 14 days. The same person may lose a place in two different weeks. A flexible rule can move reviews to different weeks as choices diverge.

## Design and limitations

The [event generator](../../../scripts/matching-research/multi-fixtures.ts) extends the [irregular renewal simulation](uncertainty.md). It starts with 24 people, adds four per week for four weeks and observes eight weeks. Half the pool has one schedule window. Exits, group shocks and irregular calendars remain active. The following additional rates are assumptions for a controlled experiment.

- Readiness intent is drawn uniformly from willing, uncertain and pausing. After entry, a calendar renewal also needs to pass an independent check with probability .99, .78 or .35 according to the previous week's intent.
- Three independent binary features of a proposal determine activity alignment, a possible conflict and a travel problem. Each direction accepts with probability `.48 + .38 × directional fit + (.10 if aligned, −.17 otherwise)`. Both must accept. The two draws are independent conditional on those inputs.
- An accepted pair cancels on either member's original shock or an extra conflict draw of .29 with a possible conflict and .03 otherwise. Among surviving plans, no-show risk is .38 with a travel problem and .07 otherwise. Other plans become simulated meetings.
- The generator draws events before allocation. Every method in a scenario sees the same potential outcomes. Different disruptions can change the sequence of available edges across scenarios. The stress replay is a separate scenario. Only the unrelated-note comparison holds every realized and potential event fixed across the two inputs.

The [evaluation code](../../../scripts/matching-research/multi-evaluation.ts) collects observed labels only from the reference rule. Training used 400 pools (12000–12399) and wording families 0–1, yielding 11,527 offers. Calibration used 300 pools (13000–13299) and families 2–3, yielding 8,704 offers. Both had five weekly reviews. Testing used 400 pools (14000–14399) and families 4–5, with 200-pool stress and five-slot checks reusing the first half. The unrelated-note control repeated all 400. The 86 main and stress settings, 78 five-slot settings and 19 control settings produced 598,400 weekly allocations. The older `additionalSlots` comparator alone had 26 funded reviews in the three-slot experiments.

Paired differences use pools as independent units. The Brier comparison centers each pool's total loss difference by its target-specific observation count, including zero-count pools. Errors describe Monte Carlo uncertainty for the frozen models, vocabulary and simulator. They exclude uncertainty in wording selection, training, model choice and transfer to real people. Observed offers depend on the reference policy. Evaluation cannot resolve selection bias from unobserved real pairs. See the [outcome evaluation protocol](evaluation.md) before any live use.

## Reproduce and verify

Run from the repository root. Saved scores are sufficient for the complete replay without Python, downloads or credentials.

```sh
pnpm exec tsx scripts/matching-research/benchmark-multi.ts | cmp - resources/docs/matching-research/multi-results.json
pnpm test tests/matching-multi-*.test.ts
pnpm typecheck
```

To rescore notes, use the separate Python 3.12.11 environments pinned in the [Laya](../../../scripts/matching-research/decision-pilot/score.py), [SemIf](../../../scripts/matching-research/decision-pilot/semif.py) and [Decider](../../../scripts/matching-research/multi-pilot/alternative.py) scripts, with cached snapshots and the pinned SemIf checkout. Run from `scripts/matching-research/multi-pilot`. The first two commands use the corresponding environment's Python.

```sh
python -I local.py laya > /tmp/laya.json
python -I local.py semif --checkout /path/to/SemIf-OpenJev > /tmp/semif.json
uv run --offline --no-project --python 3.12.11 alternative.py > /tmp/alternative.json
```

For different fictional notes, pass the same `--cases PATH` to each runner. Keep the four questions verbatim and use unique states with IDs and applicable targets in the [input format](../../../scripts/matching-research/multi-pilot/cases.json). Load the new bytes and three parsed outputs through `cachedLanguageScores(bytes, {laya, semif, decider})`. Pass the returned scorer to `multiMatching` in the options object alongside local-order notes, approved member evidence, and a pair-note lookup. An unknown note or wrong target fails explicitly. Use the four matching-specific calibrations only with the corresponding questions and checkpoint versions.
