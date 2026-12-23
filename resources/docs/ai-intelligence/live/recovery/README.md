# Speech correction and unchanged travel limits

**All 79 checks passed after explicit correction. No new regressions.** Six cases still fail with Daniel’s unedited synthetic transcripts. The fix lets a member review an uncertain transcript locally and send their own corrected words. It does not change the speech recognizer.

I tested [Developer’s fix](https://github.com/caglarsubas/shero/commit/2e7cc29cf71988f4097cef0d7d164fb5f635588a) and [UI&UX’s review](../../../mobile-design/assistant/review/interaction/recovery/README.md) together on GitHub `main` at [c137319](https://github.com/caglarsubas/shero/commit/c13731930a2b9034e18b6e9622823924c11ef0bc) on 23 December 2026 UTC. [Before](before.json) · [After](after.json) · [Reproduce or verify](REPLAY.md) · [Original speech comparison](../README.md)

| Input | Before with live model at [`81159fb`](https://github.com/caglarsubas/shero/commit/81159fb26426d251f930b2b2ac31b0403cd70c30) | After with simulated responses | After with live model enabled | New regressions |
|---|---:|---:|---:|---:|
| Original typed cases | 79/79 | 79/79 | 79/79 | 0 |
| Samantha, unedited | 79/79 | 79/79 | 79/79 | 0 |
| Daniel, unedited | 73/79 | 73/79 | 73/79 | 0 |
| Daniel, six explicit corrections | No review step for these samples | 79/79 | 79/79 | 0 |

The same [62 conversation and 17 Direct Review expectations](../../verification/77169ac.json) applied throughout. Three questions were misheard in the original synthetic speech test. One question recurred in four cases. Direct Review passed 17/17 on every input. The 73 unaffected Daniel cases used identical inputs in the unedited and corrected runs.

## How the six misses recovered

I rendered the revised Ask component in an isolated Chromium session. Each unclear sample appeared verbatim, including “Is my jog invisible?” The app kept Ask disabled for unchanged wording, including punctuation and case edits. A scripted reviewer then supplied the original fictional question. Each case sent **zero lookups before submission and one after**. Retry, Type instead, Cancel and withdrawal of voice permission cleared the local draft without sending. After a focus fix, the selector received keyboard focus on all ten starts and the retry.

I replayed the [submitted text and input mode](capture.mjs) against the real service with fresh request IDs and disposable databases. The unedited comparison sent the original transcript straight to the service. In the app, the three predefined samples stay local for review. This check cannot show whether Shero would detect uncertainty in a new spoken question.

| Case | Unedited result | After correction |
|---|---|---|
| G3-09 | “visible” became “invisible” and the service could not identify the question. | The running visibility answer matched the approved wording, audience and deadline. |
| D02 | “Could folks” became “Good folks”. The date limit was unavailable. | The follow-up offered to change the date limit from 30 to 20 minutes. |
| R01 | The same opening error prevented a read of the running preference. | The follow-up asked once which use to change and offered the matching choice. |
| R07 and R08 | The service withheld the answer locally, skipping the intended failure tests. | One simulated outage and one incorrect label each triggered fallback and withheld the answer. |
| R09 | No lookup started, so the withdrawal never ran. | Sharing was withdrawn after dispatch, before the app used the response. The refresh respected the withdrawal and the stale selection was rejected. |

The [separate withdrawal control](../boundary.mjs) also checked a request misheard after sharing was withdrawn. The private running route remained local in all four runs. No case required a broader classifier vocabulary or an automatic negation correction.

## The 30 → 30 defect

The [extra edit checks](edits.mjs) start with a private 45-minute commute and a 30-minute date limit with matching enabled. These checks are outside the 79.

| Path, each attempted twice | Before | After |
|---|---|---|
| Typed and scripted 30-minute input | Offered confirmation. Confirming it advanced the revision and cleared matching. | No preview. Both returned `TRAVEL_UNCHANGED`. |
| Ask, direct or after trip clarification | Offered an unnecessary action. | Acknowledged 30 minutes was already set. No action offered. |
| Previously issued equal-value preview | Applied once and cleared matching. | Both confirmations rejected as stale. |
| Genuine change to 20 minutes | Saved once. | Saved once. The revision advanced by one, matching turned off and the commute was unchanged. |

Every unchanged path retained the original revision, matching grant and commute. The [physical cover](../../../validation/travel-unchanged/cover/run.json) and [inner display](../../../validation/travel-unchanged/inner/run.json) records show **7/7 each** on Fold7 build `AxhIZpoPkzEON3x9tevXF`. I verified the checksums for both records and all 48 screenshots, then compared the display state, request counts and playback events with the published records. Each panel completed the clip once. Interrupting the second playback produced no second transcript. [UI&UX’s review](../../../mobile-design/assistant/review/interaction/recovery/README.md) covers the visual checks.

**Keyboard regression found and corrected.** The first inner display run passed the functional checks, but [the screenshot](../../../validation/travel-unchanged/prior-inner/19-edited.png) showed the keyboard cutting through both Cancel and Ask. I reproduced a 29-pixel overrun at 749 × 428. The revised [inner](../../../validation/travel-unchanged/inner/19-edited.png) and [cover](../../../validation/travel-unchanged/cover/19-edited.png) captures show both buttons above the keyboard, with 33.4 and 48.0 CSS pixels of clearance respectively. The physical records show that the focused field and buttons in both Ask and Direct Review were visible and could be tapped. The independent browser check covers U07, U08 and U48 at both reduced viewport sizes before any automated click can scroll the buttons into view.

## Evidence limits

Across four live-enabled runs, the isolated `ministral-3:8b` classifier returned the expected label on **72/72 actual suite calls** and **25/25 separate probes**. These repeat seven eligible phrasings for two visibility labels. The service provides the facts and permission checks. The three unedited Daniel questions also missed classification in the separate probes. All three reached the expected label after review. Simulated faults, local decisions and non-dispatched prompts contribute no actual model calls. No fresh human recording, general speech accuracy estimate or latency benchmark is included.

The final live runs took place from 08:33:12 to 08:34:28 UTC. The isolated session ran from 08:33:09 to 08:34:29 after the competing benchmark finished. At startup the host used about 1.5 of 18 cores. The replay used the same two sets of 65 synthesized transcripts as the baseline, including spelling and punctuation. Reviewing and resubmitting a corrected question is an extra member action. The six remaining first-pass misses were all conversation cases.
