# Repeat the microphone comparison

Run from the repository root with Node 24, the workspace dependencies and Python 3.12. None of these checks requests microphone access. Physical scoring reads counts and categories. The only speech inputs to the fresh replay are fictional synthetic clips.

## Verify saved evidence

```sh
set -euo pipefail
p=resources/docs/ai-intelligence/live/microphone
r="$p/retest"
python3 -IB "$p/baseline.py" | cmp "$p/synthetic.json" -
node_modules/.bin/tsx "$p/review.mjs" | cmp "$p/review.json" -
python3 -IB "$p/selftest.py"
python3 -IB "$r/audit.py"
python3 -IB "$r/panels.py" --panel s22 | cmp "$r/s22.json" -
```

[The original comparison](../results.json) includes three setup attempts that ended without a track. The [published baseline](../../../../validation/voice-microphone/baseline) covers the five speech segments. The offline audit verifies these against the original results, including the missing cover U07, its separate retry and the resume boundaries. The setup-only evidence was checked locally using the [original protocol](../protocol.md).

The [S22 evidence](s22.json) uses the separately pinned original launch, recovery controls and completed run. The audit checks every listed file, matches each saved checkpoint to the corresponding prompt and attempt, and keeps refreshes separate from deliberate questions. It rejects changes to the score, prompt, order, source, mode and retry records, including extra free-text fields. `across_launches` excludes the repeated U07. `live.s22.launch_vs_synthetic` describes all nine prompts on the corrected runner. The two views overlap.

## Repeat the browser checks

Use the tested source checkout for `APP`. Browser testing also needs its original compiled Next build, Chromium and PostgreSQL 16. The launcher verifies the build ID and 86 compiled files, uses a private copy and starts a disposable database cluster and web server on loopback. It supplies an oscillator and fictional responses to the real client and resolver. The local grammar handles U48. U07 and U08 show the unavailable message with the classifier disabled. The four commute questions are deliberately typed after review and stay outside the speech score.

```sh
umask 077
repo="$PWD"
APP="${APP:-$repo}"
tmp="$(mktemp -d /private/tmp/ai34.XXXXXXXX)"
node "$p/worklet.mjs" "$APP" resources/docs/ai-intelligence/.local/speech
python3 -IB "$r/snapshot.py" "$APP" "$tmp/app"
python3 -IB "$r/browser.py" "$tmp/app" "$tmp/browser.json"
cmp "$tmp/browser.json" "$r/browser.json"
python3 -IB "$r/snapshot.py" "$APP" "$tmp/runner"
python3 -IB "$r/browser.py" "$tmp/runner" "$tmp/durability.json" --durability "$APP"
cmp "$tmp/durability.json" "$r/durability.json"
```

The second private copy checks the [13 runner scenarios](durability.json) on Chromium at 384 × 748. U07 receives a scripted initial J04 response with the application's travel recheck text. U48 and all legitimate refreshes use the isolated local service. Delays are real waits. A heavily loaded machine may produce different refresh counts. Investigate any mismatch before accepting a new receipt. No test opens the phone or starts inference.

## Repeat recognition

Coordinate CPU, MPS and inference use before starting. Use the provisioned Apple Silicon host with Daniel and Samantha, ffmpeg, uv, the [local Whisper checkpoints](../../route-marker/decoder.py) and the 130 matched fictional clips in `resources/docs/ai-intelligence/.local/speech/{gb,us}`. The worklet check above also uses these clips.

```sh
run_recognition() {
  env -i PATH="$PATH" HOME="$HOME" HF_HUB_OFFLINE=1 \
    HF_HUB_DISABLE_TELEMETRY=1 HF_HUB_DISABLE_PROGRESS_BARS=1 \
    TRANSFORMERS_VERBOSITY=error TOKENIZERS_PARALLELISM=false \
    OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2 PYTORCH_ENABLE_MPS_FALLBACK=1 \
    uv run --offline --no-project --python 3.12 \
    --with transformers==5.27.1 --with torch==2.15.0 python -IB "$@"
}
run_recognition "$r/measure.py" "$tmp/recognition.json"
python3 -IB "$r/recognition.py" "$tmp/recognition.json"
run_recognition "$r/markers.py" "$APP" > "$tmp/markers.json"
cmp "$tmp/markers.json" "$r/markers.json"
```

The verifier compares per-item hashes, errors and outcomes, excluding timestamps. The six U12 diagnostics independently reconstruct the synthetic PCM, confirm each word-error count and run the unedited output through the real review function. They make no lookup. The input bytes must match the [manifest](../../first-pass/audio.json). For controls with identical old and new model inputs, one decode is reused. Otherwise each decoder receives the same waveform once. The originals are always freshly decoded. All transcript digests include punctuation and capitalization.

The timing comparison uses known prompts with previously untried lead times. The margin was first selected on a different timing pattern. These checks measure sensitivity to timing, gain and added noise on familiar speech. They cannot establish accuracy for new speakers.

| Condition | Leading samples | Gain | Added noise |
| --- | ---: | ---: | --- |
| 0 | 17,437 | 1 | None |
| 1 | 9,661 | 0.33 | None |
| 2 | 15,221 | 0.19 | Seeded Gaussian, 35 dB below the scaled input standard deviation |

Each condition adds 9,361 trailing quiet samples before noise. Homophones require the intended keyword. Other contrasts and stop commands require a complete normalized match.

## Replay the service

[Staging](stage.py) creates a new detached sparse checkout at the evaluation revision `d7b133a`. It overlays the verified service sources, helper and review component. A digest over the 143 service files identifies the running implementation. The only change to the private runner restricts it to that exact digest. The cases, expectations and prompt pins remain unchanged.

Each service input is reconstructed from the original synthetic output including all punctuation differences. Its digest must match the new decode for that voice. No edits, retries or human materials enter the service run.

```sh
service="$(python3 -IB "$r/stage.py" "$APP")"
(
  cd "$service"
  lane=resources/docs/ai-intelligence/live
  env -i PATH="$PATH" HOME="$HOME" node "$lane/run.mjs" --offline gb us
  env -i PATH="$PATH" HOME="$HOME" SHERO_ENGINE_DIR="$repo/../llm_inference_engine_v1" \
    python3 -IB "$lane/private.py" gb us
)
node "$r/service.mjs" "$service" > "$tmp/service.json"
```

The offline test uses deterministic responses and makes zero model calls. The next command launches and stops the isolated local model. The comparison checks every expected step, input ID, dispatch count and service label. Time values can vary with host load. Record additional runs separately.
