# M14 · Returning to a private decision

**20 December 2026 · Synthetic local rehearsal · Enrollment closed**

[Mobile screenshots](index.html) · [Build status](../../BUILD_STATUS.md#m14--returning-to-a-private-decision) · [Try M14](../../../../README.md#try-m14) · [Test output](verification.txt) · [Physical device worksheet](device/README.md)

![M14 mobile highlights](preview.png)

## Why this work

The [handoff](../../Shero_Coding_Agent_Handoff.md) specifies M0–M5. We chose this follow-up using [roadmap §§3, 5 and 10](../../Shero_Product_Roadmap.md), the [revised plan](../../Shero_Critique_and_Revised_Execution_Plan.md) and the [research notes](../../reference/README.md). [M13](../m13/README.md#failures-and-reruns) measured 41.7 screen points for the sharing buttons in Safari. It also left touch comfort, audible feedback and independent comprehension open.

The [product description](../../Shero_Product_Description.md) requires private decisions and neutral closure. The [experience spec](../../Shero_Experience_Spec.md) calls for accessible actions and continuity from Home to an offer. The [conversation spec](../../Shero_Conversation_and_Report_Spec.md) guides the checks for missed speech and unsent drafts. The [technical blueprint](../../Shero_Technical_Blueprint.md), [engineering guide](../../Shero_Market_Research_and_Engineering_Guide.md) and [acceptance matrix](../../Shero_Acceptance_Tests.md) keep expiry, consent and contact decisions on the server.

## Reproduce the checks

Use a disposable checkout, a separate loopback PostgreSQL 16 cluster, the [local prerequisites](../../../../README.md#start) and the [Playwright browsers](../../../../README.md#verify-and-stop). Leave the local demo on 3210. The test runners use isolated, marked databases. The mobile and TalkBack runs share one test slot and must run separately.

```sh
pnpm install --offline --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm db:migrate
pnpm db:seed
pnpm db:migrate
pnpm db:seed
pnpm build
pnpm test
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{voice-access,sharing-access,proposal-access,proposal-resume,touch-comfort,home-return}.spec.ts
pnpm test:acceptance
pnpm benchmark:modes
pnpm benchmark:metrics
pnpm benchmark:pool
pnpm drill:restore
pnpm smoke:local
pnpm benchmark:finish
node resources/docs/validation/m14/device/verify.mjs
```

The offline install uses a populated pnpm cache. On a new machine follow the normal install instructions first.

| Test | What to watch for |
| --- | --- |
| [Touch and text](../../../../tests/browser/touch-comfort.spec.ts) | The selected controls for sharing, voice recovery and decisions have a minimum target of 52 CSS pixels and 12 pixels between adjacent targets. Check the [narrow preview](wk-m14-sharing-narrow.png) and [enlarged portrait](wk-m14-portrait-large.png). Canceling a report returns focus to its trigger. |
| [Interrupted offer](../../../../tests/browser/proposal-resume.spec.ts) | Hide the private card immediately. Discard an unconfirmed form, read the server and explain the [result](m14-offer-resumed.png). If a read fails, [Try again and Safety Center](wk-m14-offer-retry.png) remain available. A late yes cannot reopen the card. History restoration checks the session. A local chat draft returns only on the same connection. |
| [Home](../../../../tests/browser/home-return.spec.ts) | Hold the server reply at the deadline. The old private answer and link must disappear during the check. After closure, focus the heading unless the member moved on to Help. Safety Center remains visible and opens the reporting form. |
| [Shared deadline](../../../../tests/deadline-journey.ts) | At 47 hours 59 minutes leave a Pass unconfirmed. After returning, give exactly one yes. Confirm D’s response has not changed, then move time ahead by 60 seconds while away. Sweep twice. At 48 hours both views agree, with one decision, zero slots and no connection. |

## iOS Simulator

Xcode 27.3, iPhone 17 Pro **Shero UAT**, iOS 27.3, Mobile Safari. Codex operated Safari with temporary XCTest helpers, checked the screen states and advanced the [guided runner](../../../../tests/ios.ts). The [receipt](ios-run.json) shows one login until deletion. The last six checks use a separate session and a fresh A. All mobile interviews used real elapsed time. The pool, wait and follow-up fixtures use simulated dates.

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
15. **[Saved change](ios-corrected.png)**. Confirm and reload. XCTest checks a single 30-minute travel limit. The saved value is also visible in the later [essential answers](ios-essentials-saved.png).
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

The runner resets the isolated test database after recording the deletion audit. Start with the fresh fictional A. The reviewer and both intent checks have already approved this A–D fixture. The clock is fixed at 47 hours and 59 minutes after release.

47. **[Deadline](ios-offer-deadline.png)**. Start as A and follow View introduction. Check Member D, the reason and the DC deadline of 10 February 2027 at 10 am EST.
48. **[Decision](ios-offer-actions.png)**. Follow Review my decision. Locate the private yes, pass, block and report actions. No decision yet.
49. **[Pass review](ios-offer-pass.png)**. Open Pass. The private reason is optional. Find Cancel. Leave without confirming.
50. **[Return before expiry](ios-offer-return.png)**. Background Safari and reopen it. Check that the dialog has closed, no answer was sent, the same deadline is visible and the decision is reachable again.
51. **[Private yes](ios-offer-yes.png)**. Follow Review my decision again. Choose I’d like to meet once. The deadline stays the same and withdrawal is available. A cannot chat and D’s view is unchanged.
52. **[Return at expiry](ios-offer-expired.png)**. At the terminal prompt background Safari again. While Safari is in the background, type `away`. The runner advances the clock exactly one minute. Return to Safari. Check neutral closure and Safety Center before and after reload. Neither the old card nor A’s answer should appear. Enter `pass` after checking.

## Android Emulator and paired WebKit

Run `pnpm test:mobile` with the [dedicated Pixel 7 API 36 emulator](../../../../README.md#android-emulator). The [54 checks and 115 captures](mobile-run.json) pair Android System WebView 133 with macOS Playwright WebKit 27.2 emulating iPhone 15 Pro touch input. The Safari run above used Apple Simulator separately.

- Each intake started with a fresh A. Both engines checked sign-in, [keyboard entry](android-keyboard.png), [progress](android-progress.png), [a paused unsent answer](android-draft-pause.png), resume, discard, [private reflection preview](android-reflection-edit.png), revise and cancel. Android Send cleared the keyboard by 176.27 CSS pixels. [Revise and Cancel](android-correction.png) were 15.30 CSS pixels apart.
- Both played [two missed clips](android-voice-miss.png) and [returned to the same question](android-voice-type.png). Compare the [partial caption](android-voice-partial.png), [muted caption](android-voice-muted.png) and [editable draft](android-voice-draft.png). The deterministic player uses local clips. No audio was recorded.
- Both checked the [approved phrase](android-portrait.png), [withdrawal](android-withdrawn.png), [photo guidance](android-photo-guide.png), [Home](android-search-setup.png), [private save](android-essentials-saved.png) and [source dates](android-source-dates.png). The [runner](../../../../tests/mobile.ts) verified 12 native Android taps across three availability answers, two target types and two scroll positions.
- All boxes started off. [Choosing answers](android-matching.png) and [previewing](android-matching-preview.png) left the profile unchanged. Revise, preview and save, then check [Android](android-matching-saved.png) and [WebKit](iphone-webkit-matching-saved.png) after reload. Three matching permissions, no portrait wording and search still off.
- Both engines exercise the same [ten setup checkpoints](../../../../tests/setup-journey.ts) as iOS. Inspect the [failed capture](android-photo-failed.png), [appeal](android-photo-appeal.png), [retry](android-photo-private.png), [sharing](android-photo-shared.png), [conflicts](android-preferences-conflict.png), [correction](android-preferences-preview.png), [readiness review](android-ready-review.png), [private search](android-looking.png), [pause](android-search-paused.png) and [return](android-reconfirm.png). The runners check the exact portrait, current verification attempt, saved preferences and search state.
- Both followed the [shared reason preview](android-reason-preview.png), [cancelled](android-reason-cancel.png), [approved](android-reason-approved.png), [stopped sharing](android-reason-stopped.png) and [checked the hold again](android-reason-withdrawn.png). Across 17 voice, sharing and offer checkpoints, the Android runner also queried the WebView accessibility tree for 28 named, exposed buttons, links and text fields. Only counts were retained. This does not test TalkBack output.
- Verify the [approved portrait](android-reason-portrait.png) and the [same portrait after withdrawal](android-reason-private.png). In separate fixed-clock fixtures both engines check the [deadline](android-offer-deadline.png), [actions](android-offer-actions.png), [unconfirmed Pass](android-offer-pass.png), [return](android-offer-return.png), [private answer](android-offer-yes.png) and [closure after reload](android-offer-expired.png). No other member’s answer appears.
- In a fresh A–D pool, only [A](android-update.png) saw the private travel check. [D](iphone-webkit-proposal.png) saw no correction. They accepted, opened [chat](android-chat.png), drafted a plan and [agreed](android-plan.png). Later they gave separate feedback and A recorded a [second date](android-second-date.png) privately.
- During a service stop D blocked and reported [selected message evidence](iphone-webkit-safety.png). A could not read D’s receipt. A submitted a separate fictional scam concern, then [found the same receipt after reload](android-safety-receipt.png). Deleting A triggered five simulated processor checks. A separate J fixture covered [scheduled review](android-wait.png), [private pause](android-private-pause.png) and [return without automatic search](android-return.png).

## Android TalkBack

Enable TalkBack and touch exploration on the dedicated Shero_UAT_API36 emulator only. Run `pnpm test:talkback` after the Android runner exits. The [six-step runner](../../../../tests/talkback.ts) checks the service, touch exploration, foreground activity and server state at each confirmation. Use one fresh A–D pair. Verify focus before entering `pass`. Restore the original settings after testing.

1. Start as A, open Member D’s card and reach [Review my decision](talkback-offer-deadline.png). Verify the deadline and explanation.
2. Activate the shortcut. Swipe forward to [I’d like to meet](talkback-offer-actions.png). Check Pass, Block and Report.
3. Activate Pass and swipe to [Cancel](talkback-offer-pass.png). Leave the form unconfirmed.
4. Switch to Home, return and navigate to the [decision heading](talkback-offer-return.png). Locate the explanation that no answer was sent.
5. Follow the shortcut again and activate the private yes once. Verify [Your answer is saved](talkback-offer-yes.png) and the unchanged deadline.
6. Background the emulator app. Type `away` to reach expiry. Reopen the same task. Verify [neutral closure](talkback-closure.png), then reload and reach [Safety Center](talkback-offer-expired.png).

[TalkBack 16.0.0.738667889](talkback-run.json) was active with touch exploration. Codex used taps and keyboard shortcuts to reach the first decision link. Emulator swipes and double-taps navigated Pass and activated the private yes. On resuming, TalkBack initially outlined the WebView or the main region. Swiping forward reached the appropriate heading. This differs from the page’s keyboard focus. Playwright reloaded the same WebView for the final check. The original accessibility settings were restored and compared after the run. No audio, spoken feedback or raw accessibility tree was retained.

## Failures and reruns

- The new Home deadline, interruption and touch tests exposed gaps on M13. When the simulator and app disagreed, we checked the rendered screen and the saved decision separately. See [selected output](verification.txt).
- An attached Playwright session kept Android reporting the page as visible after Home. The [mobile runner](../../../../tests/mobile.ts) now detaches before Home, waits for the activity to stop and reconnects to the same WebView. It checks that the real visibility event removed the card, dialog and private actions from the document before suspension. The check retains one boolean. The paired desktop WebKit run injects visibility events.
- An initial test selector matched two status messages, including one hidden inside chat. The updated test checks the visible status and the restored draft. WebKit also needed an explicit focus target to return to Report after Cancel.
- The first Safari helper could see Pass by its label but failed to find it under XCTest’s button type. It stopped before tapping. The helper was changed to check the exact label and hit testing. The runner then completed all checkpoints. The initial [return screenshot](before-ios-return.png) still showed the explanation behind Safari’s status bar.
- Clearing the decision fragment alone left the heading above the viewport. The app now checks the position again after Safari settles. New touch, wheel or keyboard input cancels the adjustment. Two focused Simulator checks passed before the full rerun. Compare the [final position](ios-offer-return.png). The [browser test](../../../../tests/browser/proposal-resume.spec.ts) follows the actual shortcut and checks the heading, deadline and explanation inside the viewport. The Android check reads the returned position before taking a screenshot.

## Final results

Build `C1nBbS4bn9cUMUCp1KVGM` ran on loopback. The [selected output](verification.txt) includes the failing examples, focused Simulator checks and the final suite.

| Check | Result |
| --- | --- |
| Regression | Offline frozen install, lint, types, formatting of changed source files, two migration and seed passes, production build and smoke at four widths passed. All 244 tests in 36 files, 135 Chromium journeys and 26 focused WebKit journeys passed. |
| Browser acceptance | [Six WebKit checks](uat-webkit.json), [five contrast checks](uat-contrast.json) and [60 reflow checks over ten sampled states](accessibility.json) passed with zero axe violations or incomplete findings. |
| Mobile | [Safari](ios-run.json) 52/52 with 66 captures. [Paired run](mobile-run.json) 54/54 with 115 captures. [TalkBack](talkback-run.json) 6/6 for guided navigation and activation. At the tested Safari scale the two sharing buttons measured 45.1 screen points high, up from 41.7. The heading on return started at 279.6 screen points. |
| [Finish](benchmark.json) | 30 attempts per group. Review p90 was 27.8 ms with the report, 18 ms without and 26.5 ms with the worker stopped. Publication p90 was 212 ms. Visible readiness p90 was 1,039.3 ms from click. All 30 enabled reports arrived on time. All 30 stopped requests stayed queued. |
| Other fixtures | [Modes](modes.json), [600 graphs](pool.json), [five fictional batches](metrics.json) and [two deletion ledger replays](restore.json) passed. The restore drill confirmed five processor requests and left no delivery jobs. |
| Evidence | All 17 images in the [gallery](index.html) loaded at four widths in both browsers without horizontal overflow. The [device worksheet](device/README.md) passed 16 offline layouts across Chromium and WebKit. |

All figures describe local fixtures. No participant sessions, real speech, live providers, payments or deployment. Physical-device checks, VoiceOver, spoken comprehension, [moderated acceptance](../m6/moderated/README.md), staffed operation and release review remain pending.
