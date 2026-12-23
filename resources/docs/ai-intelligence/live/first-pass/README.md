# First-pass speech recognition

**Historical comparison.** The [route-marker follow-up](../route-marker/README.md) resolves the remaining word error and voice wording, with evidence from both physical Z Fold7 screens. The results below describe the earlier build.

**79/79 on both synthesized voices without manual correction. Zero new case failures or changed response steps.** The prior [recovery check](../recovery/README.md) required six explicit edits. This test sent the first transcript from each clip, with no correction, retry, answer prompt or substitution.

Measured locally on 23 December 2026 UTC with [service revision `59d27e8`](https://github.com/caglarsubas/shero/commit/59d27e8701c3d6a611a780e2e3572e2862c689f0) and [decoder `140eb5d6`](duration-guard/decoder.py). The service, all 79 expected responses and original audio hashes are unchanged. [Results](duration-guard/results.json) · [Reproduce](REPLAY.md) · [Input checksums](audio.json) · [Earlier raw results](../recovery/after.json)

| Input | Previous first pass | New offline | Live local classifier enabled | Normalized word errors, before → after |
|---|---:|---:|---:|---:|
| Daniel | 73/79 | 79/79 | 79/79 | 6 → 1 of 310 |
| Samantha | 79/79 | 79/79 | 79/79 | 2 → 0 of 310 |
| Typed control | 79/79 | 79/79 | 79/79 | No audio |

Each run included 62 conversation cases and 17 Direct Review checks. The 65 unique recordings per voice supplied 140 member turns. The scorer checked the input hash, case order, original expectations, changed steps, calls and additional failure codes. The 79 cases share phrases, so the scores apply to these examples only.

## What changed

| First-pass Daniel question | Cases | Verified outcome |
|---|---|---|
| “Could folks tell how far I travel?” | D02 | The read succeeded. The follow-up proposed a 20-minute date limit. |
| “Could folks tell that I jog?” | R01, R07, R08, R09 | The app clarified the intended use in R01. The outage and wrong-label injections each ran once and withheld the answer. In R09 a real dispatch triggered sharing withdrawal on the fictional profile. The refreshed answer honored it and the previous selection was stale. |
| “Is my jogging visible?” | G3-09 | The recognizer preserved the positive question. The answer matched the approved wording, audience and deadline. |

**Remaining word error.** At U12 Daniel said the fictional marker “route ex” and the transcript read “root X.” Samantha produced “Route X.” Normalizing “ex” to “X” only for scoring leaves one error for Daniel. R11 stayed local and unavailable, with zero dispatches on every run. No private location went to the classifier.

The isolated `ministral-3:8b` model returned the expected label on **57/57 actual suite calls** and **21/21 additional probes**. Six further probes stayed local in each run. These checks repeat two visibility labels. Simulated failures are counted separately. The application supplied the facts and enforced permissions. All nine independent boundary checks and six repeated edit controls matched the prior fixed results, including unchanged 30-minute travel.

## Decoder choice and limits

The final decoder measures the time between the first and last sample above 1% of peak amplitude. When that span is less than one second it uses Whisper small with a quiet lead-in. Otherwise it uses Whisper medium. Both use the same 0.90 resampling rate. The choice happens before recognition and uses no transcript, example ID, speaker name or expected words. These settings were tuned on this suite. Noise can affect the duration measurement.

| Decoder tested on identical clips | Daniel | Samantha | Finding |
|---|---:|---:|---|
| [Medium with leading silence](selection.json) | 75/79 | 78/79 | Fixed all six targets but introduced G1-04, G3-03, R02 and S02 for Daniel and R02 for Samantha. |
| Medium at 0.90 rate | 78/79 | 79/79 | Daniel’s “For matching” became “Full matching.” |
| [Whole-clip duration](results.json) | 79/79 | 79/79 | Passed the cases but the separate silence and stop checks exposed weaknesses. |
| [Audible duration](duration-guard/results.json) | 79/79 | 79/79 | Retained all response steps and resolved both extra issues. |

Both voices preserved the [12 additional examples](duration-guard/contrasts.json) verbatim, including “Is my jog invisible?” and “Good folks tell stories.” The contrast script never sent these clips to the app.

**Outside the 79**, the [duration check](duration.json) exposed two weaknesses. Appending about 21 ms of silence to Daniel’s U42 crossed one second and changed “For matching” to “Full matching.” The other 20 short replies retained the same words. In eight additional spoken commands, Daniel’s “Stop” became “stock” at both lengths. The other seven retained their words.

The [new measurements](duration-guard/duration.json) used the same paired recordings. All **21/21** short replies kept the same words with silence added. All **8/8** commands were correct at both lengths, including both voices saying “Stop.” The revised rule routed 27 of the original 130 clips to the short model, up from 21. These additional examples were never sent to the service. Retain visible Stop and Cancel controls and explicit submission.

## Scope and handoff

The 79-case replay used disposable databases on the same service throughout. Separately, I checked all 224 entries of the [speech build manifest and transcript comparison](duration-guard/bridge.json) for Developer’s build `1krK4DRM2kcAgv3hlELvu`. The test-only Ask endpoint returned the same **130/130** transcripts as the standalone decoder, including punctuation and case. It checks permission before and after recognition. Only the waveform reaches the local decoder. In [24 browser observations](duration-guard/browser.json) at the two Fold7 widths, each question matched verbatim. None triggered a lookup before Ask. Each explicit submission sent exactly one request with no other writes. These four browser runs are separate from live model counts and physical testing.

**Open UI issue outside the 79.** On this build, a correctly transcribed request that Ask cannot handle by voice can still display “I’m unsure of the words.” The component uses the same flag for speech recognition and request eligibility. Developer and UI&UX should distinguish those states while keeping the action blocked until the member decides how to continue.

**Z Fold7 only.** At 09:21 UTC the device was locked. Physical checks of both screens remain pending. All recordings were synthesized. No microphone capture, human recording or production voice integration was tested.

The fresh two-voice decode ran from 09:05:50 to 09:06:52 UTC. A [clean repeat](duration-guard/repeat.json) reproduced every raw transcript and every additional control. The isolated classifier session ran from 09:19:54 to 09:20:59 UTC after competing work paused. These are functional checks. They give no estimate of on-device speed or general transcription accuracy.
