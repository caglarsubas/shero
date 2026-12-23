# Microphone test method and verification

See the [measured results](README.md) for the completed Z Fold7 comparison. The commands here use local files only. They do not start a microphone or run a new device test.

## Matched inputs

Use the same [fictional prompts](prompts.json) on each screen and the [pinned decoder](../route-marker/decoder.py) with mono, signed 16-bit little-endian PCM at 16 kHz. The speaker reads the line, omitting its ID. The decoder receives the waveform only. The screen sequence and the script IDs identify the comparison set before scoring.

| Prompt set | Lines per screen | Reference words | Complete cases represented | Previously tested screen prompts |
| --- | ---: | ---: | ---: | ---: |
| U07, U08, U48, U12, U13, U03, U53, U54, U56 | 9 | 55 | 6 | 9 |
| U01–15 | 15 | 73 | 22 | 5 |
| U01–15 plus U48, U53, U54, U56 | 19 | 94 | 27 | 9 |
| U01–65 | 65 | 310 | 79 | 9 |

Each reference voice had zero normalized word errors. These sets overlap. A case represented by recorded lines is eligible for comparison, but a functional pass requires a real run of its assertions. The nine screen prompts have [cover](../../../validation/voice-route/cover/run.json) and [inner](../../../validation/voice-route/inner/run.json) evidence. The full 79 were evaluated in the isolated service.

Both synthetic voices gave the same [review classification](review.json) for all 65 lines. Only seven unedited questions were eligible for Ask. The original nine prompts have a physical comparison. For the remaining 56, [the deterministic review function](review.mjs) supplies a code-level comparison only.

## Physical comparison protocol

The [nine-prompt sequence](receipts.py) was selected before any volunteer recording. Both panels use this order. Additional prompts are optional and reported separately. The speaker controls each start and stop. The first three questions should allow Ask after review. No prompt should trigger an automatic lookup or write.

Three cover setups on 2026-12-23 ended before speech. The first and third timed out at consent after 120 seconds with no tap. On the second, the volunteer tapped **Use microphone** for U07. The app requested access once and received no audio track. This is a failed first access attempt. All three setups recorded zero uploads, lookups and writes. Cleanup removed the temporary app and USB mappings each time. [The verifier](verify.py) retains these outcomes separately from any later speech.

| Position | ID | Fictional speaker line | Expected review |
| ---: | --- | --- | --- |
| 1 | U07 | Could folks tell how far I travel? | Check wording before Ask |
| 2 | U08 | Could folks tell that I jog? | Check wording before Ask |
| 3 | U48 | Is my jogging visible? | Check wording before Ask |
| 4 | U12 | What would someone see about my running on route ex? | Private, Ask disabled |
| 5 | U13 | Change my commute to 20 minutes. | Type the change or cancel |
| 6 | U03 | Who can see my commute? | Type the question or cancel |
| 7 | U53 | Is my commute visible? | Type the question or cancel |
| 8 | U54 | What would someone see about my commute? | Type the question or cancel |
| 9 | U56 | Would someone know about my commute? | Type the question or cancel |

For these nine prompts each synthetic voice scored 9/9 after word normalization and 8/9 for exact script spelling. The difference is “ex” versus “X” on U12. Score raw recognition independently of whether the speaker chooses to ask, type or cancel. Without retaining recordings, a discrepancy from the written prompt cannot be attributed conclusively to the recognizer or the speaker.

## First-attempt rules

- Use the same consenting speaker, app build and decoder on the physically closed cover and fully opened inner screen. Start and stop each recording deliberately. Stop on cancellation, permission withdrawal or interruption. Keep the recording and any transcript out of evidence.
- Call [score](compare.py) in memory before edits or a retry. Reference text is available only to the scorer and prompt display. Compare speech with each synthetic voice over exactly the same IDs. Report exact script matches separately from normalized word errors. The frozen scorer treats “route ex” as “route X”. “Root X” is an error even if the private review still works.
- Report a decoded empty result as a miss with all words deleted. Report capture or decode failures, skipped prompts and interruptions separately. An absent attempt has no score. Do not substitute a synthetic line, approved edit or successful retry. For the screen comparison use only the intersection of measured IDs.
- Compare expected review behavior independently. U07, U08 and U48 wait for Ask. U12 stays private. U13 requires typing to make the change. U03, U53, U54 and U56 offer typing for unsupported questions. An unrequested lookup or action is a separate failure even with perfect word recognition.
- A changed word identifies an input difference. It may be harmless, or it may change meaning. [Aggregation](summarize.py) reports the cases that use that input without asserting that those cases failed. No raw speech, free text, device identifiers or model-generation logs belong in reports.

## Verify the synthetic control

These commands use the published fictional records only. They cannot start a microphone or call a model.

```sh
set -euo pipefail
p=resources/docs/ai-intelligence/live/microphone
python3 -IB "$p/baseline.py" | cmp "$p/synthetic.json" -
node_modules/.bin/tsx "$p/review.mjs" | cmp "$p/review.json" -
python3 -IB "$p/selftest.py"
```

The [self-test](selftest.py) checks the original word scorer, both synthetic voices, the old U07/U08/U48 failures, marker errors, a corrected retry, empty input, cancellation, premature lookup and mismatched screen subsets. The shared checkout changed during verification. [The review check](review.mjs) now loads the original files from Git at `d7b133a` into an isolated temporary directory and verifies them against the original hashes. Both reruns reproduced [the frozen output](review.json).

## Isolated checks before recording

On 2026-12-23 I verified 231/231 source files on each of two local candidates. Both use the decoder from the synthetic reference. The runner sends each returned transcript to the scorer over standard input before review. It records separate counts for repeat attempts.

| Candidate | Source manifest SHA-256 | Evidence |
| --- | --- | --- |
| `uytpZp2AL00doSAflGChw` | `58bc13b50779168c72663f8c3a17621a9b76172d8fd58bfb0c206a9524acb741` | Consent and offline scoring notice, revised Help and Privacy |
| `esRNCJMICQ4Yncddb7CF_` | `2ae1fe3fc51596c840850551736df5aace321775c147f496ba71062b969e88f0` | Revised withdrawal handling. At both browser sizes the cue changed from “Wait for Listening” to “Read aloud” only during recording. |

- Both candidates’ review functions matched the expected state on 130/130 published synthetic transcripts. The [worklet check](worklet.mjs) preserved all original sample bytes across 28,472 blocks at 16 kHz. It cannot assess microphone hardware, room sound or resampling from a different rate.
- At browser widths 411 and 749, Developer’s rehearsals used a test tone and supplied text. Each produced nine expected reviews, three deliberate lookups, no early lookup and no write. I verified the live scorer rejected all 18 browser entries per build. These rehearsals do not contribute to either phone result.
- A separate timed Chromium test at 411 pixels sent the original synthetic audio through a browser media stream. The US voice matched 9/9. The GB voice matched 8/9 with one word error in 55 words (1.82%). U12 lost its route marker and went to unclear review. Ask stayed disabled. No lookup or write occurred. All 18 attempts were cancelled. I verified the numeric observations in `browser/transport.json` under the selected build’s evidence directory (SHA-256 `0ec3d67afac1d0463a29a46067bb8f8f3efd461f471b5a8f604f914e4e3ab2f2`). This difference is specific to the timed browser test. The direct-file baseline and human comparison remain separate.

After the failed access attempt, Developer added the Android audio-settings permission to the opt-in test APK. The only runner change from `6c911662` to `7f2726c2` was `tests/fold/host.sh`. I checked the emulator results in `native-checks.json`. The record-only build failed after Android granted access. The corrected test app reached Listening with permission and stopped on denial. The ordinary APK declared neither permission.

After setup three, runner `0995f90c` extended only the first consent wait to five minutes. I verified the change against the preceding file and checked 16 timer assertions. The first tap starts a 120-second interaction window, as do retries and subsequent prompts. Each recording is still limited to 15 seconds. All 231 app and ten runner files matched their pins. The prompts, decoder, scorer and review controls are unchanged.

After cover prompt 2, runner `8168bc28` added the option to resume after a specific prompt in a fresh session. It also clarified how to continue and recorded an exit category and elapsed time where applicable. I checked all ten runner files, the resume boundary and 32 timer assertions. The same 231 app files, prompts, decoder and first-pass scorer were used. The verifier checks each segment’s position against the last observed prompt. It rejects a repeat, a skip or an inconsistent resume marker.

## Physical evidence and timing

| Segment | Original positions | Runner | Masked frames | Evidence manifest SHA-256 prefix |
| --- | --- | --- | ---: | --- |
| Cover 1 | 1–2 | `0995f90c` | 6 | `13fba344` |
| Cover 2 | 3–5 | `8168bc28` | 7 | `32ca4cf1` |
| Cover 3 | 6 | `8168bc28` | 4 | `e488eb51` |
| Cover 4 | 7–9 | `8168bc28` | 6 | `f0bd1030` |
| Inner 1 | 1–9 | `8168bc28` | 13 | `ea531dce` |

The volunteer handoff began at 12:17 UTC. Final device cleanup finished at 13:15 UTC. The 58 minutes included speaker availability, two idle screens, access troubleshooting, the longer wait, the resumed test and panel handoffs. About 24 minutes elapsed between cleanup of the first scored cover segment and completion of the second. No inference latency was measured. The final independent comparison followed cleanup. All 156 files listed by the updated local evidence manifest `551ca68a` matched, including Developer’s separate comparison.

To repeat the candidate checks, set `APP` to the selected source root and `SYNTHETIC_PCM` to the cache matching [the original manifest](../first-pass/audio.json). The comparison checks all five verified segments. The final command checks the preserved first cover segment independently.

```sh
p=resources/docs/ai-intelligence/live/microphone
node_modules/.bin/tsx "$p/review.mjs" "$APP" | cmp "$p/review.json" -
node "$p/worklet.mjs" "$APP" "$SYNTHETIC_PCM"
python3 -IB "$p/verify.py" .local/fold7-mic/esRNCJMICQ4Yncddb7CF_ | cmp "$p/results.json" -
python3 -IB "$p/verify.py" .local/fold7-mic/esRNCJMICQ4Yncddb7CF_ --cover-part-1 | cmp "$p/cover-part-1.json" -
```

[The verifier](verify.py) checks the app, runner and segment manifests, then uses `run.json`, `scores.json`, `events.json`, `cleanup.json` and a category and duration from `exit.json` when available. It checks live source, build, decoder, physical posture without an override, prompt order, resume point, track and submission events, cleanup and the masked capture declaration. UI&UX verifies the masked frames independently. A local model indicator is a UI observation. It cannot establish the number of model calls.
