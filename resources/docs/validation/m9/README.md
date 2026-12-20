# M9 · Search setup, source dates and meeting plans

**20 December 2026 · Local engineering rehearsal · Fictional members only**

[Mobile gallery](index.html) · [Build status](../../BUILD_STATUS.md#m9--search-setup-source-dates-and-meeting-plans) · [Try M9](../../../../README.md#try-m9) · [Selected output](verification.txt)

![Safari shows what remains after Finish and when an answer expires. Android shows chat and the proposed time and place.](preview.png)

The handoff names milestones through M5. We chose the M9 work from [roadmap §§3, 5–7, 9 and 10](../../Shero_Product_Roadmap.md), the nine specifications and the [reference notes](../../reference/README.md). The tests ask whether a member can identify what still blocks search, check the age of an answer and agree on a plan without sharing other preferences.

## Reproduce the fixtures

Follow the [local setup](../../../../README.md#start) and [browser instructions](../../../../README.md#verify-and-stop). Use disposable, marked test databases. The suites reset their fixtures. Run them in order, with a separate working copy and PostgreSQL 16 cluster if the demo is running.

```sh
pnpm build
pnpm test tests/readiness.test.ts tests/source-dates.test.ts
pnpm test:e2e tests/browser/search-setup.spec.ts tests/browser/source-dates.spec.ts tests/browser/essentials-touch.spec.ts tests/browser/meetings.spec.ts
pnpm test:e2e --browser=webkit tests/browser/essentials-touch.spec.ts tests/browser/search-setup.spec.ts
pnpm test:acceptance
```

- **[Finish with a report queued](m9-setup-missing.png)**. The [Home tests](../../../../tests/browser/search-setup.spec.ts) check that setup shows two missing answers and one to review. No answer text appears. **Review my details** focuses the essentials panel without changing the profile. At 320 px the two report links need at least 6 px of space.
- **[Incompatible choices](m9-setup-conflict.png)**. A approved weeknights and 30 minutes of travel from East DC. Saturday only and West DC leave no usable time or area. Add Monday evening and Central DC. A stays out of search until explicitly ready. [Service tests](../../../../tests/readiness.test.ts) also check direct requests, a different relationship goal, revoked permission and the single first-ready record.
- **[Source dates](m9-source-dates.png)**. A [browser set to Tokyo](../../../../tests/browser/source-dates.spec.ts) shows a February 8, 2027 save, February 9 confirmation and May 9 expiry at 11 am DC. Open a correction one second before expiry and advance the clock. On the next visibility check, [the preview disappears](m9-source-expired.png). Refresh keeps the later running answer. The [database tests](../../../../tests/source-dates.test.ts) cover expiry before cleanup, a mixed answer, stale edits, revoked grants and replacement with an independent private answer.
- **[Plan together](m9-plan-options.png)**. In a [keyboard rehearsal](../../../../tests/browser/meetings.spec.ts), start a chat message and open planning. Choose a shared time, then a public place. Change both and [review the draft](m9-plan-draft.png). The unsent message survives. The other member has no suggestion until sending. Changing availability or allowing a time to elapse clears the draft. Agreement, attendance and feedback remain separate.
- **[Stable choices](../../../../tests/browser/essentials-touch.spec.ts)**. In each engine, tap three radio circles and three labels at 320, 390, 412 and 768 px, at normal and double text size. All 96 availability taps selected the intended answers. Adding and clearing answers left the measured positions unchanged. Labels and Preview measured at least 44 px in both dimensions. Clear returned keyboard focus to the last selected option. Compare [Chromium](m9-touch-chromium-320-2.png) and [WebKit](m9-touch-webkit-320-2.png) at 320 px with enlarged text.

## iOS Simulator

These 17 checkpoints describe M9. The [current M13 procedure](../m13/README.md#ios-simulator) includes draft recovery, reflection edits, matching and safety follow-up.

Xcode 27.3, iPhone 17 Pro **Shero UAT**, iOS 27.3, Mobile Safari. Codex operated Safari with temporary XCTest helpers, inspected the captures and advanced the [guided runner](../../../../tests/ios.ts). The [receipt](ios-run.json) shows one login and one continuous session through incident reporting. Both mobile interviews used real elapsed time. The pool, wait and follow-up fixtures use simulated dates.

Follow [iOS setup](../../../../README.md#ios-simulator), leave the separate demo on 3210 and run `pnpm test:ios` interactively. Only the fictional test should be visible for capture. Enter `pass` after checking each screen. Stop on unexpected sign-in, unintended disclosure or any failed checkpoint.

1. **[Interview](ios-interview.png)**. Redeem A’s invitation, confirm account control and the DC adult checks, consent and start typing. [Focus](ios-first-focus.png) and enter “I run on Saturdays. On Sundays I work. I can travel 20 minutes.” Send stays above the keyboard.
2. **[Progress](ios-progress.png)**. Tap Send once and expand the five topics. Two are answered. Verify the saved reply, running follow-up and active time.
3. **[Review](ios-review.png)**. Collapse progress, select the optional reflection and finish. Verify Saturday, 20 minutes and the ready notice.
4. **[Session](ios-return.png)**. Background and [resume Safari](ios-resumed.png), visit the [separate demo](ios-demo-tab.png) and return to [the test review](ios-returned.png) at `http://127.0.0.1:33215/review`. Wait at least 12 seconds for polling, then reload. Check for the same member and reflection.
5. **[Correction](ios-correction.png)**. Change 20 to 30 minutes. [Revise](ios-revise.png) preserves the draft. Preview and [cancel](ios-cancel.png) to keep 20. Preview again with both controls visible.
6. **[Saved change](ios-corrected.png)**. Confirm, reload and verify a single travel limit of 30 minutes.
7. **[Preview](ios-portrait.png)**. Open the running source. Approve only “I enjoy weekend runs” for sharing. Confirm and preview. Check that no exact day, travel time, photo or report appears.
8. **[Saved choices](ios-audience.png)**. Close the preview and tap the orange orb, then **Who can see what?** Check the approved wording and absence of matching permissions.
9. **[Withdrawal](ios-withdrawn.png)**. Stop sharing, reload and open the preview. Verify no wording remains.
10. **[Photo guidance](ios-photo-guide.png)**. Check the solo example and the advice about bystanders, addresses and badges. Leave all photos unselected.
11. **[Search setup](ios-search-setup.png)**. The runner opens Home. Check two **No answer** labels, **Matching off** for travel and separate photo and meeting steps. The runner verifies that A is out of search.
12. **[Missing essentials](ios-essentials.png)**. Tap **Review my details** and verify [no defaults](ios-no-defaults.png) for goal and availability. Choose **A committed relationship** and **Weeknights**. Leave the 30-minute limit unchanged.
13. **[Preview answers](ios-answers.png)**. Verify only the two new answers appear for confirmation. The profile must still match its state before the preview. Matching and sharing stay off.
14. **[Save privately](ios-essentials-saved.png)**. Tap **Revise answers** and check both choices remain. Preview again, save privately, reload and reopen the panel. Check all three answers and three **Matching off** labels. The runner verifies no missing essentials, shared details or matching permissions and no eligibility.
15. **[Source dates](ios-source-dates.png)**. Follow **Time to meet**. Check the Weeknights wording, original save, last confirmation and expiry in DC. Matching and sharing must remain off.
16. **[Safety](ios-incident.png)**. Verify the [pause on Home](ios-paused.png). Open Help and Safety Center and submit a fictional scam report. Check the local receipt.
17. **[Deletion](ios-deletion.png)**. In About me [confirm deletion](ios-confirm-delete.png). Check the [receipt](ios-deleted.png), [Back](ios-back.png), [direct review](ios-direct.png) and [direct permissions](ios-permissions-after.png). All return paths show welcome. Before a new login or reset, run the [read-only check](../m5/ios/postcheck.sql) against `shero_test_ios`. The [results](ios-postcheck.json) show zero sessions, profiles, permissions, turns, facts or report sections. A restricted tombstone, one scam report, one reconciliation and five simulated processor acknowledgements remain.

## Android Emulator and paired WebKit

Run `pnpm test:mobile` with the [dedicated Pixel 7 API 36 emulator](../../../../README.md#android-emulator). The [25 checks and 48 captures](mobile-run.json) pair Android System WebView 133 with macOS Playwright WebKit 27.2 emulating iPhone 15 Pro touch input. The Apple Simulator run above used Safari independently.

- Both engines covered sign-in, [keyboard entry](android-keyboard.png), [progress](android-progress.png), [correction](android-correction.png), audience, withdrawal, photos, [Home](android-search-setup.png), [answer review](android-answers.png), [private save](android-essentials-saved.png) and [source dates](android-source-dates.png). Compare [WebKit Home](iphone-webkit-search-setup.png) and [WebKit dates](iphone-webkit-source-dates.png). Android Send cleared the keyboard by 176.27 CSS pixels. Revise and Cancel were 15.30 CSS pixels apart.
- The [runner](../../../../tests/mobile.ts) measures the Android inset, checks which element occupies the target center and sends native `adb shell input tap` events. It checks the selected value after each tap. All 12 combinations passed across three answers, circles and labels, and two scroll positions.
- Only [A on Android](android-update.png) saw the travel correction. [D on WebKit](iphone-webkit-proposal.png) saw no private change. Both accepted before [chat](android-chat.png). D chose Monday, February 8, 2027, 6–8 pm DC at Linden Reading Café. A saw no suggestion during [D’s draft](iphone-webkit-draft-plan.png), then [received the suggestion](android-suggested-plan.png) and [agreed](android-plan.png). The pair continued through private feedback, a unilateral [second date report](android-second-date.png), a service stop, block, selected evidence and deletion.
- In a separate fixture, both engines saw [J’s scheduled review](android-wait.png). J chose a [private pause](android-private-pause.png) and a check-in. [Returning](android-return.png) required fresh readiness.

## Failures and reruns

1. A previously stayed eligible with no compatible time or area. The service now rejects that readiness request. An expired travel requirement could also carry over to a replacement answer before cleanup. The new answer starts with its own identity and no grants.
2. At 320 px the appearance of Clear shifted a later target by 51 CSS pixels. Reserving space fixed that shift and clearing a selection now restores focus. The [M8 Android mismatch](../m8/README.md#failures-and-reruns) at 412 px remains unexplained. The shift at a different width does not establish the cause.
3. An early navigation assertion compared a Finish response containing report fields with a profile response. The test now compares the profile endpoint on both sides of navigation.
4. Chromium initially passed 69/70 and focused WebKit 3/4. At 320 px **Optional ready alert** and **My report** overlapped by 11.70 CSS pixels when wrapping. The report actions now have their own spacing. We discarded a partial Safari run, rebuilt and repeated both mobile journeys and the suites below on the same build.

## Verification

Production build `rGj4wpXx1-QxPPkdeNT_z` used Node 24.21.0, pnpm 11.23.0, PostgreSQL 16.13 and deterministic adapters on loopback. The local date was December 20 at UTC+03. Receipts use UTC and the member screens use DC time. Application, package, script, test, configuration and lockfile contents matched the tested copy byte for byte. [Selected output](verification.txt) includes initial failures and the final results.

| Check | Result |
| --- | --- |
| Build and regression | Frozen offline install, lint, typecheck, changed-code formatting, production build and two migrate/seed runs passed. 229/229 tests in 30 files, 70/70 Chromium journeys, 4/4 focused WebKit journeys and [6/6 standalone WebKit checks](uat-webkit.json) passed. Reviewer login, queue and sign-out passed at 320, 390, 768 and 1440 px. |
| [Accessibility](accessibility.json) | Ten states, 60 reflow checks, zero axe violations and zero incomplete results. The new Home and plan checks include axe. Source dates passed the reflow checks. [Five dialog text checks](uat-contrast.json) passed with no incomplete results. [View the capture](uat-contrast.png). |
| [Gallery](index.html) | All 17 images and full-size links loaded without horizontal overflow at 320, 390, 768 and 1280 px in Chromium and WebKit. |
| [Finish](benchmark.json) | Three concurrent sessions and 30 requests per condition. Interactive review p90 was 26.4 ms with a report, 17.9 ms without and 26.4 ms with the worker stopped. Publication p90 was 205 ms and visible readiness p90 was 1,045.8 ms from click. All 30 enabled reports arrived on time. All 30 stopped requests stayed queued. |
| [Modes](modes.json) and [pool](pool.json) | Nine completions, three typed recoveries from three missed clips and 600 reproducible seeded graphs. |
| [Five batches](metrics.json) | 24 resolved offers. Six of ten mature pairs reported a first date, three of five answering pairs reported mutual interest and one of six first dates had matching second-date reports. Member reach was 6/40. All data were synthetic. |
| [Restore](restore.json) | Applied the newer deletion ledger twice with five simulated processor confirmations and no delivery jobs left. |

**Still open.** Run the [moderated protocol](../m6/moderated/README.md) with authorized adults and fictional data. Require 4/5 to understand disclosure and 8/12 to complete a usable profile independently. A safety, disclosure or integrity failure overrides both. Physical devices, VoiceOver, TalkBack and real speech remain untested. Enrollment remains closed.
