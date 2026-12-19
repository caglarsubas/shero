# M5 mobile usability retest · 19 December 2026

**Both fixes verified in the simulators.** Safari passed six guided checkpoints with one repeated sign-in. The Android Emulator and desktop WebKit pair passed all seven checks. The same local production build `H5z2K5YtIWK3r5Opff5K6` served the tests. Human acceptance remains open.

[Full-size comparison gallery](index.html) · [Build status](../../../BUILD_STATUS.md) · [Selected output and source hashes](verification.txt) · [Original findings](../ios/README.md#original-usability-findings)

![Shero mobile website on iOS and Android with the keyboard open and the two correction actions separated](preview.png)

## What changed

- [Keyboard handling](../../../../../apps/web/app/shared.tsx) checks the visible area on focus and resize, with one more check after keyboard movement. If necessary it scrolls the field into view with space for the submit button. Scrolling the page by a calculated distance had left the field under Safari’s controls. Targeting the field directly moved it into view. The final version also covers **Preview changes** after returning to the editor.
- The [preview](../../../../../apps/web/app/review.tsx) opens at the first change. [Revise and Cancel](../../../../../apps/web/app/shero.css) have separate outlines and space between them. They stack when the row is too narrow. Confirmation still requires an explicit choice.

## Safari · iPhone 17 Pro Simulator · iOS 27.3

Codex operated [the guided runner](../../../../../tests/ios.ts) and reviewed the captures. A temporary Xcode UI test target drove Safari in the dedicated simulator. Xcode switched the software keyboard off and back on around text input with the draft still focused. The key checks used the actual onscreen keyboard, element bounds, center taps and the resulting saved state. The [six-step receipt](ios-run.json) pairs visual checkpoints with server assertions.

| Check | Result | Full-size captures |
|---|---|---|
| 1. Interview | The empty field and filled draft both cleared the toolbar. No swipe or second focus was needed. | [Entry](ios-welcome.png) · [First focus](ios-first-focus.png) · [Keyboard](ios-keyboard.png) |
| 2. Reflection | One tap on Send with the keyboard open saved the exact answer. The optional reflection reached ready. | [Saved answer](ios-sent.png) · [Ready](ios-review.png) |
| 3. Preview | The preview showed 20 → 30 minutes and both actions without scrolling. Revise restored the text. One tap on Preview changes with the keyboard up reopened the preview. Cancel closed it. The database still held only 20 minutes. A fresh edit reopened the preview. | [First preview](ios-first-preview.png) · [Revised draft](ios-revise.png) · [Cancel](ios-cancel-state.png) · [Reopened](ios-correction.png) |
| 4. Save | Confirming and reloading in Safari left one 30-minute limit and zero 20-minute limits. Saturday and Sunday remained separate. | [Reload](ios-corrected.png) · [Counts](verification.txt) |
| 5. Service pause | Help opened Safety Center during the pause. The fictional Scam report produced one receipt and one restricted report. | [Pause](ios-paused.png) · [Receipt](ios-incident.png) |
| 6. Deletion | Back and a new visit to `/review` each showed the public welcome screen. Five simulated processors acknowledged deletion. One restricted report remained. No member sessions, profiles, answers or permissions remained. | [Dialog](ios-confirm-delete.png) · [Deleted](ios-deleted.png) · [Back](ios-back.png) · [Direct visit](ios-deletion.png) · [Database audit](ios-postcheck.json) |

**Session interruption.** When Xcode activated Safari before checkpoint 3, the expected member control was missing and Safari showed the welcome screen. Codex reopened the [same fictional member](ios-resume.png) and continued from the saved review without reseeding. This run covers the six checks with that recovery. The [subsequent investigation](../session-retest/README.md) reproduced a cookie collision with the local demo and verified a fix across seven checkpoints without signing in again.

## Android Emulator and browser regressions

- [Pixel 7 API 36 and paired WebKit receipt](mobile-run.json) includes 18 captures. The [Android test](../../../../../tests/mobile.ts) used system WebView 133.0.6943.137. Gboard's **Write in text fields** was turned off on this dedicated emulator to use the docked keyboard. The viewport shrank from 839.24 to 527.24 CSS px. [Send](android-keyboard.png) cleared the keyboard by 176.17 CSS px with the answer focused. [Revise and Cancel](android-correction.png) each measured 160.45 × 47.29 CSS px with a 15.30 px gap. Both actions, confirmation and [reload](android-review.png) worked.
- The other participant used Playwright WebKit 27.2 on macOS. The pair verified [mutual acceptance](android-proposal.png), [chat](android-chat.png), [public planning](android-plan.png), [private feedback](android-check-in.png), [service pause](android-paused.png), [block and report](iphone-webkit-safety.png) and deletion.
- [Separate WebKit run](uat-webkit.json) passed five checkpoints. At 393 and 320 CSS px, correction targets cleared 44 × 44 px. At 320 px with doubled root text they stacked with a 30.59 px gap. Revise and Cancel left the profile unchanged. [Additional contrast checks](uat-contrast.json) measured 6.51 to 1 for each of three axe-incomplete nodes in the [assigned-case dialog](uat-contrast.png).
- Lint, types, production build, 181 tests in 21 files and 49 Chromium tests passed. The new [keyboard regression](../../../../../tests/browser/keyboard.spec.ts) failed against the earlier UI and passed at 390 × 362, 844 × 162 and 320 × 328 on the fix. An earlier concurrent run missed the independent-block assertion in `tests/contact.test.ts:204`. It passed three isolated repeats and the complete final suite without changing that test. The cause is unconfirmed.

## Reproduction and scope

Start from [mobile setup](../../../../../README.md#mobile-acceptance). Use PostgreSQL, frozen dependencies and a fresh production build. Run `pnpm test:mobile`, `pnpm test:ios` with the [current seven-step procedure](../ios/README.md#current-seven-step-rehearsal), then the [read-only postcheck](../ios/postcheck.sql) before resetting the iOS slot. Run `pnpm test:acceptance`, `pnpm test:e2e` and `pnpm test` for the regressions.

The tested copy used [71bbe42](https://github.com/caglarsubas/shero/commit/71bbe424b035404896347b9f3388cde774c0c891) plus the eight source and test files listed in [verification.txt](verification.txt). All eight matched byte for byte. The original device screenshots came from `simctl` and Android's `screencap`. The iOS runner captures have an `ios-` prefix and `interview.png` is published as `ios-keyboard.png`. Only the comparison image is a reduced composite. The offline gallery passed at 320 and 1280 px in Chromium and WebKit.

All accounts, messages and providers were synthetic. These checks cover the mobile website. Physical-device behavior, VoiceOver, TalkBack, speech and [human acceptance](../acceptance/human.md) remain unverified. Enrollment stays closed.
