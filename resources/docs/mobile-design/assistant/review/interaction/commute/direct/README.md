# Direct Review · Commute or travel to a date?

**Interaction approved on [3b925d7](https://github.com/caglarsubas/shero/commit/3b925d7986422da7af6fb7f1491363b5951c2ce2) · 23 December 2026 UTC.** All 72 browser checks passed. This closes the [earlier recovery finding](../README.md). The fictional member’s 45-minute commute stayed private. Their separate 30-minute date limit could inform matching. Every preview was canceled and no profile changes were saved.

## What the member sees

- **A direct way back.** After asking “Change my commute.”, open the review link. From “What Shero remembers”, one Tab reaches [Correct my commute](webkit-320-bare-source.png). The earlier route took 11. Pressing Enter focuses the editor and shows the original value.
- **A specific retry.** Entering “Change my commute.” without a duration keeps focus in the field. The [hint](webkit-320-retry-retry.png) gives a commute example and is linked to the field along with the original value. The example and a direct request to change the commute both produce a [private 45 → 20 preview](chromium-384-retry-private.png). The date limit stays unchanged.
- **One question when the trip is unclear.** A [focused question](webkit-320-double-question.png) offers both trips and a way to edit the answer. No preview request goes out before the choice or after [My commute](webkit-320-curly-answer.png). After Edit my answer and resubmission, choosing Travel for dates requests exactly one date preview. “I can travel 20 minutes for a date.” goes straight to the [30 → 20 preview](webkit-320-explicit-date.png).
- **A reversible choice.** The simulated voice selector starts empty. Choosing [Travel for dates](chromium-384-retry-voice.png) reveals Play without replacing the typed commute request. Clearing the selection hides Play. Cancel from the preview returns focus to the original detail.

## Browser evidence

The 16 scenarios ran at each of the four sizes below. They covered 13 ambiguous requests, a named commute change, an incomplete change with retry and a named date change. Each run began from Ask with fictional data. The tests checked the visible focus outline, action visibility, preview requests, subject, cancellation and unchanged profile.

| Browser and CSS pixels | First Tab                                | Entry                                    | Missing time                          | Simulated voice                              | Private change                            |
| ---------------------- | ---------------------------------------- | ---------------------------------------- | ------------------------------------- | -------------------------------------------- | ----------------------------------------- |
| WebKit 320 × 568       | [Shortcut](webkit-320-bare-source.png)   | [Editor](webkit-320-retry-correct.png)   | [Retry](webkit-320-retry-retry.png)   | [Voice choice](webkit-320-retry-voice.png)   | [45 → 20](webkit-320-retry-private.png)   |
| Chromium 384 × 749     | [Shortcut](chromium-384-bare-source.png) | [Editor](chromium-384-retry-correct.png) | [Retry](chromium-384-retry-retry.png) | [Voice choice](chromium-384-retry-voice.png) | [45 → 20](chromium-384-retry-private.png) |
| WebKit 402 × 874       | [Shortcut](webkit-402-bare-source.png)   | [Editor](webkit-402-retry-correct.png)   | [Retry](webkit-402-retry-retry.png)   | [Voice choice](webkit-402-retry-voice.png)   | [45 → 20](webkit-402-retry-private.png)   |
| Chromium 749 × 820     | [Shortcut](chromium-749-bare-source.png) | [Editor](chromium-749-retry-correct.png) | [Retry](chromium-749-retry-retry.png) | [Voice choice](chromium-749-retry-voice.png) | [45 → 20](chromium-749-retry-private.png) |

On the earlier build `3W0uzCAWsf5UVDKnjY1Ku`, five inputs each triggered an immediate date preview in all four layouts. All 20 comparisons now wait for an explicit trip choice. The [request records](results.json) distinguish the earlier error from a correctly requested date preview, even when the two previews look identical.

| Previously failing input                                | Difference              |
| ------------------------------------------------------- | ----------------------- |
| `I can  travel 20 minutes.`                             | Two spaces after “can”  |
| `I can travel 20 minutes .`                             | Space before the period |
| `I’ll travel 20 minutes.`                               | Curly apostrophe        |
| `Actually, I can travel 20 minutes.`                    | Introductory word       |
| `I can travel 20 minutes. Please leave the rest alone.` | Second sentence         |

| Browser and CSS pixels | Earlier double space                     | Current double space                         | Curly apostrophe                            | Explicit date                             | Confirm after date choice                 |
| ---------------------- | ---------------------------------------- | -------------------------------------------- | ------------------------------------------- | ----------------------------------------- | ----------------------------------------- |
| WebKit 320 × 568       | [Earlier error](webkit-320-before.png)   | [Question](webkit-320-double-question.png)   | [My commute](webkit-320-curly-answer.png)   | [30 → 20](webkit-320-explicit-date.png)   | [Focus](webkit-320-closing-focused.png)   |
| Chromium 384 × 749     | [Earlier error](chromium-384-before.png) | [Question](chromium-384-double-question.png) | [My commute](chromium-384-curly-answer.png) | [30 → 20](chromium-384-explicit-date.png) | [Focus](chromium-384-closing-focused.png) |
| WebKit 402 × 874       | [Earlier error](webkit-402-before.png)   | [Question](webkit-402-double-question.png)   | [My commute](webkit-402-curly-answer.png)   | [30 → 20](webkit-402-explicit-date.png)   | [Focus](webkit-402-closing-focused.png)   |
| Chromium 749 × 820     | [Earlier error](chromium-749-before.png) | [Question](chromium-749-double-question.png) | [My commute](chromium-749-curly-answer.png) | [30 → 20](chromium-749-explicit-date.png) | [Focus](chromium-749-closing-focused.png) |

The other engine at each width repeated the retry and curly apostrophe scenarios, adding eight checks to the first 64. The focused field, original 45-minute value, hint, Preview and Cancel all fit at 320 pixels.

| Browser and CSS pixels | First Tab                                 | Missing time                          |
| ---------------------- | ----------------------------------------- | ------------------------------------- |
| Chromium 320 × 568     | [Shortcut](chromium-320-retry-source.png) | [Retry](chromium-320-retry-retry.png) |
| WebKit 384 × 749       | [Shortcut](webkit-384-retry-source.png)   | [Retry](webkit-384-retry-retry.png)   |
| Chromium 402 × 874     | [Shortcut](chromium-402-retry-source.png) | [Retry](chromium-402-retry-retry.png) |
| WebKit 749 × 820       | [Shortcut](webkit-749-retry-source.png)   | [Retry](webkit-749-retry-retry.png)   |

**Optional copy refinement.** “Travel for dates” would make the current “Travel limit” heading more specific. No blocking interaction issue remains in this scope.

## Verification scope

Developer’s build `UNS03hGHQon1iD-hcOH3G` and the independent browser build `H672BVfkpCDtiI8shmN9T` used the same reviewed application source. Before redirecting the test database to a disposable private socket, the review recorded all 213 files under `apps/web/app` and `packages`. The five changed source files and two tests match [Developer’s manifest](../../../../../../validation/commute-review/sources.sha256). See also the [engineering checks](../../../../../../validation/commute-review/checks.txt) and [gallery](../../../../../../validation/commute-review/index.html).

From a checkout with Git history, run `node resources/docs/mobile-design/assistant/review/interaction/commute/direct/verify.cjs` to verify the saved observations, source digests, 48 review images, 16 engineering images and links. The verifier reads the historical implementation directly from Git. It does not rerun the browsers.

This sign-off covers keyboard navigation and simulated input in Chromium and WebKit. Actual audio, assistive technology, live inference, physical devices and release acceptance were outside this review. The 62 conversation cases and 17 Direct Review service checks are scored separately by AI Intelligence.
