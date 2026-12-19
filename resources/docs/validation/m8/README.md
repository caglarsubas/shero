# M8 · Profile completion, introductions and private pauses

**20 December 2026 · Local engineering rehearsal · Fictional members only**

[Mobile gallery](index.html) · [Build status](../../BUILD_STATUS.md#m8--profile-completion-introductions-and-private-pauses) · [Try M8](../../../../README.md#try-m8) · [Selected output](verification.txt)

![Safari shows two missing answers and the private save. Android shows a travel check and an optional pause.](preview.png)

The handoff ends at M5. The nine specifications and [reference notes](../../reference/README.md) inform this extension of [roadmap §§3, 5–7, 9 and 10](../../Shero_Product_Roadmap.md). We tested whether members can fill gaps after Finish, see which corrected details affected a check, and leave search without disclosing a reason. No participants were enrolled.

## Reproduce the fixtures

Use the [local setup](../../../../README.md#start) and [browser installation](../../../../README.md#verify-and-stop). The tests reset dedicated, marked test databases. Use a separate working copy and disposable PostgreSQL 16 cluster if the demo is running. Run the focused checks in order.

```sh
pnpm build
pnpm test tests/candidates.test.ts tests/pairing.test.ts tests/pause.test.ts
pnpm test:e2e tests/browser/essentials.spec.ts tests/browser/proposals.spec.ts tests/browser/pause.spec.ts tests/browser/accessibility.spec.ts
pnpm test:acceptance
```

- **[After Finish](m8-essentials.png).** The [browser journeys](../../../../tests/browser/essentials.spec.ts) leave answers blank, [preview](m8-essentials-preview.png), cancel, revise and confirm a partial or full set. A concurrent change invalidates the earlier preview. The [saved details](m8-essentials-set.png) link back to their sources. Each use needs permission. Even three matching approvals leave the other eligibility checks in place.
- **[An open offer](m8-update.png).** In a separate A and D pool fixture, A’s corrected 30-minute limit passes the demo travel check. The [browser test](../../../../tests/browser/proposals.spec.ts) checks D’s view first. A can follow the link to the source and stop matching use. This closes the offer and removes the explanation. [Candidate](../../../../tests/candidates.test.ts) and [pairing](../../../../tests/pairing.test.ts) tests cover current authorizations, expiry and each side’s private checks. A passing rule alone cannot explain why that pair was chosen.
- **[An existing connection](m8-pause-connected.png).** From the private follow-up, A chooses **Manage my search** and pauses on February 8, 2027. The [browser test](../../../../tests/browser/pause.spec.ts) advances the clock to [May 8](m8-pause-prompt.png), dismisses the prompt and clears the optional choices. Two days later, [expired details](m8-pause-expired.png) need review. Chat still works. The [service tests](../../../../tests/pause.test.ts) cover the DC midnight boundaries, seven-day window, stale authorizations, conflicting saves, deletion and withdrawal of consent.
- **[Keyboard navigation](m8-source-focus.png).** Follow a review link. The source should have a visible focus outline. As the assigned responder, acknowledge the fictional report. The [updated case status](m8-case-focus.png) should take focus. Escape restores focus after the modal closes.

## iOS Simulator

These fifteen checks describe M8. The [current M9 procedure](../m9/README.md#ios-simulator) adds Home and source dates.

Xcode 27.3, iPhone 17 Pro **Shero UAT**, iOS 27.3, Mobile Safari. Codex operated Safari with temporary XCTest helpers, inspected the captures and advanced the [guided runner](../../../../tests/ios.ts). The [receipt](ios-run.json) shows one sign-in and one session through incident reporting, then zero sessions after deletion. Both mobile interviews used real elapsed time. Later wait and follow-up fixtures use simulated dates.

Follow [iOS setup](../../../../README.md#ios-simulator), leave the separate demo on 3210 and start `pnpm test:ios` interactively. Only the fictional test should be visible. Enter `pass` after checking each screen. Stop on unexpected sign-in, an unintended disclosure or a failed checkpoint.

1. **[Interview](ios-interview.png).** Redeem A’s invitation, confirm account control and the DC adult checks, consent and start typing. [Focus](ios-first-focus.png) and enter “I run on Saturdays. On Sundays I work. I can travel 20 minutes.” Send stays above the keyboard.
2. **[Progress](ios-progress.png).** Tap Send once and expand the five topics. Two are answered. Verify the saved reply, running follow-up and active time.
3. **[Review](ios-review.png).** Collapse progress, select the optional reflection and finish. Verify Saturday, 20 minutes and the ready notice.
4. **[Session](ios-return.png).** Background and [resume Safari](ios-resumed.png), visit the [separate demo](ios-demo-tab.png) and return to [the test review](http://127.0.0.1:33215/review). Wait at least 12 seconds for polling, then reload. Check for the same member and reflection.
5. **[Correction](ios-correction.png).** Change 20 to 30 minutes. [Revise](ios-revise.png) preserves the draft. Preview and [cancel](ios-cancel.png) to keep 20. Preview again with both controls visible.
6. **[Saved change](ios-corrected.png).** Confirm, reload and verify a single travel limit of 30 minutes.
7. **[Preview](ios-portrait.png).** Open the running source. Approve only “I enjoy weekend runs” for sharing. Confirm and preview. Check that no exact day, travel time, photo or report appears.
8. **[Saved choices](ios-audience.png).** Close the preview and tap the orange orb, then **Who can see what?** Check the approved wording and absence of matching permissions.
9. **[Withdrawal](ios-withdrawn.png).** Stop sharing, reload and open the preview. Verify no wording remains.
10. **[Photo guidance](ios-photo-guide.png).** Check the solo example and the advice about bystanders, addresses and badges. Leave all photos unselected.
11. **[Missing essentials](ios-essentials.png).** The runner opens the review. Tap **Review essentials** and verify [no defaults](ios-no-defaults.png) for goal and availability. Choose **A committed relationship** and **Weeknights**. Leave the 30-minute limit unchanged.
12. **[Preview answers](ios-answers.png).** Verify only the two new answers appear for confirmation. The profile must still match its state before the preview. Matching and sharing stay off.
13. **[Save privately](ios-essentials-saved.png).** Tap **Revise answers** and check both choices remain. Preview again, save privately, reload and reopen the panel. Check all three answers and three **Matching off** labels. The runner verifies no missing essentials, shared details or matching permissions and no eligibility.
14. **[Safety](ios-incident.png).** Verify the [pause on Home](ios-paused.png). Open Help and Safety Center and submit a fictional scam report. Check the local receipt.
15. **[Deletion](ios-deletion.png).** In About me [confirm deletion](ios-confirm-delete.png). Check the [receipt](ios-deleted.png), [Back](ios-back.png), [direct review](ios-direct.png) and [direct permissions](ios-permissions-after.png). All return paths show welcome. Before a new login or reset, run the [read-only check](../m5/ios/postcheck.sql) against `shero_test_ios`. The [results](ios-postcheck.json) show zero sessions, profiles, permissions, turns, facts or report sections. A restricted tombstone, one scam report, one reconciliation and five simulated processor acknowledgements remain.

## Android Emulator and paired WebKit

Run `pnpm test:mobile` with the [dedicated Pixel 7 API 36 emulator](../../../../README.md#android-emulator). The [19 checks and 42 captures](mobile-run.json) pair Android System WebView 133 with macOS Playwright WebKit 27.2 emulating iPhone 15 Pro touch input. The iOS Simulator run above is separate.

- Both engines exercised sign-in, [keyboard entry](android-keyboard.png), [progress](android-progress.png), [correction](android-correction.png), audience, withdrawal, photo guidance, [essentials](android-essentials.png), [preview](android-answers.png) and a private save on [Android](android-essentials-saved.png) and [WebKit](iphone-webkit-essentials-saved.png). Android Send cleared the keyboard by 176.27 CSS pixels. Revise and Cancel were 15.30 CSS pixels apart.
- Only [A on Android](android-update.png) saw the travel check. [D on WebKit](iphone-webkit-proposal.png) saw no correction. The pair continued through mutual acceptance, chat, a public plan, private feedback, a unilateral [second date](android-second-date.png), a service stop, block, selected message evidence and deletion.
- With a fresh fixture, both engines checked [J’s scheduled wait review](android-wait.png). J chose a [private pause](android-private-pause.png) on February 22, 2027 and saw May 22 as the optional check-in date. [Returning](android-return.png) required fresh readiness.

### Failures and reruns

1. Two focused journeys failed before the missing **Review essentials** control was implemented. Both passed in the full run.
2. An initial disposable copy lacked the root Vitest and Playwright configuration. Parallel database resets interfered with one another. We discarded that run, restored both tracked configuration files and repeated the full suites in order.
3. An Android automation tap targeting Weeknights produced Weekdays. The preview assertion stopped the test before saving. The runner now taps the full label and verifies each selected option before continuing. The full paired run passed. In a [separate native input check](android-taps.json), all twelve taps selected the requested answer. We could not reproduce the original mismatch with native taps. Its cause remains unconfirmed.
4. The temporary Safari helper first looked for a RadioButton. Safari exposed a labeled element of another type. After checking the empty state, the helper targeted the labels and continued in the same session. The interactive runner does not require the helper.

To repeat the Android diagnostic, use a fresh early Finish with missing availability on the test host’s loopback port 33214. A first diagnostic on 33217 could not load in that host. Launch the activity on the supported port before attaching to its WebView. Open the essentials panel. Test each of Weeknights, Weekdays and Weekends using both the radio circle and its label, first with the panel aligned to the top and then with the option centered. Hit-test the target center in the WebView. On this emulator the native coordinates were the CSS coordinates times 2.625, plus 136 pixels vertically. Recheck the inset on other devices. Use `adb -s emulator-5584 shell input tap X Y` and inspect the checked input after each tap. Preview Weekends and leave without saving.

## Verification

Production build `wqs7N4VxXXNbmtoEzj80D` used Node 24.21.0, pnpm 11.23.0, PostgreSQL 16.13 and deterministic adapters on loopback. Dates in JSON are UTC. The local date was December 20 at UTC+03. Application code, packages, scripts, tests, test configurations and lockfile matched the tested copy byte for byte. [Selected output](verification.txt) includes failing assertions and the final reruns.

| Check | Result |
| --- | --- |
| Build and regression | Frozen offline install, lint, typecheck, changed-code formatting, production build and two migrate/seed runs passed. 223/223 tests in 28 files, 63/63 Chromium journeys and [6/6 standalone WebKit checks](uat-webkit.json) passed. Local reviewer login, queue and sign-out passed at 320, 390, 768 and 1440 px. |
| [Accessibility](accessibility.json) | Ten states, 60 reflow checks, zero axe violations and zero incomplete results. Essentials passed a separate scan. Three decorative arrows measured 6.76 to 1. [Five dialog text checks](uat-contrast.json) measured 16.74 to 1 with no obscured pixels in the [capture](uat-contrast.png). |
| [Gallery](index.html) | All 17 images and full-size links loaded without horizontal overflow at 320, 390, 768 and 1280 px in Chromium and WebKit. |
| [Finish](benchmark.json) | Three concurrent sessions and 30 requests per condition. Interactive review p90 was 27.3 ms with a report, 17.8 ms without and 26.5 ms with the worker stopped. Publication p90 was 117 ms and visible readiness p90 was 1,044.1 ms from click. All 30 enabled reports arrived on time. All 30 stopped requests stayed queued. |
| [Modes](modes.json) and [pool](pool.json) | Nine completions and corrections, three typed recoveries from three missed clips and 600 reproducible seeded graphs. |
| [Five batches](metrics.json) | 24 resolved offers. Of ten pairs with at least 14 days to meet, six confirmed first dates. Three of five answering pairs reported mutual interest. One of six confirmed first dates had matching second-date reports. Member reach was 6/40. These are synthetic fixtures. |
| [Restore](restore.json) | Applied the newer deletion ledger twice with five simulated processor confirmations and no delivery jobs left. The other account, anonymous readiness and selected safety evidence survived. The disposable clone was removed. |

**Still open.** This was a mobile website rehearsal. Human acceptance, VoiceOver, TalkBack, physical devices and real speech remain untested. Run the [moderated protocol](../m6/moderated/README.md) with authorized adults and fictional scenarios before any pilot decision. Require 4/5 to understand disclosure and 8/12 to complete a usable profile independently. A safety, disclosure or integrity failure overrides both. Enrollment remains closed.
