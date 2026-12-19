# M7 · Permissions, wait reviews and second dates

**20 December 2026 · Local engineering rehearsal · Fictional members only**

[Mobile gallery](index.html) · [Build status](../../BUILD_STATUS.md#m7--permissions-wait-reviews-and-second-dates) · [Try M7](../../../../README.md#try-m7) · [Selected output](verification.txt)

![Two Safari screenshots of permission changes and two Android screenshots of a wait review and second date](preview.png)

The handoff ends at M5. M6 covered the immediate post-M5 experiments. We selected the next work from [roadmap §§3–7 and §10](../../Shero_Product_Roadmap.md) under the nine current documents. The [reference notes](../../reference/README.md) informed the wording and the interruption tests. Only fictional examples appear here. The new support figures describe a single rehearsal population across batches. No release or cohort expansion follows from them.

## Reproduce the fixtures

Follow [setup](../../../../README.md#start) and [browser installation](../../../../README.md#verify-and-stop). Use a disposable local PostgreSQL 16 cluster. The tests reset marked test databases. Build the app in a separate working copy if the development server is already serving the demo. For focused checks run these commands in order.

```sh
pnpm build
pnpm test tests/audience.test.ts tests/waits.test.ts tests/second-date.test.ts tests/funnel.test.ts
pnpm test:e2e tests/browser/audience.spec.ts tests/browser/waits.spec.ts tests/browser/second-date.spec.ts tests/browser/funnel.spec.ts
pnpm benchmark:metrics
```

- **[Saved choices](m7-audience.png).** The [browser test](../../../../tests/browser/audience.spec.ts) enables matching and sharing for Running. Only the private matching section shows Saturday. The introduction uses the member’s approved sentence. Open the source, return via the orb and stop sharing. Matching remains, even after reload. The [database tests](../../../../tests/audience.test.ts) cover stale grants, missing permission, owner access, a stale write, expiry, community disclosure and photo permission.
- **[Extended waits](m7-wait-review.png).** The [reviewer test](../../../../tests/browser/waits.spec.ts) advances the fixture 14 days to February 22, 2027 and renews J’s readiness. The reviewer confirms a personal check and selects February 23. [Home](m7-wait-home.png) shows that DC date separately from the readiness deadline. On the due day the check is pending. A new review with unknown timing removes the date. On March 1 [renewal](m7-wait-renew.png) is required. An unknown date returns to staff after seven days if the member is still eligible. The [seven service checks](../../../../tests/waits.test.ts) include stale approvals, staffing loss, a service stop and unchanged pool membership.
- **[Private follow-up](m7-second-form.png).** The [browser test](../../../../tests/browser/second-date.spec.ts) distinguishes actual attendance from interest. A later meeting needs a later DC day through today. A member may also answer No, Not yet, skip or leave the question unanswered. [Edit or forget the answer](m7-second-saved.png) independently. The [service tests](../../../../tests/second-date.test.ts) cover midnight, retries, stale revisions, independent responses, correcting the first date, withdrawal of processing permission and deletion.
- **[Support view](m7-funnel.png).** The [browser fixture](../../../../tests/browser/funnel.spec.ts) reviews and releases AD, BC and EF, then advances 14 days. All three pairs confirm a first meeting. One of two pairs with both interest answers wants another date. Two of three pairs provide two second-date answers. One pair reports the same day, one disagrees and one has a single answer. Forgetting that answer reduces distinct respondents from five to four and hides the section. No member text, IDs or meeting dates appear in support metrics.

### Reading the five-batch exercise

The [arithmetic fixture](metrics.json) is separate from the three browser pairs. At 15:00 UTC on March 15, 2027, 24 proposals are resolved across five batches, including five expiries. Ten distinct pairs have had at least 14 days to meet. Six confirm a first date, five provide both interest answers and three both say yes. Moving the cutoff back one millisecond leaves six mature pairs. Member reach is 6/40 at the full cutoff.

Of the six confirmed first dates, **one** has two reports of the same later meeting. Four pairs provided two substantive answers. The other outcomes are one disagreement, one joint No, one pending, one unilateral and one unknown. Unanswered pairs stay in the denominator. No plan or expression of interest supplies an attendance report. The [tests](../../../../tests/funnel.test.ts) also cover duplicate events, actual expiry before a worker sweep and small groups. Support hides both 14-day rates when subtracting from all-period totals would expose a small recent group. The second-date section requires at least five distinct respondents.

## iOS Simulator

These twelve checks describe M7. Use the [seventeen M9 checks](../m9/README.md#ios-simulator) with the current runner.

Xcode 27.3, iPhone 17 Pro **Shero UAT**, iOS 27.3, Mobile Safari. Codex drove Safari with XCTest, inspected each screen and advanced the [guided runner](../../../../tests/ios.ts). The [12-step receipt](ios-run.json) records one login and one active session through incident reporting, then zero after deletion. Both mobile interview runs used real elapsed time.

Use [iOS setup](../../../../README.md#ios-simulator), keep the separate demo running on 3210 and launch `pnpm test:ios` in an interactive terminal. Use only the fictional test account. Enter `pass` after checking each screen. Stop for unexpected sign-in, missing controls or an unintended disclosure.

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
11. **[Safety](ios-incident.png).** Verify the [pause on Home](ios-paused.png). Open Help and Safety Center and submit a fictional scam report. Check the local receipt.
12. **[Deletion](ios-deletion.png).** In About me [confirm deletion](ios-confirm-delete.png). Check the [receipt](ios-deleted.png), [Back](ios-back.png), [direct review](ios-direct.png) and [direct permissions](ios-permissions-after.png). All return paths show welcome. Before a new login or reset, run the [read-only check](../m5/ios/postcheck.sql) against `shero_test_ios`. The [results](ios-postcheck.json) show zero sessions, profiles, permissions, turns, facts or report sections. A restricted tombstone, one scam report, one reconciliation and five simulated processor acknowledgements remain.

## Android Emulator and paired WebKit

Run `pnpm test:mobile` with the [dedicated Pixel 7 API 36 emulator](../../../../README.md#android-emulator). The [15 checks and 33 screenshots](mobile-run.json) pair Android System WebView 133 with desktop Playwright WebKit 27.2 emulating iPhone 15 Pro touch input. The separate iOS Simulator run above covers the member interview, permissions, safety and deletion.

- Both engines exercised [keyboard entry](android-keyboard.png), [progress](android-progress.png), [correction](android-correction.png), [review](android-review.png), [preview](android-portrait.png), [permissions](android-audience.png), [withdrawal](android-withdrawn.png) and [photo guidance](android-photo-guide.png). Android Send cleared the keyboard by 176.27 CSS pixels. Revise and Cancel were 15.30 CSS pixels apart.
- A and D used separate sessions through [acceptance](android-proposal.png), [chat](android-chat.png), [a public plan](android-plan.png) and [private feedback](android-check-in.png). After the simulated day advanced, A [reported February 9](android-second-date.png). [D’s check-in](iphone-webkit-second-private.png) remained unanswered with the original feedback intact. The test also covered a service stop, blocking, selected safety evidence and deletion.
- After resetting that test slot, the runner created J’s review via the reviewer API and verified the scheduled date on [Android](android-wait.png) and [paired WebKit](iphone-webkit-wait.png). Chromium exercised the staff controls.

## Verification

Build `m5BNjLcwUpuYegw9NfCq1` ran on loopback with Node 24.21.0, pnpm 11.23.0, PostgreSQL 16.13 and local providers. The app, packages, scripts, tests and lockfile matched the tested copy byte for byte. The [log](verification.txt) includes earlier failing assertions. A first passing mobile run preceded additional tests that exposed stale photo and matching grants and a small-group subtraction risk. The final rerun includes those fixes. During rehearsal the temporary XCTest helper needed to dismiss the preview and scroll to the orb before tapping it. The guided procedure above works without the helper.

| Check | Result |
| --- | --- |
| Build and regression | Frozen offline install, lint, types, changed-file formatting and production build passed. 215/215 tests in 27 files, 59/59 Chromium journeys and [6/6 standalone WebKit](uat-webkit.json). Local login, reviewer queue and sign-out passed at 320, 390, 768 and 1440 px. |
| [Accessibility](accessibility.json) | Ten states and 60 reflow checks with zero axe violations. The new permissions screen also passed a separate axe scan. Six contrast nodes remain incomplete. Supplemental measurements gave 6.76 to 1 for three decorative arrows and [6.51 to 1](uat-contrast.json) for three [assigned-case nodes](uat-contrast.png). |
| Gallery | All 14 full-size image links and images passed at 320, 390, 768 and 1280 px in Chromium and WebKit with no horizontal overflow. |
| [Finish](benchmark.json) | Three concurrent sessions, 30 samples per condition. Interactive review p90 was 27.6 ms with a report, 17.8 ms without and 25.8 ms with the worker stopped. Publication p90 was 141 ms and visible readiness p90 was 1,046.5 ms from click. All 30 stopped requests remained queued. |
| [Modes](modes.json) and [pool](pool.json) | Nine scripted completions and corrections. All three missed clips recovered by typing. All 600 seeded graphs reproduced. |
| [Restore](restore.json) | Replayed the newer deletion ledger twice. No delivery jobs remained. The other account, anonymous readiness and selected safety evidence survived. The test clone was removed. |

**Still open.** These checks use a mobile website with synthetic data. They establish no human acceptance, physical device coverage, real voice quality, screen reader behavior or production readiness. Run the [moderated protocol](../m6/moderated/README.md) with authorized adults using invented scenarios. The targets are 4 of 5 for understanding who can see what and 8 of 12 for completing a usable profile without help. A disclosure, safety or data integrity failure overrides both. Enrollment stays closed.
