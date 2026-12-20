# M18 · Reciprocal DC eligibility

**P0-04 · 20 December 2026 · Local engineering acceptance passed. Enrollment closed.**

[Device gallery](index.html) · [Selected test output](verification.txt) · [Build record](../../BUILD_STATUS.md#m18--reciprocal-dc-eligibility) · [Run the demo](../../../../README.md#try-m18)

The test used seven fictional adults. Six could be paired simultaneously, yet the median person had just one option. A single staffed place cut feasible introductions to one pair. The result establishes that the queue can show a supply gap. A repeat DC invitation source, a viable pool and available reviewers still need real evidence.

## What changed in the pool

| Controlled change | Reciprocal pairs | People who could pair at once | People with no options | People this batch could serve |
| --- | ---: | ---: | ---: | ---: |
| [M3 fixture](pool.png) | 5 | 6/7 | 1/7 | 6/7 |
| [Limit staffing to one pair](capacity.png) | 5 | 6/7 | 1/7 | 2/7 |
| [E sets the minimum age to 35](one-sided.png) | 4 | 4/7 | 3/7 | 2/7 |

A–B, A–C, B–C, A–D and E–F qualify initially. Selecting A–D, B–C and E–F covers six people without counting anyone twice. G still counts in the denominator and wait statistics. Each eligible pair in this example has permissible wording for both members. A separate test withdraws wording and reduces explainable coverage independently. Reducing staff capacity changes neither measure. Changing E’s preference removes E–F even though F would still be interested.

| Weekly recruitment measure | Goal | Original | After the age change |
| --- | ---: | ---: | ---: |
| Median reciprocal options | ≥3 | 1 | 1 |
| No options | ≤20% | 14.3% | 42.9% |
| Simultaneous coverage | ≥80% | 85.7% | 57.1% |

The [expanded queue](m18-supply.png) shows a separate run where G has waited 15 days. The two longest-waiting members have no reciprocal option within that two-person group. Considering everyone still permits one pair under the cap. The comparison reserves no slots. An empty pool shows unavailable measures. A service stop leaves the full pool visible and allows zero releases.

## Eligibility and privacy checks

- [Meeting times](../../../../tests/dc-pool.test.ts) and [browser flows](../../../../tests/browser/dc-pool.spec.ts) cover a [private date preview](m18-time-preview.png), reload, an outdated preview, invalid input, daylight saving and partial expiry. With Monday and Tuesday available, losing Monday removes A–B while A–C survives. After the last time, A leaves the ready pool. In the pending A–D case, D’s final Thursday ends at 8 pm in DC on February 11, 2027. The card was open one second earlier. Both cards close at expiry before the 48-hour deadline and neither notice is delivered.
- [Reviewer evidence](../../../../tests/eligibility-audit.test.ts) covers holds, releases, rollback, mismatched or missing evidence, incomplete checks, invalid confirmation times, changed staff assignment, suspension, deletion and legacy mutual connections. Only an authorized reviewer assigned to the batch can approve. A hold records no passed rules. A release commits the policy, both revisions, review version, reviewer, timestamps and nine successful checks with the reservations and delivery jobs.
- The [shared device scenario](../../../../tests/pool-journey.ts) obtains two confirmations and [reviewer approval](reviewed.png), then withdraws A’s required travel permission before dispatch. Two jobs were suppressed, zero delivered, both reservations cleared, no response recorded and one batch place remained spent. [A](closed-a.png) and [D](closed-d.png) see the same closure message without any private explanation. A needs to resolve the requirement. D’s home shows only D’s own search information.

## Four screen runs

| Target and evidence | Capture or viewport | Result |
| --- | --- | --- |
| [iPhone 17 Pro Simulator](ios/run.json) · iOS 27.3 Safari | 1206 × 2622 image pixels | 7/7 checks, 6/6 XCUITests |
| [Pixel 7 Emulator](pixel/run.json) · Android 16, API 36 WebView | 412 × 839 CSS px | 7/7, zero horizontal overflow |
| [Galaxy Z Fold7 cover](cover/run.json) · Android 17, API 37 WebView | 1080 × 2520 panel, 411 × 869 CSS px | 7/7, zero horizontal overflow |
| [Galaxy Z Fold7 inner](inner/run.json) · Android 17, API 37 WebView | 1968 × 2184 panel, 749 × 750 CSS px | 7/7, zero horizontal overflow |

Each run used a fresh isolated fixture and the same production build `pRHUXcrkXHbt0WpErUqRL`. The runner issued service commands for the controlled changes, checked server state and exercised the reviewer and member views on each screen. Six images per screen capture the visible states. The seventh check queries the worker effects. The date editor was tested in Chromium and WebKit. The physical runs used separate, user-selected postures without overrides. The temporary app and USB forwarding were removed and checked after both runs. No continuous hinge test, moderated participant study, screen-reader assessment or live delivery was performed in this milestone.

I reviewed all six comparisons. The reviewer figures and closure messages are legible. The Android driver centers the panel or card, so surrounding content can fall outside the screenshot. All 24 originals decoded and linked to their full-size versions in Chromium and WebKit at 320, 390, 768 and 1280 px without gallery overflow.

## Regression record

- Node 24.21.0, pnpm 11.23.0, PostgreSQL 16.13, Next.js 16.5.3, Apple M5 Max. Built in an isolated checkout based on `4fa9b1f` with M18 changes. Migration and seed ran twice, the production build passed, and final Biome, TypeScript and changed-file Prettier checks passed.
- Five pool tests and nine initial audit tests failed before their changes. A separate rollback test also exposed acceptance of invalid confirmation timing. The final suite passed **271/271 in 40 files**, including 16 new cases. The first Chromium run passed 158/159. The earlier release-count test still expected inline text. It now checks remaining places and opens the details to check releases. The complete rerun passed **159/159**. Targeted WebKit passed **67/67**. Early Safari runs needed explicit account selection and reliable lookup of dialog launchers by accessible name. The final results above use the corrected driver.
- [WebKit acceptance](uat-webkit.json) completed six stages. [Contrast](uat-contrast.json) verified five [dialog controls](uat-contrast.png). [Accessibility](accessibility.json) recorded zero violations and zero incomplete rules for ten states, with six reflow checks each. The expanded DC panel also passed axe and reflow at 100% and 200% across four widths.
- [Paired mobile regression](mobile/run.json) passed 54/54 with 115 captures, 12 native Android taps and 28 control observations. This additional run uses the emulator and a desktop WebKit iPhone profile. The Safari Simulator result is recorded separately above.
- [Pool benchmark](pool.json) reproduced the 600 synthetic graph totals. [Mode comparison](modes.json) completed nine scripted interviews and recovered all three injected misses. [Finish benchmark](benchmark.json) review p90 was 27.8 ms with reports, 18.2 ms without and 25.5 ms with the worker stopped. Publication p90 was 124 ms for 30/30 enabled reports. All 30 stopped-worker reports stayed queued. These loopback timings use a deterministic provider. [Scorecard](metrics.json) and [restore drill](restore.json) passed.
- Before upgrading the two local demos, both had zero pending reviews or open offers. Private backup catalogs were checked. Both databases reached migration 036 without reseeding. The local reviewer sign-in, queue and sign-out smoke test passed at 320, 390, 768 and 1440 px. The separate synthetic restore drill did not restore either personal demo backup.

## Repeat locally

Use the [root setup and device prerequisites](../../../../README.md#mobile-acceptance) and a disposable loopback PostgreSQL 16 cluster. Run these commands from the repository root after installing the locked dependencies. Run the browser suites serially.

```sh
pnpm db:migrate
pnpm db:seed
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{dc-pool,expired-requirement,memory,proposals,reason-review,proposal-access,proposal-resume,touch-comfort,home-return,fold-reflow,decision-access,fold-journey,interview-return,source-dates,sharing-access,readiness-review,service,waits}.spec.ts
pnpm test:acceptance
pnpm benchmark:pool
pnpm benchmark:modes
pnpm benchmark:finish
pnpm benchmark:metrics
pnpm drill:restore
```

For the [Safari driver](../../../../tests/rotation/safari.ts), boot a single dedicated iPhone Simulator named `Shero UAT`. Use the dedicated `Shero_UAT_API36` Pixel 7 AVD for [Android](../../../../tests/fold/usb.ts).

```sh
pnpm test:rotation --pool
pnpm test:fold --pool-avd
ANDROID_SERIAL=emulator-5584 pnpm test:mobile
```

Only with the owner’s authorization and an unlocked USB Fold7, run `pnpm test:fold --pool` once on each physical screen. Wait for cleanup before switching. Inspect the new receipts under `.local/rotation`, `.local/fold` and `.local/mobile`. Keep backup files, signing material, local paths and device identifiers private.
