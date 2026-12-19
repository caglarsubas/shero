# M5 · Safari sign-in retest

**19 December 2026 · Fixed in local testing.** Safari kept member A signed in through the demo visit, report refreshes, reload, correction and safety report. Deleting the fictional account ended access. Both the iPhone Simulator and the paired Android and WebKit exercise passed all seven checks.

[Full-size screenshot gallery](index.html) · [Sanitized requests](session-trace.txt) · [Test output and source hashes](verification.txt) · [Build status](../../../BUILD_STATUS.md)

![Safari before and after the fix, the correction preview and the Android review after reload](preview.png)

## What caused the interruption

The [earlier test](../mobile-retest/README.md) needed a second sign-in. On [main at 6e6e9c9](https://github.com/caglarsubas/shero/commit/6e6e9c96d8a38afc392a8c6afd3180407f5ef014), Safari could resume a [ready review](baseline-review.png) after backgrounding. Visiting the local demo on the same hostname triggered the failure. The demo and test both wrote `shero-local` for `127.0.0.1/api/v1`. The browser shared that cookie across ports. The demo used a different database, so it replaced the unrecognized test cookie with a guest cookie. The test [refreshed the report](../../../../../apps/web/app/reflection.tsx), received HTTP 401 and showed the [welcome screen](baseline-sign-in.png). The test database still held the original member session.

The [API handler](../../../../../apps/web/app/api/v1/%5B...path%5D/route.ts) now includes the validated port and database in the cookie name. The browser can send several cookies. Each instance reads and writes its own. This prevents accidental replacement. Ports do not provide a security boundary. Tabs on the same instance still share a login. The 12-hour lifetime, HttpOnly, SameSite, path, origin checks and CSRF checks are unchanged. The old shared cookie is ignored, so an existing local user may need to sign in once after updating.

| Test on the same simulator | Prior build `XOJ7gauxO8LlBUM5bE4F7` | Fixed build `OehIgctMViYOONrQuOs_u` |
| --- | --- | --- |
| Before opening the demo on 3210 | Report returned 200 with cookie C2 | Report returned 200 with C2 present |
| Return to the review on 33215 | At 19:37:44 UTC, C3 had replaced C2. Report returned 401. The test stopped at sign-in. | At 19:42:44 UTC, both C2 and C3 were present. Report returned 200, as did both subsequent polls and the profile read after reload. |
| Sign-in count | One before the interruption | One through the last authenticated checkpoint. A guest cookie replaced C2 after deletion. |

The [trace](session-trace.txt) comes from a temporary HTTP observer on the iOS test server. Labels are local to each run. It recorded response status and compared cookie pairs in memory without writing their values. Read-only database checks supplied the demo guest creation times. The guided runner compared session IDs in memory and saved only counts in its [receipt](ios-run.json).

## Safari on iPhone 17 Pro Simulator

Codex drove the dedicated Shero UAT phone on iOS 27.3 with a temporary Xcode UI test target and reviewed the screens. The [guided runner](../../../../../tests/ios.ts) verified server and database state before saving each checkpoint. The [postcheck](../ios/postcheck.sql) ran before any fixture reset.

| Check | Observed result | Captures |
| --- | --- | --- |
| 1. Interview | The answer and Send cleared the software keyboard on first focus and while typing. | [Focus](ios-first-focus.png) · [Draft](ios-interview.png) |
| 2. Reflection | One tap saved the answer. The optional reflection reached ready. | [Saved](ios-sent.png) · [Ready](ios-review.png) |
| 3. Return | Safari resumed. After visiting the demo, opening the test review again, waiting for two report polls and reloading, the same member could still edit. | [Resumed](ios-resumed.png) · [Demo](ios-demo-tab.png) · [Returned](ios-returned.png) · [Reload](ios-return.png) |
| 4. Preview | Revise kept the draft. Cancel left one 20-minute limit. A fresh preview offered separate Revise and Cancel actions. | [Revise](ios-revise.png) · [Cancel](ios-cancel.png) · [Preview](ios-correction.png) |
| 5. Save | Confirm and reload left exactly one 30-minute limit. | [Saved change](ios-corrected.png) · [Counts](verification.txt) |
| 6. Incident | Help opened Safety Center during the pause. The fictional Scam report produced a receipt. | [Pause](ios-paused.png) · [Receipt](ios-incident.png) |
| 7. Deletion | Both Back and a direct visit to the review showed the welcome page. No member session or profile remained. All five simulated processors acknowledged deletion. One restricted safety report remained. | [Dialog](ios-confirm-delete.png) · [Deleted](ios-deleted.png) · [Back](ios-back.png) · [Direct](ios-deletion.png) · [Audit](ios-postcheck.json) |

## Android and automated regressions

- [Android and paired WebKit passed 7/7](mobile-run.json). The Pixel 7 API 36 emulator used the system WebView. The second client used Playwright WebKit 27.2 with an iPhone 15 Pro touch profile on macOS. Both separate intakes verified one login through correction and reload. The paired test covered [mutual acceptance](android-proposal.png), [chat](android-chat.png), [planning](android-plan.png), [private feedback](android-check-in.png), [service pause](android-paused.png), blocking, reporting and deletion.
- [Separate WebKit passed 6/6](uat-webkit.json). The [regression](../../../../../tests/acceptance-webkit.ts) opens a second server on 33216 with the same marked database as 33212 in one browser context. The old build showed A on the second port before sign-in. The fixed build started it signed out. A kept the ready review while B signed in on the other port. Both identities survived reloads.
- [Regression output](verification.txt) records lint, type checking, build, 181 unit and integration tests and 49 Chromium tests. The [supplemental contrast test](uat-contrast.json) measured 6.51 to 1 for all three nodes in the [assigned case](uat-contrast.png). The automated axe scan still marked them incomplete.

## Repeat

Use [mobile setup](../../../../../README.md#mobile-acceptance) with fictional data, frozen dependencies and a local production build. The fixed build used a clean archive of the baseline plus the five source and test files listed in [verification.txt](verification.txt). Those files matched the working copy byte for byte.

1. Start the demo on 3210 and run `pnpm test:ios` using the [seven-step procedure](../ios/README.md#current-seven-step-rehearsal). Use the same Safari profile for the second port. Stop on a repeated sign-in. Run the [database audit](../ios/postcheck.sql) before resetting that slot.
2. Run `pnpm test:mobile` on the dedicated Android emulator. Run `pnpm test:acceptance` with ports 33212 and 33216 free. Run `pnpm test:e2e` and `pnpm test` separately.

These are engineering checks of the mobile website with synthetic accounts and providers. [Human acceptance](../acceptance/human.md), physical devices, speech, VoiceOver and TalkBack remain unverified. Enrollment stays closed.
