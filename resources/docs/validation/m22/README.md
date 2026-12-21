# M22 · Administration and operations

**21 December 2026 · FG-18 · Synthetic rehearsal**

[Walkthrough](../../../../README.md#try-m22) · [Four-screen gallery](index.html) · [Selected test output](verification.txt) · [Build status](../../BUILD_STATUS.md#m22--administration-and-operations) · [Workbook checks](workbook.txt)

Support sets capacity and coverage without opening a member’s safety report. Only the current reviewer can resolve a hold. A planned handoff changes who can see the case at acceptance, with the same response deadline. This is a local web application with invented accounts. No live account, staffed shift, external delivery or payment was used.

## Customer journey checks

| Journey and capability | Test | Result |
|---|---|---|
| J01 · CAP-059 and CAP-185 | [Cost ceiling](../../../../tests/costs.test.ts), [shift boundary](../../../../tests/administration.test.ts) | Two concurrent retries plus replay used the last simulated cent once. The $180 ceiling blocked further paid work. Typing and saved review still worked. An expired shift stopped admission and queued delivery. |
| J05 · CAP-185, CAP-188 | [Settings and recovery](../../../../tests/browser/admin.spec.ts), [database race](../../../../tests/administration.test.ts) | Staff can preview remaining places. One of two writes at the same revision won. Attempting six pairs or a waiver was rejected. Returning to the original settings created another version without restoring revoked access or reopening service. |
| J05 → J06 · CAP-186 | [Review assignments](../../../../tests/review-operations.test.ts), [reviewer UI](../../../../tests/browser/proposals.spec.ts) | Competing approvals respected one- and five-pair limits. Old approvals and wait forms lost authority on reassignment. A held pair could not be submitted afresh. A reviewer had to resolve the hold, then recheck eligibility and request fresh intent within the original deadline. Expired holds cannot be renewed by resolving them. |
| J13 · CAP-184 | [Staff controls](../../../../tests/browser/admin.spec.ts), [access expiry](../../../../tests/administration.test.ts) | Reviewer 1 lost access to A + D when the batch moved. Revocation cleared Reviewer 2’s access. A new grant did not revive the old browser session. |
| J13 · CAP-187 | [Shared device journey](../../../../tests/admin-journey.ts), [handoff replay](../../../../tests/administration.test.ts) | Support could not read the report. The primary offered a transfer. Until the backup accepted, only the sender could read evidence. The recipient still had to respond. An overdue case stayed overdue. The old responder could no longer read or decide it. |
| J13 · CAP-185 and CAP-188 | [Member help](../../../../tests/browser/coverage.spec.ts), [M5-01 recovery](../../../../tests/browser/admin.spec.ts) | Help updated the DC hours without revealing the roster. Reporting remained reachable while the service was paused. Restoring a shift still required a separate restart. |

The [journey guide](../../Shero_Customer_Journeys.md) records the handoffs and recovery paths. Primary assignments drive progress. Supporting links do not add completed capabilities.

## Device evidence

Safari on the iPhone 17 Pro Simulator and the Pixel 7 emulator each passed 7/7 on build `BnuxyVGqsNNXn6-wxcfi0`. Both physical Galaxy Z Fold7 panels passed 7/7 on build `c9Yz0FLjK_JCDna68K1KC`, before the case decision notice moved above the handoff controls. The phone stayed locked for the requested repeat. **Physical verification of that layout correction remains pending on both panels.** The corrected build passed at both measured widths in three browser engines.

| Environment | Screen | Checks | Captures |
|---|---|---:|---:|
| [iPhone 17 Pro Simulator](ios/run.json) | iOS 27.3 Safari, 1206 × 2622 image pixels | 7/7 | 8 |
| [Pixel 7 emulator](pixel/run.json) | Android 16, API 36 WebView, 412 × 839 CSS px | 7/7 | 8 |
| [Galaxy Z Fold7 cover](cover/run.json) | Android 17, API 37, closed, 411 × 869 CSS px | 7/7 | 8 |
| [Galaxy Z Fold7 inner](inner/run.json) | Android 17, API 37, opened, 749 × 750 CSS px | 7/7 | 8 |

The [Safari driver](../../../../tests/rotation/Rotation.swift) used the simulator’s native selector and taps. [Android automation](../../../../tests/fold/admin.ts) used the temporary app’s WebView. Both physical panels used automatic selection, with zero horizontal overflow across all 16 captures. Each was a separate run. After each USB test the temporary package, reverse mapping and host marker were absent. This exercise did not test live hinge continuity.

[Settings](settings.png) · [Shift](shift.png) · [Pending handoff](pending.png) · [Incoming offer](incoming.png) · [Accepted case](accepted.png)

## Regressions and corrections

- A new handoff block pushed three lines of the decision notice below the visible area on a 390 × 844 report with selected evidence. Compare [before](browser/before-contrast.png) and [after](uat-contrast.png). Moving the notice ahead of handoff actions kept the original test intact. The [visibility test](uat-contrast.json) verified five targets at 16.74∶1, zero obscured interior pixels, no incomplete axe results and focus return after Escape.
- WebKit rendered a native menu at 26 px. Scoped fields now have a 48 px minimum height. The [admin suite](../../../../tests/browser/admin.spec.ts) checked seven screen states with axe and 56 combinations of width and text size per engine. Examples include [revocation](browser/m22-access.png), [shift](browser/m22-shift.png) and [history](browser/m22-history.png).
- [Additional size checks](../../../../tests/browser/admin-widths.spec.ts) ran the same staff journey with touch input at the two measured CSS sizes. All six browser cases passed. Chromium [411](browser/chromium-411-pending.png) and [749](browser/chromium-749-pending.png), WebKit [411](browser/webkit-411-pending.png) and [749](browser/webkit-749-pending.png), Firefox [411](browser/firefox-411-pending.png) and [749](browser/firefox-749-pending.png) show the corrected layout. These are desktop browser checks.
- The [paired regression](mobile/run.json) recorded 54 checks, 115 screenshots and 12 native Android taps. Its second client was desktop WebKit with an iPhone profile. The separate [WebKit acceptance](uat-webkit.json) and [accessibility sweep](accessibility.json) complement the actual iOS Simulator run.
- The first demo sign-in failed because the running server used the separate pool database. Both demo databases were backed up and migrated through 044 without reseeding their members. Four local sign-in, queue and sign-out checks passed.

## Operational evidence

[Pool](pool.json) covered 600 synthetic graphs. [Interview modes](modes.json) checked equal review and report results. [Metrics](metrics.json) verified arithmetic with repeat events. [Finish](benchmark.json) recorded 30/30 enabled review results at 29.5 ms p90, 30/30 reports at 214 ms publication p90 and 1042.5 ms click-to-visible p90, and 30/30 saved reviews with the worker stopped. These are loopback timings with synthetic providers. The [deletion restore drill](restore.json) reconciled one stale record on replay and left zero delivery jobs.

## Reproduce

Use the [local prerequisites](../../../../README.md#start) and test-only PostgreSQL databases. Run suites serially when they share ports. The physical command requires the authorized Fold7 connected and unlocked on the intended display. Repeat it once per screen.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{admin,coverage,mode-parity,voice,voice-access,voice-recovery,voice-text,reflection-control,rich-report,access,identity-review,operations,setup,photo-recovery,dc-pool,expired-requirement,memory,proposals,reason-review,proposal-access,proposal-resume,touch-comfort,home-return,fold-reflow,decision-access,fold-journey,interview-return,source-dates,sharing-access,readiness-review,service,waits}.spec.ts
pnpm test:e2e --browser=all tests/browser/admin-widths.spec.ts
pnpm test:acceptance
pnpm benchmark:pool
pnpm benchmark:modes
pnpm benchmark:metrics
pnpm benchmark:finish
pnpm drill:restore
pnpm test:rotation --admin
pnpm test:fold --admin-avd
pnpm test:mobile
pnpm test:fold --admin
```

These runs do not establish live staffing, real verification, human usability, screen-reader acceptance or release readiness. Enrollment remains closed.
