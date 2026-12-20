# M13 · Accessible decisions from interview to introduction

**20 December 2026 · Local synthetic rehearsal · Enrollment closed**

[Mobile gallery](index.html) · [Build status](../../BUILD_STATUS.md#m13--accessible-decisions) · [Try M13](../../../../README.md#try-m13) · [Selected output](verification.txt)

![M13 mobile highlights](preview.png)

## Scope and decisions

The [handoff](../../Shero_Coding_Agent_Handoff.md) names milestones through M5. The [roadmap, particularly §§3, 5 and 10](../../Shero_Product_Roadmap.md), [critique](../../Shero_Critique_and_Revised_Execution_Plan.md) and [reference notes](../../reference/README.md) prioritize recovering from missed speech, understanding the audience and knowing what comes next. [M12](../m12/README.md#failures-and-reruns) also found that Safari’s toolbar obstructed Cancel preview.

The [product description](../../Shero_Product_Description.md) and [experience spec](../../Shero_Experience_Spec.md) call for text access, deliberate disclosure and accessible decisions on expiring offers. The [conversation spec](../../Shero_Conversation_and_Report_Spec.md) and [acceptance matrix](../../Shero_Acceptance_Tests.md) guide the saved-answer, interruption and M3-04 checks. The [technical blueprint](../../Shero_Technical_Blueprint.md) and [engineering guide](../../Shero_Market_Research_and_Engineering_Guide.md) inform ownership, clock authority and synthetic measurement.

## Reproduce the fixtures

Use [local setup](../../../../README.md#start) and [browser installation](../../../../README.md#verify-and-stop) with a disposable PostgreSQL 16 cluster and separate checkout. The mobile runners reset marked test databases. Leave the demo running on 3210.

```sh
pnpm build
pnpm test
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{voice-access,sharing-access,proposal-access}.spec.ts
pnpm test:acceptance
pnpm benchmark:modes
pnpm benchmark:pool
pnpm benchmark:metrics
pnpm drill:restore
pnpm smoke:local
pnpm benchmark:finish
```

| Exercise | Assertions |
| --- | --- |
| [Voice](../../../../tests/browser/voice-access.spec.ts) | A miss, partial or mute moves focus to a safe recovery action with the prompt and appropriate explanation. The [partial](m13-voice-caption.png) and full sample differ. Typing describes the local draft. The [saved answer](wk-m13-voice-saved.png) has a distinct status. |
| [Sharing](../../../../tests/browser/sharing-access.spec.ts) | The two decisions fit at 375 × 667, 390 × 710 and 402 × 780 with room for a 64 px toolbar. Check [large text](wk-m13-sharing-large.png), keyboard cancel, loss of access and a lost withdrawal reply. |
| [Introduction](../../../../tests/browser/proposal-access.spec.ts) | A date and time replace guesswork about remaining time. An interrupted request triggers a read without resending the decision. At the deadline the app hides the card during a delayed check. It restores focus to neutral closure after expiry. The [shared mobile checks](../../../../tests/deadline-journey.ts) compare both members’ responses and count slots, decisions and connections. |

## iOS Simulator

These 50 steps describe M13. Follow the [52 M14 checks](../m14/README.md#ios-simulator) with the current runner.

Xcode 27.3, iPhone 17 Pro **Shero UAT**, iOS 27.3, Mobile Safari. Codex operated Safari with temporary XCTest helpers, inspected the captures and advanced the [guided runner](../../../../tests/ios.ts). The [receipt](ios-run.json) shows one login until deletion. The last four checks use a separate session and a fresh A. All mobile interviews used real elapsed time. The pool, wait and follow-up fixtures use simulated dates.

Follow [iOS setup](../../../../README.md#ios-simulator), leave the separate demo on 3210 and run `pnpm test:ios` interactively. Only the fictional test should be visible for capture. Enter `pass` after checking each screen. Stop on unexpected sign-in, unintended disclosure or any failed checkpoint.

1. **[Interview](ios-interview.png)**. Redeem A’s invitation, confirm account control and the DC adult checks, consent and start typing. [Focus](ios-first-focus.png) and enter “I run on Saturdays. On Sundays I work. I can travel 20 minutes.” Send stays above the keyboard.
2. **[Progress](ios-progress.png)**. Tap Send once and expand the five topics. Two are answered. Verify the saved reply, running follow-up and active time.
3. **[Pause with a draft](ios-draft-pause.png)**. Close progress and type “I can meet on weeknights.” Pause before sending. The open question and local draft notice are visible. The draft itself is hidden.
4. **[Resume](ios-draft-resume.png)**. Check that the unsent text is restored, Finish is disabled and the earlier answer is still saved. The runner checks that only one turn is stored.
5. **[First miss](ios-voice-miss.png)**. Discard the unsent text. Tap Talk and allow simulated voice. Select Silence and Play answer. Verify the same follow-up, Try again and Type instead.
6. **[Second miss](ios-voice-type.png)**. Try again with Silence. Expect an empty answer field, the same question and no second answer.
7. **[Unsent words](ios-voice-partial.png)**. Tap Talk, select Time to meet and Show partial. Compare “I can meet” with “I can meet on weeknights.” Check the warning about sending the full sample and disabled Finish.
8. **[Mute](ios-voice-muted.png)**. Check that the caption remains and capture has stopped.
9. **[Type instead](ios-voice-draft.png)**. Check the editable words “I can meet” and the earlier saved answer. The [state checks](../../../../tests/recovery-journey.ts) verify a single stored turn throughout.
10. **[Review](ios-review.png)**. Discard the draft, dismiss the software keyboard, select the optional reflection and finish. Verify Saturday, 20 minutes and the ready notice.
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
38. **[Preview wording](ios-reason-preview.png)**. Open Review sharing choices and Preview relationship goal. Compare “I’m looking for a committed relationship” with “You both want a committed relationship.” Only Park is visible on the portrait. Check both decision controls without swiping.
39. **[Cancel](ios-reason-cancel.png)**. Cancel preview. The goal is still for matching only.
40. **[Approve](ios-reason-approved.png)**. Preview again and choose Allow this wording. The portrait now contains Park and the one approved sentence. Search remains off.
41. **[Current portrait](ios-reason-portrait.png)**. Open Preview introduction. Check Park and only the approved portrait sentence. The possible shared reason, exact schedule and reflection stay out.
42. **[Portrait after withdrawal](ios-reason-private.png)**. Close the dialog and tap Stop sharing goal. Verify [Sharing stopped](ios-reason-stopped.png), then open Preview introduction. Only Park remains.
43. **[Check readiness](ios-reason-withdrawn.png)**. Close the preview and follow Check readiness. Reload. Introductions are on hold. The runner compares matching, preferences, confirmation and source dates, report, portrait and search with the earlier values.
44. **[Safety](ios-incident.png)**. Verify the [pause on Home](ios-paused.png). Open Help and Safety Center and submit a fictional scam report. Check the local receipt.
45. **[Report status](ios-safety-receipt.png)**. Reload, follow **Check my reports** and compare the short receipt. Verify **Awaiting response**. The list must omit the category, evidence and internal case notes.
46. **[Deletion](ios-deletion.png)**. In About me [confirm deletion](ios-confirm-delete.png). Check the [receipt](ios-deleted.png), [Back](ios-back.png), [direct review](ios-direct.png) and [direct permissions](ios-permissions-after.png). All return paths show welcome. The [automatic postcheck](../../../../tests/setup-journey.ts) runs before the next login or reset. The [counts](ios-postcheck.json) verify removal of the profile, permissions, photo, verification attempts, settings, readiness, report and active sessions. One suspended tombstone, a restricted scam report, a deletion receipt and five simulated processor acknowledgments remain.

The runner now resets the isolated test database after recording the deletion audit. Start with the fresh fictional A. The reviewer and both intent checks have already approved this A–D fixture. The clock is fixed at 47 hours and 59 minutes after release.

47. **[Deadline](ios-offer-deadline.png)**. Start as A and follow View introduction. Check Member D, the reason and the DC deadline of 10 February 2027 at 10 am EST.
48. **[Decision](ios-offer-actions.png)**. Follow Review my decision. Locate the private yes, pass, block and report actions. No decision yet.
49. **[Private yes](ios-offer-yes.png)**. Select I’d like to meet once. The deadline stays the same and withdrawal remains available. A cannot chat. D’s view is unchanged.
50. **[Closure](ios-offer-expired.png)**. The runner advances exactly one minute and checks expiry twice. Verify the neutral message and Safety Center link before and after reload. Both views must agree. One decision, no card, no active slots and no connection.

## Android Emulator and paired WebKit

Run `pnpm test:mobile` with the [dedicated Pixel 7 API 36 emulator](../../../../README.md#android-emulator). The [50 checks and 111 captures](mobile-run.json) pair Android System WebView 133 with macOS Playwright WebKit 27.2 emulating iPhone 15 Pro touch input. The Safari run above used Apple Simulator separately.

- Each intake started with a fresh A. Both engines checked sign-in, [keyboard entry](android-keyboard.png), [progress](android-progress.png), [a paused unsent answer](android-draft-pause.png), resume, discard, [private reflection preview](android-reflection-edit.png), revise and cancel. Android Send cleared the keyboard by 176.27 CSS pixels. [Revise and Cancel](android-correction.png) were 15.30 CSS pixels apart.
- Both played [two missed clips](android-voice-miss.png) and [returned to the same question](android-voice-type.png). Compare the [partial caption](android-voice-partial.png), [muted caption](android-voice-muted.png) and [editable draft](android-voice-draft.png). The deterministic player uses local clips. No audio was recorded.
- Both checked the [approved phrase](android-portrait.png), [withdrawal](android-withdrawn.png), [photo guidance](android-photo-guide.png), [Home](android-search-setup.png), [private save](android-essentials-saved.png) and [source dates](android-source-dates.png). The [runner](../../../../tests/mobile.ts) verified 12 native Android taps across three availability answers, two target types and two scroll positions.
- All boxes started off. [Choosing answers](android-matching.png) and [previewing](android-matching-preview.png) left the profile unchanged. Revise, preview and save, then check [Android](android-matching-saved.png) and [WebKit](iphone-webkit-matching-saved.png) after reload. Three matching permissions, no portrait wording and search still off.
- Both engines exercise the same [ten setup checkpoints](../../../../tests/setup-journey.ts) as iOS. Inspect the [failed capture](android-photo-failed.png), [appeal](android-photo-appeal.png), [retry](android-photo-private.png), [sharing](android-photo-shared.png), [conflicts](android-preferences-conflict.png), [correction](android-preferences-preview.png), [readiness review](android-ready-review.png), [private search](android-looking.png), [pause](android-search-paused.png) and [return](android-reconfirm.png). The runners check the exact portrait, current verification attempt, saved preferences and search state.
- Both followed the [shared reason preview](android-reason-preview.png), [cancelled](android-reason-cancel.png), [approved](android-reason-approved.png), [stopped sharing](android-reason-stopped.png) and [checked the hold again](android-reason-withdrawn.png). For 15 voice, sharing and offer checkpoints, the Android runner also queried the WebView accessibility tree for named, exposed buttons, links and text fields. Only counts were retained. This does not test TalkBack output.
- Verify the [approved portrait](android-reason-portrait.png) and the [same portrait after withdrawal](android-reason-private.png). In separate fixed-clock fixtures both engines check the [deadline](android-offer-deadline.png), [actions](android-offer-actions.png), [private answer](android-offer-yes.png) and [closure after reload](android-offer-expired.png). No other member’s answer appears.
- In a fresh A–D pool, only [A](android-update.png) saw the private travel check. [D](iphone-webkit-proposal.png) saw no correction. They accepted, opened [chat](android-chat.png), drafted a plan and [agreed](android-plan.png). Later they gave separate feedback and A recorded a [second date](android-second-date.png) privately.
- During a service stop D blocked and reported [selected message evidence](iphone-webkit-safety.png). A could not read D’s receipt. A submitted a separate fictional scam concern, then [found the same receipt after reload](android-safety-receipt.png). Deleting A triggered five simulated processor checks. A separate J fixture covered [scheduled review](android-wait.png), [private pause](android-private-pause.png) and [return without automatic search](android-return.png).

## Android TalkBack

On the dedicated Shero_UAT_API36 emulator, enable TalkBack and touch exploration. After the regular mobile run has stopped, run `pnpm test:talkback` in a terminal. The [guided runner](../../../../tests/talkback.ts) shares the mobile database and resets it to a fresh A–D offer. It checks the bound accessibility service and foreground app at each checkpoint. Enter `pass` only after verifying focus and the requested state. Restore the original settings after the run.

The [four checks](talkback-run.json) used TalkBack 16.0.0.738667889 on Android System WebView. Codex used emulator touch events and keyboard navigation. During setup, some double-taps did not activate a control, so Tab and Enter were used to open the offer. The decision itself used TalkBack gestures.

1. Follow View introduction. Use Skip to main content and Tab to [Review my decision](talkback-offer-deadline.png). Check the DC deadline and Member D’s card.
2. Double-tap to reach Your decision and swipe forward to [I’d like to meet](talkback-offer-actions.png). Pass, Block and Report remain available.
3. Double-tap once. Focus moves to [Your answer is saved](talkback-offer-yes.png). Check [Withdraw](talkback-withdraw.png) and return to the heading. The runner verifies that D’s response has not changed.
4. Advance to the deadline. Verify [closure focus](talkback-closed.png). Refresh the WebView and swipe to [Safety Center](talkback-offer-expired.png). In this run Playwright reloaded the same WebView. No session change was required.

These checks cover visible focus and activation. They do not measure speech output, comprehension or unaided human completion. No audio or raw accessibility tree was retained. TalkBack and touch exploration were restored to the emulator’s original off state.

## Failures and reruns

- Four voice, four sharing and six proposal cases failed against M12. Focused checks also exposed short native selectors on WebKit. [Selected output](verification.txt) shows examples of the failures and final runs.
- Android’s first integrated run found Type instead inactive after a miss. WebKit also missed the sample picker on that build. Scheduling focus for the next animation frame could outrun the React update. Focus now waits for the controls to be enabled after the update and respects a user who has already moved on. The first iOS run stopped before its first checkpoint. Both mobile runners and the full suite restarted on the same new build. On a separate rebuild of the same source, all five voice tests passed three consecutive runs in each of WebKit and Chromium.
- Safari’s temporary test driver tapped the reflection switch with the software keyboard still open after discarding the draft. The switch remained unchecked. Dismissing the keyboard exposed the control and the repeated step passed. The Safari session check was also repeated to capture the separate demo after it finished loading.
- On M12 the bottom toolbar overlapped Cancel preview. Both sharing actions on M13 were hittable without scrolling in the tested iPhone viewport. XCTest measured each action at about 41.7 screen points high at this Safari scale. Browser tests measure CSS pixels separately. Verify touch comfort on real devices.

## Results

Build `NFHGj5mv3p-6K93b5vrIg` ran on loopback. The [selected output](verification.txt) includes tool versions and individual test names.

| Check | Result |
| --- | --- |
| Regression | Offline frozen install, lint, types, changed-source formatting, two migration and seed passes and production build passed. All 244 tests in 36 files, 125 Chromium journeys and 16 focused WebKit journeys passed. |
| Browser acceptance | [Six WebKit checks](uat-webkit.json), [five contrast checks](uat-contrast.json) and local smoke at four widths passed. [Ten sampled states](accessibility.json) recorded 60 reflow checks with zero axe violations or incomplete findings. |
| [Finish](benchmark.json) | 30 attempts per group. Interactive review p90 was 39.7 ms with a report, 22.8 ms without and 34.8 ms with the worker stopped. All 30 enabled reports arrived on time. Publication p90 was 205 ms and visible readiness p90 was 1,053.4 ms from click. All 30 stopped requests stayed queued. |
| Other fixtures | [Modes](modes.json) exercised three missed samples. [Pool](pool.json) reproduced 600 graphs. [Metrics](metrics.json) covered five fictional batches. [Restore](restore.json) replayed the deletion ledger twice, confirmed five processor requests and left no delivery jobs. |

No live providers, real speech, payments, participant contact or deployment. Physical device, VoiceOver, independent [moderated acceptance](../m6/moderated/README.md), staffing and release reviews are pending.
