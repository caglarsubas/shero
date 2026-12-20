# M5 · Safari on iOS Simulator

**Original run · 19 December 2026 · 5 of 5 guided checks passed · Human acceptance pending**

The [latest Safari retest](../session-retest/README.md) adds a return to the saved review and verifies one continuous login. See the [iOS and Android retest gallery](../mobile-retest/index.html) and [retest evidence](../mobile-retest/README.md) for the follow-up to the two findings below.

[Open the local gallery](index.html) · [Runner receipt](run.json) · [Post-deletion counts](postcheck.json) · [Test output](verification.txt) · [Build status](../../../BUILD_STATUS.md)

![Four iPhone screenshots showing entry, the keyboard, a travel correction and a restricted safety receipt](preview.png)

Codex operated Safari on the dedicated **Shero UAT** iPhone 17 Pro simulator. The [guided test](../../../../../tests/ios.ts) required a visual check at each prompt, verified application or database state and then captured the screen with `simctl`. The app and worker used synthetic providers over loopback and the marked `shero_test_ios` database. These checks exercise Shero’s mobile website. No participant, real account, microphone or external safety service was involved.

## Results

| Check | Observed result | Full-size Simulator captures |
|---|---|---|
| 1. Interview | Redeemed the DC invitation for fictional adult A. Service processing was on and research stayed off. The active interview accepted a pasted answer. The unsent text survived rotation to landscape and back. Both the field and Send were reachable with the software keyboard open. | [Welcome](welcome.png) · [Draft on return](draft.png) · [Keyboard](interview.png) |
| 2. Private reflection | Submitted the answer, opted in and finished. The review showed Saturday running and a ready notice. The runner verified both the Saturday fact and the ready report. | [Review](review.png) |
| 3. Correction | The built-in simulated correction supplied “I can travel 30 minutes.” The preview showed the travel limit changing from 20 to 30 minutes. After confirmation and Safari reload, Saturday and Sunday were distinct. PostgreSQL held one travel limit, confirmed at 30 minutes, zero at 20 and zero permitted for matching. | [Preview](preview-change.png) · [After reload](corrected.png) |
| 4. Incident | The support fixture stopped service. Home listed the pause. Help still opened Safety Center. Choosing Scam in the iOS picker and saving showed a receipt. The service was closed and the database contained one such report for A. | [Home](paused.png) · [Receipt](incident.png) |
| 5. Deletion | Reopened the authenticated review, entered About me and confirmed deletion. Back landed on `/join`. Both tab thumbnails and the other tab showed the welcome screen. A direct visit to `/review` kept that URL and showed only public content. The runner verified deletion and reconciliation. | [Dialog](confirm-delete.png) · [Notice](deleted.png) · [Back](after-back.png) · [Tabs](tabs.png) · [Direct review](deletion.png) |

The [read-only audit](postcheck.sql) found one suspended identity retained for safety, one restricted scam report, one reconciled receipt and one reconciliation event. All five simulated processors acknowledged removal. No member sessions, permissions, profiles, interviews, turns, facts, report runs, report sections or simulated processor handles remained for A. This test did not contact any external processor.

## Original usability findings

- **Keyboard.** Toggling the software keyboard on after focusing the field initially put Safari’s toolbar over Send. A swipe exposed it. After rotation and refocus, the field and Send were visible together and the tap succeeded. The landscape keyboard took up most of the screen. Repeat on physical devices with large text before closing this issue.
- **Correction controls.** [Revise and Cancel](preview-change.png) appear joined below the confirmation button. Separate the touch targets and recheck them at large text sizes. The primary confirmation worked.
- **Scope.** The app dates in the screenshots use the synthetic fixture clock. The test did not evaluate actual speech, VoiceOver, TalkBack, unaided comprehension or physical devices. The [human protocol](../acceptance/human.md) remains unsigned. Enrollment stays closed.

## Original run provenance

The test used a clean archive of [dc3036a](https://github.com/caglarsubas/shero/commit/dc3036aa74b065fbdb74ceba0ee6f1346a98db9f) and production build `02bA7RkKA3gFk1kBx0gMN`. The initial launcher could not find the old standalone Simulator app. Only the [test launcher](../../../../../tests/ios.ts) changed in the test copy to open Device Hub on this Xcode installation. Application code, worker, schema, dependencies and all five assertions were unchanged.

All 13 original PNGs are unmodified 1206 × 2622 captures. Only `preview.png` is a reduced contact sheet. Here `deletion.png` shows the final signed-out direct visit.

## Current seven-step rehearsal

**Historical M5 procedure.** The [M6 run](../../m6/README.md#ios-simulator) added progress, introduction preview and photo guidance. The [M7 runner](../../m7/README.md#ios-simulator) also checks permissions and withdrawal. Use the [25 M10 checks](../../m10/README.md#ios-simulator) with the current runner.

Follow [mobile setup](../../../../../README.md#ios-simulator) with PostgreSQL running and a single iPhone named **Shero UAT**. Run `pnpm test:ios` in an interactive terminal. Select the booted phone in Device Hub. Use the fictional input printed at each prompt. Type `pass` only after verifying the screen, with just the test visible.

1. **Interview.** Redeem the invitation as A and complete the adult DC fixture checks. Focus **Your answer**, then choose **Device → Keyboard → Toggle Software Keyboard** to show the keyboard. Enter the draft. Check that the draft and **Send answer** clear the toolbar without scrolling or refocusing.
2. **Reflection.** Tap **Send answer** once with the keyboard open. Verify the saved answer, opt in to the private reflection, finish and wait for the ready notice.
3. **Return.** Background Safari and reopen it. For the two-server test, visit [the running demo](http://127.0.0.1:3210/join) in a second tab. Wait until it loads. Return to the original tab or open [the test review](http://127.0.0.1:33215/review). Wait at least 12 seconds for a report refresh, then reload. Verify member A and the ready reflection. Stop if asked to sign in again. Without the demo this step only covers resuming and reloading.
4. **Preview.** Preview the change from 20 to 30 minutes. **Revise** must preserve the draft. With the keyboard open, check that **Preview changes** is visible above the toolbar and opens on one tap. Use **Cancel** to return to the unchanged 20-minute limit. Reopen and preview the change. Check that both actions are distinct and visible without scrolling. Leave this preview open for the checkpoint.
5. **Save.** Confirm the change, reload Safari and check for a single 30-minute travel limit.
6. **Incident.** Verify the pause on Home. Use **Help → Safety Center** to save a fictional Scam report and check its receipt.
7. **Deletion.** Reopen `/review`, go to **About me** and delete the disposable account. Verify the welcome screen. Try Back and request `/review` directly. Neither should expose the private profile.

The runner saves seven captures, including `return.png`, and a completion receipt under `.local/ios/<run>/`. It checks the same live session and one sign-in through step 6, then zero member sessions. The [receipt](../session-retest/ios-run.json) contains counts only for these checks. Save extra screens with `xcrun simctl io "$UDID" screenshot <filename>.png` using the dedicated simulator’s ID. Before resetting the test slot, run the following from the repository root. Expect one JSON row matching [the recorded counts](postcheck.json).

```sh
docker compose exec -T db psql -X -qAt -v ON_ERROR_STOP=1 -U shero -d shero_test_ios \
  < resources/docs/validation/m5/ios/postcheck.sql
```
