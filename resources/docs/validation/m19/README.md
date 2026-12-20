# M19 · Identity and safety

**P0-03 · 20 December 2026 · Local rehearsal with fictional accounts. Enrollment remains closed.**

[Device gallery](index.html) · [Command output](verification.txt) · [Build record](../../BUILD_STATUS.md#m19--identity-and-safety) · [Development order](../../BUILD_STATUS.md#m19-development-order) · [Try the demo](../../../../README.md#try-m19)

A fictional member appealed a failed photo check. While the appeal was open, an earlier success arrived and was refused. The assigned responder requested another capture. The retry passed without sharing the portrait or enabling matching. In a second part of the same test the primary responder became unavailable. The backup acknowledged a critical case on the original one-hour deadline. Closing and appealing the case did not restart the service.

## Four screens on the final build

| Target | Environment | Checks | Original captures | Receipt |
| --- | --- | ---: | ---: | --- |
| iPhone 17 Pro Simulator | Safari, iOS 27.3, three XCTest cases | 7/7 | 8 | [iOS](ios/run.json) |
| Pixel 7 emulator | Android 16, API 36, WebView 133, 412 CSS px | 7/7 | 8 | [Android](pixel/run.json) |
| Galaxy Z Fold7 cover | Physical Android 17, WebView 159, 411 CSS px | 7/7 | 8 | [Cover](cover/run.json) |
| Galaxy Z Fold7 inner | Physical Android 17, WebView 159, 749 CSS px | 7/7 | 8 | [Inner](inner/run.json) |

The [shared test](../../../../tests/identity-journey.ts) combines UI actions and service assertions. The device drivers open the appeal, check status, retry the photo, return after session revocation, confirm the backup sign-in and open and acknowledge the urgent report. Service fixtures inject a stale result, simulate the assigned photo reviewer, change coverage, revoke a session, create and escalate a fictional report, resolve it, appeal, reverse and restart. Separate browser tests exercise both photo decisions and the responder handoff. These runs used the web app. No one uploaded a selfie or real identity document.

I inspected all eight comparisons. Open a comparison below or use the gallery to select an original.

| Member | Staff |
| --- | --- |
| [One failed check](failed.png) | [Separate staff confirmation](factor.png) |
| [Pending appeal](pending.png) | [Paused service and backup assignment](coverage.png) |
| [A new capture requested](retry.png) | [Urgent report and deadline](urgent.png) |
| [Photo verified but still private](private.png) | [Acknowledged report](response.png) |

The Android driver centers the tested control and records the app viewport. All 24 Android captures showed zero horizontal overflow. The owner selected each physical posture by hand. Both runs recorded an unlocked device with no override and verified removal of the temporary app, USB mapping and host marker. These are separate screen runs. Continuous hinge movement, assistive technology and moderated usability testing were outside this run. The gallery decoded and linked all 32 images in Chromium and WebKit at 320, 390, 768 and 1280 px without overflow.

## What the tests established

| Risk | Evidence | Remaining release work |
| --- | --- | --- |
| Old or unconfirmed access | [Session tests](../../../../tests/access.test.ts) cover missing staff confirmation, role changes, expiry, revocation and replay. [Browser checks](../../../../tests/browser/access.spec.ts) cover cancellation and returning after revocation. | Test a real sign-in provider and a second independent factor. The local selector and confirmation run in one browser. |
| Conflicting verification | [Lifecycle tests](../../../../tests/verification-lifecycle.test.ts) cover receipt ownership, media revision, attempt identity, withdrawal and deletion. [Assigned reviewer](m19-photo-appeals.png) and [retry](m19-retry-request.png) show the two audiences. | Verify the intended processors, media retention and false-result appeals. Require EXT-07 clearance before real uploads. |
| Lost coverage | [Response tests](../../../../tests/responder-coverage.test.ts) cover reassignment, restricted intake without a responder and suspension. [Paused intake](m19-paused-intake.png) permits reporting. [A paused conversation](m19-paused-connection.png) retains the unsent draft and earlier messages. | Name and train both responders. Rehearse delays, escalation, permission changes, resolution, appeal and explicit restart with independent review. |
| Restoring deleted records | [Synthetic restore](restore.json) replayed the ledger twice, reconciled one stale record, preserved restricted evidence and left zero queued deliveries. Five simulated processors confirmed deletion. | Verify real processor retention, backups, deletion receipts and restoration policy. |

## Regression and corrections

- Built from `860958a` and the M19 changes in an isolated checkout. All four final runs used production build `Ra-LuW98wXqoZXNnM5XAZ`. The test machine used Apple M5 Max, Node 24.21.0, pnpm 11.23.0, PostgreSQL 16.13 and Next.js 16.5.3. Biome, TypeScript, formatting and build passed.
- The first service tests exposed missing sign-in, verification and case protections. An additional test caught the gap between invitation redemption and interview start. A stop now prevents both consent to new processing and a new interview. A connection test caught controls that remained enabled while the server refused writes. It now checks a live pause, retained draft, history, reporting, and explicit restart without automatic send.
- The browser test for reporting during a stop was corrected to find the Concern dropdown by role. WebKit exposed two appeal dialogs returning focus to the wrong element and a replacement photo losing focus. The openers now take focus before the native dialog appears. Saving a replacement distinguishes restoration to a disappearing button from a deliberate move to another control. All focus assertions remain in place.
- Final counts were **296/296** in 44 application suites, **166/166** in Chromium and **86/86** in targeted WebKit. The three photo and intake tests passed again in both engines after adjusting the full-page screenshot scroll position. [WebKit acceptance](uat-webkit.json) passed six stages and [contrast checks](uat-contrast.json) covered five [dialog controls](uat-contrast.png). [Mobile regression](mobile/run.json) passed **54/54** with 115 captures on Android and a desktop WebKit iPhone profile. Safari Simulator ran separately as shown above.
- [Accessibility](accessibility.json) covered ten sampled Chromium states and 60 reflow checks with no violations or incomplete rules. The [M19 browser checks](../../../../tests/browser/identity-review.spec.ts) also exercised axe and root text sizes of 100% and 200% at 320, 390, 749 and 1280 px. The general checks do not establish full-device accessibility.
- [Finish](benchmark.json) review p90 was 28.4 ms with reports, 18.9 ms without reports and 30.1 ms with the worker stopped. All 30 enabled reports published with p90 of 221 ms. All 30 stopped-worker requests stayed queued. [Modes](modes.json) exercised nine interviews and recovered three injected misses. [Pool](pool.json) verified 600 synthetic graphs. [Metrics](metrics.json) checked scorecard arithmetic. These results use loopback and simulated providers.
- Both local databases were backed up before the 036 to 039 migration. The CLI prints the default database name for both commands. Separate database queries verified each upgrade, the additional backup identity and both eligible responders. No reseed. A separate upgrade rehearsal preserved prior approvals and an open appeal. Both old pending callbacks and obsolete sign-ins need a fresh attempt. The pool worker was refreshed and the local sign-in smoke test passed at 320, 390, 768 and 1440 px.

## Repeat locally

Use the [root instructions](../../../../README.md#mobile-acceptance) and an isolated PostgreSQL 16 cluster. Run browser suites serially. The scripts use marked synthetic databases. Keep credentials and private backups outside Git.

```sh
pnpm db:migrate
pnpm db:seed
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{access,identity-review,operations,setup,photo-recovery,dc-pool,expired-requirement,memory,proposals,reason-review,proposal-access,proposal-resume,touch-comfort,home-return,fold-reflow,decision-access,fold-journey,interview-return,source-dates,sharing-access,readiness-review,service,waits}.spec.ts
pnpm test:acceptance
pnpm benchmark:pool
pnpm benchmark:modes
pnpm benchmark:finish
pnpm benchmark:metrics
pnpm drill:restore
```

Boot the dedicated **Shero UAT** iPhone simulator and **Shero_UAT_API36** Pixel 7. Use the actual emulator serial for the paired run.

```sh
pnpm test:rotation --identity
pnpm test:fold --identity-avd
ANDROID_SERIAL=emulator-5584 pnpm test:mobile
```

With an authorized, unlocked USB Fold7, run `pnpm test:fold --identity` once per screen. Leave the phone untouched until cleanup finishes. Inspect the latest receipts under `.local/rotation`, `.local/fold` and `.local/mobile`. Check the build ID and synthetic flag before collecting screenshots. No live outreach, purchasing, deployment or enrollment is part of the rehearsal.
