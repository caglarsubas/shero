# Ask Shero · Review a voice question

**23 December 2026 · J04 · EXT-18 · CAP-214**

[Paired gallery](index.html) · [Fold7 cover](cover/run.json) · [Fold7 inner](inner/run.json) · [Replay totals](replay.json) · [Engineering checks](checks.txt) · [Workbook checks](workbook.txt)

A member can review a fictional audio transcript, correct it, start again, type or cancel. Only pressing **Ask** on a supported visibility question requests an answer. Unsupported questions explain how to continue by typing. A private route stays in the editor. A negative phrase stays negative. The four silent examples say **Show transcript**.

## What passed

| Check | Result | Scope |
| --- | --- | --- |
| [Final cover](cover/run.json) | 19/19 · 26 original frames | SM-F966B, Android 17, physically closed, 411 × 869 CSS px |
| [Final inner](inner/run.json) | 19/19 · 26 original frames | Same phone, physically open, 749 × 750 CSS px |
| [Local recognition](replay.json) | 65/65 clips per voice | Original fictional Daniel and Samantha PCM, one decode each, no manual corrections |
| [Conversation and Direct Review](replay.json) | 79/79 for each of text, Daniel and Samantha | 62 conversations plus 17 Direct Review checks per input. Both offline and private local inference matched the frozen outcomes and dispatch counts. |
| [Earlier playback on cover](playback/cover/run.json) and [inner](playback/inner/run.json) | 7/7 per panel · 24 frames each | Speaker route, completion and interruption, unchanged limit, private correction, Cancel and keyboard |
| [Initial recognition on cover](prior/cover/run.json) and [inner](prior/inner/run.json) | 11/11 per panel | Earlier run retained separately. The four additional commute questions were added afterward. |

The final build was `GkrXkEMuhXShbNjhT4gEs`. Each panel ran six explicit lookups across U07, U08 and U48. All six used the private model and returned J04. There were no lookups on opening a transcript and no other writes or profile changes. The two runs used separate physical postures without overrides. No horizontal overflow was recorded. Both runs removed the temporary app and USB mappings. These are app-only WebView captures.

The earlier build `zuxhREazS8mcJrsRNtswe` used the same decoder and service. Reviewers found that a clear commute question could receive a circular explanation about visibility. The only change among 225 pinned application and decoder files was the wording for that state. The final run repeated both panels and added U03, U53, U54 and U56 from each synthetic voice. Each offered Type instead and Cancel, with no automatic retry or dispatch. The earlier playback evidence is attributed only to the earlier build.

## Decisions and recovery

- **Private detail.** Both raw U12 results included “Route X” with a capitalization difference. Neither the route nor a rewritten “root” entered a classifier request or reply. A separate injected “root” phrase remained verbatim. No homophone substitution was used.
- **Unclear or negative.** The intentionally incorrect text “Is my jog invisible?” stayed editable. No automatic change to “visible” occurred. Stop and Cancel work independently of recognizing those words. A delayed result after withdrawal, reapproval or cancellation is discarded.
- **Clear but unsupported.** U13 describes an edit. It offers typing without implying a hearing error. The four commute questions explain the current voice limitation. A switch to typing starts with an empty field. After permission failure the first typed character survives, and a late check respects focus that has moved.
- **Playback.** Direct Review played an actual generated MP3 with a scripted transcript. Android reported the speaker on each panel. Each first play reached 1,741 ms. The listener confirmed “I can travel thirty minutes” on both panels and only the opening “I” on the interrupted inner replay. The interrupted cover replay has player evidence only. Repeating the saved 30-minute limit produced no confirmation, permission reset or revision change. A genuine date change from 30 to 20 and a private commute change from 45 to 20 were previewed and canceled.
- **Limits.** The Mac decoded original synthetic audio. The smartphone microphone stayed disabled. These runs do not establish live human accuracy, robustness to noise, screen-reader usability, mid-task folding, or behavior on a physical iPhone or S22. There was no external speech provider, deployment or live enrollment.

## Verification

The [final source manifest](app.sha256), [previous manifest](playback/app.sha256), [changed source list](sources.sha256) and [file checksums](evidence.sha256) bind the evidence to these builds. From this commit run `python3 -B resources/docs/validation/voice-route/verify.py`. This uses only the checked-in files. It checks the one-line difference, decoded examples, service digest, panel geometry, playback events and checksums. [Replay totals](replay.json) identify the independent service comparison by digest. Independent replay and design reports are maintained separately.

The [earlier correction run](../travel-unchanged/README.md) required explicit edits to recover six failures. The original synthetic baseline scored 73/79 for Daniel. The current comparison uses the original bytes without correction, labels or prompts entering the decoder. The recognizer chooses its speed from the number of active 10 ms frames and uses a quiet lead-in for short replies. It never sees the clip name, expected phrase or conversation. U12 now keeps the word “route”. Separate recovery exercises never contribute to first-pass scores.

## Repeat on a provisioned test Mac

Use the repository’s [local setup](../../../../README.md) with Node 24, PostgreSQL 16, the project dependencies, Playwright, uv and the private local classifier. Use a disposable test database. This change requires no migration. The test harness requires a local Apple Silicon MPS environment, the cached Whisper small and medium checkpoints and the pinned tokenizer described in [decoder.py](../../ai-intelligence/live/route-marker/decoder.py). The [manifest](../../ai-intelligence/live/first-pass/audio.json) contains only hashes. Do not supply personal audio.

1. Run `pnpm typecheck`, `pnpm lint` and `pnpm test tests/voice-intent.test.ts tests/fixture-speech.test.ts`. Run `pnpm build` without a runtime flag. Use the same build for both panels. A fresh build has a new ID.
2. In a disposable copy prepare the original 65 fictional inputs per voice in `resources/docs/ai-intelligence/.local/speech/{gb,us}/`. If absent, use the [offline synthesis script](../../ai-intelligence/live/speech.py) with `--synthesize` and the original voice packs. A hash mismatch stops recognition. Create a private directory on the Mac and start the decoder in a separate terminal as below. Share the printed directory path only with the local test shell.
3. In the test shell export `SHERO_EVALUATION_DIRECTORY` to that private directory, `SHERO_RUNTIME=test`, the local disposable database variable `SHERO_DATABASE_URL` and the local engine directory `SHERO_ENGINE_DIR`. Run `SHERO_BROWSER_HARNESS=1 SHERO_TEST_SLOT=measure26 pnpm exec tsx tests/measure-fixtures.ts` in a fresh scratch checkout. It rejects pre-consent and withdrawn access and refuses to replace an existing measurement. Use `python3 -IB tests/offline-run.py chromium` and `python3 -IB tests/offline-run.py browser` for Chromium and WebKit in sequence.
4. For an explicitly authorized, unlocked Fold7 on USB, run `python3 -IB tests/offline-run.py cover` while closed and `python3 -IB tests/offline-run.py inner` after fully opening. Set `ANDROID_HOME` to the Android SDK. No posture override is needed. Direct Review audio requires separate listener consent and the `--trips-cover` and `--trips-inner` test modes.
5. Stop the decoder when finished and remove the test variables. Keep measurements in ignored test storage. The normal local application offers the text simulation only. The offline fixture endpoint requires the isolated test harness, member eligibility and current voice permission. Use typing if any dependency is unavailable. Earlier application behavior is available at `40ac824`.

```sh
umask 077
clips="$(mktemp -d /private/tmp/shero-pcm.XXXXXXXX)"
printf '%s\n' "$clips"
cp resources/docs/ai-intelligence/live/first-pass/audio.json "$clips/"
cp -R resources/docs/ai-intelligence/.local/speech/{gb,us} "$clips/"
env -i HOME="$HOME" PATH="$PATH" HF_HUB_OFFLINE=1 TRANSFORMERS_VERBOSITY=error \
  HF_HUB_DISABLE_PROGRESS_BARS=1 HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false \
  OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2 PYTORCH_ENABLE_MPS_FALLBACK=1 \
  uv run --offline --no-project --python 3.12 --with transformers==5.27.1 --with torch==2.15.0 \
  python -IB tests/fixture-decoder.py "$clips/decoder.sock"
```
