# M10 · Interview recovery, matching choices and safety receipts

**20 December 2026 · Local engineering rehearsal · Fictional members only**

[Mobile gallery](index.html) · [Build status](../../BUILD_STATUS.md#m10--interview-recovery-matching-choices-and-safety-receipts) · [Try M10](../../../../README.md#try-m10) · [Selected output](verification.txt)

![Safari shows a hidden unsent draft and a private edit. Android shows independent matching choices and the saved safety receipt.](preview.png)

The handoff names milestones through M5. We selected M10 from [roadmap §§3, 5–7 and 10](../../Shero_Product_Roadmap.md) and the nine current specifications. The [reference notes](../../reference/README.md) informed the independent completion exercise. No source images, real interviews or human study responses were used.

## Reproduce the fixtures

Follow [local setup](../../../../README.md#start) and [browser installation](../../../../README.md#verify-and-stop). These commands use disposable, marked test databases and reset their fixtures. Run serially in a separate copy and PostgreSQL 16 cluster if the demo is running.

```sh
pnpm build
pnpm test tests/matching-choices.test.ts
pnpm test:e2e tests/browser/{intake-recovery,matching-choices,reflection-control,safety-followup}.spec.ts
pnpm test:e2e --browser=webkit tests/browser/{intake-recovery,matching-choices,reflection-control,safety-followup}.spec.ts
pnpm test:acceptance
```

| Journey and tests | Expected outcome | Captures |
| --- | --- | --- |
| [Interrupted interview](../../../../tests/browser/intake-recovery.spec.ts) · S03, CR-05 | A typed draft survives a pause on the same page. Aborting the response after the server commits Send, then going offline and reconnecting, cannot turn a trailing space into a second answer. Retry preserves the original ID, revision and content. A lost Skip never skips two topics. | [Paused](m10-intake-pause.png) · [Lost reply](m10-intake-retry.png) · [WebKit retry](wk-m10-intake-retry.png) |
| [Matching choices](../../../../tests/browser/matching-choices.spec.ts) · S04, MK-02–03 | Preview just two of the three answers, revise and cancel, then select all three. Permission withdrawal also works after reload. A correction in another tab invalidates the preview. A restricted goal has no matching shortcut. | [Choices](m10-matching-choose.png) · [Subset](m10-matching-preview.png) · [WebKit](wk-m10-matching-choose.png) |
| [Database assertions](../../../../tests/matching-choices.test.ts) · M1-07, M3-03 | A duplicate request has one effect. No unrelated consent events or evidence dates change. An expired, foreign or private fact rejects the whole update. Revoking availability closes the pending A–D offer and a fresh grant cannot restore readiness. | [Selected output](verification.txt) |
| [Private reflection](../../../../tests/browser/reflection-control.spec.ts) · S05, CR-12, CR-14 | Edit, preview, revise, cancel and confirm with keyboard focus. An interrupted preview requires review again. Expired or replaced evidence clears the old draft. At 90 seconds show a delay, at 180 seconds allow retry. Setup stays available. | [Delay](m10-reflection-delay.png) · [Edit](m10-reflection-preview.png) · [Expired preview](m10-reflection-expired.png) |
| [Safety follow-up](../../../../tests/browser/safety-followup.spec.ts) · S12, MK-10, MK-12 | A sees a receipt through acknowledgement, resolution, one appeal and final decision. B cannot see or appeal it. A simultaneous block updates the block list. If status cannot be verified the old decision is hidden and reporting stays available. | [Receipt](m10-safety-receipt.png) · [Final status](m10-safety-status.png) · [Block](m10-safety-block.png) |

The two focused suites write the same filenames. This record preserves Chromium captures under `m10-*` and WebKit captures under `wk-m10-*`.

## iOS Simulator

These 25 steps describe M10. The [current 44 checks](../m12/README.md#ios-simulator) continue through photo verification, meeting choices, readiness and pause.

Xcode 27.3, iPhone 17 Pro **Shero UAT**, iOS 27.3, Mobile Safari. Codex operated Safari with temporary XCTest helpers, inspected the captures and advanced the [guided runner](../../../../tests/ios.ts). The [receipt](ios-run.json) shows one login and one continuous session through incident reporting. All mobile interviews used real elapsed time. The pool, wait and follow-up fixtures use simulated dates.

Follow [iOS setup](../../../../README.md#ios-simulator), leave the separate demo on 3210 and run `pnpm test:ios` interactively. Only the fictional test should be visible for capture. Enter `pass` after checking each screen. Stop on unexpected sign-in, unintended disclosure or any failed checkpoint.

1. **[Interview](ios-interview.png)**. Redeem A’s invitation, confirm account control and the DC adult checks, consent and start typing. [Focus](ios-first-focus.png) and enter “I run on Saturdays. On Sundays I work. I can travel 20 minutes.” Send stays above the keyboard.
2. **[Progress](ios-progress.png)**. Tap Send once and expand the five topics. Two are answered. Verify the saved reply, running follow-up and active time.
3. **[Pause with a draft](ios-draft-pause.png)**. Close progress and type “I can meet on weeknights.” Pause before sending. The open question and local draft notice are visible. The draft itself is hidden.
4. **[Resume](ios-draft-resume.png)**. Check that the unsent text is restored, Finish is disabled and the earlier answer is still saved. The runner checks that only one turn is stored.
5. **[Review](ios-review.png)**. Discard the draft, select the optional reflection and finish. Verify Saturday, 20 minutes and the ready notice.
6. **[Session](ios-return.png)**. Background and [resume Safari](ios-resumed.png), visit the [separate demo](ios-demo-tab.png) and return to [the test review](ios-returned.png) at `http://127.0.0.1:33215/review`. Wait at least 12 seconds for polling, then reload. Check for the same member and reflection.
7. **[Private reflection preview](ios-reflection-edit.png)**. Open **My report** and **Edit reflection**. Replace the observation with “I like a quiet start to the weekend.” Preview and check both versions.
8. **[Cancelled edit](ios-reflection-cancel.png)**. Revise, check the typed observation, then cancel. Verify the original observation. The runner checks the profile and report after preview and again after cancellation.
9. **[Correction](ios-correction.png)**. Go back to review. Change 20 to 30 minutes. [Revise](ios-revise.png) preserves the draft. Preview and [cancel](ios-cancel.png) to keep 20. Preview again with both controls visible.
10. **[Saved change](ios-corrected.png)**. Confirm, reload and verify a single travel limit of 30 minutes.
11. **[Preview](ios-portrait.png)**. Open the running source. Approve only “I enjoy weekend runs” for sharing. Confirm and preview. Check that no exact day, travel time, photo or report appears.
12. **[Saved choices](ios-audience.png)**. Close the preview and tap the orange orb, then **Who can see what?** Check the approved wording and absence of matching permissions.
13. **[Withdrawal](ios-withdrawn.png)**. Stop sharing, reload and open the preview. Verify no wording remains.
14. **[Photo guidance](ios-photo-guide.png)**. Check the solo example and the advice about bystanders, addresses and badges. Leave all photos unselected.
15. **[Search setup](ios-search-setup.png)**. The runner opens Home. Check two **No answer** labels, **Matching off** for travel and separate photo and meeting steps. The runner verifies that A is out of search.
16. **[Missing essentials](ios-essentials.png)**. Tap **Review my details** and verify [no defaults](ios-no-defaults.png) for goal and availability. Choose **A committed relationship** and **Weeknights**. Leave the 30-minute limit unchanged.
17. **[Preview answers](ios-answers.png)**. Verify only the two new answers appear for confirmation. The profile must still match its state before the preview. Matching and sharing stay off.
18. **[Save privately](ios-essentials-saved.png)**. Tap **Revise answers** and check both choices remain. Preview again, save privately, reload and reopen the panel. Check all three answers and three **Matching off** labels. The runner verifies no missing essentials, shared details or matching permissions and no eligibility.
19. **[Source dates](ios-source-dates.png)**. Follow **Time to meet**. Check the Weeknights wording, original save, last confirmation and expiry in DC. Matching and sharing must remain off.
20. **[Matching choices](ios-matching.png)**. Select **Choose matching details** in the essentials panel. Verify all three boxes start unchecked. Select the goal, time and travel answers individually. Nothing is saved yet.
21. **[Check matching changes](ios-matching-preview.png)**. Preview all three choices. Verify their values and that this changes neither sharing nor readiness. The runner compares the whole profile with its previous state.
22. **[Matching saved](ios-matching-saved.png)**. Revise choices, check the same selections, preview again and save. Reload and reopen **Review essentials**. Confirm three matching approvals, an empty portrait and search still off.
23. **[Safety](ios-incident.png)**. Verify the [pause on Home](ios-paused.png). Open Help and Safety Center and submit a fictional scam report. Check the local receipt.
24. **[Report status](ios-safety-receipt.png)**. Reload, follow **Check my reports** and compare the short receipt. Verify **Awaiting response**. The list must omit the category, evidence and internal case notes.
25. **[Deletion](ios-deletion.png)**. In About me [confirm deletion](ios-confirm-delete.png). Check the [receipt](ios-deleted.png), [Back](ios-back.png), [direct review](ios-direct.png) and [direct permissions](ios-permissions-after.png). All return paths show welcome. Before a new login or reset, run the [read-only check](../m5/ios/postcheck.sql) against `shero_test_ios`. The [results](ios-postcheck.json) show zero sessions, profiles, permissions, turns, facts or report sections. A restricted tombstone, one scam report, one reconciliation and five simulated processor acknowledgements remain.

## Android Emulator and paired WebKit

Run `pnpm test:mobile` with the [dedicated Pixel 7 API 36 emulator](../../../../README.md#android-emulator). The [32 checks and 59 captures](mobile-run.json) pair Android System WebView 133 with macOS Playwright WebKit 27.2 emulating iPhone 15 Pro touch input. The Safari run above used Apple Simulator separately.

- Each intake started with a fresh A. Both engines checked sign-in, [keyboard entry](android-keyboard.png), [progress](android-progress.png), [a paused unsent answer](android-draft-pause.png), resume, discard, [private reflection preview](android-reflection-edit.png), revise and cancel. Android Send cleared the keyboard by 176.27 CSS pixels. [Revise and Cancel](android-correction.png) were 15.30 CSS pixels apart.
- Both checked the [approved phrase](android-portrait.png), [withdrawal](android-withdrawn.png), [photo guidance](android-photo-guide.png), [Home](android-search-setup.png), [private save](android-essentials-saved.png) and [source dates](android-source-dates.png). The [runner](../../../../tests/mobile.ts) verified 12 native Android taps across three availability answers, two target types and two scroll positions.
- All boxes started off. [Choosing answers](android-matching.png) and [previewing](android-matching-preview.png) left the profile unchanged. Revise, preview and save, then check [Android](android-matching-saved.png) and [WebKit](iphone-webkit-matching-saved.png) after reload. Three matching permissions, no portrait wording and search still off.
- In a fresh A–D pool, only [A](android-update.png) saw the private travel check. [D](iphone-webkit-proposal.png) saw no correction. They accepted, opened [chat](android-chat.png), drafted a plan and [agreed](android-plan.png). Later they gave separate feedback and A recorded a [second date](android-second-date.png) privately.
- During a service stop D blocked and reported [selected message evidence](iphone-webkit-safety.png). A could not read D’s receipt. A submitted a separate fictional scam concern, then [found the same receipt after reload](android-safety-receipt.png). Deleting A triggered five simulated processor checks. A separate J fixture covered [scheduled review](android-wait.png), [private pause](android-private-pause.png) and [return without automatic search](android-return.png).

## Failures and reruns

1. On M9 commit `edf453a`, the server accepted “I run on Saturdays.” and the browser lost the 201 response. After reconnecting, appending one space and retrying left **two** PostgreSQL turns. M10 keeps the uncertain action read-only until resolved. The same retry now leaves **one** turn, even with the attempted edit. Leaving or reloading still clears unsent local text.
2. Existing reflection editing lost keyboard focus, offered no recovery from an expired confirmation and left a stale preview visible while offline. Four focused tests now pass in both engines. The server still decides whether a save is current.
3. The first matching tests failed because the scoped command did not exist. The offer test initially expected absence after withdrawal. The correct neutral history entry is a closed offer with both cards absent. One UI test then found an unconfirmed private-only goal labeled **Check answer**. It now agrees with Home. Before the full run, lint flagged a focus hook dependency and typecheck caught the portrait test helper’s return type. Both were corrected.
4. Open cases were missing from the member’s report list. A simultaneous block stayed invisible until reload. Both now update from the authorized projections. WebKit measured both safety category pickers at 29 CSS pixels. An explicit scalable height brought them to at least 44 px.
5. The initial Android preflight stopped before submitting A’s safety report. An exact label-text selector missed the native category picker. The runner now uses its accessible combobox role and name. We reran the complete pair, plus lint, types and formatting. The [selected log](verification.txt) includes failures and the final passes.

## Verification

Production build `CriaegfroS4dy7bAEMyMS` used Node 24.21.0, pnpm 11.23.0, PostgreSQL 16.13 and deterministic adapters on loopback. The local date was December 20 at UTC+03. Receipts use UTC and the member screens use DC time. Application, package, script, test, configuration and lockfile contents matched the tested copy byte for byte. [Selected output](verification.txt) includes initial failures and the final results.

| Check | Result |
| --- | --- |
| Build and regression | Frozen offline install, lint, typecheck, changed-code formatting, production build and two migrate/seed runs passed. 232/232 tests in 31 files, 85/85 Chromium journeys, 15/15 focused WebKit journeys and [6/6 standalone WebKit checks](uat-webkit.json) passed. Reviewer login, queue and sign-out passed at 320, 390, 768 and 1440 px. |
| [Accessibility](accessibility.json) | Ten states, 60 reflow checks, zero axe violations and zero incomplete results. The four M10 browser files add focused keyboard, reflow and axe checks. [Five dialog text checks](uat-contrast.json) passed with no incomplete results. [View the capture](uat-contrast.png). |
| [Gallery](index.html) | All 17 images and full-size links loaded without horizontal overflow at 320, 390, 768 and 1280 px in Chromium and WebKit. |
| [Finish](benchmark.json) | Three concurrent sessions and 30 requests per condition. Interactive review p90 was 26.2 ms with a report, 19.7 ms without and 25.3 ms with the worker stopped. Publication p90 was 181 ms and visible readiness p90 was 1,045.4 ms from click. All 30 enabled reports arrived on time. All 30 stopped requests stayed queued. |
| [Modes](modes.json) and [pool](pool.json) | Nine completions, three typed recoveries from three missed clips and 600 reproducible seeded graphs. |
| [Five batches](metrics.json) | 24 resolved offers. Six of ten mature pairs reported a first date, three of five answering pairs reported mutual interest and one of six first dates had matching second-date reports. Member reach was 6/40. All data were synthetic. |
| [Restore](restore.json) | Applied the newer deletion ledger twice with five simulated processor confirmations and no delivery jobs left. |

**Still open.** Run the [moderated protocol](../m6/moderated/README.md) with authorized adults and fictional data. Require 4/5 to understand disclosure and 8/12 to complete a usable profile independently. A safety, disclosure or integrity failure overrides both. Physical devices, VoiceOver, TalkBack and real speech remain untested. Enrollment remains closed.
