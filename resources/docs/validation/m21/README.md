# M21 · Recovering a voice or text interview

**21 December 2026 · P0-01 · J03 → J04 · Local synthetic acceptance**

[Try the interview](../../../../README.md#try-m21) · [Four-screen gallery](index.html) · [Selected test output](verification.txt) · [Build record](../../BUILD_STATUS.md#m21--voice-and-text-interview) · [Workbook checks](workbook.txt)

The local interview works with typing alone or generated speech samples. A member can turn a simulated caption into a draft, correct it, pause and finish privately. The [roadmap](../../Shero_Product_Roadmap.md) still requires authorized live work. No microphone, recording, live provider, charge, participant or release was involved.

## Customer journey checks

| Step | Evidence | Result |
| --- | --- | --- |
| J01 and J02 into J03 | [Setup and account tests](../../../../tests/browser/voice.spec.ts), [journey test](../../../../tests/browser/journey.spec.ts) | A fictional invite and processing permission allow intake. Deferral leaves the interview untouched. Talk requires consent. Typing works without voice permission. |
| J03 · Denial and recovery | [Shared assertions](../../../../tests/voice-journey.ts), [browser tests](../../../../tests/browser/voice-text.spec.ts) | Denial and an obsolete final leave zero answers. The question stays available. A partial or the full sample can become a draft. The member chooses whether to send or discard it. |
| J03 · Interruption | [Return](../../../../tests/browser/interview-return.spec.ts), [voice recovery](../../../../tests/browser/voice-recovery.spec.ts) | Stop on background, mute, mode change or withdrawal. Reconcile an uncertain final by checking its receipt. Acknowledged answers are never sent again. Unsent words survive Pause on the same page. A changed question cannot inherit them. Closing the page clears local text. |
| J03 · Follow-up and limits | [Dialogue](../../../../tests/dialogue.test.ts), [callback guards](../../../../tests/voice-guards.test.ts), [voice limits](../../../../tests/browser/voice.spec.ts) | The server owns the question and time limit. Reject wrong topics, altered references, expired sources, unsupported fields and stale capture phases. Return to the original question on adapter failure. Offer review at the eight-minute boundary and require a choice before up to five extra minutes. |
| J03 to J04 · Full interview | [Natural playback](../../../../tests/browser/mode-parity.spec.ts), [service experiment](../../../../tests/benchmark-modes.ts) | Different fictional accounts completed the same five answers by typing or letting each sample end. Chromium and WebKit compared all prompts, review entries and controls. The service comparison also covered correction, private confirmation and all ten passages. |
| J04 · Corrections and permissions | [Review and privacy tests](../../../../tests/browser/journey.spec.ts), [reflection tests](../../../../tests/browser/reflection-control.spec.ts), [report tests](../../../../tests/browser/rich-report.spec.ts) | Private review is available with the writer stopped. A report edit keeps the profile and audience intact. Correcting a fact does not imply matching or sharing. A second account cannot read the report. |

The [journey guide](../../Shero_Customer_Journeys.md#j03--tell-shero-about-myself) describes the recovery boundary. Separate suites cover setup, private values, verification holds, photos and sharing. The device case starts from a fictional account with an empty interview. This is a set of automated handoff checks. No participant completed a moderated journey.

## Four screens

Each run has **seven checks and eight captures** from build `EaBPUU6KcMXWDk6H4kKOY`. The runner first injected a denial through the local adapter, withdrew voice access and submitted a stale callback. From that state the UI test opened the same question, opted into simulated speech, inspected a partial, edited the full sample to “I want commitment.”, paused, resumed and sent. It then used **I’m done** on the weekend sample and finished early. Database assertions required exactly one corrected text answer and one voice answer, no open capture and no report. Device denial was simulated at the service boundary. No operating system permission dialog was automated.

| Surface and receipt | Evidence | Checks |
| --- | --- | --- |
| [iPhone 17 Pro Simulator](ios/run.json) | Safari on iOS 27.3, XCTest, 1,206 × 2,622 pixels | 7/7 |
| [Pixel 7 emulator](pixel/run.json) | Android 16 API 36, system WebView, 412 CSS px wide | 7/7 |
| [Galaxy Z Fold7 cover](cover/run.json) | Android 17 API 37, physical closed state, 411 CSS px wide | 7/7 |
| [Galaxy Z Fold7 inner](inner/run.json) | Physical open state, 749 CSS px wide | 7/7 |

Android reported zero horizontal overflow on every capture. The smaller draft images show the app viewport with the keyboard up. Physical runs used separate postures without an override. No hinge transition was attempted. The temporary WebView app, USB forwarding and active-host marker were absent after each run. These are Safari and system WebView tests. Native clients, real speech, screen-reader comprehension and physical phone calls remain outside this evidence.

[Denial](denied.png) · [Consent](consent.png) · [Partial](caption.png) · [Edit](draft.png) · [Pause](paused.png) · [Follow-up](followup.png) · [Manual end](weekend.png) · [Review](review.png)

[Paired mobile regression](mobile/run.json) includes a Pixel emulator and a separate desktop WebKit touch profile. The latter is distinct from iOS Simulator. The [later iPhone](recheck/ios/run.json) and [later Pixel](recheck/pixel/run.json) receipts cover the same interview on build `yThZr3q2fAJpE8w2qFg5Y` after a subsequent keyboard-focus fix on the private report page. The interview application files did not change between builds. The physical runs precede that report-only fix.

## Four modes

[Results](modes.json) use a scripted service clock. Each group contains three fresh fictional members. All rows cover the same five answers and one confirmed travel correction per member. The report uses one confirmed boundary with matching and sharing off. The experiment compares progress, prompts, fact values, quotes, spans, review choices before and after correction, the short opening and each supported passage with its sources. Generated IDs and clock values differ. No private prose is written to the measurement file.

| Mode | Complete | Misses recovered | Text → voice / voice → text | Active / elapsed / voice p90, s |
| --- | --- | --- | --- | --- |
| Typed | 3/3 | 0 of 0 | 0 / 0 | 40 / 40 / 0 |
| Simulated voice | 3/3 | 0 of 0 | 3 / 0 | 20 / 25 / 20 |
| Noise then typing | 3/3 | 3 of 3 | 6 / 3 | 28 / 33 / 20 |
| Interrupted caption | 3/3 | 0 of 0 | 6 / 3 | 28 / 72 / 20 |

All 12 reports matched, including the cited spans. All three paused captures resumed without recording and rejected the late final. A 40-second pause counted toward elapsed time only. Correction p90 was four scripted seconds in each group. These values check accounting. They cannot estimate human completion, latency, word error rates or the eight-minute product target.

The two new fictional MP3s, [coffee](../../../../apps/web/public/voice/coffee.mp3) and [picnic](../../../../apps/web/public/voice/picnic.mp3), follow the [M2 offline recipe](../m2/audio.md) with `en-us+f2` at 155 words per minute. The [manifest](../../../../packages/contracts/voice.ts) now has 28 playable assets including prompts, answers, corrections, noise and silence. No participant audio or research recording was used.

## Regressions and corrections

- The initial checks exposed missing clip coverage, invalid adapter output, obsolete capture revisions, lost drafts and player errors. A voice-only withdrawal in another tab now stops playback while preserving the local draft. Identity changes and processing withdrawal retain the existing session boundary.
- A broader run caught an acknowledged but lost or truncated final response being treated as a second active listener. Server receipts distinguish an already saved answer from a replacement capture. Both browsers exercise the dropped, truncated and never-sent cases without repeating recognition.
- Safari could type before the sample was selected. The XCTest runner waits for the selection menu without copying text. An early parity test used an obsolete saved-answer selector. The corrected assertion checks the visible answer text.
- Follow-up runs caught an intermittent private-report focus failure and a missed next keyboard action. A new test reproduced the timing problem. The saved heading now receives focus with the committed render. The test verifies that the following control can keep focus through the next frame.
- A test for private dates matched the year digits inside a random identifier. It now requires exactly the permitted audience projection. A temporary browser probe lacked the Firefox executable. No Firefox result is claimed.

## Operational evidence

[Finish measurements](benchmark.json) use 30 attempts per condition on loopback, with no artificial writer delay. Review p90 was 31.4 ms with the report enabled, 29.2 ms disabled and 34.5 ms with the worker stopped. All 30 eligible first attempts published on time. Publication p90 was 180 ms and click-to-visible p90 was 1,047.2 ms. A separate 30/30 fully supported report run measured 67.2 ms p90 through owner read. These local timings do not predict provider performance.

[Pool](pool.json) · [Metrics arithmetic](metrics.json) · [Restore rehearsal](restore.json) · [Accessibility](accessibility.json) · [WebKit acceptance](uat-webkit.json) · [Contrast](uat-contrast.json) · [Workbook](../../Shero_Capabilities.xlsx)

## Reproduce

Use the [root setup](../../../../README.md) on a disposable local PostgreSQL database with synthetic accounts. Run browser jobs sequentially with the standard test slots. The recorded concurrent Chromium run used a separate local slot and output directory. The mobile commands require the named development targets. Run the USB command only on the authorized Fold7, once per unlocked posture.

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm db:migrate
pnpm db:seed
pnpm db:migrate
pnpm db:seed
pnpm build
pnpm test
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{mode-parity,voice,voice-access,voice-recovery,voice-text,reflection-control,rich-report,access,identity-review,operations,setup,photo-recovery,dc-pool,expired-requirement,memory,proposals,reason-review,proposal-access,proposal-resume,touch-comfort,home-return,fold-reflow,decision-access,fold-journey,interview-return,source-dates,sharing-access,readiness-review,service,waits}.spec.ts
pnpm test:acceptance
pnpm benchmark:modes
pnpm benchmark:finish
pnpm benchmark:pool
pnpm benchmark:metrics
pnpm drill:restore
pnpm test:rotation --voice
ANDROID_SERIAL=emulator-5584 pnpm test:fold --voice-avd
ANDROID_SERIAL=emulator-5584 pnpm test:mobile
pnpm test:fold --voice
```

With the local pool demo and worker running, use `SHERO_POOL_DEMO=1 pnpm dev:worker --health` and `pnpm smoke:local`. Those smoke checks cover the running development session, including staff sign-in and sign-out at four widths. The release build was tested separately against isolated data.
