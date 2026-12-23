# Ask Shero under CPU contention

23 December 2026 UTC · EXT-18 / CAP-214 · Synthetic accounts · Enrollment closed

**The 22 missed requests went from 22 timeouts to 22 real model answers.** In the focused comparison all 18 cores had a median busy time of 100%. The patched queue answered in 523–1,247 ms with the same eight-second classification deadline and one attempt. Five full runs also returned 320/320 model classifications with a second inference service under continuous load.

## Reproducing the failure

The [original failure](../ask-default/saturated.jsonl) at `38890b5` was concentrated in five consecutive waves. All 22 reads in those waves missed their deadlines. The private Ollama daemon and its worker dropped from priority 31 to 4 during the misses. The host was busy. The data alone could not identify what caused that change.

With CPU workers and a competing model alone, the unmodified launcher returned [64/64](normal-policy.jsonl). Moving **only the two owned test processes** into background scheduling just before the affected waves reproduced precisely 22 timeouts twice. The private supervisor now detects runnable work in that state and asks macOS to restore the normal scheduling the two processes had at launch. Each patched receipt shows one scheduling request. The harness verified normal priority before its release step and did not need to change either process. Both unpatched controls needed the release step. This isolates a recoverable cause of the observed pattern. It does not establish a universal load threshold.

### Focused comparison at sustained saturation

We repeated the exact five waves of 4, 8, 4, 2 and 4 reads with 18 disposable CPU workers and without the competing long model generations. This keeps CPU contention separate from GPU contention. Other project work continued. The paired runs used the same authenticated Ask endpoint and the same priority change. Each request received the expected safe journey in both runs.

| Private launcher | Mean CPU use during waves | Samples ≥95% busy | Model | Timeout fallback | Median / p95 / maximum |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Unchanged](focus-before.jsonl) | 100.0% | 80/80 | 0/22 | 22 | 8,026 / 8,039 / 8,047 ms |
| [Patched](focus-after.jsonl) | 99.9% | 48/48 | 22/22 | 0 | 610 / 1,247 / 1,247 ms |

The sample counts differ because the control waited for each wave to time out. Elapsed times cover the member request, including fallback handling. The first independent recovery request also used the model in each run. Profiles were unchanged.

### Full 48-request test and 16-request burst

| Run | Mean busy during pressure | Model in waves | Model in burst | Timeout fallback | Overall p50 / p95 / maximum in ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Original with no priority change](normal-policy.jsonl) | 80.7% | 48/48 | 16/16 | 0 | 1,025 / 3,398 / 4,246 |
| [Control 1](before.jsonl) | 69.3% | 26/48 | 16/16 | 22 | 3,606 / 8,077 / 8,089 |
| [Patched 1](after.jsonl) | 82.2% | 48/48 | 16/16 | 0 | 1,012 / 3,978 / 5,089 |
| [Control 2](control-repeat.jsonl) | 68.5% | 26/48 | 16/16 | 22 | 2,457 / 8,067 / 8,087 |
| [Patched 2](repeat.jsonl) | 69.4% | 48/48 | 16/16 | 0 | 1,295 / 4,289 / 5,404 |
| [Patched with CPU load starting before wave 8](pressure-onset.jsonl) | 67.5% | 48/48 | 16/16 | 0 | 1,044 / 4,716 / 5,791 |
| [Repeat of late CPU load](onset-repeat.jsonl) | 67.1% | 48/48 | 16/16 | 0 | 985 / 4,817 / 5,994 |
| [Patched with ambient CPU load](ambient.jsonl) | 67.8% | 48/48 | 16/16 | 0 | 1,609 / 5,700 / 6,249 |

All five patched full runs returned 22/22 model answers in waves 8–12. No request in the table received a 429 or retried. The ambient run used zero synthetic CPU workers and observed a one-minute host load average of 56.3–84.3. The other inference queue had both active and waiting work in all 182 samples of that run. The first patched run recorded 61/204 host samples at ≥95% busy, including 9/49 during the affected waves. The repeat and late-start runs showed 12/18 cores with median use ≥95% during those waves. The focused test above provides the sustained all-core evidence. We did not demonstrate sustained all-core saturation **and** continuous long competing generations across the whole 64-request test.

## Boundaries and regression checks

The [real Chromium receipt](engine.json) on build `QvK-BIVfJJvHMK-ebxgOr` records five authenticated model lookups, no off-origin browser requests, a local refresh and an unchanged profile. The [model answer](engine.png) keeps matching off and offers direct review. A separate [simulated outage](provider-outage.png) leads back to [supported examples](supported-examples.png) in one action without resending. In the stalled-body fixture Chromium and WebKit each made one attempt, fell back and used the model fixture again on a fresh request. [Checks](checks.txt) include cancellation before dispatch, in-flight cancellation, late responses, refusals, protected inputs, changed permissions and shutdown.

This is a local Apple M5 Max result. A persistent background restriction, another source of host starvation or an unavailable engine can still require local fallback. Long-duration capacity, other platforms and provider deployments remain unverified. The [workbook](workbook.txt) keeps EXT-18 partial. Phone and speech evaluations are separate.

## What changed

[The launcher](../../../../scripts/ask_isolated.py) checks only the private, warmed Ollama process and its direct llama-server child on Apple Silicon. Both must have started with the normal task priority of 31, a zero nice value and their own session. The supervising process must also be at normal priority. When either task has runnable work at background priority 4, the launcher rechecks the two process identities, their relationship, session and group. Only a member of that pair still in that state can have its Darwin background flag cleared. There is no priority boost above normal, global scheduler change or adjustment to the shared model server.

The check uses the existing 200 ms supervision loop. It reads the Darwin task counters in process. It only starts a scoped process check at launch and when clearing a background episode. Another intervention requires at least 30 seconds and a normal observation of both tasks first. A failed status query, denied adjustment, changed process identity or inherited background policy leaves inference subject to the usual timeout. The helper never resubmits the question. Other platforms retain their prior startup path.

[The classifier](../../../../packages/providers/ask-engine.ts) still has one eight-second budget across queueing and response handling. A cancellation aborts the call. The local rules handle missed deadlines, provider failure or an unsupported response. Only an allowed question can go to the selected loopback classifier. Refreshes run locally. There is no second provider, answer cache, broader vocabulary or new permission to act.

## Test design

Each run used a fresh private queue from `pnpm dev`, synthetic accounts A–D and real local `ministral-3:8b` classifications. A second disposable inference service with a single slot received two continuing streams of 450-token generation requests. The test configured that competing service as the explicit shared endpoint so an unexpected switch would be observable. Neither service used the owner's shared server or keys.

The original 13 waves had widths 1, 2, 4, 4, 8, 2, 4, 4, 8, 4, 2, 4 and 1, followed by 16 simultaneous requests. The questions concerned a conversation opener (J07), the next update (J05) and visibility of a running habit (J04). Starts were six seconds apart or waited for the prior wave to finish. From wave eight through wave twelve the fault test moved the two disposable inference processes into background scheduling once. At about 82.5 seconds, before wave thirteen, the harness cleared any remaining test flag. Check the injection and release rows of each receipt. The original 22 requests are all inside that window.

Eighteen CPU workers ran ordinary calculation loops with a 145-second hard lifetime and stopped on pipe closure. The receipts include elapsed time, measured worker CPU time, machine-wide busy percentage from Darwin CPU counters, the one-minute load average, queue occupancy and task priority samples. These metrics measure different aspects of contention. The host schedules work across two kinds of cores, and other local jobs can start or finish between runs. Per-core samples and the count of scheduling requests were added after the initial control. The first control and normal-policy reference have aggregate CPU samples only.

The [HTTP observer](observe.cjs.txt) records one provider dispatch per eligible request and distinguishes response completion from an abort. A model success requires the correct journey, an accepted engine result and a completed HTTP 200 response. A correct local fallback counts separately. The harness checks a model-only paraphrase, no provider calls on refresh, an independent fresh request after the burst, equality of four before and after profiles and absence of the seeded private marker in answers. It also checks web-only startup, both offline modes, explicit shared mode, missing dependencies, listener closure, CPU worker exit and temporary credential removal.

## Reproduction

Use an otherwise idle test Mac for the controlled comparison. These tests intentionally occupy CPU and local model capacity for approximately two minutes per run. Use only disposable copies and the installed model. The measured host had 18 logical CPUs, Apple Silicon, Python 3.12, Node 24, pnpm 11, PostgreSQL 16 and Ollama 0.32.14 with local LLM Engine `df0aa53`. See the [model and database prerequisites](../ask-default/README.md#start-a-local-session).

1. Create two disposable Git archives, one from `38890b5` and one from the commit containing this evidence. In each, use `pnpm install --offline --frozen-lockfile`. Keep the shared project, user settings and real environment files out of both archives.
2. Use an isolated, empty PostgreSQL 16 cluster on loopback port 55462 with a development database called `shero_dev`. Set `SHERO_DATABASE_URL` privately for that cluster. Keep port 3210 free. Set `SHERO_ENGINE_DIR` if needed. Leave provider and Ask variables unset.
3. Copy [run.py](run.py.txt), [verify.py](verify.py.txt), [stress.py](stress.py.txt) and [observe.cjs](observe.cjs.txt) into a separate directory, removing their final `.txt` extensions. Set `HARNESS` to its absolute path.
4. In each archive, run the command below in the foreground, one run at a time. Omit `INJECT=1` to keep CPU workers and competing inference active without forcing a scheduling change. Stop and remove your disposable cluster after the tests.

```sh
QUEUE_DISPOSABLE=1 INJECT=1 CPU_JOBS=18 PYTHONPATH="$PWD/scripts:$HARNESS" python3 -B "$HARNESS/run.py"
```

The [recorded totals](results.txt) can be recalculated offline in this directory. Run the [source hashes](sources.sha256) check from the repository root and the [evidence hashes](evidence.sha256) check in this directory.

```sh
set -- normal-policy.jsonl before.jsonl after.jsonl control-repeat.jsonl repeat.jsonl pressure-onset.jsonl onset-repeat.jsonl ambient.jsonl
python3 -B audit.py.txt "$@"
python3 -B coverage.py.txt "$@"
python3 -B summarize.py.txt "$@"
python3 -B focus_audit.py.txt focus-before.jsonl focus-after.jsonl
```

For the late-start variant set `PEAK=1`. For ambient CPU demand use `CPU_JOBS=0` without `PEAK`. For the focused test copy [focus.py](focus.py.txt) alongside the other harness files, use the same 18-worker command with `focus.py` in place of `run.py` and omit `PEAK`. That test always applies the temporary background flag and never starts the second inference service. Do not run Python with assertions disabled.

[Audit](audit.py.txt) · [Active CPU intervals](coverage.py.txt) · [Timing distributions](summarize.py.txt) · [Focused audit](focus_audit.py.txt)
