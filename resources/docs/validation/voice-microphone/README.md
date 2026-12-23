# Ask Shero microphone review on the Galaxy S22 Ultra

[Compare screens](index.html) · [Engineering checks](checks.json) · [Source list](app.sha256) · [Phone runner](runner.sha256) · [Verify evidence](verify.py)

The local experiment uses a fictional account and a short script. Enrollment remains closed. The phone captures speech only after a tap and a native permission grant. Stop sends a single clip to the attached Mac over USB. The Mac runs the recognizer offline. A separate, deliberate Ask can request an authorized visibility answer. Neither step changes the member’s profile or permissions.

## Results

**The physical Galaxy S22 Ultra completed all nine prompts without another closure. Recognition remains open.** The final run had four exact matches in nine readings, including the U07 retake. Across the eight scored first readings, four matched, with four word edits in 48 reference words (8.3%). The first U07 had no score. Its retake missed by two words and stays separate from first readings. The final launch recorded six word edits in 55 reference words (10.9%). The script provides the reference. With no retained audio, we cannot assign each difference to the recognizer or the reading.

[Final phone run](live/s22/run.json) · [Numeric scores](live/s22/scores.json) · [Checkpoints](live/s22/checkpoints.json) · [Actions](live/s22/events.json) · [Navigation](live/s22/navigation.json) · [Cleanup](live/s22/cleanup.json)

| Prompt | Word edits | Review and action |
| --- | ---: | --- |
| U07 retake | 2 | Unclear. Held for review. |
| U08 | 1 | Unclear. Held for review. |
| U48 | 0 | Visibility question. One deliberate Ask returned a local model answer. |
| U12 | 1 | Route marker misheard as its homophone. The review stayed private. |
| U13 | 0 | Change request. Offered typing. |
| U03 | 1 | Unclear. Held for review. |
| U53 | 0 | Commute question. Offered typing. |
| U54 | 1 | Commute question. Offered typing. |
| U56 | 0 | Commute question. Offered typing. |

Six of nine reviews followed the expected path. U07, U08 and U03 were unclear. The speaker made no transcript edits. All nine recordings stopped before review. No lookup occurred before Ask. There were no writes, unintended sends, active tracks at review or changes in the account snapshot. Each prompt advanced once. The speaker did not use typed recovery during the live run.

**Separate recovery control.** The [S22 control](controlled/s22/run.json) passed 4/4 without recording permission. Review remained open for 13.458 seconds. A simulated 429 cleared the transcript. Checking access returned to consent with the microphone off. Type instead opened the keyboard and kept the first character without sending it. Finish test worked explicitly. The final [control](controlled/s22/cleanup.json) and live run both removed the temporary app and both USB mappings.

**Scope.** The final physical tests used SM-S908E, Android 16, 384 × 748 CSS pixels, build `-XGSbfKevlt-D3m-lOn6R` and runner `bb9c7ef37a3b`. UI&UX approved the S22 interaction and AI Intelligence checked the scores. Both Fold7 panels still need this build. The earlier Fold7 cover (5/8 scored, one missing) and inner (4/9) belong to `esRNCJMICQ4Yncddb7CF_`. The devices and readings differ. These samples do not establish a live accuracy gain. Further tests should include consented speakers, route homophones and varying noise levels, with the same frozen scorer and no prompting from reference answers.

A first attempt starts with the speaker’s first tap on Use microphone for a given prompt. A missing recording has no accuracy score. An edit, retry or later success never replaces that attempt. Word comparisons use the frozen [scorer](../../ai-intelligence/live/microphone/compare.py). It normalizes case, punctuation, numbers and the spoken marker “route ex” for comparison only. Literal equality is reported separately. No script, prior phrase, clip name or reference text is an input to the recognizer.

## What changed

- **Speech.** Listening appears once the Web Audio processor delivers input. The capture deadline stays at 15 seconds. [Decoder 84a849f2](../../ai-intelligence/live/microphone/retest/decoder.py) bounds long outer silence before one offline decode through the pinned [09cebedf model path](../../ai-intelligence/live/route-marker/decoder.py). It preserves short lead-ins, interior pauses and the speech signal. There is no text substitution or automatic resend.
- **Commute questions.** The transcript explains why there is no voice Ask for a commute. Type instead moves directly to the editable composer, keeps any existing typed draft and drops the voice text. Only an explicit typed Ask in the app requests the privacy answer. The speaker rehearsal blocks free-form keyboard sends entirely. Separate browser tests verify the full typed route.
- **Navigation.** Next prompt and Finish test only exist in the rehearsal. Cancel discards the current recording or review. Choosing Type instead keeps the test open. Advancing requires a deliberate tap with the microphone stopped. Exit test ends the session. The test keeps numeric counts for these actions separately.
- **Interrupted checks.** A transient setup failure, including HTTP 408 or 429, stops capture and discards the audio and transcript. Check access again makes a fresh permission check and returns to consent without starting a new recording. A changed grant, withdrawal, backgrounding or expired session still stops voice. Late callbacks cannot display the old transcript.

### S22 exit after Next prompt

The [first S22 attempt](s22-first/interrupted.json) reached the U07 answer on runner `edf5e73f5eba`. The speaker reported that Next prompt closed the app. The runner stopped before persisting a score or a failure reason. Its five frames remain separate from the corrected run.

Holding an answer for 7.8 seconds in a browser reproduced `TRACK_OR_LOOKUP`. The old runner counted the app’s permission rechecks as new questions and aborted before saving results. This explains a reproducible way to trigger the exit. The first phone attempt has no diagnostic proving that exact trigger. The failure differs from the earlier U08 event, which had no Ask.

The corrected runner saves the numeric comparison atomically before review. It counts only an explicit Ask as a lookup. It accepts rechecks only for that active attempt, subject and request text or the server-approved recheck text. The [384 px browser regression](browser/384/rechecks.json) held the answer for 8.2 seconds through two permission rechecks, then continued to the next prompt. Independent reviewers also tested a 54-second hold. The [live run](live/s22/rechecks.json) finished with no rechecks, so the long-hold proof comes from the browser. Older partial attempts remain excluded from the completed-run score.

### Earlier Fold7 closure on U08

The [first cover session](baseline/cover-part-1/events.json) ended after an unclear U08 review, with no Cancel, Ask or active track. That revision recorded only an end flag. It cannot distinguish an access check failure from an exit or a disappearing panel. The earlier runner also treated choosing Type instead as an exit in [two](baseline/cover-part-2/exit.json) [segments](baseline/cover-part-3/exit.json). These were distinct observations.

We reproduced a failure mode by interrupting the access poll during review. The earlier app left the voice flow and the test treated that as termination. The new test keeps an unclear review open for at least 12 seconds, injects a temporary failure and checks for a safe return to consent. An unexplained missing panel must remain absent at the second check before the runner reports closure. It never reopens a panel. Explicit exits and privacy signals bypass that delay. The original U08 trigger remains undetermined.

## Checks and boundaries

The application suite passed 497 tests in 66 files. Type checking, the production build and lint passed. Lint reported 55 informational diagnostics on the app run and 61 after the runner changes, with no warnings or errors. Four Chromium cases failed against the earlier app before the fixes. The opt-in browser run then passed 90 tests across Chromium, Firefox and WebKit. Another 12 tests on the same build covered route and negation handling, all four typed commute questions and their privacy answers. Chromium and WebKit each passed 32 checks with microphone access disabled. Tests for the other mode were skipped. Both temporary Android variants compiled and their permission declarations were checked.

Scripted browser rehearsals covered all nine prompts at 384, 411 and 749 CSS pixels. Each rehearsal made three deliberate, locally classified test lookups. Separate tests verified an explicit exit and withdrawal during the U08 review. The access suite distinguishes a transient timeout or rate limit from an ended session or withdrawn permission. The [test receipt](checks.json) lists individual browser cases and the [engineering source list](engineering.sha256) covers the code and tests.

The 18 synthetic transport checks used two fictional voices and the original hashed audio through a browser audio stream, the worklet, the real request and the local recognizer. All 18 matched by normalized words. Sixteen matched literally. Both U12 clips preserved the route marker and stayed private. Separately AI Intelligence measured 130/130 normalized matches on the original clips and 72/72 contrast checks. Timing, gain and noise variations improved from 48/54 to 51/54. All three remaining misses involved U12. Stress results are synthetic, and do not establish performance for other speakers or environments.

The phone recovery control has no Android recording permission. It injects an oscillator and scripted replies to test timing, interruption, keyboard access and navigation. Its result cannot count toward microphone accuracy. Captures contain the test app only. A keyboard check uses Android’s input-method flag. Controlled screens may show the supplied fictional text. The live gallery masks typed and recognized words. Script cues are the fictional lines the volunteer was invited to read. Published receipts exclude recordings, transcripts, device identifiers and credentials.

## Reproduce locally

Use the matching source revision. From the repository root run `python3 -B resources/docs/validation/voice-microphone/verify.py` to check the evidence without a phone, model or database. The historical source hashes identify the earlier build for comparison. Only the current source hashes are checked against this checkout.

Use an isolated test database, the local engine directory, the cached models and the [offline environment](../voice-route/README.md). Prepare a fresh private directory, set `SHERO_EVALUATION_DIRECTORY` to its path and `SHERO_RUNTIME=test`, `SHERO_MICROPHONE=1`. Build the app with those test variables unset. Run the following decoder in its own terminal using the same private directory.

```sh
env -i HOME="$HOME" PATH="$PATH" SHERO_MICROPHONE=1 HF_HUB_OFFLINE=1 \
  TRANSFORMERS_VERBOSITY=error HF_HUB_DISABLE_PROGRESS_BARS=1 \
  HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false OPENBLAS_NUM_THREADS=1 \
  OMP_NUM_THREADS=2 PYTORCH_ENABLE_MPS_FALLBACK=1 \
  uv run --offline --no-project --python 3.12 --with transformers==5.27.1 \
  --with torch==2.15.0 python -IB tests/fixture-decoder.py "$SHERO_EVALUATION_DIRECTORY/decoder.sock"
```

1. Run `pnpm typecheck`, `pnpm lint` and `pnpm test tests/microphone.test.ts`. For the full application suite use `pnpm test $(rg --files-without-match 'matching-research' tests/*.test.ts | sort)`. The research experiments are outside this suite.
2. With the original local fictional PCM collection in `SHERO_SYNTHETIC_CHECK`, run `SHERO_TEST_SLOT=miccontrol pnpm exec tsx tests/mic-control.ts` and `pnpm exec playwright test --browser=all tests/browser/microphone.spec.ts`. The local recordings are never added to Git. Unset the fixture variable before the phone tests.
3. Run `SHERO_MIC_DIAGNOSTIC=1 pnpm exec tsx tests/mic-dry.ts`, `SHERO_MIC_EXIT_CHECKS=1 pnpm exec tsx tests/mic-dry.ts` and `python3 -B tests/offline-run.py mic-dry` separately. These checks use synthetic browser input. The last command uses a private classifier.
4. Only with an available, unlocked test phone and a willing speaker, set `SHERO_MIC_BUILD` to the exact value of `apps/web/.next/BUILD_ID`. Set `panel=s22` for the Galaxy S22 Ultra. For a Fold7, choose `panel=cover` or `panel=inner` only after verifying the actual posture. Run `SHERO_TEST_SLOT=fold SHERO_MIC_DIAGNOSTIC=1 pnpm exec tsx tests/fold/usb.ts --mic-"$panel"` first with no speaker or USB microphone variables set. Confirm cleanup.
5. For the separate live run, use `SHERO_SPEAKER_PRESENT=1 SHERO_MIC_PROMPTS=9 python3 -B tests/offline-run.py mic-"$panel"`. The speaker controls every permission, recording, stop, lookup and advance. Verify removal of the temporary app, WebView forwarding and USB reverse mapping. On a Fold7, wait for cleanup before changing posture and repeating on the other panel at the same build ID. Stop the private decoder and clear the test variables after the checks.

For ordinary operation leave the microphone variables unset. The ordinary rehearsal denies capture. This work does not enable microphone access in production.
