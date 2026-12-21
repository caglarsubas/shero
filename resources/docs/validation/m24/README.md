# M24 · Privacy controls

**21 December 2026 · FG-03 · Local synthetic rehearsal**

[Try M24](../../../../README.md#try-m24) · [Compare the screens](index.html) · [Test output](verification.txt) · [Workbook audit](workbook.txt) · [Build record](../../BUILD_STATUS.md#m24--privacy-controls)

## Customer journey checks

| Journey | Verified behavior | Evidence |
|---|---|---|
| J14 → J05 and J06 · CAP-131 | Switch to incognito with both intents already confirmed. Old release fails, reviewers lose both previews, pending jobs cannot expose the card. Preview one audience with eligible details and possible shared context. Cancel, approve or withdraw. Standard visibility restores no closed offer. Existing mutual chat remains usable. | [Hold](hidden.png), [audience](audience.png), [approval](approved.png), [visibility scenarios](../../../../tests/privacy-visibility.test.ts) |
| J14 → J04 · CAP-132 | Record the first delivery of each reviewed presentation and each released card served to a member. A repeat read and queued work produce one member receipt. Receipts identify categories, photo count, recipient class, purpose and time. A receipt cannot establish viewing, recall a copy or reveal the peer’s decision. | [History](history.png), [ledger](../../../../packages/db/privacy-ledger.ts) |
| J14 · CAP-133 | Repeat simulated authentication at request and collection. Stop the worker and resume. Ensure one redemption on the original login before expiry. Filter out revoked data, raw sources, private reports, other members, cases and credentials. Refuse stale proofs and suppress a local save if the panel closes before the response. | [Queued](queued.png), [ready](ready.png), [wrong account](denied.png), [Safari prompt](ios/prompt.png), [export tests](../../../../tests/privacy-export.test.ts) |
| J14 → J13 · CAP-134 | Submit access or correction, retain the same deadline through lost replies, and show receipt, review, overdue status and private resolution. Support receives only the topic, reference and timing. A fixed next step cannot change a contact, edit a fact or grant access. Deletion clears the queue. | [Received](received.png), [support](browser/m24-support.png), [resolved](resolved.png), [requests](../../../../tests/privacy-requests.test.ts) |

The [technical contract](../../Shero_Technical_Blueprint.md#fg-03--local-privacy-contract) and [acceptance cases](../../Shero_Acceptance_Tests.md#m24--fg-03-customer-journey-checks) separate a visibility decision from matching permission, disclosure and intent. Tracking starts at migration. The seven-day response target is a demo assumption. The ten-minute export window begins when the request is accepted.

## Simulators

Build `6phgw6nlFVQTex5Md3V0r` ran the [same seven checks](../../../../tests/privacy-journey.ts) on both platforms. The owner used the UI. The peer, reviewer, support and worker steps used local services. The synthetic clock starts on 8 February 2027. No personal data or external provider was used.

| Target | Checks | Original captures | Driver |
|---|---:|---:|---|
| [iPhone 17 Pro Simulator, iOS 27.3](ios/run.json) | 7/7 | 14 | [Safari XCTest](../../../../tests/rotation/Rotation.swift) |
| [Pixel 7 emulator, Android 16, API 36](pixel/run.json) | 7/7 | 13 | [Android WebView](../../../../tests/fold/privacy.ts) |

The gallery pairs thirteen screens. Safari also reached the native JSON prompt. The driver closed it without keeping the file. Android verified the one-use server response and zero horizontal overflow, then removed its temporary host and port mapping. Neither run proves a saved file in mobile storage. [Chromium and WebKit](../../../../tests/browser/privacy.spec.ts) downloaded, parsed, checked and discarded the actual file. No physical Fold7 test was run.

## Regression and recovery

- Passed 405 service tests in 56 files, 210 Chromium and 154 targeted WebKit cases. Concurrent database checks include reviewer reads during a permission withdrawal or expiry, queued delivery during a hide, simultaneous downloads and stale staff transitions.
- Each engine ran six new privacy scenarios, seven axe scans, and 56 size and target checks across 320, 390, 749 and 1280 pixels at normal and doubled text. [WebKit acceptance](uat-webkit.json), [contrast](uat-contrast.json) and [accessibility](accessibility.json) are recorded separately. [Paired regression](mobile/run.json) ran 54 checks with 115 captures and 12 Android native taps, using desktop WebKit touch emulation alongside the Android emulator.
- WebKit initially measured a 26 px native select. An explicit height fixed it. Safari’s first run missed an action near the toolbar. The more compact preview places its image beside the wording when space permits. XCTest waits for the dialog controls to settle, scrolls to the action and checks Safari’s file-specific prompt. The export test now asserts the full sentence with its final punctuation.
- [Finish](benchmark.json) ran 30 on-time reviews with reports enabled at 30.6 ms p90 and 30 on-time publications at 231 ms p90. Click to visible was 1043.9 ms p90. With the worker stopped all 30 reviews were saved and their reports queued. [Pool](pool.json), [modes](modes.json), [metrics](metrics.json) and [synthetic deletion restore](restore.json) passed. All measurements are local.
- This rehearsal cannot establish live identity, staffed privacy operations, retention policy approval, real device file handling, assistive technology acceptance or deployment readiness.

## Reproduce

Use [local setup](../../../../README.md#start) and [dedicated simulator prerequisites](../m15/README.md#device-runners). Run the following from the repository root with disposable local databases. The full Chromium suite and focused WebKit suite ran on separate database slots.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{privacy,recovery-handoffs,account-access,admin-widths,admin,coverage,mode-parity,voice,voice-access,voice-recovery,voice-text,reflection-control,rich-report,access,identity-review,operations,setup,photo-recovery,dc-pool,expired-requirement,memory,proposals,reason-review,proposal-access,proposal-resume,touch-comfort,home-return,fold-reflow,decision-access,fold-journey,interview-return,source-dates,sharing-access,readiness-review,service,waits}.spec.ts
pnpm test:acceptance
pnpm test:rotation --privacy
pnpm test:fold --privacy-avd
pnpm test:mobile
pnpm benchmark:pool
pnpm benchmark:modes
pnpm benchmark:metrics
pnpm benchmark:finish
pnpm drill:restore
pnpm smoke:local
```
