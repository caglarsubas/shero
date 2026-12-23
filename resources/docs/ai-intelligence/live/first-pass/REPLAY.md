# Replay the first-pass comparison

The [selected decoder’s measurements](duration-guard/results.json) and [earlier measurements](results.json) cover fictional speech only. To verify them from the repository root without a phone, database, model or local audio files, run

```sh
node resources/docs/ai-intelligence/live/first-pass/verify.mjs
node resources/docs/ai-intelligence/live/first-pass/verify.mjs --whole-clip
```

## Repeat the test

Use a separate checkout with the workspace dependencies, Node 24, Python 3.12 via uv, PostgreSQL 16 binaries, the installed Apple Silicon model caches and the existing isolated Ask launcher. The original synthetic clips are deliberately outside Git. These commands read only the two synthetic voice directories. Do not supply microphone or personal audio.

```sh
set -eu
repo="$PWD"
ai=resources/docs/ai-intelligence
lane="$ai/live"
fp="$lane/first-pass"
tmp="$(mktemp -d /private/tmp/shero-speech.XXXXXXXX)"
git clone --quiet --local --shared --no-checkout -- "$repo" "$tmp"
cd "$tmp"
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
git checkout --quiet --detach 59d27e8701c3d6a611a780e2e3572e2862c689f0
ln -s "$repo/node_modules" node_modules
cp -R "$repo/$fp" "$lane/"
mkdir -p "$ai/.local/speech"
for voice in gb us
do
  mkdir -p "$ai/.local/speech/$voice"
  cp "$repo/$ai/.local/speech/$voice/"U*.pcm "$ai/.local/speech/$voice/"
done

recognize_locally() {
  env -i HOME="$HOME" PATH="$PATH" HF_HUB_OFFLINE=1 TRANSFORMERS_VERBOSITY=error HF_HUB_DISABLE_PROGRESS_BARS=1 HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2 PYTORCH_ENABLE_MPS_FALLBACK=1 uv run --offline --no-project --python 3.12 --with transformers==5.27.1 --with torch==2.15.0 python -IB "$@"
}
recognize_locally "$fp/measure.py"
recognize_locally "$fp/contrasts.py"
recognize_locally "$fp/duration.py"
for voice in gb us
do
  cp "$ai/.local/first-pass/140eb5d699fb3af241bb834589aaa642c5bcd7b18630b60213b6eb8903fa0a09/$voice.json" "$ai/.local/speech/$voice.json"
done
node "$lane/run.mjs" --offline gb us text
node "$lane/run.mjs" --boundaries
node "$lane/run.mjs" --edits
```

When the original clips are unavailable, generate the two sets in the disposable checkout using `python3 -IB "$lane/speech.py" --synthesize` in place of copying them. Different system voice packs may produce different recordings. [Measurement](measure.py) rejects any PCM file that does not match the [original checksums](audio.json).

## Compare live classification

Run this step in a window free of load testing. The launcher uses the local provisioned engine, disposable credentials, and a separate loopback queue. The script checks every frozen conversation and Direct Review expectation for each input. The `gb` and `us` names refer to this checkout’s new measurements.

```sh
env -i HOME="$HOME" PATH="$PATH" SHERO_ENGINE_DIR="$repo/../llm_inference_engine_v1" \
  python3 -IB "$lane/private.py" gb us text
node "$fp/score.mjs"
node "$fp/verify.mjs" --scratch
```

[Scoring](score.mjs) writes `resources/docs/ai-intelligence/.local/speech/first-pass.json` only inside the disposable copy. [Verification](verify.mjs) checks the raw transcript hashes, 79 case IDs, equality of response steps to the passing baseline, actual model dispatches, failure simulations, withdrawal, route privacy and contrast outputs. The timing fields will vary. Each primary call or probe records case ID, HTTP status, expected and returned labels, and elapsed milliseconds in that order. Keep the measurements separate from historical receipts.

## Decoder contract

The [selected decoder](duration-guard/decoder.py) takes a single raw mono, 16 kHz, signed 16-bit little-endian PCM clip on standard input. It prints one transcript. For repeated use the caller can construct one `Decoder` and call `decode(pcm_bytes)` once per clip. There is no text argument, fixture lookup, expected answer, automatic retry or replacement dictionary.

The decoder measures from the first to the last sample above 1% of the clip’s peak magnitude. A span below 16,000 samples selects Whisper small and adds a second of quiet lead-in after interpolation. Longer spans use medium. This is a measurement of signal amplitude and can include background noise. Both use the same linear interpolation at a 0.90 step, slowing and lowering the pitch uniformly. Each utterance is decoded independently with English transcription, five beams, sampling off and 64 output tokens maximum on Apple MPS in half precision. Only boundary whitespace and special tokens are removed. Normalization for error scoring runs afterwards.

The two OpenAI checkpoint hashes are pinned in the decoder. The shared tokenizer, audio processor and generation defaults use the cached multilingual frontend at `e37978b90ca9030d5170a5c07aadb050351a65bb`. The measured Python stack used PyTorch 2.15.0 and Transformers 5.27.1. No remote model or downloading is needed. A fresh installation requires the same assets.

To check the single-clip interface from the same disposable checkout, run

```sh
recognize_locally "$fp/duration-guard/decoder.py" < "$ai/.local/speech/gb/U48.pcm"
```

This last command is a diagnostic. It does not change the scored run.

## Earlier whole-clip comparison

To reproduce the [earlier version](decoder.py), start in a fresh disposable copy. Add `--whole-clip` to the three recognition scripts and to `score.mjs` and `verify.mjs`. Use `fa567f3c12996f30f7049d3827a9b05da58117d952558b2781aab3ee63012a0e` as the transcript directory name. All service commands remain identical. The whole-clip version looked at the total PCM length without filtering silence or adding a lead-in. The [earlier duration checks](duration.json) intentionally retain its two limitations.
