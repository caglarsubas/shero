# M6 · Progress, privacy and service capacity

**19 December 2026 · Local engineering rehearsal · Fictional accounts and costs**

[Open the screenshot gallery](index.html) · [Build status](../../BUILD_STATUS.md) · [Roadmap §10](../../Shero_Product_Roadmap.md#10-follow-up-after-m5) · [Run the demo](../../../../README.md#try-m6-with-a-fresh-invitation) · [Selected test output](verification.txt)

![Interview topics, corrected summary, exact approved wording and photo guidance](preview.png)

The current handoff and eight companion documents govern the implementation. We treated both priorities in the new roadmap section as M6. The [reference notes](../../reference/README.md) explain which older recommendations informed the tests. The private walkthrough supplied questions to test. Its original images, identity and preferences were excluded.

## iOS Simulator

The following ten checks describe the M6 build. The [M7 procedure](../m7/README.md#ios-simulator) adds two permission checks. The [current M9 procedure](../m9/README.md#ios-simulator) also covers missing answers, Home and source dates.

Xcode 27.3, iPhone 17 Pro **Shero UAT**, iOS 27.3, Mobile Safari. Codex drove the simulator with XCTest and checked the screens. The [guided runner](../../../../tests/ios.ts) checks application and database state and captures the simulator display. [All ten steps](ios-run.json) used the same live session and one sign-in through the safety report. No member session survived deletion.

Follow [mobile setup](../../../../README.md#ios-simulator). Run `pnpm test:ios` in an interactive terminal, with the separate demo on 3210 and the marked iOS database available. Use only the disposable fictional member. Type `pass` after each successful visual check. Stop on an unexpected sign-in, a missing control or a privacy failure.

1. **[Interview](ios-interview.png)**. Redeem A’s invitation, confirm control and the DC adult checks, consent and start typing. Focus the field, enable the software keyboard and enter “I run on Saturdays. On Sundays I work. I can travel 20 minutes.” Check that Send stays above the keyboard.
2. **[Progress](ios-progress.png)**. Tap Send once and expand the topics. The single saved answer covers two of five topics. Active time advances. The scheduling question refers back to running.
3. **[Review](ios-review.png)**. Collapse progress, request a reflection and finish. Verify Saturday, the 20-minute limit and the ready notice.
4. **[Return](ios-return.png)**. Background Safari, [resume](ios-resumed.png), open the [separate demo](ios-demo-tab.png) on port 3210, return to [the test review](http://127.0.0.1:33215/review), wait at least 12 seconds and reload. The report and review remain available.
5. **[Correction](ios-correction.png)**. Change the limit to 30 minutes. [Revise](ios-revise.png) retains the draft. Preview and [cancel](ios-cancel.png) to keep 20. Reopen the preview and check that Revise and Cancel are separate.
6. **[Saved change](ios-corrected.png)**. Confirm and reload. Reopen the review and verify the corrected summary. The runner requires exactly one travel value of 30.
7. **[Audience](ios-portrait.png)**. Follow the running source and approve only “I enjoy weekend runs” for sharing. Confirm and open the introduction preview. Check the wording exactly. No day, travel limit, report or photo is shared.
8. **[Photo example](ios-photo-guide.png)**. Close the dialog and open Photos and verification. Check the solo example and guidance on bystanders, addresses and work badges. Leave all photos unselected.
9. **[Safety](ios-incident.png)**. The runner pauses introductions. Check [Home](ios-paused.png), then open Help and Safety Center. Save a fictional scam report. Verify a restricted local receipt.
10. **[Deletion](ios-deletion.png)**. From About me [confirm deletion](ios-confirm-delete.png) of the test account. Check the [receipt](ios-deleted.png), [Back](ios-back.png) and a direct review link. Both return paths show the welcome screen. Before any new sign-in or reset, run the [read-only postcheck](../m5/ios/postcheck.sql) against `shero_test_ios`. The [counts](ios-postcheck.json) show one safety tombstone, one retained scam report, one reconciliation, five simulated processor acknowledgements and zero remaining profiles, sessions, turns, facts, permissions or private reports.

## Android Emulator and paired WebKit

Run `pnpm test:mobile` with the [dedicated Pixel 7 API 36 emulator](../../../../README.md#android-emulator) and a docked keyboard. The test uses Android System WebView and a separate desktop WebKit session with iPhone 15 Pro touch emulation. That WebKit session is distinct from the Apple Simulator run above. [Paired receipt](mobile-run.json) · [Keyboard](android-keyboard.png) · [Progress](android-progress.png) · [Correction](android-correction.png) · [Saved review](android-review.png) · [Approved words](android-portrait.png) · [Photo example](android-photo-guide.png)

## Interview comparisons

- Compare the standard interview with **Try the short form** on a fresh invitation. The [optional form](m6-form.png) starts empty. Only selected statements are recorded in a typed turn. Leaving the form empty creates no facts. The [tests](../../../../tests/basics.test.ts) exercise invalid input, concurrent retries and stale submissions.
- [Progress](m6-progress.png) separates open, answered and skipped topics. A member can return to a skip. Paused time stays out of the timer. The eight-minute core and deliberate optional five minutes remain. The shorter trial uses early Finish. [Browser checks](../../../../tests/browser/next-step.spec.ts) also cover replay after a lost response and a second visit to the form.
- [Private summary](m6-summary.png) links up to three details to their saved sources. The [preview](m6-portrait.png) requests current approved wording and independently approved photos. It sends nothing. [Verification and report waits](m6-holds.png) identify what can happen next without promising a review time. A mutually agreed public plan never implies booking or attendance.
- The [moderator guide](moderated/README.md) and [blank offline worksheet](moderated/index.html) keep assisted, incomplete and abandoned attempts visible. Human results are pending. Targets are 4 of 5 for audience comprehension and 8 of 12 for unaided usable profiles. Disclosure, safety and integrity failures override both.

## Isolated staff exercises

Use a [disposable local database](../../../../README.md#start). The automated fixtures reset only marked test slots. For individual runs after building, run `pnpm test:e2e tests/browser/service.spec.ts` and `pnpm test:e2e tests/browser/budget.spec.ts` sequentially.

**Who could be served.** In Support, open [Weekly service review](m6-weekly-320.png). Compare eligible leads, intake and setup backlogs, unique first readiness, seven-day activity, reserved introductions and offer readiness with availability in the next 14 days. Reviewers can follow up on waits reaching 14 days without profile text in this aggregate view. The comparison models the remaining staffed seats by longest wait before computing possible pairs, excluding members already served in the batch. It takes no admission action. Three pair slots give reciprocal coverage of 6/7 among all ready members and 6/6 in the modeled subset. The full denominator includes a stranded person. Rates below five members are withheld.

**Outcomes and cash.** At the [fixed cutoff](metrics.json), repeated events for 12 accepted pairs produce 6/10 jointly confirmed first dates for pairs at least 14 days old, including the boundary, and seven confirmed dates overall. Empty cohorts display Unavailable. Member reach still uses 28 days plus seven for responses. Feedback coverage and one-sided observations are separate. Enter 2,400 fictional acquisition cents and 30 staff minutes in [Service costs and staff time](m6-economics-390.png). Reload. Eight unique first-ready members yield $3 each. DC calendar days count accrued charges including unsuccessful attempts. Reservations and labor minutes stay out of cash. Pair and date costs use distinct all-period outcomes.

**Provider allowance.** On a fresh local ledger, reserve 16,000 cents for development, settle at 15,800 and reserve 400 for QA. The [hold](m6-allowance.png) shows $158 accrued plus $4 reserved. Crossings at $90, $135 and $162 are recorded once. The last $18 stays protected. Verify typed recovery and the existing review while new paid work is held. Recording an already incurred expense remains possible within the $180 ceiling. Settlement replaces the reservation, releasing any unused balance. [Tests](../../../../tests/costs.test.ts) cover concurrent final attempts, abandoned captures, duplicate receipts, retries, renewals and pending work.

For an owner rehearsal only, after reaching the hold in that disposable database, run `SHERO_RUNTIME=local pnpm exec tsx scripts/allocate-budget.ts --owner-confirms 17000 recovery`. This documents an absolute simulated total of $170. The command also accepts `evaluation`. No web role grants it. The local command is an attestation with no production identity check. The fixture assumes $20 per DC day and 50¢ per interview, 2¢ per voice attempt including downstream extraction and 1¢ per reflection attempt. No provider was paid or contacted.

## Verification

Build `Pt-BlX9Dca-1_J0zoyx08` used a separate workspace copy with frozen dependencies, Node 24.21.0 and pnpm 11.23.0. The app, packages, scripts and tests were compared byte for byte with the working tree. The database was disposable PostgreSQL 16.13 on loopback. The existing Docker demo on 3210 remained available. See [commands](../../../../README.md#verify-and-stop) and [selected output](verification.txt).

| Exercise | Observed result |
| --- | --- |
| Build and regressions | Lint, types, formatting of changed TypeScript and CSS, production build, 197/197 unit and integration checks in 23 files and 55/55 Chromium journeys passed. Six of the journeys cover M6 specifically. |
| Mobile and independent WebKit | Safari 10/10, paired Android and WebKit 11/11, [standalone WebKit](uat-webkit.json) 6/6. Android Send cleared the keyboard by 176.27 CSS px. Revise and Cancel were 15.30 CSS px apart. Reviewer smoke tests passed on 3210 at 320, 390, 768 and 1440 px. |
| [Accessibility](accessibility.json) | Ten states, 60 reflow checks, no axe violations. Three decorative down arrows in the private recap were marked incomplete as non-text characters. Their solid colors measured 6.76 to 1. The three other incomplete nodes were [assigned-case text](uat-contrast.png) with [contrast of 6.51 to 1](uat-contrast.json). All six remain identified as incomplete. |
| New layouts | Form, recap, portrait and waiting state fit 320, 390, 768 and 1280 px at normal and doubled root text. All 12 gallery images decoded and linked to full size at each width in Chromium and WebKit. Both engines checked the blank worksheet, including missing results, disqualifying incidents and reset. |
| [Finish latency](benchmark.json) | Loopback Chromium, three concurrent sessions, 30 samples per condition. Review p90 was 25.2 ms with a report, 17.3 ms without, 24.2 ms with worker stopped. Enabled publication p90 was 134 ms from acceptance and visible readiness 1,039.9 ms from click. No failures, retries or timeouts. All 30 stopped-worker requests remained queued. |
| [Modes](modes.json), [pool](pool.json) and [cohorts](metrics.json) | Nine scripted completions and corrections. Three missed clips recovered by typing. All 600 seeded graphs reproduced. Duplicate events preserved the 14-day pair result. |
| [Deletion recovery](restore.json) | Replayed the newer deletion ledger twice in an isolated snapshot. No delivery jobs remained. The other account, anonymous readiness and selected evidence survived. The temporary clone was removed. |

**Earlier attempts.** A lost-response test exposed a retry using a refreshed revision. Replaying the original revision fixed it. Escape focus return was also corrected. The first paired run used a fixed interview clock and the initial guided iOS attempt was stopped to improve the progress evidence. Both final intake runs use real elapsed time and capture the expanded list. During concurrent runs under high host load, Docker-backed checks hit database and browser timeouts. One unit run and the partial browser run were interrupted. A separate Android keyboard attempt timed out and a guided iOS run did not finish. The full results above are from separate runs using the same application build and an isolated native PostgreSQL instance. The earlier blocking regression and nine browser tests including the affected paths also passed separately on Docker. No thresholds were relaxed.

**Limits.** No human acceptance, real speech recognition, VoiceOver, TalkBack, physical device, external verification or paid operation. The figures describe deterministic fixtures and local timing. The existing safety, privacy, retention, staffing and release reviews remain open.
