# Shero M5 verification · 19 December 2026

[Latest screenshots](session-retest/index.html) · [Safari session evidence](session-retest/README.md) · [Build status](../../BUILD_STATUS.md) · [Reproduction steps](../../../../README.md#mobile-acceptance)

**Decision — local demonstration only.** Codex ran the engineering checks. Human acceptance and release authorization remain open. No real participant, outreach, microphone, photo upload, payment or live provider was used. The original verification map below applies to local build `XbpCiVGdGKY1EW5vXPGj1` on [M4](https://github.com/caglarsubas/shero/commit/8153d2b6a4aa77cb337c788ff1e983e6a073c174). All 204 application, test and configuration files outside the README and resources matched the tested copy byte for byte.

## Verification map

| Check | Outcome | Evidence |
|---|---|---|
| Clean environment | Passed. Frozen dependencies, empty PostgreSQL 16.13, two migrations and seeds, lint, types, build, 181 tests across 21 files, 48 Chromium browser tests | [Selected clean output](clean-run.txt) |
| Existing demo | Passed. Reviewer session, queue and sign-out at 320, 390, 768 and 1440 CSS px | [Local smoke](local-smoke.txt) |
| M5-01 · MK-10 and MK-12 | Passed. Remove each responder, stop during queued work, reject stale decisions, inspect a restricted case, rehearse a breach, resolve and appeal. Restart requires coverage and no unresolved urgent case | [Coverage](coverage-stop-320.png) · [Assigned case](urgent-case-360.png) · [Service tests](../../../../tests/operations.test.ts) |
| M5-02 | Passed. One stale copy, two ledger replays, one reconciliation, five synthetic processor acknowledgements, zero remaining delivery jobs. Selected safety evidence, anonymous first readiness and the other account survived. Temporary copy removed | [Restore drill](restore.json) · [Late callbacks and residual records](../../../../tests/deletion.test.ts) |
| M5-03 · MK-11 | Passed. Duplicate input produced the same result. A–J reached 2/10. Date quality was 1/2, feedback coverage 2/3 and one meeting was unresolved. Moving the date to day 29 gave 0/10. Selective delivery raised conditional quality to 1/1 with eight people unserved. The 40-person example returned 15% reach, 60% quality and 83.3% coverage | [Synthetic arithmetic](metrics.json) · [Cohort tests](../../../../tests/metrics.test.ts) |
| M5-04 | Passed. The ninth of ten durations at 60 seconds passes. At 61 seconds it misses the target. Adding one failure and one timeout leaves 9 of 12 on time and no finite all-attempt p90 | [Injected cases](metrics.json) · [Separate measured sample](finish.json) |
| Spending limit | Passed. A duplicate command debited once. Two competing requests for the last test cent produced one allocation. Exhaustion held new admissions and drafts, preserved the typed review and allowed safety reports | [Support view](support-costs.png) · [Cost tests](../../../../tests/costs.test.ts) |
| Recovery and playbooks | Passed as isolated, no-delivery exercises. Fictional fraud metadata distinguishes receipt, reply time, qualifying event, channel approval, delay and duplicate review. Shape tokens test a removal request across known copies | [Notice fixture](../../../../tests/fraud-rehearsal.test.ts) · [Placeholder fixture](../../../../tests/media-rehearsal.test.ts) |
| Accessibility | Passed automated checks on 10 states, 60 reflow samples and keyboard journeys. Three assigned-case contrast nodes remain incomplete in axe. The supplemental solid-color measurement was 6.51 to 1 on each | [Axe, keyboard and reflow](accessibility.json) |
| Earlier benchmarks | Passed. Nine scripted completions and corrections, all three misses recovered with typing, 600 graphs reproduced | [Modes](modes.json) · [Pool](pool.json) |

## Safari session retest

[Build `OehIgctMViYOONrQuOs_u`](session-retest/README.md) fixed the repeated sign-in after visiting the demo. Safari kept the same session across a second port, report refreshes, reload and correction. Deletion ended access. The [iOS run](session-retest/ios-run.json) and [Android and WebKit pair](session-retest/mobile-run.json) each passed 7/7. The [separate WebKit run](session-retest/uat-webkit.json) passed 6/6, including a regression with two members on two ports in the same browser.

## Earlier mobile usability retest

[Usability screenshots](mobile-retest/index.html) · [Keyboard and correction evidence](mobile-retest/README.md)

[Build `H5z2K5YtIWK3r5Opff5K6`](mobile-retest/README.md) passed 6/6 guided checks in iOS Simulator Safari with one repeated sign-in, and 7/7 paired Android Emulator and desktop WebKit checks. The retest covers sending with the keyboard open, returning to an editable draft and using separate Revise and Cancel controls. Use a docked keyboard in Android Emulator. In Simulator Safari, focus the answer first, then toggle the keyboard on. The [current seven-step iOS procedure](ios/README.md#current-seven-step-rehearsal) checks the preview separately from the saved change.

## Earlier mobile test record

[iOS Simulator screenshots](ios/index.html) · [iOS verification](ios/README.md) · [Android and WebKit gallery](mobile/index.html) · [Preview](mobile/preview.png) · [Test receipt](mobile/run.json)

The [automated runner](../../../../tests/mobile.ts) used the production web build on loopback and a marked PostgreSQL database. Both clients entered through the visible login and form controls. Each intake started with a fresh fictional A. The shared journey used a new pool with a reviewer-approved offer between A and D. The runner advanced only the fixture clock for attendance. It used simulated services and synthetic messages throughout.

| Environment | Status | What ran |
|---|---|---|
| Android Emulator | Passed | Dedicated Pixel 7 AVD, Android 16 API 36, system WebView 133.0.6943.137 at 412 × 839 CSS px. The bundled standalone Chrome process crashed on startup. A [test-only host](../../../../tests/android/Rehearsal.java) loaded Shero in Android WebView. Captures include the system bars. |
| iPhone-sized WebKit | Passed | Playwright WebKit 27.2 on macOS with the iPhone 15 Pro touch profile at 393 × 659 CSS px. Captures show the viewport. These results do not establish Safari or iOS behavior. |
| Apple iOS Simulator | **Passed 5/5** | After the [initial failed preflight](ios-preflight.txt), Codex ran the [guided test](../../../../tests/ios.ts) on iPhone 17 Pro, Safari on iOS 27.3. [Separate build, findings and raw evidence](ios/README.md) · [Gallery](ios/index.html) · [Receipt](ios/run.json) |
| Human acceptance | **Pending** | No tester signed off. No real device, assistive technology or speech assessment was performed. |

Seven checks passed in the [mobile receipt](mobile/run.json). The two independent intakes each verified the optional reflection and a saved correction. The paired exercise verified that one acceptance did not unlock chat, both participants could exchange messages and agree on a public place, and a private yes stayed separate from an unsure response. A separate support session stopped service. D could still block and submit selected evidence. A could still delete, and support could verify completion. All 16 images opened from the gallery at 320 and 1280 CSS px in Chromium and WebKit.

Earlier attempts exposed two automation problems. A stale planning form was correctly rejected after the partner changed availability. The script loaded the latest revision before each edit. Touching submit during Android keyboard movement could miss the button. That run released text focus and waited for the viewport to settle before dispatching the next touch. The full clean run passed without a retry. The current keyboard check keeps focus through submission.

## Supplemental acceptance checks

The [follow-up record](acceptance/README.md) covers a separate clean build with the same application code. It adds a five-step WebKit rehearsal and checks the three unresolved axe nodes against the rendered dialog. Use the [moderator sheet](acceptance/human.md) for observed tasks. The original run and its limitations above are unchanged.

## Human acceptance record to complete

Use the [setup guide](../../../../README.md#mobile-acceptance) with invented accounts only. For each platform record tester, date, build, OS, browser, outcome, issue identifier and any sanitized capture. Stop on any incorrect disclosure, eligibility bypass, lost block or inaccessible safety control.

1. Try the keyboard and the platform screen reader. Verify labels, order, focus return, error announcements, large text, rotation, backgrounding and resumption. Check the three unresolved contrast nodes in the assigned case.
2. For an independent human repetition on Apple Simulator, run `pnpm test:ios` with a dedicated **Shero UAT** iPhone. Record the outcome of each of the [seven guided checks](ios/README.md#current-seven-step-rehearsal). The runner pairs each operator confirmation with server assertions. Stop and record any failed checkpoint.
3. On authorized physical devices repeat the paired exercise. Check interruption, simulated voice misses and typed recovery with intended users. Measure actual usability, speech performance and completion separately from scripted input.
4. Require named human reviewers for staffing, retention, processor removal, restore, scope and incident handling before any enrollment decision. The synthetic receipts do not constitute approval.
