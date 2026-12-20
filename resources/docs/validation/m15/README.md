# M15 · Keeping decisions and help in reach

**20 December 2026 · Local synthetic build `zkJbOZaE__78N0BMVwwWl` · Enrollment closed**

[Samsung Fold7 screenshots](fold7/index.html) · [Simulator gallery](index.html) · [Walkthrough](../../../../README.md#try-m15) · [Build status](../../BUILD_STATUS.md#m15--keeping-decisions-and-help-in-reach) · [Selected test output](verification.txt)

![Safari return and rotation, TalkBack after expiry and the same draft on both emulator displays](preview.png)

## Scope and test results

The [handoff](../../Shero_Coding_Agent_Handoff.md) defines M0–M5. M15 follows [M14’s device worksheet](../m14/device/README.md) and [roadmap §§3, 5 and 10](../../Shero_Product_Roadmap.md). The [experience spec](../../Shero_Experience_Spec.md) calls for visible controls, room for the keyboard and continuity through interruptions. The [product promises](../../Shero_Product_Description.md) and [conversation policy](../../Shero_Conversation_and_Report_Spec.md) keep unconfirmed choices and partial captions out of saved decisions. The [critique](../../Shero_Critique_and_Revised_Execution_Plan.md), [engineering guide](../../Shero_Market_Research_and_Engineering_Guide.md) and [reference notes](../../reference/README.md) guided the text fallback and honest status checks. The [blueprint](../../Shero_Technical_Blueprint.md) and [acceptance matrix](../../Shero_Acceptance_Tests.md) require checks against the server including the peer’s view.

| Run | What passed |
| --- | --- |
| [Safari on iPhone 17 Pro Simulator, iOS 27.3](ios-run.json) | 52 guided checkpoints and 66 captures. One sign-in through deletion, including a sibling demo tab. The [postcheck](ios-postcheck.json) found zero sessions, profiles, permissions and turns, one suspended tombstone, one restricted scam report, one reconciled receipt and five simulated processor acknowledgments. The last six checks used a new A–D fixture. |
| [Safari rotation](rotation-run.json) | All four checks passed. Pass and Cancel were hittable and separate in [portrait](rotation-portrait.png) and [landscape](rotation-landscape.png). Cancel in landscape returned to the unanswered offer in portrait. The server still held two reservations, zero decisions and no connection. |
| [Pixel 7 emulator and desktop WebKit](mobile-run.json) | 54 checks and 115 captures. Android System WebView 133 and Playwright WebKit 27.2 with iPhone 15 Pro touch emulation. Twelve native Android taps hit their intended options. The Android accessibility tree exposed 28 expected controls across 17 checkpoints. [Send](android-keyboard.png) cleared the keyboard by 176 CSS pixels. |
| [Pixel 7 TalkBack](talkback-run.json) | 6 guided checkpoints with touch exploration enabled. Keyboard assistance during setup, then swipes and double taps. From the returning container, swipes reached the [heading](talkback-closure.png) and, after reload, [Safety Center](talkback-offer-expired.png). The five recorded accessibility settings matched their starting values after restoration. No speech was scored. |
| [Pixel 9 Pro Fold emulator](fold-run.json) | 7 checks, 9 WebView-only captures. During the same editable draft the emulator changed from [444 × 597](fold-draft.png) to [852 × 508](fold-draft-continued.png) CSS pixels with the keyboard open. The inner screen returned to 852 × 796 for the [decision](fold-offer-deadline.png). [Pixel 7](compact-run.json) independently passed all seven checks at one display width. Both emulators used Android 16, API 36. |
| Samsung Galaxy Z Fold7 | Android 17, API 37. **7/7 on the [cover](fold7/cover/run.json) and 7/7 on the [inner display](fold7/inner/run.json)** on the physical phone, both with the override off. A separate Android-triggered switch preserved an editable draft. That run stopped later on the foreground check. [Device notes](fold7/README.md) · [Screenshots](fold7/index.html) · [Panel readings](fold7/verification.txt) |
| Regression | Offline frozen install, lint, types, formatting for changed supported files, two migration and seed passes, production build, 244 tests in 36 files, 142 Chromium journeys and 33 focused WebKit journeys passed. Four smoke widths, [six standalone WebKit checks](uat-webkit.json) and [five contrast checks](uat-contrast.json) passed. [Ten sampled states](accessibility.json) recorded 60 reflow checks and zero axe violations or incomplete findings. |
| [Timing](benchmark.json) | 30 attempts per group. Review p90 was 26.7 ms with reflection, 17.6 ms without and 26.2 ms with the worker stopped. All 30 enabled reports arrived on time. Publication p90 was 203 ms and visible readiness p90 was 1,047.4 ms from click. All 30 stopped requests stayed queued. These measurements cover loopback with fake providers. |
| Other checks | [Input modes](modes.json), [600 pool graphs](pool.json), [five fictional batches](metrics.json) and the [restore drill](restore.json) passed. Two deletion ledger replays left no delivery jobs. The gallery loaded all 16 images at four widths in Chromium and WebKit. The offline moderator worksheet passed 16 layouts. |

## What changed

- [Resize and cancel](../../../../tests/browser/fold-reflow.spec.ts). Before the fix, changing from 412 × 880 to 877 × 320 placed focused Cancel at y=408–460, below the window. Compare [M14](before-landscape-cancel.png) with [M15](wk-m15-landscape-cancel.png). The [dialog](../../../../apps/web/app/introduction.tsx) now reveals the focused control after a size change and respects deliberate scrolling. [Short layouts](../../../../apps/web/app/introductions.css) keep actions together when space permits. At [320 px and doubled text](wk-m15-large-concern.png) a long choice is repeated below the native picker. Cancel clears the selection.
- [Help during reconnect](../../../../tests/browser/decision-access.spec.ts). M14 took focus away from Safety Center when the offer returned or expired. The same link now remains mounted during a pending write, retry, [reopening](wk-m15-safety-open.png) and [closure](wk-m15-safety-closed.png). Keyboard activation reaches help without sending a report or creating a block.
- [Changing displays](../../../../tests/fold/journey.ts). Fictional A has one saved answer. Two simulated misses restore typing. A muted partial caption survives the display change and pause in the same tab. Discard leaves one answer. A separate fixed clock starts at 47 hours 59 minutes into the A–D offer. The [shared checks](../../../../tests/offer-checks.ts) verify that leaving Pass sends nothing. A’s private yes leaves D’s view unchanged. The service reaches exactly 48 hours while away. [Closure](fold-offer-expired.png) survives reload. A can [open safety](fold-safety.png) and find the same private receipt after another reload with no change to blocks. No receipt is exposed to D.
- [Android host](../../../../tests/fold/Rehearsal.java). The temporary package accepts only the local rehearsal origin. Android PixelCopy reads only its foreground WebView rectangle, excluding keyboards, notifications and other apps. The [runner](../../../../tests/fold/usb.ts) detaches before switching to Home, verifies the stopped activity, reconnects and checks that the page hid its card and controls. [Desktop tests](../../../../tests/browser/fold-journey.spec.ts) inject visibility events and change viewport sizes. They do not exercise a physical hinge.

## Reproduce locally

Use a disposable checkout, the [root setup](../../../../README.md#start), a separate loopback PostgreSQL 16 cluster and installed Playwright Chromium and WebKit browsers. The published evidence used Node 24.21.0, pnpm 11.23.0 and an offline cache. On a fresh machine omit `--offline` for the initial install.

```sh
pnpm install --offline --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm db:migrate
pnpm db:seed
pnpm db:migrate
pnpm db:seed
pnpm build
pnpm test
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{voice-access,sharing-access,proposal-access,proposal-resume,touch-comfort,home-return,fold-reflow,decision-access,fold-journey}.spec.ts
pnpm test:acceptance
pnpm benchmark:modes
pnpm benchmark:metrics
pnpm benchmark:pool
pnpm drill:restore
pnpm smoke:local
pnpm benchmark:finish
node resources/docs/validation/m14/device/verify.mjs
```

## Device runners

Run one session at a time on each device. The demo stays on 3210. Run the [iOS Simulator setup](../../../../README.md#ios-simulator) and `pnpm test:ios` for the guided [Safari sequence](../m14/README.md#ios-simulator), then `pnpm test:rotation` for the standalone [XCTest](../../../../tests/rotation/Rotation.swift). It requires the booted **Shero UAT** simulator. It uses port 33218 and the rotation test database and writes to `.local/rotation`.

Use the [Pixel 7 instructions](../../../../README.md#android-emulator) and `pnpm test:mobile`. Run [TalkBack](../m14/README.md#android-talkback) separately with `pnpm test:talkback`, then restore the emulator settings. Android and TalkBack share the mobile test database. The additional checks below use `shero_test_fold`, port 33217 and `.local/fold`. Run them sequentially. The offline guard check compiles the real APK with a mock ADB.

```sh
shellcheck tests/fold/*.sh
bash tests/fold/verify.sh
pnpm test:fold --avd
```

For a fresh dedicated foldable on Apple Silicon, use the same SDK environment as for Pixel 7. Skip creation if the named emulator exists. Run the emulator in a separate terminal.

```sh
echo no | avdmanager create avd -n Shero_Fold_API36 -k 'system-images;android-36;google_apis;arm64-v8a' -d pixel_9_pro_fold
emulator -avd Shero_Fold_API36 -port 5586 -no-boot-anim -no-snapshot -no-audio -no-metrics -gpu auto
```

After boot, confirm the exact AVD name, fold it and bring the cover to the unlocked home screen. The runner opens the emulator automatically at the draft.

```sh
adb -s emulator-5586 emu avd name
adb -s emulator-5586 emu fold
pnpm test:fold --fold-avd
```

### Authorized Samsung session

On an authorized SM-F966B only, connect one USB phone with ADB access in the owner profile. Run each check separately. With the phone unlocked, run `pnpm test:fold --usb` on the cover. Run it again with the phone open for a separate inner-screen result. Keep the same display active for each of these runs. For `pnpm test:fold --unfold`, start on the cover and open the phone when the terminal asks during the draft. The runner waits up to 90 seconds for a posture change and an increase of over 100 CSS pixels. The second screen needs its own complete run because the transition covers only the draft on the first screen. Do not enter any personal data. If installation is unavailable, keep the device protections enabled.

The [installer](../../../../tests/fold/host.sh) refuses an occupied package or port. It installs a temporary debuggable test host with a fresh signing key, uses a USB reverse mapping and removes its own resources on exit. If disconnected, reconnect the same phone and run `bash tests/fold/host.sh stop` from the same checkout. For interrupted emulator cleanup prefix that command with `SHERO_FOLD_AVD=1` for Pixel 7 or `SHERO_FOLD_AVD=fold` for the foldable. Keep the local state until cleanup succeeds. Do not distribute the test APK.

## Rerun notes and limits

The first standalone browser check started before the test database existed. Preparing the marked database first fixed the health probe. A remote WebView coordinate conversion returned 43.999969 for a 44 px link. The test now verifies the actual DOM rectangle before device scaling and keeps the 44 px threshold. The first Safari XCTest passed its touch assertions but the PNG exporter stored the landscape capture in portrait pixel order. The runner rejected the file. Exporting the displayed orientation produced a verified 2622 × 1206 PNG on the rerun. See [selected output](verification.txt).

No real microphone, speech quality, human touch comfort or participant comprehension result was collected. Physical TalkBack, VoiceOver and the [independent protocol](../m6/moderated/README.md) remain open. Keep enrollment closed pending the release checks in the roadmap.
