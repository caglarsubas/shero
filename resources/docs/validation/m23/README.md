# M23 · Account access and recovery

**21 December 2026 · FG-01 · J02 with J13 and J14 · Local simulation**

[Try it](../../../../README.md#try-m23) · [Simulator gallery](index.html) · [Selected command results](verification.txt) · [Workbook audit](workbook.txt) · [Build record](../../BUILD_STATUS.md#m23--account-access-and-recovery)

A fictional member can recover access, verify a replacement contact, end other sessions and report an unfamiliar sign-in. The inbox simulates ownership using preconfigured fixtures. It is available to anyone using the local demo and cannot authenticate a real member. No real email, SMS, phone number, personal device or provider was used.

## Customer journey checks

| Scope | What was tested | Evidence |
|---|---|---|
| J02 · CAP-122 | Same initial response for A and unavailable K. A missing contact can be referred for review without signing in. A recovery requires a requester-bound, single-use proof within ten minutes. Replaying the link, switching accounts or using a superseded attempt fails. Two competing redemptions cannot both succeed. | [Service tests](../../../../tests/account-access.test.ts), [inbox](inbox.png), [expired](browser/m23-expired.png), [review queue](browser/m23-human-review.png) |
| J02 · CAP-123 | Prove control of the current contact and verify its replacement separately within the original time limit. Interruption, expiry or leaving during verification cannot change the contact. The verified change keeps this session, clears other sessions, tokens, obsolete proofs and both directions of pending exchange fixtures. Private notices refer to the prior contact versions. | [Browser tests](../../../../tests/browser/account-access.spec.ts), [current contact](current.png), [replacement](replacement.png), [receipt](changed.png) |
| J02 → J14 · CAP-124 | Sign out one other device or all others. Preserve the initiating login and reject a stale target. Replaying a successful command cannot terminate a later session. After deletion, a safety-only login cannot recreate contacts, history or account access. | [Device list](devices.png), [confirmation](signout.png), [receipt](revoked.png), [deletion verification](../../../../packages/db/deletion.ts) |
| J02 → J13 · CAP-125 | Show up to ten recent events and ten simulated notices. Store a broad device class without IP, user agent or precise location. Retry an unfamiliar activity report after a lost response. One case reaches the assigned responder without contact or device details. | [History](history.png), [receipt](reported.png), [restricted case](browser/m23-private-report.png), [handoff tests](../../../../tests/browser/recovery-handoffs.spec.ts) |

The [journey guide](../../Shero_Customer_Journeys.md) and [acceptance cases](../../Shero_Acceptance_Tests.md#m23--fg-01-customer-journey-checks) distinguish the member’s choices from staff authority. Support can mark a request reviewed. It cannot grant access, issue a link, see a safety report or select a new contact. The [review tests](../../../../tests/account-review.test.ts) also reject extra fields and verify the support receipt.

## Simulators

Build `ayIPpW_VwdTmvABu785eV` ran the [same seven service checks](../../../../tests/access-journey.ts) on each platform. A withdrew permission for the private report first. Three independent signed-in fixture sessions exercised recovery, remote sign-out and contact change. Each lost session failed a new read. The test checked the previous contact versions and verified that pending exchanges and delivery tokens were removed.

| Environment | Checks | Captures | Driver |
|---|---:|---:|---|
| [iPhone 17 Pro Simulator, iOS 27.3](ios/run.json) | 7/7 | 12 at 1206 × 2622 pixels | [Safari XCTest](../../../../tests/rotation/Rotation.swift) |
| [Pixel 7 emulator, Android 16 / API 36](pixel/run.json) | 7/7 | 12 at 412 × 839 CSS pixels | [Android WebView](../../../../tests/fold/access.ts) |

The Android driver initially awaited a button hidden behind a success dialog. It now dismisses the confirmation before continuing. A Safari rerun reopened a previously used screen. Separate stage URLs now open About me and tap the account control before each follow-up. The [gallery](index.html) contains the successful runs only. Android recorded no horizontal overflow and removed its temporary host and USB mapping. The physical Fold7 was unavailable and excluded by request.

## Regression evidence

- The full service suite passed 374 tests across 53 files. The main browser runs passed 202 Chromium and 146 targeted WebKit cases. Two additional support and safety handoffs passed in each engine, bringing those totals to 204 and 148. The [account suite](../../../../tests/browser/account-access.spec.ts) covers keyboard focus, offline masking, stale actions, canceled verification, ten axe scans and 80 size and target checks per engine. A lost-response check originally matched the framework’s empty route announcer as well as the dialog. It now checks the dialog alert specifically.
- [Paired regression](mobile/run.json) covers Android Emulator with desktop WebKit touch emulation, separate from Apple Simulator. It recorded 54 checks and 115 captures. [WebKit acceptance](uat-webkit.json), [accessible states](accessibility.json) and the [five-node contrast test](uat-contrast.json) with its [capture](uat-contrast.png) passed.
- [Pool](pool.json) covers 600 synthetic graphs. [Modes](modes.json) checks interview parity. [Metrics](metrics.json) checks accounting and replay. [Finish](benchmark.json) recorded 30/30 reviews with a report enabled at 30.1 ms p90, 30/30 publications at 201 ms p90, 1043.7 ms click-to-visible p90 and 30/30 saved reviews with a stopped worker. Timings are synthetic loopback results. [Restore](restore.json) verified the synthetic deletion reconciliation drill.
- [Workbook checks](workbook.txt) cover six tables, 213 capabilities, 68 ranks, 15 journeys and 292 unique assignments. A local backlog check and dashboard refresh are recorded with the verification. No real external proposal review was initiated.

## Reproduce

Follow [Start](../../../../README.md#start). Use the project’s isolated test databases and boot the dedicated iPhone and Pixel simulators. Run the following from the repository root. The handoff cases are included in a fresh full Chromium run. They were run separately during this closeout.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{account-access,recovery-handoffs,admin-widths,admin,coverage,mode-parity,voice,voice-access,voice-recovery,voice-text,reflection-control,rich-report,access,identity-review,operations,setup,photo-recovery,dc-pool,expired-requirement,memory,proposals,reason-review,proposal-access,proposal-resume,touch-comfort,home-return,fold-reflow,decision-access,fold-journey,interview-return,source-dates,sharing-access,readiness-review,service,waits}.spec.ts
pnpm test:acceptance
pnpm test:rotation --access
pnpm test:fold --access-avd
pnpm test:mobile
pnpm benchmark:pool
pnpm benchmark:modes
pnpm benchmark:metrics
pnpm benchmark:finish
pnpm drill:restore
```

The [workbook](../../Shero_Capabilities.xlsx) keeps live sign-in, staffed recovery and bilateral number exchange separate. There was no human acceptance session, production account recovery, external delivery, enrollment or rollout.
