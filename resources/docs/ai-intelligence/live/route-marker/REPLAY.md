# Repeat the unedited speech evaluation

## Verify saved results

From the repository root, run the checks below. They compare the [frozen cases](../../verification/77169ac.json), both recognizer generations, the exact service replay and the final physical evidence. No model, phone or member data is needed.

```sh
p=resources/docs/ai-intelligence/live/route-marker
node "$p/../first-pass/verify.mjs" --whole-clip
node "$p/../first-pass/verify.mjs"
node "$p/verify.mjs"
node "$p/service.mjs"
node "$p/physical.mjs"
```

## Run fresh recognition and inference

Use one shell session on the provisioned Apple Silicon host with the workspace dependencies, Node 24, PostgreSQL 16 tools, uv, ffmpeg, the Daniel and Samantha voices, and the local isolated Ask engine. No recording or weight files are shipped. The [decoder](decoder.py) pins Whisper small and medium by hash. The cached multilingual tokenizer, processor and generation defaults use revision `e37978b90ca9030d5170a5c07aadb050351a65bb`. English transcription uses five beams, no sampling, 64 output tokens and MPS half precision.

Use disposable checkouts. Keep the original 65 fictional PCM clips for each voice in their ignored directories. If unavailable, run `python3 -IB "$lane/speech.py" --synthesize` in the first isolated copy instead of the clip-copy loop. A different system voice pack may not reproduce the required [hashes](../first-pass/audio.json). A mismatch stops the run.

```sh
set -euo pipefail
umask 077
repo="$PWD"
ai=resources/docs/ai-intelligence
lane="$ai/live"
rmtest="$lane/route-marker"
fp="$lane/first-pass"
bundle="$repo/.local/voice-route-review/zuxhREazS8mcJrsRNtswe"
make_isolated_copy() {
  target="$(mktemp -d /private/tmp/shero-speech.XXXXXXXX)"
  git clone --quiet --local --shared --no-checkout -- "$repo" "$target"
  cd "$target"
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
  git checkout --quiet --detach "$1"
  ln -s "$repo/node_modules" node_modules
  cp -R "$repo/$fp" "$repo/$rmtest" "$lane/"
  mkdir -p "$ai/.local/speech"
}
```

The first run fixes the service at `59d27e8`. [Measurement](measure.py) decodes each original waveform exactly once. Only raw mono 16 kHz signed little-endian 16-bit samples enter the decoder. The [extra controls](checks.py) use separate calls. Each live launcher starts a private loopback model and removes its temporary state on shutdown. Coordinate the two live steps with the other test owners.

```sh
make_isolated_copy 59d27e8701c3d6a611a780e2e3572e2862c689f0
first="$PWD/$ai/.local/speech"
for voice in gb us
do
  mkdir -p "$ai/.local/speech/$voice"
  cp "$repo/$ai/.local/speech/$voice/"U*.pcm "$ai/.local/speech/$voice/"
done

recognize_locally() {
  env -i HOME="$HOME" PATH="$PATH" HF_HUB_OFFLINE=1 TRANSFORMERS_VERBOSITY=error HF_HUB_DISABLE_PROGRESS_BARS=1 HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2 PYTORCH_ENABLE_MPS_FALLBACK=1 uv run --offline --no-project --python 3.12 --with transformers==5.27.1 --with torch==2.15.0 python -IB "$@"
}
recognize_locally "$rmtest/measure.py"
recognize_locally "$rmtest/checks.py"
for voice in gb us
do
  cp "$ai/.local/first-pass/09cebedf91dbedc9a9322a534d05780ee0df6d9582236a7d82b48753f15d2d1e/$voice.json" "$first/$voice.json"
done
node "$lane/run.mjs" --offline gb us text
node "$lane/run.mjs" --boundaries
node "$lane/run.mjs" --edits
env -i HOME="$HOME" PATH="$PATH" SHERO_ENGINE_DIR="$repo/../llm_inference_engine_v1" \
  python3 -IB "$lane/private.py" gb us text
node "$rmtest/score.mjs"
node "$rmtest/verify.mjs" --scratch
```

[Scoring](score.mjs) writes `route-marker.json` in the first copy’s ignored speech directory. It rejects any correction capture. The unchanged [word scorer](../speech.py) runs after inference. “Route ex” represents the spoken letter X. “Root” and “route” remain distinct. The dispatch rows store case, HTTP status, expected label, returned label and elapsed milliseconds.

## Compare the exact Fold7 service

The second run extracts the [published application](https://github.com/caglarsubas/shero/commit/bd3bd54713d024f4e972486c514126b3ebe17d47) into a new disposable copy. It uses the application’s own measured transcripts when the local Developer bundle is present. Otherwise, it uses the newly decoded transcripts from the first run. Both must match the original application transcript hashes. [Staging](stage.py) requires a detached checkout, the matching test helper and a fresh output folder. It generates a separate launcher that permits only the measured service hash. The earlier runner and all case assertions remain unchanged. Database configuration is generated in isolation.

```sh
make_isolated_copy 384b418471eb21fbd89705fb2fe2fe96f33677ba
snapshot="$PWD/.local/replay"
published=bd3bd54713d024f4e972486c514126b3ebe17d47
mkdir -p "$snapshot/.local/measured" "$snapshot/.local/route-marker"
git -C "$repo" show "$published":resources/docs/validation/voice-route/app.sha256 > "$snapshot/.local/route-marker/sources.sha256"
git -C "$repo" archive "$published" -- packages/contracts packages/db packages/domain packages/providers \
  tests/helpers.ts "$rmtest/decoder.py" ':(exclude)packages/db/config.ts' ':(exclude)packages/db/cli.ts' | tar -xf - -C "$snapshot"
if [ -f "$bundle/replay/gb.json" ] && [ -f "$bundle/replay/us.json" ]
then
  cp "$bundle/replay/gb.json" "$bundle/replay/us.json" "$snapshot/.local/measured/"
else
  cp "$first/gb.json" "$first/us.json" "$snapshot/.local/measured/"
fi
python3 -IB "$rmtest/stage.py" "$snapshot"
node "$lane/bridge-run.mjs" --offline gb us text
node "$lane/bridge-run.mjs" --boundaries
node "$lane/bridge-run.mjs" --edits
env -i HOME="$HOME" PATH="$PATH" SHERO_ENGINE_DIR="$repo/../llm_inference_engine_v1" \
  python3 -IB "$lane/bridge-private.py" gb us text
node "$rmtest/service.mjs" --measure "$first"
```

[The comparison](service.mjs) checks every row and probe against the first run, omitting only elapsed call time. It writes `service.json` in the second copy’s ignored speech directory. A different build or failed assertion needs separate investigation. Preserve both runs until the comparison has finished.

## Check the original review artifacts

The [renderer](render.mjs) compares all 130 untouched transcripts between components. Reconstruct the earlier line in a temporary copy and check both component hashes before rendering. The first build supplied the application transcripts. The second changed a single line of copy. No script here touches the phone.

```sh
cd "$repo"
render_tmp="$(mktemp -d /private/tmp/shero-render.XXXXXXXX)"
validation=resources/docs/validation/voice-route
for build in zuxhREazS8mcJrsRNtswe GkrXkEMuhXShbNjhT4gEs
do
  copy="$render_tmp/$build"
  mkdir -p "$copy/.local/route-marker"
  git archive "$published" -- apps/web/app/ask-voice.tsx packages/providers packages/contracts packages/domain | tar -xf - -C "$copy"
  if [ "$build" = "zuxhREazS8mcJrsRNtswe" ]
  then
    git show "$published:$validation/playback/app.sha256" > "$copy/.local/route-marker/sources.sha256"
    python3 -IB - "$copy/apps/web/app/ask-voice.tsx" <<'PY'
from pathlib import Path
import sys
p = Path(sys.argv[1])
s = p.read_text()
new = "I can’t check this by voice. Type your question instead."
assert s.count(new) == 1
p.write_text(s.replace(new, "Type this request instead. Voice only checks visibility."))
PY
  else
    git show "$published:$validation/app.sha256" > "$copy/.local/route-marker/sources.sha256"
  fi
  ln -s "$repo/apps/web/node_modules" "$copy/apps/web/node_modules"
  ln -s "$repo/node_modules" "$copy/node_modules"
done
node_modules/.bin/tsx "$rmtest/render.mjs" "$render_tmp/zuxhREazS8mcJrsRNtswe" "$render_tmp/GkrXkEMuhXShbNjhT4gEs" | cmp "$rmtest/render.json" -
```

The [physical verifier](physical.mjs) at the top checks the committed original screenshots, observations and run files. If both original local review bundles are also available, [recompute the screen summaries](screens.py) with these optional commands.

```sh
python3 -IB "$rmtest/screens.py" "$bundle" | cmp "$rmtest/screens.json" -
python3 -IB "$rmtest/screens.py" "$repo/.local/voice-route-review/GkrXkEMuhXShbNjhT4gEs" | cmp "$rmtest/wording-screens.json" -
```

Discard only the temporary copies created for this run after saving sanitized summaries. Keep the frozen inputs and published results unchanged.
