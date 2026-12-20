# M17 · Memory and introduction explanations

**20 December 2026 · P0-05 · Final build `ZVQUVUpkg4Ezhh7j0r-t4` · Local fictional members**

[Open the gallery](index.html) · [Selected test output](verification.txt) · [Try the demo](../../../../README.md#try-m17) · [Build record](../../BUILD_STATUS.md#m17--memory-and-introduction-explanations)

![The same introduction on iPhone, Pixel and both Fold7 screens](why.png)

## Acceptance case

A has corrected a 20-minute travel preference to a firm 30-minute limit and permits matching through February 14, 2027 in Washington, DC. The seven-day example starts February 8. The original evidence remains dated February 8. A and D reconfirm on February 14 before the reviewer releases both sides. At midnight on February 15 (05:00 UTC), the matching permission ends first. Neither card is available even though the 48-hour response period would otherwise still be open. A sees the hold. D receives a neutral closure. No new answer, broader search or notification follows.

| Question | Evidence |
| --- | --- |
| Can the member predict what will stop? | [Date preview](matching-preview.png), [saved choice](pixel/matching-saved.png) and [separate matching and sharing dates](../../../../tests/browser/memory.spec.ts) with a browser set to Tokyo. |
| Which fact was used? | [Owner-only checks](checks.png) link to the source. [The two responses](../../../../tests/explanation.test.ts) check that D cannot infer A’s travel value or see A’s fact ID. A missing reference suppresses delivery even when wording still matches. |
| What if permission ends first? | [Expiry suite](../../../../tests/permission-expiry.test.ts) tests two queued deliveries, stale correction and confirmation, the staff wait view, independent uses, spring daylight saving time, invalid dates, source expiry, correction, revocation and forgetting after one private yes. |
| What remains? | [A keeps the requirement](matching-ended.png) and [the introduction closes](cover/closed.png). No automatic relaxation. Existing mutual connections preserve separate chat and safety rules. |

## Screens and environments

| Surface | Result | Capture scope |
| --- | --- | --- |
| [iPhone 17 Pro Simulator, Safari on iOS 27.3](ios/run.json) | 15/15 across five XCUITests | Six new memory checks plus nine rotation and recovery checks. [14 images](ios/), including the [date picker field](ios/matching-preview.png), [private checks](ios/checks.png) and [expired state](ios/matching-ended.png). |
| [Pixel 7 Emulator, Android API 36](pixel/run.json) | 6/6 | Six WebView captures, 412 CSS pixels wide. |
| [Galaxy Z Fold7 cover](cover/run.json) | 6/6 | SM-F966B on Android 17 API 37, 1080 × 2520 panel, 411 CSS pixels wide. |
| [Galaxy Z Fold7 inner display](inner/run.json) | 6/6 | Same physical device, 1968 × 2184 panel, 749 CSS pixels wide. |
| [Paired regression](mobile/run.json) | 54/54 | Pixel 7 emulator and desktop Playwright WebKit with an iPhone touch profile. 115 images, 12 native Android taps and 28 observed accessible controls. This run is separate from Safari Simulator. |

The physical captures are from M17 build `ssnKHgmqo2ph_VopClkJM`. A subsequent review found two edge cases. [Search restart](../../../../tests/browser/expired-requirement.spec.ts) now requires explicit approval after a firm answer has been removed by cleanup. An approaching expiry now returns a refresh flag without the exact offset to the other member. The final build passed the application, browser, simulator and emulator runs. The optional repeat on USB timed out while the device was locked, before launching the host. The physical runs therefore cover the initial M17 travel-limit journey only.

Both physical runs used automatic panel selection. Each capture records posture, width, overflow and override state. All 18 focused Android captures measured zero horizontal overflow. The USB test host captured only its synthetic WebView, then removed its package and port mapping. The two panels ran independently. No hinge continuity claim is made.

## Reproduce

Use the [local prerequisites](../../../../README.md#start) and dedicated [mobile environments](../../../../README.md#mobile-acceptance). Use an isolated checkout and disposable local PostgreSQL. Run the root checks in order. Run the mobile commands individually on their intended device.

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{expired-requirement,memory,proposals,reason-review,proposal-access,proposal-resume,touch-comfort,home-return,fold-reflow,decision-access,fold-journey,interview-return,source-dates,sharing-access}.spec.ts
pnpm test:acceptance
pnpm benchmark:modes
pnpm benchmark:metrics
pnpm benchmark:pool
pnpm benchmark:finish
pnpm drill:restore
pnpm test:rotation
pnpm test:fold --memory-avd
pnpm test:mobile
```

Run `pnpm smoke:local` against a migrated development server on loopback port 3210. For an authorized, unlocked USB Fold7 only, run `pnpm test:fold --memory` once on each active screen, leaving the phone untouched until cleanup. The [host](../../../../tests/fold/host.sh) requires a free local port 33217 and no existing test package or reverse mapping. The [runner](../../../../tests/fold/usb.ts) rejects an active posture override or a screen change. If interrupted, reconnect the original phone and run `bash tests/fold/host.sh stop` from that checkout. Do not automate unlocking.

## Reruns and boundaries

Three new database tests and the new memory entry point failed on M16. An early sizing assertion counted hidden controls in a closed dialog. It now checks the visible controls. The first iOS walkthrough stopped when the scrolling helper followed a moving Safari toolbar. Its screenshot exposed a date field extending past the right edge. Explicit sizing and native appearance handling kept the field inside the screen. The corrected Safari suite passed. The keyboard regression initially exceeded its 40-step forward loop. It now returns from each source toward the preceding summary with Shift+Tab and still requires visible keyboard focus. A concurrent Chromium and WebKit attempt shared the same test port and database. Both results were discarded. Running separately passed 157/157 Chromium and 60/60 focused WebKit tests. The first development smoke run used the old schema. After backups and migration through 034, reviewer access passed at 320, 390, 768 and 1440 pixels.

[Accessibility](accessibility.json) covers ten representative states. [Contrast](uat-contrast.json) and [WebKit acceptance](uat-webkit.json) are separate checks. [Finish timing](benchmark.json), [input modes](modes.json), [pool calculations](pool.json), [metrics](metrics.json) and [restore](restore.json) use local fixtures. The test checkout excluded concurrent branding edits. No real members, live processors, outreach, payments, training or deployment. Independent comprehension, spoken screen-reader testing, live speech, processor and staffing evidence and release approval remain open.
