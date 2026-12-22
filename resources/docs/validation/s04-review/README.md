# S04 · Private review and exact sharing

**21–22 December 2026 · J03 → J04 → J05 and J06 · Local synthetic verification**

[Gallery](index.html) · [Before and after](comparison.png) · [Approval positions](approval.png) · [Changed files](files.md) · [Test results](verification.txt) · [Workbook checks](workbook.txt)

## What changed

1. **Read the sentence before deciding.** The preview starts with the exact sentence and who may see it. The title, explanation, deadline, any conditional reason, consequence and decisions share one scrolling surface. Close stays within reach. At double text, compare the [opening](browser/s04-320x568-2x.png), [conditional reason](browser/s04-320x568-2x-joint-reason.png), [possible difference](browser/s04-320x568-2x-joint-difference.png) and [decision](browser/s04-320x568-2x-joint-decision.png). See the [landscape opening](browser/s04-844x390-2x-joint.png) and [landscape decision](browser/s04-844x390-2x-joint-decision.png). The same paths work with the keyboard. There is no scroll-to-unlock requirement.
2. **Choose each use separately.** Saved matching status, proposed changes, strength and the matching action stay together. An [unsaved choice](browser/s04-matching-draft.png) cannot authorize another use. The [two-order tests](../../../../tests/browser/review-drafts.spec.ts) inspect actual saved values and confirm that saving one use retains the other draft. The drafts are temporary. A page reload reads saved state.
3. **Find the result.** One status message confirms the actual result. Focus returns to the selected detail’s short heading. View portrait stays beside the message. Both active uses show the earlier of the chosen end date and the source expiry in Washington, DC. Check the [longer index after approval](browser/s04-indexed-saved.png) and [after withdrawal](browser/s04-indexed-withdrawn.png). The member can still open a source directly.
4. **Check what is shared.** The [approved sentence](browser/s04-portrait-words.png) comes first when there are no pictures. Back to my choices returns focus. Manage photos stays available. The [photo-only case](browser/s04-portrait-photo.png) displays the approved illustration when there are no sentences. Correcting a limit now explains what saving will do before the member confirms.

## Same-build phone checks

Both runners used **ekZhRxsMbp08R-RKzLFWE** from one compiled app. The original M24 comparison uses the earlier, matched baseline `n--j2X-w5BUE-lA7SUihY`. The baseline includes the shared orbital wordmark. All fixtures are fictional.

| Target | Before | Current | Interaction |
|---|---|---|---|
| iPhone 17 Pro Simulator, iOS 27.3 | [3/3](ios/before.json) | [9/9](ios/run.json) | XCTest drove Safari. Both disclosure decisions were hittable above the toolbar. |
| Pixel 7 emulator, Android 16 API 36 | [3/3](pixel/before.json) | [9/9](pixel/run.json) | The WebView fit 412 × 839 CSS pixels with no horizontal overflow. The temporary test host and port mappings were removed. |

| Moment | iPhone Safari | Pixel WebView |
|---|---|---|
| Approval, before the driver scrolls | [Immediate](ios/approved-focus.png) | [Immediate](pixel/approved-focus.png) |
| After the driver returns to the top | [Top](ios/approved.png) | [Top](pixel/approved.png) |
| Authorized portrait | [Wording](ios/portrait.png) | [Wording](pixel/portrait.png) |
| Sharing withdrawn | [Private](ios/withdrawn.png) | [Private](pixel/withdrawn.png) |
| Unsaved matching edit | [Draft](ios/matching-draft.png) | [Draft](pixel/matching-draft.png) |

The [fixture](../../../../tests/exact-review-journey.ts) finished a synthetic interview through the service with the report worker stopped. The phone tests started at sign-in and opened review. The browser tests also exercised Finish. Cancel made zero profile writes. Approving made exactly one and kept matching off. The portrait contained only the approved weekend sentence. A separate withdrawal removed that line. Ticking the matching box made no third write.


## What the recipient received

Fictional A said “I run on Saturdays.” D independently approved a running detail. An independently shared relationship goal kept the pair eligible. The [two-member tests](../../../../tests/browser/private-recipient.spec.ts) compared the recipient response, rendered content and accessible names with the authorized offer card. The [owner tests](../../../../tests/browser/exact-wording.spec.ts) ran both approval orders and both withdrawal orders.

| Matching | Portrait | Verified outcome for running |
|---|---|---|
| Off | Off | No private use, portrait line or joint reason. Preview, Cancel, Close, Escape, Back and changing detail made no grant. |
| On | Off | Matching could use the preference privately. No recipient line or joint reason. |
| Off | On | Only “I enjoy weekend runs” appeared. Neither the exact day nor a joint reason appeared. |
| On | On | Both members qualified for “You both enjoy weekend runs.” The [matching-first](browser/s04-matching-conditional.png) and [portrait-first](browser/s04-portrait-conditional.png) previews also explained the possible schedule difference. |

The owner’s generic portrait reads `me/profile/portrait`. The specific offer uses its authorized `own_card`. A corrected [30-minute limit](browser/s04-correction.png) became [20 minutes with both uses off](browser/s04-corrected.png). The owner reconfirmed matching and saw the [updated private check](browser/s04-offer-owner.png). The [recipient](browser/s04-recipient.png) saw their own 45-minute check. The owner’s original quote, Saturday, route, travel values, unshared photo and private reflection stayed out of the recipient’s content. Withdrawing sharing [closed the offer](browser/s04-recipient-closed.png). A stale acceptance returned 409.

## Expiry and recovery

- The UI sends the saved purposes and expected revision. The server checks source and grant deadlines again after lock waits. The [service tests](../../../../tests/exact-sharing.test.ts) cover the midnight boundary, exact text, wrong owner, travel, grant history and stale restoration. Existing matching evidence uses the sharing endpoint. A matching-only confirmation preserves the existing portrait deadline.
- After a [second-tab withdrawal](browser/s04-second-tab.png) or [expiry without a revision change](browser/s04-expired.png), the old decision disappears. Offline and return checks mask the view while fetching the current state. WebKit reloads the stale review explicitly even when its previous URL included a fragment.
- A double activation with a lost response issued one write and a single reconciliation read. Both [committed](browser/s04-uncertain-on.png) and [uncommitted](browser/s04-uncertain-off.png) outcomes show the actual current uses without claiming a confirmed save. There is no automatic disclosure retry.
- Reviewed compact [320 × 568](browser/s04-320x568-1x.png), [320 × 667](browser/s04-320x667-1x.png), [390 × 844](browser/s04-390x844-1x.png), [412 × 915](browser/s04-412x915-1x.png), [landscape](browser/s04-844x390-1x.png) and [768 × 850](browser/s04-768x850-1x.png) layouts. At double text on [320 × 568](browser/s04-320x568-2x.png), [320 × 667](browser/s04-320x667-2x.png) and [390 × 844](browser/s04-390x844-2x.png), the title, disclosure and actions scroll together. The close control remains visible. Both decisions were hit-tested, at least 52 px with at least 12 px between them, clear of the reserved browser area. No horizontal overflow.


## Verification and reproduction

**Same-build results.** All 414 service tests passed. All 231 distinct Chromium cases and 93 targeted WebKit cases passed with reruns. The 26 focused Chromium repeats and three consecutive travel-correction checks passed. Both simulator receipts show 9/9. Build, TypeScript, lint and scoped formatting passed. The six WebKit acceptance steps, contrast check and keyboard checks passed. Axe reported zero violations in ten app states. The gallery passed 52 responsive layouts and eight axe scans across Chromium and WebKit.

**Finish while the worker is stopped.** All 30 reports stayed queued. All 30 private reviews were on time, with a 67.2 ms service time at the 90th percentile. The local benchmark uses synthetic data. Its timings do not predict live performance.

[Keyboard and axe checks](accessibility.json) · [WebKit acceptance](uat-webkit.json) · [Contrast](uat-contrast.json) · [Finish benchmark](benchmark.json) · [Source checksums](sources.sha256) · [Evidence checksums](evidence.sha256)

The [test record](verification.txt) lists commands and individual browser results. The phone checks used one production build on loopback. The full browser suite ran in three Chromium groups with one worker and a dedicated test database per group. The focused WebKit run also covered account access, audience, reason review, sharing access, memory, matching, preferences, source dates, expired requirements, touch targets, resumable offers and proposals. Each focused repeat is counted only once in the corresponding browser total.

Follow [Start](../../../../README.md#start) and the [device prerequisites](../m15/README.md#device-runners) with dedicated test databases. The baseline runner flags are `--review-before` and `--review-before-avd` against the M24 baseline and its capture harness. For the current app use these commands.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
pnpm test:e2e --browser=webkit tests/browser/{account-access,audience,reason-review,sharing-access,memory,matching-choices,preference-review,source-dates,expired-requirement,touch-comfort,proposal-resume,proposals,exact-wording,review-result,review-drafts,private-recipient,rich-report,essentials,essentials-touch,journey,next-step}.spec.ts
pnpm test:acceptance
pnpm benchmark:finish
pnpm test:rotation --review
pnpm test:fold --review-avd
```

## Issues found and limits

- The original M24 comparison failed at the missing preview action. The next design check reproduced missing conditional deadline copy and an offscreen portrait action. Tests now check the active heading, one result, effective date and reachable action before scrolling. The compact preview includes line-by-line visibility checks and button hit tests. Safari measured a 14-point gap between the two 52-point decisions.
- The phone pilot exposed an edit with no nearby matching save action. The revised control follows the draft. An invalid matching date cannot block the separate sharing date. Closing or leaving a preview, including browser Back, cannot make a grant.
- An earlier Safari attempt timed out opening review. Relaunching Safari on the dedicated simulator and running all three cases again passed on the same build. The first parallel Chromium attempt had nine failures, including a failed current-status read during an indexed portrait check. The affected browser cases were exercised again on the corrected build.
- A focused repeat exposed a race when the editor tried to restore focus before the corrected row was mounted. Focus now waits for the row to render. WebKit then measured only 57 CSS pixels below Revise and Cancel. Removing a redundant paragraph for a single travel change kept the specific approval warning and increased clearance to 156 pixels on a 393 × 659 viewport. The 80-pixel test threshold is unchanged.
- One overlapping test launch could not bind its loopback port. Running the suites separately resolved it. On the final build, WebKit timed out waiting for the account-recovery action and the Chromium budget case saw an interrupted navigation. The isolated account file passed 9/9 and the budget case passed 1/1. PostgreSQL logged two deadlocks in the mobile test database around that navigation. Their connection to the interruption is unconfirmed. The timeout limits stayed unchanged. Every case ran.
- This is local evidence using fictional interviews, a synthetic illustration and deterministic providers. Enrollment stayed closed. The run excluded external providers, real photos, live members, human usability panels, physical Fold7 testing, screen reader trials and deployment. Browser text scaling is separate from device accessibility settings.

## Earlier evidence for these capabilities

| Capability | Previous record |
|---|---|
| CAP-009 · Immediate review | [M20 private report and immediate review](../m20/README.md) |
| CAP-012 · Corrections and removal | [Original correction checks](https://github.com/caglarsubas/shero/blob/7ad306a2e6130b6cb880760e0f2fd51424a87881/resources/docs/BUILD_STATUS.md?plain=1#L134) |
| CAP-015 · Matching permissions | [Private matching choices](https://github.com/caglarsubas/shero/blob/7ad306a2e6130b6cb880760e0f2fd51424a87881/resources/docs/BUILD_STATUS.md?plain=1#L523) |
| CAP-016 · Introduction preview | [Portrait preview](https://github.com/caglarsubas/shero/blob/7ad306a2e6130b6cb880760e0f2fd51424a87881/resources/docs/BUILD_STATUS.md?plain=1#L574) |
| CAP-082 · Time limits by purpose | [M17 end dates and expiry](../m17/README.md) |
