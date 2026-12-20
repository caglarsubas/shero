# M20 · Private relationship report

**P0-02 · 20–21 December 2026 · Local web app with fictional members and deterministic providers**

[Try the two answers](../../../../README.md#try-m20) · [Device gallery](index.html) · [Selected command output](verification.txt) · [Build record](../../BUILD_STATUS.md#m20--private-relationship-report) · [Workbook checks](workbook.txt)

A member finishes an interview, gets the review immediately and chooses whether to request a report. The report starts with a short reflection. The member can explore ten sections in any order, check the actual answers, change a passage privately or remove it. Unsupported passages remain open.

## Four screens on one build

All receipts below identify build `91SJeXD4kycPlSBmjgyMa`. The same [seven checks](../../../../tests/report-journey.ts) combine device actions with local service assertions. The runner seeds two fictional interviews, uses the local worker and verifies stored results. Safari runs three XCTest cases. Android uses a temporary app containing the system WebView.

| Target | Environment | Outcome | Screenshots | Receipt |
| --- | --- | ---: | ---: | --- |
| iPhone 17 Pro simulator | Safari on iOS 27.3 | 7/7 | 8 | [Safari](ios/run.json) |
| Pixel 7 emulator | Android 16, API 36, WebView 133, 412 CSS px | 7/7 | 8 | [Pixel](pixel/run.json) |
| Galaxy Z Fold7 cover | Android 17, API 37, WebView 159, 411 CSS px | 7/7 | 8 | [Cover](cover/run.json) |
| Galaxy Z Fold7 inner | Android 17, API 37, WebView 159, 749 CSS px | 7/7 | 8 | [Inner](inner/run.json) |

The member opens the report, checks a quote, previews a change, confirms, reopens, checks the contrast, removes the story and skips an unsupported question on a sparse report. All Android captures recorded zero horizontal overflow. The Fold7 used separate manual postures without overrides. Each run checked that the temporary app, USB forwarding and host marker were gone. No continuous hinge transition was tested.

| Inspect | Decide |
| --- | --- |
| [Short opening](opening.png) | [Edit preview](preview.png) |
| [Ten sections](contents.png) | [Saved wording](edited.png) |
| [Original answer](words.png) | [Passage removed](removed.png) |
| [Contrasting examples](contrast.png) | [Still open](sparse.png) |

The [gallery](index.html) links all 32 originals. Every comparison was visually reviewed. Chromium and WebKit decoded all originals at 320, 390, 768 and 1280 px with no page errors or horizontal overflow.

## Customer journey checks

The [journey guide](../../Shero_Customer_Journeys.md) and [capability workbook](../../Shero_Capabilities.xlsx) assign all five P0-02 capabilities to J04. CAP-009 also supports J03. The browser journey begins with an admitted fictional member and ends with the confirmed private requirement visible. Device runs start with seeded reports. Separate suites exercise setup, invitation, permissions, eligibility, review and pairing. These checks do not establish one continuous participant journey through all 15 workflows.

| Handoff or failure | Observed result | Reproduction |
| --- | --- | --- |
| J03 → J04, CAP-009, M1-02/03 | With the worker stopped, two typed turns led to an interactive review. Private confirmation of the boundary superseded the queued draft. A worker tick published ten supported sections. With reporting off no job was queued. | [Browser tests](../../../../tests/browser/rich-report.spec.ts), [database tests](../../../../tests/rich-report.test.ts) |
| J04, CAP-017/018, M1-04/05, CR-12–14 | Delay at 90 seconds and retry at 180 seconds preserved the review. Late results, invalid provider output, lost responses, revoked access, expired sources and stale revisions could not publish old claims. | [Worker and timeout tests](../../../../tests/report.test.ts), [offline recovery](../../../../tests/browser/reflection-control.spec.ts) |
| J04, CAP-088/089 | Each supported passage links to exact words with the current fact revision and expiry. One running anecdote leaves nine open. Empty, conflicting and excluded evidence produces no invented pattern. Redacting or revising one anecdote preserves its origin. | [Writer tests](../../../../tests/report-sections.test.ts), [source and edit tests](../../../../tests/rich-report.test.ts) |
| J04 → J05/J06 | Editing a passage preserved reviewer inputs. The controlled pairing fixture produced an A/D introduction without the edited wording. Removing the passage preserved the existing cards and review queue. Other accounts and staff cannot read the report. | [Isolation test](../../../../tests/rich-report.test.ts) |
| Upgrade | A previous edited opening remained readable without regeneration. A permitted queued job upgraded once. An invalid legacy digest stopped before dispatch. Both local demo databases were archived and migrated in place with 15 accounts each. | [Migration tests](../../../../tests/report-legacy.test.ts) and [command output](verification.txt) |

**First unavailable checks.** Real unscripted language quality, understanding by participants, VoiceOver and TalkBack on these new screens, production isolation, staffed escalation and live delivery remain unverified. Only the fictional local account selector was used. Enrollment remains closed.

## Performance and regressions

TypeScript, lint, changed-file formatting, build and two migration and seed passes succeeded. All 322 application tests across 47 files, 173 Chromium tests and 97 targeted WebKit tests passed. The [paired mobile regression](mobile/run.json) passed 54/54 with 115 captures on Android and a desktop WebKit iPhone profile. The iOS simulator ran separately.

[Raw samples](benchmark.json) include failed-attempt counters and machine details. The warmed Chromium run used loopback, three sessions at a time and the synthetic v2 writer with no added delay. Each group has 30 fresh sessions. Nearest-rank p90 uses position 27 and keeps misses last.

| Measurement | p90 | On time |
| --- | ---: | ---: |
| Finish to usable review, report on | 27.4 ms | 30/30 within 2 s |
| Finish to usable review, report off | 18.7 ms | 30/30 within 2 s |
| Finish to usable review, stopped worker | 28.9 ms | 30/30 within 2 s, 30 queued |
| Server acceptance to validated publication | 208 ms | 30/30 within 60 s |
| Finish click to visible report | 1,039.2 ms | 30/30 visible |

Each official publication included ten section slots. There were zero failures, timeouts, retries, withdrawals or superseded attempts in that group. A separate sequential service exercise used two rich answers and private confirmation after Finish. All 30 had ten supported sections. Its 26.2 ms p90 includes the confirmation, one worker tick and the owner read. It excludes browser time and human decision time.

Earlier Chromium and WebKit runs exposed a focus change that could close the previous heading during rapid navigation. The same-frame test failed on the earlier build. After moving focus into the layout step, both engines passed that regression and all ten source links. Safari initially showed a connection warning and succeeded after restarting the dedicated simulator. The two-port WebKit return check now requires the status endpoint to return ready with null content. The earlier test waited for a full report request on Review.

[WebKit acceptance](uat-webkit.json) passed six stages. [Contrast checks](uat-contrast.json) cover five controls in the [assigned-case dialog](uat-contrast.png). The [general accessibility scan](accessibility.json) is separate from the report checks. For the [contents](inspection/m20-contents.png), [source](inspection/m20-sources.png), [preview](inspection/m20-preview.png) and [open](inspection/m20-open.png) states, each engine checked axe, 44 px minimum control height and reflow at 320, 390, 749 and 1280 px with 100% and 200% text. Additional synthetic checks cover [pool coverage](pool.json), [mode recovery](modes.json), [metrics](metrics.json) and [restore](restore.json).

## Repeat locally

Use the [root setup](../../../../README.md#start). Use disposable local PostgreSQL databases for the tests. The scripts prepare test databases and reset fictional accounts. The final Chromium run used the separate test database slot named `ios` for parallelism. Its browser was Chromium. Actual iOS Safari has its own receipt.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{reflection-control,rich-report,access,identity-review,operations,setup,photo-recovery,dc-pool,expired-requirement,memory,proposals,reason-review,proposal-access,proposal-resume,touch-comfort,home-return,fold-reflow,decision-access,fold-journey,interview-return,source-dates,sharing-access,readiness-review,service,waits}.spec.ts
pnpm test:acceptance
pnpm benchmark:finish
pnpm benchmark:modes
pnpm benchmark:pool
pnpm benchmark:metrics
pnpm drill:restore
```

Use the [simulator setup](../../../../README.md#mobile-acceptance). Boot the dedicated Shero UAT iPhone and Pixel 7 AVD before running the following sequentially. For the two physical runs use an authorized Fold7 on USB with no display override, first unlocked on the inner screen and then closed and unlocked on the cover. Leave the app untouched until the runner exits.

```sh
pnpm test:rotation --report
pnpm test:fold --report-avd
ANDROID_SERIAL=emulator-5584 pnpm test:mobile
unset ANDROID_SERIAL
pnpm test:fold --report
# Change the physical posture and unlock again.
pnpm test:fold --report
```

Results go to `.local/rotation`, `.local/fold`, `.local/mobile` and `.local/inspection`. Use the build IDs and capture lists in the receipts when comparing reruns.
