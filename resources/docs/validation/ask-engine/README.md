# Ask Shero · Local LLM Engine and draft handoff

22 December 2026 · EXT-18 · CAP-214 · Partial locally · Build `ZWTYDCVyuUvDUjIWzkeze`

[Four-screen gallery](index.html) · [Physical Fold7](fold7.html) · [Verification](verification.txt) · [Local model](engine.json) · [Workbook checks](workbook.txt) · [Earlier rehearsal](../ask-shero/README.md) · [Design review](../../mobile-design/assistant/review/README.md)

## What changed

| From Ask Shero | What the member can do | What remains protected |
|---|---|---|
| [J07 · Use as a draft](chat.png) | Edit the private opener on Home or in chat and move it into the same active conversation. | A current empty composer is required. Existing text stays intact. Busy or unavailable states have separate guidance. The member sends manually. |
| [J08 · Review availability](availability.png) | Check Thursday, February 11, 6–8 pm and Central DC alongside earlier selections. [J11](browser/pause.png) takes the member to the pause control. | A changed revision, invalid option or existing edit stops a conflicting transfer. Saving and mutual agreement remain separate. |
| [J04 · Exact wording](approval.png) | Read the sentence, audience, reason for the cutoff, matching status and effect on a pending introduction. “Add a final period” identifies the edit. | The paired controls follow the consequences. Closing and typing grant nothing. [Explicit approval](keyboard/approved.png) leaves matching off. [Current permissions](sharing.png) can have different deadlines. |
| [J06 · Closed introduction](closed.png) | Return to Home when an introduction is unavailable. | J06–J08 omit unavailable destinations. [Reporting after closure](index.html#J13-closed) stays available. |

The only cross-screen draft is a one-use transfer in this tab for up to ten seconds. The destination checks the session and connection. Back, interruption, offline state or a changed account discard a pending transfer. A draft never goes into a URL or persistent browser storage.

## Local engine

Follow [local setup](../../../../README.md) with fictional members. Configure `LLM_PROVIDER_BASE_URL`, `LLM_PROVIDER_MODEL` and `LLM_PROVIDER_API_KEY` together in the ignored root `.env`. Use the local service's HTTP loopback address ending in `/v1`. Start or restart `pnpm dev`. From Home, ask “Could folks tell that I jog?” after completing an interview with a running detail. Look for **Local LLM · rehearsal**. To disable model routing, restart with `SHERO_ASK_ENGINE=0 pnpm dev`. No database change is required.

The browser calls Shero. The server checks access before sending a short eligible request and a fixed classification instruction to the local engine's chat completions endpoint. It adds no profile, conversation, source answers, evidence, session identifiers or drafts. The model returns one intent. Shero checks the label against the request, rechecks permissions after inference and renders its own current data. The classifier cannot select a recipient, supply a URL, generate member-facing copy or authorize an action.

A separate development startup check used seeded fictional member J and the root `.env` with no provider environment exports. “When might I get an update?” reached J05 through the engine. Restarting with `SHERO_ASK_ENGINE=0` left that paraphrase unrecognized by the local rules. Neither case proposed a write.

The [adapter](../../../../packages/providers/ask-engine.ts) rejects redirects, tool calls, ungrounded labels and malformed responses. It limits the response to 16 KiB and the call to 4.5 seconds. Missing configuration, unsupported language and outages leave local rules and direct controls available. Corrections, protected actions, approval and permission refresh use the existing service paths.

[Five synthetic paraphrases](engine.json) outside the original rules reached J04, J05, J06, J07 and J11 through the authenticated engine. J06 and J07 returned unavailable in this fixture. The browser made zero off-origin requests during the questions, the profile was unchanged and the repeated permission check ran locally. [Example](browser/engine.png).

## Reproduce the checks

Use a disposable Shero test database and one `pnpm build`. Run the deterministic suites without engine opt-in. The [test record](verification.txt) includes the wider regression commands.

```sh
pnpm test tests/ask.test.ts tests/ask-engine.test.ts
pnpm test:e2e tests/browser/ask*.spec.ts
pnpm test:e2e --browser=webkit tests/browser/ask*.spec.ts
```

For the local engine checks, enable the test harness explicitly. The test server reads the ignored file at runtime. Run each mobile command separately with the corresponding dedicated target ready.

```sh
export SHERO_ASK_ENGINE=1
export SHERO_ASK_ENV_FILE="$PWD/.env"
SHERO_RUNTIME=test SHERO_TEST_SLOT=asklive pnpm exec tsx tests/ask-live.ts
```

| Target | Engine-enabled command | Checks |
|---|---|---|
| iPhone 17 Pro Simulator · iOS 27.3 Safari · 402 × 874 points | `pnpm test:rotation --ask` | [19/19](ios/run.json) |
| Pixel 7 emulator · Android 16 WebView · 412 × 839 CSS pixels | `pnpm test:fold --ask-avd` | [19/19](pixel/run.json) |
| Galaxy Z Fold7 cover · Android 17 WebView · 411 × 869 CSS pixels | `pnpm test:fold --ask-cover` | [19/19](cover/run.json) |
| Galaxy Z Fold7 inner · Android 17 WebView · 749 × 750 CSS pixels | `pnpm test:fold --ask-inner` | [19/19](inner/run.json) |

Each run verified 11 local model results and exercised all 15 journeys with fictional data. The Fold7 ran Shero's temporary WebView in separate, manually selected postures. There was no override or horizontal overflow. Only the app was captured. The runner verified removal of the temporary app and port mappings after each run.

**Fold7 follow-up.** The original waits ended with the cover locked. Once the owner unlocked the phone, both guarded runs completed on the unchanged [implementation](https://github.com/caglarsubas/shero/commit/4a49d8d19e9ebab34ae81f0ccddadccb4d0b3e4c). The simulator receipts and frames are from that same build. The [physical gallery](fold7.html) pairs all 21 captures from each panel.

- [J04 · Sharing preview](fold7-approval.png) shows the sentence, cutoff, separate matching status and both controls together. [Saved permissions](fold7-sharing.png) show both independent deadlines.
- [J07 · Edited opener](fold7-chat.png) arrived in the empty composer without sending. With focus in the [inner-screen draft](inner/J07-unsent.png), the viewport shrank to 749 × 428 CSS pixels. The Send label is legible but its lower button edge is clipped. The transfer passed. Check full control clearance in the next design review. Neither run tapped Send.
- [J08 · Availability](fold7-availability.png) shows the Thursday evening and Central DC selection as unsaved. [J06 · Closed introduction](fold7-closed.png) offers a safe return to Home.

These were two separate panel runs. Neither tests continuous folding, TalkBack or a physical iPhone.

[Pixel software keyboard](keyboard/run.json) · `SHERO_RUNTIME=test SHERO_TEST_SLOT=ios pnpm exec tsx tests/android/ask-keyboard.ts` on the dedicated Shero Pixel emulator with its UAT host. The visible height changed from 839 to 527 CSS pixels. [Typing](keyboard/keyboard.png), [reopening](keyboard/keyboard-reopened.png) and [Back](keyboard/preview-restored.png) kept both decisions reachable. Dismissal made no writes. The explicit tap approved only the displayed wording. [Safari focus](ios/keyboard.png) shows the input accessory. A full iOS keyboard was not verified.

## Separate browser viewport checks

[Browser sizes gallery](viewports/index.html) · [411 × 869](viewports/411/run.json) · [749 × 750](viewports/749/run.json)

Chromium passed 19/19 checks at each size on the same build, including the edited opener, unsaved availability, exact sharing, closed card and 11 model results. These are CSS viewports only. They cannot verify Samsung WebView, keyboard behavior, posture or device cleanup. To reproduce, keep the test engine opt-in above, stop any rotation test and run `SHERO_RUNTIME=test SHERO_TEST_SLOT=rotation pnpm exec tsx tests/ask-viewports.ts`. This reuses the fixtures without connecting to a device.

## Interpreting the results

[Chromium](chromium.json) and [WebKit](webkit.json) compare answers with direct controls. J04 used three typed actions versus four direct actions. For J08, compare the same **unsaved form** with all four selections, not the earlier in-panel answer. Both [Chromium](handoff-chromium.json) and [WebKit](handoff-webkit.json) counted six assisted actions and five direct actions, zero confirmations and unchanged server state. This path still takes one extra action.

The [200% opening](browser/large-320-opening.png) and [decision](browser/large-320-decision.png) show the short-screen scroll path. Additional cases cover [interruption](browser/interrupted.png), [clarification](browser/clarify.png), [offline recovery](browser/unknown.png) and [travel](browser/travel.png). An earlier Safari run showed that the composer clipped the lower button border. The final checks include a shorter viewport and a separate native clearance assertion.

The model supports a limited English vocabulary. Voice is an explicitly activated simulation. J09 and J12 remain unavailable and J10 depends on an existing preference. No real members, remote inference, paid activity, enrollment or deployment were involved. VoiceOver, TalkBack, a continuous hinge transition, production suitability and human usability sign-off remain open.

[Finish benchmark](finish.json) · [Source checksums](sources.sha256) · [Evidence checksums](evidence.sha256)
