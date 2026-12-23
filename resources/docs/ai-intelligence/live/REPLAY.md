# Repeat the comparison

Use fictional profiles and an installed Shero workspace. [Results](results.json) contain the revision, baseline and application hashes, all case IDs, changed steps, failure codes, normalized error counts, label outcomes and per-call durations. The [summary](README.md) separates the actual measurements from the open human check.

## Smallest reproduction

From the repository root, use Node 24, the existing workspace dependencies and local PostgreSQL 16 binaries. Each run creates a fresh Unix-socket-only database. The [launcher](../suite/isolated.mjs) excludes the application configuration. Neither of these commands starts a speech recognizer or an inference server.

```sh
lane=resources/docs/ai-intelligence/live
node "$lane/run.mjs" --offline reference substitutions
node "$lane/run.mjs" --boundaries
```

The first control uses the clean spoken script. The second changes only [U07, U08 and U48](inputs.mjs). Expect **79/79 then 73/79** at the tested revision. The actual failure IDs and application steps matched the Daniel run. This is a text diagnostic. The second command independently checks three edit paths, three consent states, one explicit withdrawal and two scripted callback mismatches. Those nine diagnostics never change the 79-case score.

The harness exits on execution errors, changed fixture hashes or a changed service digest. It records scored failures without ending the comparison early. Read the IDs and totals, even after a zero exit. The [worker builder](make-worker.mjs) instruments private copies of the original checks. It substitutes the recognized input, checks quotes against submitted text, supplies consent for voice Ask turns and records which model calls actually ran. For the original local-only Ask checks it permits live routing in the live run. It keeps the effect, evidence and permission checks. A comparison covers the [41 originals](../suite/cases.json), [21 routing checks](../routing/cases.json) and [17 Review checks](../routing/review-checks.mjs).

## Exact measured build

For a moving shared checkout, use a disposable local copy. This is also necessary when the local inference launcher has changed since the test. The private runner checks the launcher hash. The baseline and the installed application service digest must also match. These commands use the existing local Git objects and workspace dependencies.

```sh
repo="$PWD"
lane=resources/docs/ai-intelligence/live
snapshot="$(mktemp -d /private/tmp/sai.XXXXXXXX)"
git clone --quiet --local --shared --no-checkout -- "$repo" "$snapshot"
cd "$snapshot"
git sparse-checkout set --no-cone --stdin <<'FILES'
/.gitignore
/package.json
/tsconfig.json
/scripts/ask_isolated.py
/packages/contracts/
/packages/db/
/packages/domain/
/packages/providers/
!/packages/*/config.ts
!/packages/*/cli.ts
/tests/helpers.ts
/apps/web/app/review.tsx
/resources/docs/ai-intelligence/
FILES
git checkout --quiet --detach 38890b506250b149b99d9fb291e76cb87c6e3434
ln -s "$repo/node_modules" node_modules
cp -R "$repo/$lane" "$lane"
node "$lane/run.mjs" --offline text reference substitutions
node "$lane/run.mjs" --boundaries
```

## Audio and model measurements

Coordinate a clear local window with Session Manager and Developer. Keep inference separate from CPU saturation tests. The Mac used installed Samantha and Daniel voices at 170 words per minute, FFmpeg mono 16 kHz PCM, and local `Systran/faster-whisper-small` revision `536b0662742c02347bc0e980a01041f333bce120`. Decoding used English, CPU int8, two CPU threads, beam size five, temperature zero and no prompt or previous-text conditioning. No speaker playback is needed.

Run from the disposable directory above. The private supervisor starts a dedicated loopback queue, checks the installed model manifest, warms `ministral-3:8b`, uses temporary authentication and stops its own children. Shared providers and application credentials are outside this test.

```sh
speech_comparison() {
  env -i HOME="$HOME" PATH="$PATH" HF_HUB_OFFLINE=1 HF_HUB_DISABLE_TELEMETRY=1 \
    uv run --offline --no-project --python 3.12 --with faster-whisper==1.2.1 \
    python -IB "$lane/speech.py" "$@"
}
private_comparison() {
  env -i HOME="$HOME" PATH="$PATH" SHERO_ENGINE_DIR="$repo/../llm_inference_engine_v1" \
    python3 -IB "$lane/private.py" "$@"
}
speech_comparison --synthesize
speech_comparison --decode
node "$lane/run.mjs" --offline us gb
private_comparison text
private_comparison us gb
node "$lane/report.mjs" --synthetic
```

The synthetic comparison writes to `resources/docs/ai-intelligence/.local/speech/results.json` in the disposable copy. The saved [receipt](results.json) stays untouched. Compare clip hashes before comparing word errors across machines. Voice packs and recognition outputs may vary. Only the original fictional inputs can be regenerated from the suite. [Model measurements](observe.mjs) count actual dispatches. The seven eligible classifier probes and six deliberately local probes run separately from the fault simulations and suite score.

## Human check when an authorized recording is provided

Use a local recording of the [first 15 lines](short.json) or the full 65 in order with about two seconds of silence between lines. Pronounce the fictional marker “route ex”. Alternatively use numbered clips beginning at `01` in a dedicated directory. `node "$lane/inputs.mjs"` prints the fictional line order and case mapping. Use only a path the volunteer explicitly supplied. Do not put a recording in the checkout. Do not record a microphone or collect real profile information.

```sh
speech_comparison --human "$approved_local_path"
node "$lane/run.mjs" --offline human
private_comparison human
node "$lane/report.mjs" --human
```

The recognizer refuses a pause split other than 15 or 65 segments. The 15-line script covers 22 whole cases. No typed lines fill the 57 missing cases. Only eligible scripted visibility questions matching the reference after case, whitespace and final punctuation normalization may reach the local classifier. A blocked dispatch remains a scored failure. The anonymous score writer checks the two passes used the same recording batch and removes its own temporary transcript file on success. If interrupted, remove the evaluator’s temporary transcript and any abandoned test copy. Preserve the volunteer's original. Keep raw audio, file paths, transcript text and personal metadata out of reports.

## Timing and limitations

All times are UTC on 23 December 2026. Timings include the disposable service checks and extra probes. Per-call percentiles use nearest rank from dispatch to response inspection, excluding startup. The configured classifier budget was eight seconds.

| Live run | Interval | Elapsed | Primary calls | p50 / p95 |
|---|---|---:|---:|---:|
| Typed | 05:12:50–05:13:21 | 31.44 s | 19 | 362 / 521 ms |
| Samantha transcripts | 05:17:44–05:18:04 | 19.60 s | 19 | 270 / 411 ms |
| Daniel transcripts | 05:18:04–05:18:21 | 17.45 s | 15 | 268 / 338 ms |

- The 18-logical-CPU host had about 16.4 cores of aggregate activity, 15.1 from Node, just before the typed pass. It had about 0.8 cores of activity at the final audio replay start. Developer paused stress workers during live measurements. File-only synthesis overlapped part of the typed run. These timings cannot establish a latency improvement.
- Decoding took 107.66 seconds for Samantha and 92.29 seconds for Daniel. The first transcript replay stopped because an unrelated research commit changed the shared checkout. Its unfinished output is excluded. Both voices were replayed from a detached copy of the original revision. The private session shut down at 05:18:22 UTC.
- I repeated all four offline controls and nine independent diagnostics on that snapshot. All 316 case records and nine diagnostics matched the first runs after excluding timestamps. The three-question diagnostic reproduced the six failures separately. The split check recovered 15 and 65 clips for each synthesized voice with inserted two-second pauses. Human pacing, background noise and microphone capture remain untested.
