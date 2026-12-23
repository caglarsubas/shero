# Ask Shero speech recognition · Galaxy S22 Ultra

[Screen gallery](index.html) · [Test counts](checks.json) · [Build files](app.sha256) · [Runner](runner.sha256) · [Verify](verify.py) · [Earlier S22 study](../voice-microphone/README.md)

## Phone results

**The nine new microphone readings are pending.** The connected Galaxy S22 Ultra (SM-S908E, Android 16) went to sleep before the temporary recovery app gained focus. The test stopped before microphone access. The temporary app and USB mappings were removed. There are no new physical screenshots, speaker scores or claims of on-device recognition. Both Fold7 panels also remain open for this revision.

The [earlier phone run](../voice-microphone/live/s22/scores.json) had four word matches out of nine completed readings, including a U07 retake. The original U07 did not have a score. Four of eight first readings matched, with four edits in 48 reference words. The previous recordings were discarded. The next comparison should keep the eight common first readings separate from the first scored U07.

## Why some answers were wrong

In the earlier study, the recognizer missed words in the two visibility questions U07 and U08 and one commute question U03. Those reviews stayed unresolved. U54 still reached typing after a word error. U12 lost a route marker to a homophone. The app kept the content private. None of these errors justifies converting “root” to “route”, deleting a negative or changing an unclear sentence into a permission.

The earlier study retained numerical scores only. There is no original speaker audio to replay, so its errors cannot be attributed to a particular noise level, pronunciation or microphone. We reproduced a **recording sensitivity** on identical synthetic speech. Adding silence, reducing level and mixing steady noise changed the recognition of U12. The [frozen scoring rules](../../ai-intelligence/live/microphone/compare.py) normalize numbers, punctuation and selected pronunciations for comparison only. They never edit the review.

## What changed

- A phone-side meter looks at existing 100 ms windows. A quiet start, detected sound and sustained clipping have distinct hints. Short pauses do not keep tripping the quiet hint. The overload indicator has an 800 ms hold to avoid flicker. Stop and Cancel stay in place as the message wraps. [Quiet](browser/chromium-384/quiet.png) · [Sound](browser/chromium-384/sound.png) · [Overload](browser/chromium-384/loud.png)
- [Offline preprocessing](../../../../tests/speech-input.py) estimates noise from both ends of the clip. It attenuates stationary background sound only when the two quiet ends agree and speech power is at least 100 times the median quiet power. It checks the very last 10 ms even when the recording ends off the frame grid. Very short clips, silent edges and unstable edges bypass this filtering. The gain in a frequency band never goes below one quarter. The existing recognizer runs once per submission.
- The runner checks a private local socket against the recognition source digest before and after real testing. Wrong, missing and truncated responses fail closed. The decoder retains counts of clips processed and adjusted across the run. It receives a waveform without the test ID, prompt, expected words or conversational context.
- The ordinary rehearsal keeps microphone access disabled. In the opt-in test, permission and a tap are required. Stop ends capture before audio travels over USB to the connected Mac. Review is editable. Only the speaker can choose to Ask. Discard, retry, typing and access withdrawal remain independent. No cloud transcription, retained speech, profile writes or change to enrollment.

## Recognition tests

| Input | Compared | Result |
| --- | ---: | --- |
| Matched recordings with a late start | 18 | 18 before and after |
| Matched recordings with a late start and reduced level | 18 | 17 before and after |
| Matched recordings with lower level and steady noise | 18 | 16 before, 17 after |
| Original synthetic voices through the web audio transport | 18 | All 18 matched on first review. No lookups or writes |
| Chromium, Firefox and WebKit through the local recognizer | 3 | All three returned the intended synthetic question |
| Different local model, Qwen3-ASR 1.7B 4-bit | 130 | 129 matches. Rejected because it lost a clean U12 recording |

**51 to 52 matches out of 54.** The gain was the US English U12 recording with steady noise. The British English U12 recording still missed in two conditions. [Paired counts and waveform hashes](measurements/paired.json) · [Alternative model](measurements/alternative.json) · [British English transport](transport/gb-scores.json) · [US English transport](transport/us-scores.json)

A separate [automatic volume boost](measurements/gain-probe.json) reached 53/54 on the synthetic stress set, but it lost one previously correct check containing a negation in a separate sample. That reduced the contrast score from 39/40 to 38/40. We rejected the boost. These counts alone do not say which word was missed.

The final guard preserved the preprocessed waveform for all 389 blinded inputs compared with the independently evaluated filter. It adjusted 94 waveforms. This checks equivalence between implementations. It does not establish 389 correct transcriptions. The independent synthetic comparison reported 130/130 original clips, 21/21 padded clips, 72/72 existing controls, 70/72 additional prompt recordings and 39/40 additional contrasts. The last two sets had the same results as before. The full comparison scored 384/389 against 383/389 at baseline. These synthetic outcomes cannot predict an individual speaker’s accuracy.

## Regression checks

- Production build `xPTqQTKNrZZqA5B4X8mI1`. Type checking, lint with informational diagnostics, offline USB guards and 499 application tests across 68 files passed. Independently maintained matching research was excluded. After the last-sample guard, type checking, lint, USB guards and eight focused tests passed again.
- Five acoustic tests cover invalid buffers, short input, clean and unstable edges, noise reduction, timing, untouched transcription, single-pass recognition and all 159 ways to end between 10 ms boundaries. A red regression found the final partial frame issue. The guard now bypasses filtering in all 159 abrupt-peak cases and keeps filtering in all 159 steady controls.
- Chromium, Firefox and WebKit passed 35 opt-in cases each plus one real recognizer transport case each, 108 in total. The six repeated level checks at 320 and 384 CSS pixels are included once. Chromium and WebKit each passed seven ordinary-mode checks. An earlier synthetic run timed out before the service counted a single clip. A fresh service counted all 21 subsequent transport requests. The final decoder reproduced all 21 and all 54 paired results. None of the 21 transport clips triggered noise reduction. No cause was established for the initial timeout.
- UI review tested transitions among hints and hit positions independently. The initial hint could move controls by 25.8 CSS pixels. Two lines of reserved space removed the shift. Visible feedback changed 11 times in a rapid overload test before the hold was added, then once on warning and once on recovery.

## Repeat the checks

Verify the hashes, saved receipts and totals at this commit with `python3 -B resources/docs/validation/voice-s22/verify.py`. No model, database or device is required for verification. For fresh tests use an isolated test database and a separate private folder for the decoder socket. Build with `pnpm build` before enabling the microphone harness. Keep the model cache offline.

```sh
pnpm typecheck
pnpm lint
pnpm test $(rg --files-without-match 'matching-research' tests/*.test.ts | sort)
bash tests/fold/verify.sh
export HF_HUB_OFFLINE=1 HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2 PYTORCH_ENABLE_MPS_FALLBACK=1
uv run --offline --no-project --python 3.12 --with transformers==5.27.1 --with torch==2.15.0 python -IB tests/speech-signal-check.py
```

[Replay](replay.py) takes one directory with the original fictional audio fixtures from the offline evaluation. Use the same Python environment and replace the final script above with `resources/docs/validation/voice-s22/replay.py "$SHERO_SYNTHETIC_CHECK"`. It checks every synthetic waveform digest and compares the original and revised decoder on each of 54 clips. No recording or model weights are included here.

Follow the [local harness steps](../voice-microphone/README.md#reproduce-locally) at this revision. Start the offline decoder on the private socket and wait for `Decoder ready` with the digest in [checks.json](checks.json). Set `SHERO_RUNTIME=test`, `SHERO_MICROPHONE=1` and `SHERO_EVALUATION_DIRECTORY` in the isolated harness only. For the generated transport checks use `SHERO_TEST_SLOT=miccontrol pnpm exec tsx tests/mic-control.ts` and `pnpm exec playwright test tests/browser/microphone.spec.ts --browser=all`. Stop the service, unset the synthetic fixture path and start a clean service for live measurements.

Only with an authorized, awake, unlocked S22 Ultra and a willing speaker, set `SHERO_MIC_BUILD` to the built web ID. Use `SHERO_TEST_SLOT=fold SHERO_MIC_DIAGNOSTIC=1 pnpm exec tsx tests/fold/usb.ts --mic-s22` for an automatic recovery control without microphone permission. After cleanup and speaker readiness, use `SHERO_SPEAKER_PRESENT=1 SHERO_MIC_PROMPTS=9 python3 -B tests/offline-run.py mic-s22`. The speaker controls each permission, recording, lookup and advance. Check that the temporary package and both USB mappings have gone. A new reading never replaces a previous score.
