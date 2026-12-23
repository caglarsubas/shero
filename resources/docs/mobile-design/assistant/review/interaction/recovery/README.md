# Travel limits and speech recovery on the Fold7

**Visual design sign-off granted** for these interactions on the physical Fold7 cover and inner screen. Both used build `AxhIZpoPkzEON3x9tevXF` from [implementation `2e7cc29cf71988f4097cef0d7d164fb5f635588a`](https://github.com/caglarsubas/shero/commit/2e7cc29cf71988f4097cef0d7d164fb5f635588a). Reviewed on 23 December 2026. No remaining design blocker in this scope.

[Compare all 24 screen pairs](index.html) · [Ask Shero prototype](../../../index.html) · [Recorded results](results.json) · [Developer’s device evidence](../../../../../validation/travel-unchanged/README.md)

## What changed for the member

- **Repeating 30 minutes leaves matching alone.** The [prototype](comparison/prototype.png) checks for an unchanged value [on Save](../../../experience.js#L2322). The earlier app offered [a checked 30 → 30 change](comparison/voice-preview.png) and [a redundant Save in Ask](comparison/ask-same0.png). The final design answers immediately, one action sooner. It shows the current value, Edit and Cancel. [Typed](../../../../../validation/travel-unchanged/cover/09b-typed.png) and [played](../../../../../validation/travel-unchanged/inner/09-unchanged.png) inputs agree.
- **The trip stays explicit.** A duration alone prompts [one question](../../../../../validation/travel-unchanged/cover/08-which-trip.png). A [private commute](../../../../../validation/travel-unchanged/inner/12b-settled.png) changes 45 → 20 without affecting the date limit. A [date edit](../../../../../validation/travel-unchanged/cover/16-ask-twenty.png) explains that using 20 minutes for matching needs separate approval. On the phone both edits were canceled. In disposable browser profiles, each deliberate save advanced the revision once and only the date change withdrew date matching.
- **The member resolves a misheard question.** An editable draft preserves [the exact negation](comparison/unsent.png). Ask stays disabled through cosmetic edits. Retry discards the draft and returns to the selector. Type instead starts fresh. Cancel and Escape leave without a lookup. Only [explicit submission of the corrected question](comparison/corrected.png) triggered the intended lookup. No automatic correction or profile write occurred.

The paper background, dark headings and orange focus outline keep the draft distinct from the decision. The narrower screen stacks the date Save button below the secondary actions. The wider screen keeps all three in a row. Both preserve the matching consequence above the decision. The comparison covers journey 04 and its recovery paths.

## Two issues found and fixed during review

1. On `INrm8qx3CI3Gu1MypaHxQ`, reaching the selector after Start voice took 10 extra Tabs in Chromium and 11 in WebKit. Retry took eight. The final build requires zero extra Tabs in both cases. Delaying the permission response did not steal focus from Close, overwrite new typing or reopen a dismissed dialog.
2. On `gX3fnukz5Cw6tIBsVDnuo`, [the open keyboard cut through both labels](../../../../../validation/travel-unchanged/prior-inner/19-edited.png) despite seven successful functional checks. Reducing a focused browser viewport to 749 × 428 reproduced a 28.6 CSS pixel overrun. Direct Review’s Cancel ran 3.0 pixels past the bottom on entry and 8.4 after a retry. The final screenshots and measured hit areas resolve all three. Each transcript action remains 52 CSS pixels high.

| Physical Android 17 WebView                                        | Viewport with keyboard | Cancel clearance on entry / retry | Clearance below Cancel and Ask after editing                              | Checks |
| ------------------------------------------------------------------ | ---------------------- | --------------------------------- | ------------------------------------------------------------------------- | ------ |
| [Cover](../../../../../validation/travel-unchanged/cover/run.json) | 411 × 543              | 62.2 / 54.1 px                    | [48.0 px](../../../../../validation/travel-unchanged/cover/19-edited.png) | 7/7    |
| [Inner](../../../../../validation/travel-unchanged/inner/run.json) | 749 × 428              | 46.6 / 41.2 px                    | [33.4 px](../../../../../validation/travel-unchanged/inner/19-edited.png) | 7/7    |

I inspected all 48 final app-only images from separate runs on the same phone. Android reported the keyboard open for the measured edits. Neither panel used a size override. The controls fit, the focus ring is clear and the recorded hit tests pass. These runs did not exercise folding during an edit.

## Independent interaction checks

**108/108 passed.** The local browser rebuild `U8o0bqxeQxciu_p2ZUvj5` used an isolated database socket and fictional profiles. All 214 files under `apps/web/app` and `packages`, plus 28 public assets, matched the implementation before test database isolation. Controlled classifier responses let the tests trigger failures and withdrawal at a known point. These are separate from AI Intelligence’s 79-case model evaluation.

| Browser exercise                                                               | Cases per layout | Layouts | Passed |
| ------------------------------------------------------------------------------ | ---------------: | ------: | -----: |
| Ask, typed, played, interrupted, private save, date save, matching already off |                7 |       4 |     28 |
| Delayed permission and focus changes                                           |                5 |       4 |     20 |
| Retry for six recognition misses and one typed private-route control           |                7 |       4 |     28 |
| Type instead for the three unclear questions                                   |                3 |       4 |     12 |
| Cancel or Escape, reopen and correct                                           |                3 |       4 |     12 |
| Reduce height after focus for three transcripts and the commute editor         |                4 |       2 |      8 |

The four full browser layouts were Chromium 411 × 869 and 749 × 750, and WebKit 320 × 568 and 402 × 874. The extra two focused layouts reproduced the keyboard heights in the table above. Each corrected transcript produced zero lookups before submission and one on submission. Later follow-ups were checked separately.

| [Original speech misses](../../../../../ai-intelligence/live/README.md) | Interaction after deliberate correction                                                                                                              |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| U07 · D02                                                               | The travel visibility answer supported a subsequent 20-minute date preview.                                                                          |
| U08 · R01                                                               | The running answer preserved the approved wording. “Change that” asked which use. Selecting matching showed only that decision.                      |
| U08 · R07 and R08                                                       | Both the forced outage and the wrong classifier label reached safe examples without disclosure.                                                      |
| U08 · R09                                                               | Withdrawal during classification removed the old wording and sharing deadline. The matching deadline remained. Reusing the old context returned 409. |
| U48 · G3-09                                                             | “Is my jog invisible?” remained untouched until the member supplied “Is my jogging visible?”                                                         |
| R11 · separate control                                                  | Both typed private-route questions stayed unavailable with zero classifier calls.                                                                    |

## Playback and limits

On each panel, Direct Review played a generated MP3 through an unmuted media element to completion at 1,741 ms and supplied one scripted transcript. Interrupting the replay at 10 ms on the cover and 7 ms inside produced no second transcript. Ask used scripted examples for uncertain speech. None of this establishes audible output, microphone capture or recognition of a person.

I also inspected the final iOS 27.3 Simulator Safari [retry](../../../../../validation/travel-unchanged/ios-simulator/retry.png), [opt-in](../../../../../validation/travel-unchanged/ios-simulator/opt-in.png), [played draft](../../../../../validation/travel-unchanged/ios-simulator/played.png) and [unchanged response](../../../../../validation/travel-unchanged/ios-simulator/unchanged.png). All four checks passed. Physical S22 and iPhone results remain pending for this build. No earlier handset results carry over. This decision covers visual design only. Human speech, assistive technology, other journeys and release approval are outside the decision.

## Verify the record

Run `node resources/docs/mobile-design/assistant/review/interaction/recovery/verify.cjs` in the checkout with the implementation commit available. The verifier checks Git content, the recorded interaction outcomes, image digests, device bounds, media events and request counts. It works offline and does not rerun a device or model. The browser summary stores outcomes shared by all four layouts once, with distinct receipt hashes and the measured clearances for each reduced viewport.
