# M11 · From photo checks to private search

**20 December 2026 · Local engineering rehearsal · Fictional members only**

[Mobile gallery](index.html) · [Build status](../../BUILD_STATUS.md#m11--from-photo-checks-to-private-search) · [Try M11](../../../../README.md#try-m11) · [Selected output](verification.txt)

![Safari and Android screens from photo verification through readiness](preview.png)

## Scope and decisions

The [handoff](../../Shero_Coding_Agent_Handoff.md) defines numbered milestones through M5. We chose M11 from [roadmap §§3, 5 and 10](../../Shero_Product_Roadmap.md). The [critique](../../Shero_Critique_and_Revised_Execution_Plan.md) and [reference notes](../../reference/README.md) describe confusing waits. This run separates three of them. A verification appeal has no scheduled answer. An optional private reflection has its own status. A member can start looking while keeping every sentence private, but an introduction needs a reason both people may share.

The [product](../../Shero_Product_Description.md) and [S06–S07 experience](../../Shero_Experience_Spec.md) govern the choices. The [conversation rules](../../Shero_Conversation_and_Report_Spec.md) and [blueprint](../../Shero_Technical_Blueprint.md) keep verification material out of the matching and reporting inputs. The [acceptance cases](../../Shero_Acceptance_Tests.md) and [engineering guide](../../Shero_Market_Research_and_Engineering_Guide.md) require retry, honest status and reciprocal feasibility. A single member’s fit check cannot predict another person’s availability or promise a date.

## Reproduce the fixtures

Use [local setup](../../../../README.md#start) and [browser installation](../../../../README.md#verify-and-stop). Apply migration 031 before starting the app. The test runners reset only marked test databases. Use a separate checkout and disposable PostgreSQL cluster while running a demo.

```sh
pnpm build
pnpm test tests/{photo-recovery,preference-review,readiness-review}.test.ts
pnpm test:e2e tests/browser/{photo-recovery,preference-review,readiness-review}.spec.ts
pnpm test:e2e --browser=webkit tests/browser/{photo-recovery,preference-review,readiness-review}.spec.ts
pnpm test:acceptance
```

| Journey | What the checks establish |
| --- | --- |
| [Photo recovery](../../../../tests/browser/photo-recovery.spec.ts) · [database](../../../../tests/photo-recovery.test.ts) | A retry supersedes the appealed failure once. Adding a portrait while an appeal or approval is current needs explicit acknowledgment. Cancellation preserves the current decision. A stale or uncertain write hides the obsolete controls and offers a fresh read. |
| [Preferences](../../../../tests/browser/preference-review.spec.ts) · [database](../../../../tests/preference-review.test.ts) | The device compares the draft with current approved matching answers. An unapproved value stays unknown. Save conflicting choices with search off or return to either group. Only usable choices reach the final review. Changing a permission or expiring a source invalidates an open preview. |
| [Readiness](../../../../tests/browser/readiness-review.spec.ts) · [database](../../../../tests/readiness-review.test.ts) | An earlier decision cannot cross owners, a changed profile, a pause and return or a new DC day. Two concurrent confirmations have one effect. Missing shareable wording holds introductions without changing permission. An expired firm answer blocks readiness while cleanup is pending. |

## iOS Simulator

These 35 steps describe M11. Follow the [44 M12 checks](../m12/README.md#ios-simulator) with the current runner.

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
23. **[Failed photo check](ios-photo-failed.png)**. Follow Check setup, then Photos and verification. Add Park, leave sharing off and start simulated checks. Check that account and adult passed while capture failed, with retry and appeal available.
24. **[Appeal](ios-photo-appeal.png)**. Request an appeal. Reload and verify Appeal pending. No review time is promised and introductions remain on hold.
25. **[Private lead](ios-photo-private.png)**. Retry capture. Verify three simulated passes, the appeal is over and Park is still private.
26. **[Shared lead](ios-photo-shared.png)**. Review lead sharing and explicitly select Share Park. Check Photo setup complete. No interview wording is shared.
27. **[Two conflicts](ios-preferences-conflict.png)**. Return Home and open Meeting preferences. Use fictional Woman, 30, smoking unanswered, Man, 28–38, starting East DC. Select West DC and Saturday 6–8 pm. Review preferences. Check for both conflicts before saving.
28. **[Revised choices](ios-preferences-preview.png)**. Edit areas. Replace West with Central DC and Saturday with Monday 6–8 pm. Review preferences. Verify both fit. Nothing is saved yet.
29. **[Ready to meet](ios-ready-review.png)**. Confirm and allow matching. Follow Check readiness and read Before you start looking. Verify the choices, with search still off. With no wording approved for sharing, introductions are on hold.
30. **[Private search](ios-looking.png)**. Confirm current intent and willingness to meet within 14 days. Verify Still looking, an expiry and no invented review date.
31. **[Paused search](ios-search-paused.png)**. Tap Pause search. Check that both optional choices are off.
32. **[Fresh decision](ios-reconfirm.png)**. Return to setup and reload. Check that a fresh decision is required. Do not confirm again.
33. **[Safety](ios-incident.png)**. Verify the [pause on Home](ios-paused.png). Open Help and Safety Center and submit a fictional scam report. Check the local receipt.
34. **[Report status](ios-safety-receipt.png)**. Reload, follow **Check my reports** and compare the short receipt. Verify **Awaiting response**. The list must omit the category, evidence and internal case notes.
35. **[Deletion](ios-deletion.png)**. In About me [confirm deletion](ios-confirm-delete.png). Check the [receipt](ios-deleted.png), [Back](ios-back.png), [direct review](ios-direct.png) and [direct permissions](ios-permissions-after.png). All return paths show welcome. The [automatic postcheck](../../../../tests/setup-journey.ts) runs before the next login or reset. The [counts](ios-postcheck.json) verify removal of the profile, permissions, photo, verification attempts, settings, readiness, report and active sessions. One suspended tombstone, a restricted scam report, a deletion receipt and five simulated processor acknowledgments remain.

## Android Emulator and paired WebKit

Run `pnpm test:mobile` with the [dedicated Pixel 7 API 36 emulator](../../../../README.md#android-emulator). The [38 checks and 79 captures](mobile-run.json) pair Android System WebView 133 with macOS Playwright WebKit 27.2 emulating iPhone 15 Pro touch input. The Safari run above used Apple Simulator separately.

- Each intake started with a fresh A. Both engines checked sign-in, [keyboard entry](android-keyboard.png), [progress](android-progress.png), [a paused unsent answer](android-draft-pause.png), resume, discard, [private reflection preview](android-reflection-edit.png), revise and cancel. Android Send cleared the keyboard by 176.27 CSS pixels. [Revise and Cancel](android-correction.png) were 15.30 CSS pixels apart.
- Both checked the [approved phrase](android-portrait.png), [withdrawal](android-withdrawn.png), [photo guidance](android-photo-guide.png), [Home](android-search-setup.png), [private save](android-essentials-saved.png) and [source dates](android-source-dates.png). The [runner](../../../../tests/mobile.ts) verified 12 native Android taps across three availability answers, two target types and two scroll positions.
- All boxes started off. [Choosing answers](android-matching.png) and [previewing](android-matching-preview.png) left the profile unchanged. Revise, preview and save, then check [Android](android-matching-saved.png) and [WebKit](iphone-webkit-matching-saved.png) after reload. Three matching permissions, no portrait wording and search still off.
- Both engines exercise the same [ten setup checkpoints](../../../../tests/setup-journey.ts) as iOS. Inspect the [failed capture](android-photo-failed.png), [appeal](android-photo-appeal.png), [retry](android-photo-private.png), [sharing](android-photo-shared.png), [conflicts](android-preferences-conflict.png), [correction](android-preferences-preview.png), [readiness review](android-ready-review.png), [private search](android-looking.png), [pause](android-search-paused.png) and [return](android-reconfirm.png). The runners check the exact portrait, current verification attempt, saved preferences and search state.
- In a fresh A–D pool, only [A](android-update.png) saw the private travel check. [D](iphone-webkit-proposal.png) saw no correction. They accepted, opened [chat](android-chat.png), drafted a plan and [agreed](android-plan.png). Later they gave separate feedback and A recorded a [second date](android-second-date.png) privately.
- During a service stop D blocked and reported [selected message evidence](iphone-webkit-safety.png). A could not read D’s receipt. A submitted a separate fictional scam concern, then [found the same receipt after reload](android-safety-receipt.png). Deleting A triggered five simulated processor checks. A separate J fixture covered [scheduled review](android-wait.png), [private pause](android-private-pause.png) and [return without automatic search](android-return.png).

## Failures and reruns

- M10 accepted a second portrait while an appeal was pending and silently reset the check. The [new regression](../../../../tests/photo-recovery.test.ts) requires acknowledgment for additions that reset an appeal or approval. Escape returns focus to the triggering control. WebKit occasionally tried to focus a disabled checkbox before React finished updating it. Focus now waits until the control is available.
- A completed write with a truncated HTTP 200 body could bypass photo recovery. Failed JSON parsing now reports an interrupted response. A valid JSON null remains valid. Both a lost response and a truncated one produced one write and a fresh read of the existing choice.
- An expired firm requirement previously disappeared from the owner’s usable facts before cleanup while still preventing a pair. Home now withholds confirmation until cleanup and a fresh review. No expired text appears.
- The first integrated build passed its paired mobile checks. Review found that A could be looking privately with no wording that could explain an introduction. We stopped the initial Safari run at the reflection edit, added a hold explanation before and after confirmation, addressed the two recovery gaps above and ran the full checks again. This directory contains the later build only.
- Early isolated tests picked up an incomplete mix of changed fixtures. A clean copy with the updated readiness helper resolved it. The browser checks now target the application alert separately from framework navigation announcements.
- In the final Safari run the temporary XCTest driver looked for the member button behind the preferences dialog. Safari correctly hid the background controls. We targeted the visible dialog action, repeated the step, and verified the same session and unchanged settings before continuing. No application change was needed.

## Verification

Build `hn39XUljzbbRzpDP74BoU` ran on loopback with Node 24.21.0, pnpm 11.23.0 and PostgreSQL 16.13. Timestamps in receipts use UTC. The member screens use Washington, DC time.

| Check | Result |
| --- | --- |
| Install and regression | Frozen offline install, lint, types, changed-code formatting, two migration and seed passes, production build, 239 tests in 34 files, 96 Chromium journeys and 11 focused WebKit journeys passed. [Chromium preview](m11-preference-conflicts.png) · [WebKit preview](wk-m11-preference-conflicts.png) · [Chromium readiness](m11-readiness.png) · [WebKit readiness](wk-m11-readiness.png) |
| Browser acceptance | [Six WebKit checks](uat-webkit.json), [five contrast checks](uat-contrast.json) and local session smoke at 320, 390, 768 and 1440 px passed. [Accessibility](accessibility.json) recorded ten sampled states, 60 reflow checks, zero axe violations and zero incomplete results. |
| [Finish](benchmark.json) | 30 attempts per group at concurrency three. Interactive review p90 was 26.2 ms with a report, 18 ms without and 25.5 ms with the worker stopped. All 30 enabled reports were published on time. Publication p90 was 187 ms and visible readiness p90 was 1,041.2 ms from click. All 30 stopped requests stayed queued. |
| [Modes](modes.json) and [pool](pool.json) | Typed recovery after three simulated misses. Reproduced 600 synthetic graphs with 40 ready members each. |
| [Metrics](metrics.json) and [restore](restore.json) | Five fictional batches yielded 6/10 jointly confirmed meetings at the 14-day cutoff and 1/6 confirmed second dates. Two deletion ledger replays left zero delivery jobs. Five simulated processors acknowledged deletion. |

No real member, live provider, camera, microphone, payment, external contact or deployment was involved. These engineering results cannot establish human comprehension, device accessibility or commercial outcomes. Use the [moderated protocol](../m6/moderated/README.md) with authorized adults and fictional inputs. Keep enrollment closed pending physical devices, assistive technology, speech, staffing, privacy, safety and owner review.
