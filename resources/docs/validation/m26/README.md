# M26 · Fraud response and reinstatement

**FG-14 · J13 · 23 December 2026**

Build `rziJeNSUaermbW-MgAh1I` · [Simulator views](comparison.png) · [Fold7 views](fold7.png) · [Phone and browser gallery](index.html) · [Checks](checks.txt) · [Target status](targets.json)

A fictional member reported one request for a gift card. The report started a response clock and left contact open. An assigned responder reviewed the selected message and confirmed a 24-hour restriction. The affected member appealed. A different responder reversed the finding. The queued message stayed suppressed, the conversation stayed closed and the member’s block remained in force.

## What each run proves

| Target | Journey | Image or viewport size | Additional scope |
| --- | --- | --- | --- |
| iPhone 17 Pro Simulator · Safari · iOS 27.3 | [7/7](ios/run.json) | 1206 × 2622 image pixels | XCUITest, synthetic accounts |
| Pixel 7 emulator · Android 16 WebView | [7/7](pixel/run.json) | 412 × 839 CSS pixels | Temporary app and mappings removed |
| Physical Fold7 cover display | [7/7](cover/run.json) | 411 × 869 CSS pixels | Android 17 · Closed · no override |
| Physical Fold7 inner display | [7/7](inner/run.json) | 749 × 750 CSS pixels | Android 17 · Open · no override |

Both physical Fold7 displays passed 7/7 in separate runs without posture overrides. The Chromium, Firefox and WebKit runs at 411 × 869 and 749 × 750 CSS pixels check reflow only. Each has its own seven screenshots and receipt under [browser](browser/). Both runs used the same Galaxy Z Fold7 SM-F966B. Android reported the expected posture on every frame. All 14 app captures had zero horizontal overflow. Each run removed the temporary app and its USB mappings. This evidence excludes continuous folding, screen readers and any physical iPhone or S22.

The first message and report, acknowledgment, clock, suppressed delivery retry and block are exercised through the test service. The screens show the assigned responder, member and independent reviewer using the application. [The browser reporting check](browser/webkit-report.png) separately exercises selecting one message, leaving Block unchecked and receiving a deadline. The trial uses seeded accounts, an isolated PostgreSQL database, local delivery and simulated identity checks. No real member or live enforcement was involved.

## Acceptance checks

- **CAP-170 · Scam prevention.** The chat and Safety Center warn about money and sign-in codes. Reporting and blocking are independent. Staff receive only the messages the member selects. The member-facing notice omits the reporter and raw case evidence.
- **CAP-171 · Impersonation.** The assigned responder explicitly requests a fresh simulated verification check. The receipt is tied to the authorized attempt, case revision and responder. A check alone cannot establish impersonation. [Review](browser/chromium-impersonation.png) and [withdrawal before confirmation](browser/chromium-stale.png) demonstrate the permission race. The stale attempt created no finding and left contact open.
- **CAP-172 · Owner 16.3.** Urgency precedes deadline, then receipt time. Handoff retains the deadline. Only an on-duty assigned responder who opened the current revision may confirm a finding. A reviewed incoming message and reason are required. Concurrent decisions yield one finding. Appeals use a separate 24-hour clock and an independent reviewer. Retained and reversed outcomes are audited.
- **Recovery.** A warning leaves contact available. A 24-hour contact restriction, seven-day suspension or closure prevents new contact and clears readiness. Suspension and closure revoke sessions. A closure requires reinstatement. Time limits use the service clock. Reversal does not restore sessions, prior introductions, readiness or queued delivery. Protected account, reporting, privacy and appeal paths remain available.

## Reproduce locally

Use the [local setup](../../../../README.md) with a disposable PostgreSQL 16 database. Apply migrations [051](../../../../packages/db/migrations/051_fraud.sql) and [052](../../../../packages/db/migrations/052_identity_recheck.sql) in order through `pnpm db:migrate`. The test harness builds separate test databases. Use only the test slots and the supplied fictional actors. The application suite excludes the independent matching research experiments.

```sh
pnpm typecheck
pnpm lint
pnpm test:workbook
SHERO_RUNTIME=test SHERO_TEST_SLOT=m26final pnpm test $(rg --files-without-match 'matching-research' tests/*.test.ts | sort)
env -u SHERO_RUNTIME pnpm build
SHERO_RUNTIME=test SHERO_TEST_SLOT=mobile pnpm exec playwright test --browser=all tests/browser/{fraud-widths,fraud-response,fraud-identity,operations,safety-followup,contact,admin,admin-widths}.spec.ts
pnpm test:rotation --fraud
pnpm test:fold --fraud-avd
python3 -B resources/docs/validation/m26/verify.py
```

Use the project’s configured iPhone Simulator and Pixel emulator. Before each phone run compare the app’s build ID with the one above. A fresh build will have its own ID. With a separately authorized Fold7 use `pnpm test:fold --fraud-cover` on the closed, unlocked cover, then `pnpm test:fold --fraud-inner` on the fully open, unlocked device. The app-only harness checks posture, rejects overrides and removes its temporary package and mappings. Keep hardware and browser receipts separate.

This report covers fraud response and appeal on the retained M26 application from `995fc89`. Playback and recognition use separate local builds and are excluded from these results.

## Checks and limits

The final app passed 467 tests in 63 application files, including eight focused fraud cases. All 75 browser tests passed, 25 per engine. The initial red test, Safari scroll adjustment and two viewport setup failures are recorded in [checks.txt](checks.txt). Changing the browser harness did not change application sources. The workbook passed 53 Python and two dashboard tests. The six saved sheets matched the local dashboard, including 253 unique capabilities, 84 decisions, 15 journeys and 140 supporting links. J13 now has nine locally built capabilities out of 15. The workbook retains four partial and 11 simulated capabilities across the product.

Use the [application manifest](app.sha256), [changed files](sources.sha256) and [evidence manifest](evidence.sha256) at this commit to verify the files. Recheck with the original revision when application files move on. The application is a closed rehearsal. Human staffing, real identity sources, notice delivery, retention rules, appeal deadlines and intervention policy still need approval and operational validation before a pilot.
