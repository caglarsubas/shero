# M16 · Returning to an interview

**20 December 2026 · Build `Uyp0a63pSqIF8Amo7PcNR` · Fictional members only · Enrollment closed**

[Open the screenshot gallery](index.html) · [Selected terminal output](verification.txt) · [Try M16](../../../../README.md#try-m16) · [Build status](../../BUILD_STATUS.md#m16--returning-to-an-interview)

![Safari and Android during draft recovery](preview.png)

## Scope

M16 covers the local recovery portion of **P0-01** in the [product roadmap](../../Shero_Product_Roadmap.md). We followed the [handoff](../../Shero_Coding_Agent_Handoff.md) and [acceptance tests](../../Shero_Acceptance_Tests.md), including the M15 follow-up on foldable displays. The [product description](../../Shero_Product_Description.md), [experience specification](../../Shero_Experience_Spec.md) and [conversation rules](../../Shero_Conversation_and_Report_Spec.md) require a complete text path and a useful return after interruption. The [technical blueprint](../../Shero_Technical_Blueprint.md) calls for one interview across modes and explicit control of voice. The [critique](../../Shero_Critique_and_Revised_Execution_Plan.md), [engineering guide](../../Shero_Market_Research_and_Engineering_Guide.md) and [reference notes](../../reference/README.md) informed the tests for visible progress and recovery. Real speech, independent completion and live operation remain unverified.

## What happens to an answer

| Situation | Expected behavior |
| --- | --- |
| [Manual Pause](rotation-paused.png) | The question stays visible. A label explains that a draft is on this page. Closing or reloading clears it. |
| [Switch apps](rotation-background-return.png) | The editor, prompt, progress and previous answer leave the interview view on the hide event. Playback stops. Resume becomes available after the server confirms the pause. |
| [Offline](m16-offline.png) or [lost pause reply](wk-m16-retry.png) | The interview stays hidden. Shero warns that the clock may still run, then offers reconnect or retry. No answer is sent. The active clock excludes time after a confirmed pause. |
| [Another tab moves on](m16-changed.png) | An earlier draft is read-only. Copy it if needed, then discard it before continuing. The app cannot submit it as the answer to the new question. |
| [Reload](rotation-reloaded.png) or [restart the Android host](pixel-restarted.png) | The original saved turn and question return with an empty editor. A new document never takes over a live capture. A fresh voice action is required. |

[The interview response](../../../../packages/db/interview.ts) counts committed turn events, including skips and revisits, alongside the existing revision. [The editor](../../../../apps/web/app/conversation.tsx) binds an in-memory draft to its interview and turn count. Pause and resume change the revision while leaving this count alone. A second hide during Resume requires another return. An interrupted voice final is checked by its original capture ID. The app never resubmits it automatically.

## Verification

- [Five initial Chromium failures](verification.txt) on `7ad306a` covered offline concealment, lost requests and replies, a changed question and an abandoned voice capture. The final [11 interruption cases](../../../../tests/browser/interview-return.spec.ts) and [device journey regressions](../../../../tests/browser/fold-journey.spec.ts) passed in both engines. All 244 tests across 36 files, 154 Chromium tests, 45 focused WebKit tests and four smoke widths passed.
- [The input benchmark](modes.json) compared **the same five prompts** for A, B and C in typed, scripted voice and voice-to-text recovery runs. [Assertions](../../../../tests/benchmark-modes.ts) compare progress, evidence spans, labels, permissions and wording before and after a travel correction, ignoring generated IDs and timestamps. All nine completed. All three injected misses recovered. Each confirmed edit created one correction after replay. Mode switches, active time, elapsed time and correction delays use a fixed fixture clock. The injected word error example checks the scorer only.
- [WebKit acceptance](uat-webkit.json), [contrast](uat-contrast.json) and [accessibility](accessibility.json) passed. The axe sample covers ten states and 60 reflow checks. [Finish latency](benchmark.json), [pool](pool.json), [metrics](metrics.json) and [restore](restore.json) remain separate synthetic measures.

## Device runs

| Target | Result |
| --- | --- |
| [iPhone 17 Pro Simulator · Safari on iOS 27.3](ios-run.json) | **52/52** guided checkpoints, 66 captures. [Keyboard](ios-interview.png), [manual pause](ios-draft-pause.png), [correction](ios-correction.png), warm return, second tab, reload and [deletion](ios-postcheck.json). A separate A–D fixture covered a private yes and expiry. |
| [Safari rotation and recovery](rotation-run.json) | **9/9**. [Landscape Cancel](rotation-landscape.png), no unintended decision, [rotated draft](rotation-draft-landscape.png), app background, manual Pause and reload. Only the original turn and its receipt remained. |
| [Pixel 7 API 36 and desktop WebKit](mobile-run.json) | **54/54** across the Android emulator and a separate iPhone touch profile in desktop WebKit. 115 captures, 12 native Android taps and 28 observed accessible controls. [Android Send](android-keyboard.png) cleared the keyboard by 176 CSS pixels. |
| [Pixel 7 restart](pixel-run.json) | **4/4**. The same WebView hid private content during the visibility event and restored the focused draft after Resume. A new process restored only submitted progress. No draft appeared in the sampled local or session storage. |
| [Pixel 7 swipe lock](lock-run.json) | **4/4** in a separate [lock test](../../../../tests/android/lock.ts). Android reported actual sleep, restricted input and then a visible keyguard. After a swipe, [the interview was hidden](lock-paused.png). [Resume](lock-resumed.png) restored focus and [a restart](lock-restarted.png) left the editor empty. |
| [TalkBack on the Pixel 7 emulator](talkback-run.json) | **6/6** with keyboard assistance during setup, then swipes and double taps. Focus reached [Cancel](talkback-offer-pass.png), the [return explanation](talkback-offer-return.png), [closure](talkback-closure.png) and [Safety Center after reload](talkback-offer-expired.png). The five recorded settings matched after restoration. No spoken output was scored. |
| [Pixel 9 Pro Fold emulator](avd-run.json) | **7/7**. The same draft stayed editable while the viewport went from [444 × 597](avd-draft.png) to [852 × 508](avd-draft-continued.png) CSS pixels. This was an emulator transition. |
| [Fold7 cover](fold7/cover/run.json) | **7/7** journey and **[4/4 recovery](fold7/cover-recovery/run.json)**. The 1080 × 2520 screen showed 411 CSS pixels across. All 13 captures measured zero horizontal overflow. |
| [Fold7 inner display](fold7/inner/run.json) | **7/7** journey and **[4/4 recovery](fold7/inner-recovery/run.json)**. The 1968 × 2184 screen showed 749 CSS pixels across. All 13 captures measured zero horizontal overflow. |

![Both Galaxy Z Fold7 screens](physical.png)

The independent screen tests used Android 17 on SM-F966B with automatic panel selection. Two hand-operated attempts each reached the 411-pixel draft. Both ten-minute windows elapsed without an observed switch to the open panel. Neither counted as a completed run. The next launch stopped when Android reported restricted input before the app started. A final wait for an unlocked, stable cover ended with the device open and no further app launch. The temporary host and reverse mapping were removed. A physical fold transition is still unverified. The Pixel foldable test above exercised only an emulator.

## Reproduce

Use the [local setup](../../../../README.md#start) in an isolated checkout. Run the following from the root with a disposable local PostgreSQL 16 database. Use separate, dedicated simulators following the [mobile setup](../../../../README.md#mobile-acceptance). Run one test at a time on each device. The focused WebKit command below is the M16 subset of the full Chromium run.

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{voice-access,sharing-access,proposal-access,proposal-resume,touch-comfort,home-return,fold-reflow,decision-access,fold-journey,interview-return}.spec.ts
pnpm test:acceptance
pnpm smoke:local
pnpm benchmark:modes
pnpm benchmark:metrics
pnpm benchmark:pool
pnpm benchmark:finish
pnpm drill:restore
node resources/docs/validation/m14/device/verify.mjs
pnpm test:ios
pnpm test:rotation
pnpm test:mobile
pnpm test:lock
pnpm test:talkback
shellcheck tests/fold/*.sh
bash tests/fold/verify.sh
pnpm test:fold --recovery-avd
```

The [guided Safari runner](../../../../tests/ios.ts) accepts a checkpoint after screen inspection and verifies server state. [The XCTest suite](../../../../tests/rotation/Rotation.swift) runs independently on Shero UAT. Use the [TalkBack procedure](../m14/README.md#android-talkback) only on the dedicated emulator.

For `pnpm test:lock`, the dedicated `Shero_UAT_API36` on emulator-5584 must be awake and unlocked, with the credential-free Swipe lock enabled in Android settings. Use a dedicated test image. Stop if a credential is required. Restore the original lock setting afterward. This test takes captures only after confirming the app is foreground and the keyguard is no longer active.

### Authorized Fold7

With one connected, unlocked SM-F966B in its owner profile, use `pnpm test:fold --usb` and `pnpm test:fold --recovery` separately on each screen. Keep the selected panel active throughout each run. The [restart](../../../../tests/fold/host.sh) targets only the temporary package and checks for a different process ID. ADB reverse maps TCP 33217 to the local test server. The host refuses an existing package or mapping. If interrupted, reconnect the original phone and use `bash tests/fold/host.sh stop` in the same checkout.

Follow the [Pixel 9 Pro Fold instructions](../m15/README.md#device-runners) to run `pnpm test:fold --fold-avd` separately on emulator-5586. It uses the same local test port.

For the [transition](../../../../tests/fold/usb.ts), start `pnpm test:fold --unfold` on the closed phone. Open it by hand at the draft prompt within ten minutes and leave it open. The check requires Android to report CLOSED then OPENED, no active test override and a width increase over 100 CSS pixels. If Android briefly hides the page, the runner can select Resume when the draft label is present. It still checks the original text and turn history. [The journey](../../../../tests/fold/journey.ts) uses synthetic speech clips, an independent introduction fixture at 47 hours 59 minutes and a private safety receipt. PixelCopy captures only the host’s WebView. The system keyboard, notification area and other apps are excluded.

## Rerun notes and limits

We stopped preliminary runs to add checks for a second tab opening voice, a page hidden during loading and a pause racing Finish. All published device receipts use the final production build. The dedicated iOS Simulator was restarted after an early XCTest stalled on keyboard animation. The guided helper initially encountered a hidden software keyboard and outdated pause wording. We enabled the keyboard, corrected the check and repeated the walkthrough. During the final guided session, two XCTest attempts stopped when a control moved during the keyboard transition. We resumed from the visible dialog and sample selector, verified the selected sample and continued in the same Safari session. The CLI verified all checkpoints. The rotation suite passed independently.

The initial Android lock attempts exposed three test setup issues. The debugging connection supports WebView clicks. The dedicated emulator had swipe lock disabled. Android 16’s outer policy value stayed false during a lock, so the runner now checks both the keyguard monitor’s showing and input restriction fields. The successful run used Swipe and the original emulator setting was restored. No lock or accessibility setting changed on the Samsung phone.

The app can respond to browser visibility and page-hide events. A device can kill a process without delivering either event. Unsent text is intentionally limited to the live page. These tests do not establish the timing of OS snapshots, a human’s ability to hear or operate controls, or microphone behavior with live audio. Repeat a physical lock and unlock. Use the [physical worksheet](../m14/device/README.md) for TalkBack, VoiceOver, speech and touch comfort at both text sizes. Use the [independent sample](../m6/moderated/README.md) separately. No enrollment, paid provider, external delivery or release was enabled.
