# Can a decision model estimate cancellation probability?

[Experiment 7](proactive.md) · [Raw and fitted scores](proactive-results.json) · [Calibration code](../../../scripts/matching-research/decision-calibration.ts) · [Scoring and sensitivity checks](../../../scripts/matching-research/decision-pilot.ts)

**Keep the six-group estimate as the default for synthetic cancellation risk.** We ran Laya and SemIf locally with fictional inputs, then tested their scores in the protected allocator. Both changed materially when the same question was rephrased. Recalibration reduced prediction error, but neither improved on the existing estimator in the main comparison. We reviewed Jev’s API and made no hosted inference calls.

## What each model estimates

- **Jev.** A binary [Noul question](https://docs.typesafe.ai/primitives) returns a probability for yes. The [confidence field](https://docs.typesafe.ai/confidence) on a multiple-choice answer describes concentration of its distribution. For a pilot, ask whether either party will cancel an offer this week and use the probability assigned to that event. Pin the version, wording and event definition before evaluating outcomes. There are no Jev benchmark scores here.
- **SemIf.** The [official direct scorer](https://github.com/TheoLeeCJ/SemIf-OpenJev/blob/23cf1f39fc9534fe81437200959b6dfc7106e45a/src/semif_phase1/direct.py) reads option scores from a language model. Its [calibration notes](https://github.com/TheoLeeCJ/SemIf-OpenJev/blob/master/docs/CALIBRATION.md) describe the need for workload-specific labels. We used Qwen3.5-4B and the probability associated with the yes option in both answer orders. [Runner](../../../scripts/matching-research/decision-pilot/semif.py) · [Scores, logits and prompt hashes](../../../scripts/matching-research/decision-pilot/semif.json)
- **Laya.** We used the English [Laya checkpoint](https://huggingface.co/convaiinnovations/laya) and the Noul output with its shipped binary temperature. The independent [Narkhede audit](https://arxiv.org/abs/2612.00235) found calibration varied across triage tasks. Those results concern classification, so we measured cancellation accuracy separately. [Runner](../../../scripts/matching-research/decision-pilot/score.py) · [Scores and version details](../../../scripts/matching-research/decision-pilot/raw.json)

## Matched comparison

There are **six distinct states**, formed from zero, one or two people with one available window and a yes/no flag for a shared scheduling group. We gave the models the same two versions of the cancellation question. No names, member text, previous outcomes, fitted probabilities or simulator rates were supplied. Neither prompt was selected on the basis of held-out performance. Repeated offers in the same category use a cached score. The experiment measures how well these six values transfer to new pools.

For each model and wording, we fitted a monotone logistic recalibration of the returned log odds to 79,133 historical synthetic offers from indices 4000–7999. An intercept adjusts the base rate. The slope is bounded between 0 and 20. A zero slope reduces all estimates to the training rate. The existing estimator instead fits the six rates directly. It has the advantage that the simulator generates risk from those very features. The comparison does not address whether text models could contribute useful information from a different, separately approved input.

All forecasts below are evaluated on **the same 7,179 held-out offers** with 2,028 cancellations (28.25%). The policy generating these offers uses protected matching for the two shared starting weeks, then coverage-preserving wait order. Each offered pair contributes one binary outcome. The Brier score is mean squared probability error. The gap is the offer-weighted mean absolute difference between forecast and outcome rates across the six states.

| Estimator | Raw Brier ↓ | Brier after fitting ↓ | Fitted log loss ↓ | Fitted gap ↓ |
|---|---:|---:|---:|---:|
| Overall training rate | — | 0.202694 | 0.595302 | 7.07 pp |
| **Existing six-group estimate** | — | **0.195502** | **0.576463** | **1.11 pp** |
| SemIf with Qwen3.5-4B, A | 0.300973 | 0.198820 | 0.584761 | 4.92 pp |
| SemIf with Qwen3.5-4B, B | 0.208544 | 0.200466 | 0.589474 | 5.48 pp |
| Laya, A | 0.318931 | 0.202694 | 0.595302 | 7.07 pp |
| Laya, B | 0.462680 | 0.202694 | 0.595302 | 7.07 pp |

**Wording and option order matter.** The two phrasings differed by up to 50.87 percentage points for Laya and 45.38 for SemIf. Reversing SemIf’s options shifted individual estimates by up to 13.06 points and changed three of twelve binary decisions at a 0.5 threshold. The fitted SemIf slopes were 0.542 and 0.322. Both Laya slopes were zero. This says the sampled Laya scores could not improve a monotone fit to this specific outcome.

In the five-slot replay, the empirical Brier score was 0.193986 versus 0.198639 for fitted SemIf A. Under heavier disruptions the empirical forecast substantially understated cancellation risk. Raw SemIf A scored 0.259058 versus 0.275984 for the existing estimator, while fitted SemIf A scored 0.278026. A single high-disruption advantage did not transfer across regimes.

## How a probability enters matching

The [integration](../../../scripts/matching-research/protected.ts) accepts six frozen cancellation probabilities and rejects malformed inputs. For each eligible pair, use one minus the estimated cancellation probability in the ranking objective. The separate empirical floor for one-window members stays fixed. Eligibility, deferrals, wait limits and protection after departures are unchanged. None of the eight raw and recalibrated rankings changed the 622 repeat misses reached by day 28 at steady capacity. Most of the choice set was already fixed by constraints.

The [four-outcome follow-up](multi-outcome.md) runs Laya, SemIf and Decider Flash on fictional first-person notes with separate training, calibration and test pools. It evaluates renewal, cancellation after acceptance, mutual acceptance and a simulated meeting as distinct outcomes. When estimating a joint outcome, validate the joint prediction directly because the two decisions may be dependent. Track reliability, subgroup access, drift, wording stability, and the decision impact after applying the constraints. Use the [evaluation protocol](evaluation.md) before considering any live experiment. These simulations provide no estimate of chemistry.

## Reproduction

The TypeScript benchmark runs against saved scores without network access, Python or model weights. To reproduce the original inference with the cached pinned weights, Python environments and the SemIf checkout at commit `23cf1f39fc9534fe81437200959b6dfc7106e45a`, run the following from the repository root. The scripts check file hashes. Runtime metadata can differ by machine.

```sh
uv run --offline --no-project --python 3.12.11 scripts/matching-research/decision-pilot/score.py
uv run --offline --no-project --python 3.12.11 scripts/matching-research/decision-pilot/semif.py /path/to/SemIf-OpenJev
pnpm exec tsx scripts/matching-research/benchmark-proactive.ts | cmp - resources/docs/matching-research/proactive-results.json
```
