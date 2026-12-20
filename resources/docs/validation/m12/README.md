# M12 · Recover a voice answer and review sharing

**20 December 2026 · Synthetic local rehearsal · Enrollment closed**

[Mobile gallery](index.html) · [Build status](../../BUILD_STATUS.md#m12--voice-recovery-and-sharing-choices) · [Try M12](../../../../README.md#try-m12) · [Selected output](verification.txt)

![Simulator and emulator highlights](preview.png)

## Scope and decisions

The [handoff](../../Shero_Coding_Agent_Handoff.md) names milestones through M5. We chose this continuation from [roadmap §§3, 5 and 10](../../Shero_Product_Roadmap.md), the [critique](../../Shero_Critique_and_Revised_Execution_Plan.md) and the [reference notes](../../reference/README.md). The reference described missed speech and uncertainty about what someone else sees. The fixtures use fictional inputs throughout.

The [product description](../../Shero_Product_Description.md) and [experience spec](../../Shero_Experience_Spec.md) call for an explicit choice about disclosure. The [conversation spec](../../Shero_Conversation_and_Report_Spec.md) and [acceptance matrix](../../Shero_Acceptance_Tests.md) inform the interruption and typing checks. The [blueprint](../../Shero_Technical_Blueprint.md) and [engineering guide](../../Shero_Market_Research_and_Engineering_Guide.md) inform the server checks, local provider boundary and separate measurements.

## Reproduce the fixtures

Follow [local setup](../../../../README.md#start) and [browser installation](../../../../README.md#verify-and-stop). Migration 031 remains current. Use a separate disposable PostgreSQL 16 cluster and checkout for regression. Only marked test databases are reset. Keep the demo on 3210.

```sh
pnpm build
pnpm test
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{voice-recovery,reason-review,navigation-access}.spec.ts
pnpm test:acceptance
pnpm benchmark:modes
pnpm benchmark:pool
pnpm benchmark:metrics
pnpm drill:restore
pnpm smoke:local
pnpm benchmark:finish
```

| Journey | What the checks establish |
| --- | --- |
| [Voice](../../../../tests/browser/voice-recovery.spec.ts) · [database](../../../../tests/voice-recovery.test.ts) | A lost reply can mean the answer was saved or never arrived. Check the same capture under the member lock. A completed turn remains single. A current unfinished capture closes and its local draft can be edited. A changed interview cannot receive the old words. The tests also race final delivery against recovery and interrupt playback when the page is hidden. |
| [Sharing](../../../../tests/browser/reason-review.spec.ts) · [database](../../../../tests/reason-review.test.ts) | The member previews one supported phrase and its possible use. Running can also explain a difference. Concurrent approvals apply once. A lost response triggers a read. Another device withdrawing matching retires the preview. Modified, restricted, expired, unrelated or foreign wording cannot be approved. |
| [Keyboard](../../../../tests/browser/navigation-access.spec.ts) | Skip repeated navigation without replacing the current deep link. Open Safety Center, close dialogs by keyboard and recover the original focus after dismissing an error. Ordinary confirmations focus Cancel. A long confirmation at large type starts with its consequences. |

## iOS Simulator

These 44 steps describe M12. Follow the [52 M14 checks](../m14/README.md#ios-simulator) with the current runner.

Xcode 27.3, iPhone 17 Pro **Shero UAT**, iOS 27.3, Mobile Safari. Codex operated Safari with temporary XCTest helpers, inspected the captures and advanced the [guided runner](../../../../tests/ios.ts). The [receipt](ios-run.json) shows one login and one continuous session through incident reporting. All mobile interviews used real elapsed time. The pool, wait and follow-up fixtures use simulated dates.

Follow [iOS setup](../../../../README.md#ios-simulator), leave the separate demo on 3210 and run `pnpm test:ios` interactively. Only the fictional test should be visible for capture. Enter `pass` after checking each screen. Stop on unexpected sign-in, unintended disclosure or any failed checkpoint.

1. **[Interview](ios-interview.png)**. Redeem A’s invitation, confirm account control and the DC adult checks, consent and start typing. [Focus](ios-first-focus.png) and enter “I run on Saturdays. On Sundays I work. I can travel 20 minutes.” Send stays above the keyboard.
2. **[Progress](ios-progress.png)**. Tap Send once and expand the five topics. Two are answered. Verify the saved reply, running follow-up and active time.
3. **[Pause with a draft](ios-draft-pause.png)**. Close progress and type “I can meet on weeknights.” Pause before sending. The open question and local draft notice are visible. The draft itself is hidden.
4. **[Resume](ios-draft-resume.png)**. Check that the unsent text is restored, Finish is disabled and the earlier answer is still saved. The runner checks that only one turn is stored.
5. **[First miss](ios-voice-miss.png)**. Discard the unsent text. Tap Talk and allow simulated voice. Select Silence and Play answer. Verify the same follow-up, Try again and Type instead.
6. **[Second miss](ios-voice-type.png)**. Try again with Silence. Expect an empty answer field, the same question and no second answer.
7. **[Unsent words](ios-voice-partial.png)**. Tap Talk, select Time to meet and Show partial. Verify the caption “I can meet” and disabled Finish.
8. **[Mute](ios-voice-muted.png)**. Check that the caption remains and capture has stopped.
9. **[Type instead](ios-voice-draft.png)**. Check the editable words “I can meet” and the earlier saved answer. The [state checks](../../../../tests/recovery-journey.ts) verify a single stored turn throughout.
10. **[Review](ios-review.png)**. Discard the draft, select the optional reflection and finish. Verify Saturday, 20 minutes and the ready notice.
11. **[Session](ios-return.png)**. Background and [resume Safari](ios-resumed.png), visit the [separate demo](ios-demo-tab.png) and return to [the test review](ios-returned.png) at `http://127.0.0.1:33215/review`. Wait at least 12 seconds for polling, then reload. Check for the same member and reflection.
12. **[Private reflection preview](ios-reflection-edit.png)**. Open **My report** and **Edit reflection**. Replace the observation with “I like a quiet start to the weekend.” Preview and check both versions.
13. **[Cancelled edit](ios-reflection-cancel.png)**. Revise, check the typed observation, then cancel. Verify the original observation. The runner checks the profile and report after preview and again after cancellation.
14. **[Correction](ios-correction.png)**. Go back to review. Change 20 to 30 minutes. [Revise](ios-revise.png) preserves the draft. Preview and [cancel](ios-cancel.png) to keep 20. Preview again with both controls visible.
15. **[Saved change](ios-corrected.png)**. Confirm, reload and verify a single travel limit of 30 minutes.
16. **[Preview](ios-portrait.png)**. Open the running source. Approve only “I enjoy weekend runs” for sharing. Confirm and preview. Check that no exact day, travel time, photo or report appears.
17. **[Saved choices](ios-audience.png)**. Close the preview and tap the orange orb, then **Who can see what?** Check the approved wording and absence of matching permissions.
18. **[Withdrawal](ios-withdrawn.png)**. Stop sharing, reload and open the preview. Verify no wording remains.
19. **[Photo guidance](ios-photo-guide.png)**. Check the solo example and the advice about bystanders, addresses and badges. Leave all photos unselected.
20. **[Search setup](ios-search-setup.png)**. The runner opens Home. Check two **No answer** labels, **Matching off** for travel and separate photo and meeting steps. The runner verifies that A is out of search.
21. **[Missing essentials](ios-essentials.png)**. Tap **Review my details** and verify [no defaults](ios-no-defaults.png) for goal and availability. Choose **A committed relationship** and **Weeknights**. Leave the 30-minute limit unchanged.
22. **[Preview answers](ios-answers.png)**. Verify only the two new answers appear for confirmation. The profile must still match its state before the preview. Matching and sharing stay off.
23. **[Save privately](ios-essentials-saved.png)**. Tap **Revise answers** and check both choices remain. Preview again, save privately, reload and reopen the panel. Check all three answers and three **Matching off** labels. The runner verifies no missing essentials, shared details or matching permissions and no eligibility.
24. **[Source dates](ios-source-dates.png)**. Follow **Time to meet**. Check the Weeknights wording, original save, last confirmation and expiry in DC. Matching and sharing must remain off.
25. **[Matching choices](ios-matching.png)**. Select **Choose matching details** in the essentials panel. Verify all three boxes start unchecked. Select the goal, time and travel answers individually. Nothing is saved yet.
26. **[Check matching changes](ios-matching-preview.png)**. Preview all three choices. Verify their values and that this changes neither sharing nor readiness. The runner compares the whole profile with its previous state.
27. **[Matching saved](ios-matching-saved.png)**. Revise choices, check the same selections, preview again and save. Reload and reopen **Review essentials**. Confirm three matching approvals, an empty portrait and search still off.
28. **[Failed photo check](ios-photo-failed.png)**. Follow Check setup, then Photos and verification. Add Park, leave sharing off and start simulated checks. Check that account and adult passed while capture failed, with retry and appeal available.
29. **[Appeal](ios-photo-appeal.png)**. Request an appeal. Reload and verify Appeal pending. No review time is promised and introductions remain on hold.
30. **[Private lead](ios-photo-private.png)**. Retry capture. Verify three simulated passes, the appeal is over and Park is still private.
31. **[Shared lead](ios-photo-shared.png)**. Review lead sharing and explicitly select Share Park. Check Photo setup complete. No interview wording is shared.
32. **[Two conflicts](ios-preferences-conflict.png)**. Return Home and open Meeting preferences. Use fictional Woman, 30, smoking unanswered, Man, 28–38, starting East DC. Select West DC and Saturday 6–8 pm. Review preferences. Check for both conflicts before saving.
33. **[Revised choices](ios-preferences-preview.png)**. Edit areas. Replace West with Central DC and Saturday with Monday 6–8 pm. Review preferences. Verify both fit. Nothing is saved yet.
34. **[Ready to meet](ios-ready-review.png)**. Confirm and allow matching. Follow Check readiness and read Before you start looking. Verify the choices, with search still off. With no wording approved for sharing, introductions are on hold.
35. **[Private search](ios-looking.png)**. Confirm current intent and willingness to meet within 14 days. Verify Still looking, an expiry and no invented review date.
36. **[Paused search](ios-search-paused.png)**. Tap Pause search. Check that both optional choices are off.
37. **[Fresh decision](ios-reconfirm.png)**. Return to setup and reload. Check that a fresh decision is required. Do not confirm again.
38. **[Preview wording](ios-reason-preview.png)**. Open Review sharing choices and Preview relationship goal. Compare “I’m looking for a committed relationship” with “You both want a committed relationship.” Only Park is visible on the portrait.
39. **[Cancel](ios-reason-cancel.png)**. Cancel preview. The goal is still for matching only.
40. **[Approve](ios-reason-approved.png)**. Preview again and choose Allow this wording. The portrait now contains Park and the one approved sentence. Search remains off.
41. **[Withdraw](ios-reason-withdrawn.png)**. Tap Stop sharing goal, verify [Sharing stopped](ios-reason-stopped.png), then Check readiness and reload. Introductions are on hold. The runner compares matching, preferences, confirmation and source dates, report, portrait and search with the earlier values.
42. **[Safety](ios-incident.png)**. Verify the [pause on Home](ios-paused.png). Open Help and Safety Center and submit a fictional scam report. Check the local receipt.
43. **[Report status](ios-safety-receipt.png)**. Reload, follow **Check my reports** and compare the short receipt. Verify **Awaiting response**. The list must omit the category, evidence and internal case notes.
44. **[Deletion](ios-deletion.png)**. In About me [confirm deletion](ios-confirm-delete.png). Check the [receipt](ios-deleted.png), [Back](ios-back.png), [direct review](ios-direct.png) and [direct permissions](ios-permissions-after.png). All return paths show welcome. The [automatic postcheck](../../../../tests/setup-journey.ts) runs before the next login or reset. The [counts](ios-postcheck.json) verify removal of the profile, permissions, photo, verification attempts, settings, readiness, report and active sessions. One suspended tombstone, a restricted scam report, a deletion receipt and five simulated processor acknowledgments remain.

## Android Emulator and paired WebKit

Run `pnpm test:mobile` with the [dedicated Pixel 7 API 36 emulator](../../../../README.md#android-emulator). The [44 checks and 99 captures](mobile-run.json) pair Android System WebView 133 with macOS Playwright WebKit 27.2 emulating iPhone 15 Pro touch input. The Safari run above used Apple Simulator separately.

- Each intake started with a fresh A. Both engines checked sign-in, [keyboard entry](android-keyboard.png), [progress](android-progress.png), [a paused unsent answer](android-draft-pause.png), resume, discard, [private reflection preview](android-reflection-edit.png), revise and cancel. Android Send cleared the keyboard by 176.27 CSS pixels. [Revise and Cancel](android-correction.png) were 15.30 CSS pixels apart.
- Both played [two missed clips](android-voice-miss.png) and [returned to the same question](android-voice-type.png). Compare the [partial caption](android-voice-partial.png), [muted caption](android-voice-muted.png) and [editable draft](android-voice-draft.png). The deterministic player uses local clips. No audio was recorded.
- Both checked the [approved phrase](android-portrait.png), [withdrawal](android-withdrawn.png), [photo guidance](android-photo-guide.png), [Home](android-search-setup.png), [private save](android-essentials-saved.png) and [source dates](android-source-dates.png). The [runner](../../../../tests/mobile.ts) verified 12 native Android taps across three availability answers, two target types and two scroll positions.
- All boxes started off. [Choosing answers](android-matching.png) and [previewing](android-matching-preview.png) left the profile unchanged. Revise, preview and save, then check [Android](android-matching-saved.png) and [WebKit](iphone-webkit-matching-saved.png) after reload. Three matching permissions, no portrait wording and search still off.
- Both engines exercise the same [ten setup checkpoints](../../../../tests/setup-journey.ts) as iOS. Inspect the [failed capture](android-photo-failed.png), [appeal](android-photo-appeal.png), [retry](android-photo-private.png), [sharing](android-photo-shared.png), [conflicts](android-preferences-conflict.png), [correction](android-preferences-preview.png), [readiness review](android-ready-review.png), [private search](android-looking.png), [pause](android-search-paused.png) and [return](android-reconfirm.png). The runners check the exact portrait, current verification attempt, saved preferences and search state.
- Both followed the [shared reason preview](android-reason-preview.png), [cancelled](android-reason-cancel.png), [approved](android-reason-approved.png), [stopped sharing](android-reason-stopped.png) and [checked the hold again](android-reason-withdrawn.png). For the nine new checkpoints, the Android runner also queried the WebView accessibility tree for named, exposed buttons, links and text fields. Only counts were retained. This does not test TalkBack output.
- In a fresh A–D pool, only [A](android-update.png) saw the private travel check. [D](iphone-webkit-proposal.png) saw no correction. They accepted, opened [chat](android-chat.png), drafted a plan and [agreed](android-plan.png). Later they gave separate feedback and A recorded a [second date](android-second-date.png) privately.
- During a service stop D blocked and reported [selected message evidence](iphone-webkit-safety.png). A could not read D’s receipt. A submitted a separate fictional scam concern, then [found the same receipt after reload](android-safety-receipt.png). Deleting A triggered five simulated processor checks. A separate J fixture covered [scheduled review](android-wait.png), [private pause](android-private-pause.png) and [return without automatic search](android-return.png).

## Failures and reruns

- The baseline rejected recovery as invalid and lacked the targeted disclosure command. Four keyboard tests also failed. The updated command handlers, shared wording and focus changes passed the integrated tests. [Selected output](verification.txt) includes examples from before the changes.
- The first dialog revision let the browser choose initial focus. The ordinary-size test found Cancel inactive. Explicitly focusing Cancel fixed that case. At large type the dialog instead focuses its heading when necessary to keep the warning visible.
- The Android preflight looked for the listening caption’s test identifier after Mute. The status remained visible, but the marker had changed. The runner now checks the unsent status text, the absence of the Mute action and the server capture state. Both the second preflight and the final combined run completed.
- Safari exposed the account button differently after the dialog semantics changed. Before the first checkpoint the temporary XCTest helper stopped while locating Member A. We selected the named menu control, enabled the software keyboard and repeated draft entry. The session did not change.
- On the [Safari preview](ios-reason-preview.png) the browser toolbar overlapped the lower part of Cancel preview. XCTest could not tap it at the initial scroll position. After a short upward swipe the button was hittable and [cancel](ios-reason-cancel.png) kept sharing off. The temporary helper scrolled before both decisions. The control may require scrolling in Safari.

## Verification

Build `VKvg_JCE1ZhYNpSPlkfNL` ran on loopback with Node 24.21.0, pnpm 11.23.0 and PostgreSQL 16.13. The receipts use UTC. The application shows Washington, DC time.

| Check | Result |
| --- | --- |
| Regression | Offline frozen install, lint, types, changed-code formatting, two migration and seed passes, production build, 244 tests in 36 files, 109 Chromium journeys and 13 focused WebKit journeys passed. [Interrupted reply](m12-voice-uncertain.png) · [WebKit](wk-m12-voice-uncertain.png) · [Running disclosure](m12-reason-running.png) · [WebKit](wk-m12-reason-running.png) |
| Browser acceptance | [Six WebKit checks](uat-webkit.json), [five contrast checks](uat-contrast.json) and session smoke at 320, 390, 768 and 1440 px passed. [Accessibility](accessibility.json) recorded ten sampled states, 60 reflow checks, zero axe violations and zero incomplete results. [Skip link](m12-navigation-skip.png) · [Enlarged warning](wk-m12-navigation-confirm.png) |
| [Finish](benchmark.json) | 30 attempts per group at concurrency three. Interactive review p90 was 27 ms with a report, 17.9 ms without and 25.4 ms with the worker stopped. All 30 enabled reports arrived on time. Publication p90 was 182 ms and visible readiness p90 was 1,046.2 ms from click. All 30 stopped requests stayed queued. |
| [Modes](modes.json) and [pool](pool.json) | Typed recovery after three simulated misses. Reproduced 600 synthetic graphs with 40 ready members each. |
| [Metrics](metrics.json) and [restore](restore.json) | Five fictional batches yielded 6/10 jointly confirmed meetings at the 14-day cutoff and 1/6 confirmed second dates. Two deletion ledger replays left zero delivery jobs. Five simulated processors acknowledged deletion. |

These are engineering checks using local fixtures. They do not establish real speech quality, screen reader usability or member comprehension. No live provider, camera, microphone, payment, participant contact or deployment was involved. Follow the [moderated protocol](../m6/moderated/README.md) with authorized adults and fictional inputs. Keep enrollment closed pending physical devices, assistive technology, speech, staffing, privacy, safety and owner review.
