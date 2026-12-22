# S04 follow-up · Matching drafts and permission dates

**22 December 2026 · J03 → J04 · P0-05 · Local verification with fictional accounts**

[Gallery](index.html) · [Matching draft](draft.png) · [Immediate result](focus.png) · [Deadline cases](deadline.png) · [Safari controls](toolbar.png) · [Test output](verification.txt) · [Earlier S04 evidence](../s04-review/README.md)

## What changed for the member

- **Read the same end date before and after saving.** A permission ending at midnight on May 10 in Washington, DC allows use through May 9. Compare the [preview](browser/s04-midnight-preview.png) with [both uses after reload](browser/s04-midnight-saved.png). A source ending at noon displays the time. An earlier chosen day takes precedence. These changes affect display only. The server still enforces the saved permissions and expiry.
- **See what is saved while editing.** Starting a [matching edit](browser/s04-matching-draft.png) clears the previous confirmation. The saved status reads “Currently off” while the unsaved choice explains what saving would do. Save matching gets primary emphasis. Preview exact wording remains available, and cancelling restores focus and retains the draft.
- **Keep separate edits separate.** Selecting Running and approving its wording preserves Travel’s [unsaved requirement and end date](browser/s04-travel-draft.png). The test reads the server between actions to verify that the first request leaves Travel unchanged. Travel takes effect only after its own confirmation. A foreground check hides outdated choices when another tab changes the profile. Drafts last for this review, with no new persistent storage.
- **Reach actions in Safari.** After approval, the result and View portrait are visible immediately. Returning deliberately to the top can put Stop sharing partly under the browser controls. The driver scrolls, restores the expanded toolbar and checks that the full action is visible and hittable. Stop sharing and Preview exact wording both cleared the toolbar by at least 258 points in the measured positions.

## Device evidence

Every receipt identifies production build `rUJocP_tjCSzs1X-iSZQx` running locally. Each attachment below is an original app or simulator capture. The gallery puts them side by side. We checked all 40 captures and four receipts byte for byte against the test output.

| Target | Receipt | Immediately after approval | Draft | After scrolling |
|---|---|---|---|---|
| iPhone 17 Pro Simulator · iOS 27.3 Safari | [11/11](ios/run.json) | [Focus](ios/approved-focus.png) | [Edit](ios/matching-draft.png) | [Stop](ios/stop-clear.png) · [Preview](ios/preview-clear.png) |
| Pixel 7 emulator · Android 16 WebView · 412 × 839 | [11/11](pixel/run.json) | [Focus](pixel/approved-focus.png) | [Edit](pixel/matching-draft.png) | [Stop](pixel/stop-clear.png) · [Preview](pixel/preview-clear.png) |
| Galaxy Z Fold7 cover · Android 17 WebView · 411 × 869 | [11/11](cover/run.json) | [Focus](cover/approved-focus.png) | [Edit](cover/matching-draft.png) | [Stop](cover/stop-clear.png) · [Preview](cover/preview-clear.png) |
| Galaxy Z Fold7 inner · Android 17 WebView · 749 × 750 | [11/11](inner/run.json) | [Focus](inner/approved-focus.png) | [Edit](inner/matching-draft.png) | [Stop](inner/stop-clear.png) · [Preview](inner/preview-clear.png) |

The fixture finishes the fictional member’s interview with the report worker stopped. “I run on Saturdays.” remains private. Preview and Cancel made zero writes. Approval saved “I enjoy weekend runs” once with matching off. The owner’s authorized portrait omitted the private day and photo. Withdrawal removed the line. Cancelling the next preview left the new matching draft intact. The immediate capture precedes any test scroll. The separate [top position](ios/approved.png) follows a deliberate scroll.

Android sizes are CSS pixels. All Android captures had zero horizontal overflow. The physical phone reported CLOSED and OPENED on separate runs. Both checks used the active panel with no posture override. The runner only captured Shero’s temporary WebView. The package, reverse route, debug forward and active marker were absent after each run. The automated sign-in and review runs did not test a live hinge transition.

## Regression coverage

| Check | Result |
|---|---|
| Before the fix | Three of five revised draft tests failed on `fbc092e`. The old result remained visible, the matching draft lacked clear status, and the Travel edit was lost. |
| Focused review | 24/24 passed, also included in the full Chromium suite. The [deadline tests](../../../../tests/browser/review-deadlines.spec.ts) cover both uses with the browser set to Tokyo. Cases include source-only midnight, equal source and grant, daytime expiry and earlier dates over the spring clock change. |
| Independent edits | [Draft checks](../../../../tests/browser/review-drafts.spec.ts) cover both save orders, changing details, clearing the prior receipt and stale state on return. [Permission checks](../../../../tests/browser/exact-wording.spec.ts) include all four combinations, double taps, lost replies, large text and cancellation. |
| Service and browser suites | 414/414 tests in 57 files. All 238 distinct Chromium cases and the selected 100 WebKit cases passed. Build, typecheck, lint, scoped Prettier and offline Fold7 guard tests passed. |
| Acceptance | [Six WebKit steps](uat-webkit.json), [contrast](uat-contrast.json) and [ten automated accessibility states](accessibility.json) passed. The accessibility file records the time and engine without a build field. |
| Finish with the worker stopped | [30/30 reviews](benchmark.json) opened on time, p90 28 ms on local loopback. All 30 private reports stayed queued. |
| Workbook | [Recalculation and reopen](workbook.txt) verified 213 capabilities, 68 ranks and 15 journeys. CAP-015 and CAP-082 remain built locally. J04 remains 10/16 built locally. The separate dashboard build and its 53 Python and two model tests passed. |

## Reproduction and limits

Use [the local setup](../../../../README.md#start) with an isolated test database and deterministic providers. The [test record](verification.txt) lists the commands, browser selections, timings, clearance measurements and cleanup checks. The [journey](../../../../tests/exact-review-journey.ts) is shared across all four targets. Select only an authorized unlocked Fold7 with the correct physical panel active for either USB run.

The device build used the app from `fbc092e` with these S04 changes in an isolated checkout. The concurrent dashboard and roadmap commits changed no member app or service source. Typecheck, lint and dashboard tests also ran with the dashboard changes present. Check [source hashes](sources.sha256) from the repository root with `shasum -a 256 -c resources/docs/validation/s04-follow-up/sources.sha256`. Run `shasum -a 256 -c evidence.sha256` in this folder to verify the evidence.

These tests establish behavior with synthetic data. Human usability, screen-reader trials and editing the same detail again while its save is in flight remain unverified. No new live provider, deployment or enrollment was involved.
