# Ask Shero · Sharing preview and model recovery

**Visual sign-off granted for the iPhone 17 Pro Simulator and Pixel 7 emulator** on [a556fdc](https://github.com/caglarsubas/shero/commit/a556fdc7e8bb9e044341f1d150d40fc6326caa1b), build `7p2ki40q9AtxBgZSbIATR`. Both passed 19/19. The spacing issue is resolved on these two layouts. Model routing improved in the controlled tests. Severe host contention still caused timeouts.

[Compare the new screens with the previous build and prototype](recheck.html) · [Original prototype](../index.html) · [Previous decision](DECISION.md) · [Developer’s test record](../../../validation/ask-reliability/README.md)

## What the member sees

The [prototype](reference/preview.png) puts the exact sentence ahead of the decision. Both layouts keep “I enjoy weekend runs” prominent. The reader can check who may see the line, when sharing ends (May 9, 2027 at 11 AM DC), what stays private and that matching is off. **Cancel** and **Share this wording** appear together. The full **Review my choices** link is reachable immediately. The separate [explicit approval test](../../../validation/ask-reliability/browser/approved.png) shows the edited sentence with its final period and matching still off.

| Target                                                             | Visual check at normal size                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [iPhone Simulator · iOS 27.3 Safari](recheck.html#ios/J04-preview) | The [intermediate fix](../../../validation/ask-reliability/interrupted/ios-before-short-layout.png) left the link partly under the composer. With spacing based on the actual dialog height, the full target now fits even with Safari controls expanded. The [55 points](../../../validation/ask-reliability/ios/checks.txt) to the text field include composer padding. |
| [Pixel emulator · Android 16](recheck.html#pixel/J04-preview)      | The review link has a [44 CSS pixel target](../../../validation/ask-reliability/pixel/checks.txt). Both edges passed hit testing. Its bottom is 109.1 CSS pixels above the composer divider. The safety shortcuts are visible.                                                                                                                                            |

The iOS measurement ends at the text field. Android measures to the divider. At [200% text](../../../validation/ask-reliability/index.html#large), the reader scrolls to the paired decisions and can continue to the full review link in narrow portrait and short landscape. Keep that behavior and the full-size controls.

**Physical Galaxy S22 Ultra sign-off pending.** The [384 × 748 browser check](../../../validation/ask-reliability/browser/preview-384.png) reproduces the size where the target previously extended 13.5 CSS pixels past the composer. The [earlier phone image](../../../validation/ask-reliability/interrupted/s22-earlier-preview.png) belongs to a different build whose run stopped after 13 checks. The owner needs to unlock the phone for a complete run of this build. Compare the new image and receipt, including both target edges, both decisions and the gap above the composer. The [previous phone approval](DECISION.md) applies only to its recorded build.

## Model response

I counted a success only when the recorded model classification matched the requested journey. In the [controlled replay](../../../validation/ask-reliability/queue.jsonl), the model classified 16/20 requests before the old 4.5-second deadline. Both repeats passed 20/20 with one eight-second allowance inside the ten-second browser limit. The final repeat included four cold starts (up to 6.56 seconds) and four occupied-worker tests (up to 4.33 seconds waiting). Each request made one attempt.

The [configured service](../../../validation/ask-reliability/configured.jsonl) returned 12/12 final classifications in 583–752 ms. Under severe host load, all four requests timed out and used local rules. During recovery one of four still timed out. The [authenticated browser check](../../../validation/ask-reliability/browser/engine.json) recorded five classifications, including two legitimate unavailable states. These small samples measure completion under specific conditions. They cannot establish production reliability.

[Both browser suites](../../../validation/ask-reliability/checks.txt) passed 40/40. A five-second fixture response succeeded. A stalled response switched to local rules after 8.38 seconds in Chromium and 8.37 seconds in WebKit. A fresh request then succeeded. In the separate [outage example](../../../validation/ask-reliability/browser/provider-outage.png), one tap on **Show examples** [restores the choices](../../../validation/ask-reliability/browser/supported-examples.png) without resending the prompt or changing the profile. After an [interrupted interview](../../../validation/ask-reliability/browser/interrupted.png), the member can return to the saved question without exposing the unfinished answer in Ask.

## Feedback for Developer

- Keep the current decision order, direct review route and one-attempt recovery. If heavy background work can share this host, test reserved capacity with the same prompts under load before considering any longer wait.
- On [current permissions](recheck.html#ios/J04), “Review my uses” and “Review my choices” sound interchangeable. Consider “Choose sharing or matching” for the question and “Open full review” for the direct route. Keep both routes.
- In [short Safari](../../../validation/ask-reliability/ios/J04-preview.png), the top of the protected-forms hint peeks above the composer. Let the full hint enter on scroll. The two decisions and review link are clear. Both polish suggestions are nonblocking.

## Scope and verification

I checked the [40 source and test files](../../../validation/ask-reliability/sources.sha256) and [78 evidence files](../../../validation/ask-reliability/evidence.sha256) against the published revision. All five JSON receipts identify the same build. The [iOS](../../../validation/ask-reliability/ios/run.json) and [Android](../../../validation/ask-reliability/pixel/run.json) records contain the same 19 read-only checks as before, with 11 local model results across nine journeys in each run.

The viewer pairs 22 states per target across all 15 journeys. I compared the changed frames against the previous review. Seventeen Pixel images were byte-identical. Eighteen of the 22 iOS frames had identical pixels below the status area. The [additional Safari keyboard image](../../../validation/ask-reliability/ios/keyboard.png) is separate. The [multiline iPhone draft](recheck.html#ios/J07-multiline) clears the keyboard. Both [Pixel drafts](recheck.html#pixel/J07-unsent) leave 134.2 CSS pixels below Send with Android reporting the keyboard open. The [unsaved plan](recheck.html#pixel/J08-unsaved) keeps both dates and both areas.

These are fictional rehearsals with simulated voice. Physical iPhone, Fold7, screen reader and member testing remain outside this decision. The [41-case interaction review](interaction/README.md) is separate. This decision grants no release approval.

Run `node resources/docs/mobile-design/assistant/review/verify-recheck.cjs` from the repository root to check both evidence manifests, the model counts, the screenshots and the viewer in Chromium and WebKit.
