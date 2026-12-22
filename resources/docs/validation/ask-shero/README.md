# Ask Shero · One request across journeys

22 December 2026 · EXT-18 · CAP-214 · Partial locally · Build `PSHPRNLHKXNMVxmEVHEGo`

[Journey gallery](index.html) · [Test record](verification.txt) · [Workbook](workbook.txt) · [Chromium](chromium.json) · [WebKit](webkit.json) · [Finish benchmark](finish.json) · [Source checksums](sources.sha256) · [Evidence checksums](evidence.sha256)

A member can ask a question from the task they are already doing. The app resolves a limited set of requests with local rules. It uses the same permissions, current records and protected controls as direct navigation. Public questions need no account lookup. The adapter has no access to chat, command tools or staff data. The authenticated resolver checks the session and applicable member and pair locks. It records neither the question nor a command receipt. Only the member can approve a change through an existing service.

## Try it

1. Follow the [local setup](../../../../README.md) with fictional fixtures. On Join, open **Ask Shero** and ask “Can I join in DC?” Close the answer. No enrollment has started.
2. Start a test interview. Type an answer and leave it unsent. Ask “Where did I stop?” Close the panel with Escape or Back. The original answer should still be there. **Local session** lets you turn off Ask Shero in this tab.
3. Finish a fictional interview that includes “I run on Saturdays.” From Home ask “What would someone see about my running?” Inspect the audience, current wording and separate matching status. With both uses off, preview the suggestion, then cancel. Reopen and approve only the exact sentence. Confirm in the direct portrait and withdraw through the review. Changing a travel limit requires a new matching decision.
4. For all stages including a one-sided plan, active connection, closed introduction and the second member, run the automated fixtures below. Voice requires a permitted fixture, **Start voice** and **Play sample**. No microphone or live model is used.

## What each screenshot proves

The same [fifteen questions](../../Shero_Customer_Journeys.md#ask-shero-across-journeys) drive the browser and phone runners. Each row links to the comparison across screens. Unavailable states are deliberate.

| Journey | Tested response | Boundary |
|---|---|---|
| [J01](index.html#J01) | DC eligibility and invitation | No intake starts. |
| [J02](index.html#J02) | Next setup check | Account and verification inputs stay in the protected form. |
| [J03](index.html#J03) | Latest saved interview question | Previous answers stay private. An interrupted draft stays in place. |
| [J04](index.html#J04) | Current portrait wording, audience and two independent deadlines | No raw quote, source marker or assumption about earlier delivery. [Explicit voice](index.html#J04-voice) repeats the lookup in a fresh fixture. |
| [J05](index.html#J05) | Search status and next review when scheduled | No change to readiness, place in line or delivery state. |
| [J06](index.html#J06) | Reasons from the current delivered card | No new disclosure. [After closure](index.html#J06-closed), no card or reasons. |
| [J07](index.html#J07) | Private editable opener | A closed card supplies no interest, so the opener is neutral. Transfer requires an empty, current chat and a member action. No chat import or send. |
| [J08](index.html#J08) | Private DC time and area draft | No plan is written. The direct flow still requires agreement from both people. |
| [J09](index.html#J09) | Trusted plan sharing unavailable | No recipient, expiry or revoke control is invented. |
| [J10](index.html#J10) | Venue preference status | This fixture has no prior preference. Only an existing preference can be adjusted inline. Partner criteria stay separate. |
| [J11](index.html#J11) | Effects of pausing | The member decides through the direct control. |
| [J12](index.html#J12) | Friend invitations unavailable | No portrait or invitation is sent. |
| [J13](index.html#J13) | Direct safety and help options, also [after closure](index.html#J13-closed) | Evidence stays in the protected form. |
| [J14](index.html#J14) | Disclosure history | Current permissions and withdrawals remain separate. |
| [J15](index.html#J15) | Free pilot | Billing is disabled. |

## Authorization and recovery

The [acceptance cases](../../Shero_Acceptance_Tests.md#ext-18--ask-shero-in-place) also exercise changes outside the read-only comparison.

- **EXT-18a and b.** Check the authorized projection with matching and sharing off, on, expired or open-ended. [Clarify the detail](browser/clarify.png), then [correct travel](browser/travel.png) from 30 to 20 minutes. A task switch discards delayed results.
- **EXT-18c.** A general yes has no effect. [Preview](browser/exact.png), edit the suggested punctuation and [approve](browser/approved.png) with matching off. Verify one stored outcome even after a lost response. Retry of the original service key is tested separately. The UI reads back uncertain state once and never resubmits a disclosure automatically.
- **EXT-18d.** Foreign references, changed revisions, blocking and expired grants invalidate the old scope. The browser uses elapsed time from before the request so time in transit cannot extend a preview. A delayed-response regression failed before that correction. Offline access clears the old result and shows an [unknown state](browser/unknown.png). On return, read again before acting.
- **EXT-18e.** Voice denial leaves typing available. Closing, browser Back, [interruption](browser/interrupted.png) and turning the assistant off preserve direct recovery paths. Check [200% text at opening](browser/large-320-opening.png) and [the decision](browser/large-320-decision.png). The [browser supplement](index.html#browser) includes widths 320, 390, 749 and 844. [Safari typing](ios/keyboard.png) shows the focused field and accessory bar.
- **EXT-18f.** Before and after each fixture stage, compare authorized projections for the relevant members and counts of commands, consent events, decisions, messages, disclosures, safety reports and queued effects. Only then exercise the direct path. These checks found no unintended changes. Identity setup for each fixture is outside the comparison.

## Interpreting the comparison

Both browser engines recorded 18 responses with zero intermediate menus, follow-up questions or approvals for the clear scripted requests. A text request took three actions including opening, entering text once and submitting. Simulated voice took four. Direct J04 took four. J14 tied at three. J08 took three to display the assisted draft while the four direct actions included selecting a day. Some direct answers were already visible. Closed or unavailable paths measure the gate only. Counts exclude login and closing the result. These are scripted browser observations. Safari explicitly taps the field. There is no measured general speed advantage or participant acceptance result.

## Running the checks

Use [local setup](../../../../README.md) and marked disposable test databases. Run `pnpm build` once. Run `pnpm test tests/ask.test.ts`, `pnpm test:e2e tests/browser/ask*.spec.ts` and `pnpm test:e2e --browser=webkit tests/browser/ask*.spec.ts`. See [the check record](verification.txt) for the wider suite and [device setup](../m16/README.md#device-runs) for the dedicated simulators and authorized handset. Serialize the Android runs. Select the emulator explicitly for the emulator run. Use the physical posture named by each guarded handset command, without a device override.

| Target | Command | Result |
|---|---|---|
| iPhone 17 Pro Simulator · iOS 27.3 Safari · 402 × 874 XCUI points | `pnpm test:rotation --ask` | [18 checks and 19 frames](ios/run.json) |
| Pixel 7 emulator · Android 16 WebView · 412 × 839 | `pnpm test:fold --ask-avd` | [18 checks](pixel/run.json) |
| Galaxy Z Fold7 inner · Android 17 WebView · 749 × 750 | `pnpm test:fold --ask-inner` | [18 checks](inner/run.json) |
| Galaxy Z Fold7 cover · Android 17 WebView · 411 × 869 | `pnpm test:fold --ask-cover` | [18 checks](cover/run.json) |

The iOS dimensions describe the native web view. Android sizes are in CSS pixels. The physical captures are Shero-only WebView images in separate manual postures. No override was active. The runner checked temporary app removal and port cleanup after each run. The comparison contains 60 primary frames and 12 extra cases, plus the separate Safari input frame and 15 supplementary browser captures.

## Remaining work and rollback

The English intent vocabulary and editable wording variants are limited. There is no live AI, arbitrary voice transcription, external integration, paid activity or enrollment. Full software keyboard clearance, VoiceOver, TalkBack, an uninterrupted hinge transition, participant comprehension and broader language accuracy remain unverified. A later rollout needs those checks and separate approval. Direct paths remain available with the panel off. To roll back this change, restore the prior web client and server together. No new schema or background worker was introduced. Preserve every confirmed choice.
