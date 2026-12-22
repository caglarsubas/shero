# S04 · Fold7 sharing preview

**22 December 2026 · J04 · P0-05 · CAP-016 and CAP-082 · Synthetic test accounts**

[Four screens](preview.png) · [Physical before and after](compare.png) · [200% text](large.png) · [Conditional matching](joint.png) · [Full gallery](index.html) · [Verification](verification.txt)

## What the member sees

**Inner screen.** The old [preview](../s04-follow-up/inner/preview.png) left the dark opener directly below the dialog. It looked like another decision. The [new preview](inner/preview.png) centers the dialog and temporarily hides the opener without moving the underlying page. A 64 px clearance remains below the decisions on the tested layouts. Close stays available while the disclosure scrolls. After dismissal, keyboard focus returns to the original control.

**Cover screen.** The [old deadline](../s04-follow-up/cover/preview.png) split the time between “11:00” and “AM DC”. The [updated deadline](cover/preview.png) keeps “11:00 AM DC” together. The change applies to the shared formatter for matching and sharing. A cutoff at midnight still displays the last permitted DC day. The grant, expiry and authorization rules are unchanged.

## One app build on four screens

All four receipts report `laMRV6j2UO1jJeq4Sgc8t`. The test app came from a single local production build on `e85e274` plus the [listed changes](sources.sha256). The two earlier physical captures shown for comparison belong to `rUJocP_tjCSzs1X-iSZQx`. They are excluded from the new results.

| Target | Runner | Preview | After Cancel | After approval, before scrolling |
|---|---|---|---|---|
| iPhone 17 Pro Simulator · iOS 27.3 Safari | [11/11](ios/run.json) | [Preview](ios/preview.png) | [Cancel](ios/cancel.png) | [Result](ios/approved-focus.png) |
| Pixel 7 emulator · Android 16 WebView · 412 × 839 | [13/13](pixel/run.json) | [Preview](pixel/preview.png) | [Cancel](pixel/cancel.png) | [Result](pixel/approved-focus.png) |
| Galaxy Z Fold7 cover · Android 17 · 411 × 869 | [13/13](cover/run.json) | [Preview](cover/preview.png) | [Cancel](cover/cancel.png) | [Result](cover/approved-focus.png) |
| Galaxy Z Fold7 inner · Android 17 · 749 × 750 | [13/13](inner/run.json) | [Preview](inner/preview.png) | [Cancel](inner/cancel.png) | [Result](inner/approved-focus.png) |

The [shared journey](../../../../tests/exact-review-journey.ts) starts with “I run on Saturdays.” and the report worker stopped. Preview and Cancel made zero profile writes. Approval saved “I enjoy weekend runs” once with matching off. The authorized portrait excluded the day and private photo. Withdrawal removed the line. A subsequent matching draft survived another preview and cancellation. The [Android runner](../../../../tests/fold/exact-review.ts) also measured the time as one visible text rectangle and checked that the button behind the dialog was hidden. The two additional assertions account for the different counts. The Safari frame was inspected visually for both refinements.

All Android captures had zero horizontal overflow. The physical device reported OPENED and CLOSED in separate runs with no override. Only the temporary app’s WebView was captured. After each run the test package and USB reverse route were absent, the forward list matched the pre-run list and the active marker was gone. All 40 screen captures and four receipts matched the runner output byte for byte.

## Enlarged text and recovery

[Browser tests](../../../../tests/browser/exact-wording.spec.ts) exercise both disclosure paths across 14 viewport and text combinations in Chromium and WebKit. The browser captures below use Chromium at the actual Fold7 CSS dimensions. They do not require changing the phone’s accessibility settings.

| At 200% text | Open | Decisions | Conditional reason | Matching decision |
|---|---|---|---|---|
| Cover | [Words](browser/s04-411x869-2x.png) | [Actions](browser/s04-411x869-2x-decision.png) | [Difference](browser/s04-411x869-2x-joint-difference.png) | [Actions](browser/s04-411x869-2x-joint-decision.png) |
| Inner | [Words](browser/s04-749x750-2x.png) | [Actions](browser/s04-749x750-2x-decision.png) | [Difference](browser/s04-749x750-2x-joint-difference.png) | [Actions](browser/s04-749x750-2x-joint-decision.png) |

At both text sizes the tests check the opener’s computed visibility, line geometry, center position on the inner screen, readable paragraphs, final consequence, 52 px targets and at least 12 px separation. Scrolling, browser Back and Cancel grant no permission. Changing a detail and interrupted writes remain covered by the exact-wording suite.

## Checks and reproduction

- The two expanded disclosure cases failed on the original app. All 21 focused checks then passed. They are included in the 238 Chromium cases. All 100 selected WebKit cases passed.
- [Six WebKit acceptance steps](uat-webkit.json), [contrast](uat-contrast.json) and [ten automated accessibility states](accessibility.json) passed. The scanner records its engine and timestamp without a build field. [With the worker stopped](benchmark.json), 30/30 reviews opened on time and all reports stayed queued. Local p90 was 29.5 ms.
- Build, typecheck, lint, scoped Prettier, offline Android guard tests, workbook compilation and 55 dashboard tests passed. The first isolated typecheck lacked the matching research fixtures. Restoring the tracked JSON files resolved that setup error.
- All 414 application tests in 57 files passed in a separate run. The broader suite including matching research passed 795 tests in 120 files.
- The [workbook check](workbook.txt) covers both the 213-capability, 68-rank baseline on main and the concurrent Revision 5 copy with 214 capabilities and 69 ranks. Only CAP-016 and CAP-082 changed for this fix. Both remain built locally. The local copy also retains the separately planned EXT-18 at rank 14. Its J04 total is 10 of 17 built locally, compared with 10 of 16 on the earlier baseline.

Follow [local setup](../../../../README.md#start) with a dedicated test database. Run the [recorded commands](verification.txt) against one build. Run the USB commands only with the authorized handset unlocked on the requested panel. From the repository root run `shasum -a 256 -c resources/docs/validation/s04-fold/sources.sha256`. In this folder run `shasum -a 256 -c evidence.sha256`.

[Previous draft and date checks](../s04-follow-up/README.md) · [Original S04 permission matrix](../s04-review/README.md)

Continuous folding, TalkBack, VoiceOver and human usability were outside this check. The application remains a local rehearsal with deterministic providers and enrollment closed.
