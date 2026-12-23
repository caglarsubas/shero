# Which trip does “20 minutes” change?

**23 December 2026 UTC · Ask interaction approved on [ea7faaa](https://github.com/caglarsubas/shero/commit/ea7faaa94468f16af803fb5a51f1f1d7ba9f88dd).** The [Direct Review recheck on 3b925d7](direct/README.md) closes the recovery finding below. The commute shortcut now takes one Tab.

The fictional member has a private 45-minute commute and allows a separate 30-minute date limit to inform matching. The same follow-up, “Make that 20 minutes,” should keep the right subject. No browser run saved a change.

| Starting question                                                                                                            | First reply                                                  | After the same follow-up                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| “Who can see my commute?” on [89c4879](https://github.com/caglarsubas/shero/commit/89c48794ed347df303b88e58120941f0a6993e6a) | [Wrong matching deadline](before-chromium-384-C01-first.png) | [Date edit with Save](before-chromium-384-C01-number.png)                                                                         |
| Same question on ea7faaa                                                                                                     | [Commute stays private](chromium-384-C01-first.png)          | [One question, two trips](chromium-384-C01-number.png). Choosing [My commute](chromium-384-C01-choice.png) offers no date action. |
| “Is my travel limit visible?” on ea7faaa                                                                                     | Date limit active for matching                               | [30 → 20 date preview](chromium-384-D01-number.png) explains the matching consequence. Cancel returns to Ask and preserves 30.    |

All seven commute variations showed a wrong date draft on the earlier revision. On the fix all seven bypassed the classifier, cleared prior context and gave a choice after the number. An explicit request for date travel still worked after choosing the commute. The three date controls passed on both versions. The request variants exercised local rules, a simulated travel classification and a simulated HTTP 503.

## Controls and recovery

The trip buttons [fit at 320 pixels](webkit-320-C01-number.png). On a genuine date draft, tabbing brings [Save into view](webkit-320-D01-focused.png). The result heading and Save label still omit “date”. “Travel for dates” and “Save date travel limit” would make the subject clearer when the original question has scrolled away.

Five additional paths passed on each layout. Switching from an active date lookup to a commute cleared the previous selection. Direct Review put focus on [What Shero remembers](webkit-320-X02-review.png). Choosing Travel for dates opened the intended draft. Cancel and Escape restored focus. After a separate fixture withdrew the date limit’s matching permission, [the stale draft disappeared](chromium-384-X05-changed.png) and Check again replaced Save.

## Separate finding in Direct Review

From the memory heading it took 11 Tab presses to reach [Correct on the commute](webkit-320-X02-source.png) in this profile. A bare duration in that editor still [asks which trip](webkit-320-X02-question.png). [My commute](webkit-320-X02-private.png) correctly leaves the date limit unchanged. The problem is the example given after a specific correction fails.

1. In the commute’s editor, enter “Change my commute to 20 minutes.” The [error](chromium-384-P01-error.png) suggests “I can travel 30 minutes.”
2. Dismiss the error and follow that example with 20. The [date limit is selected for confirmation](chromium-384-P01-preview.png). Confirming would replace the 30-minute date limit.
3. Repeat from the same starting profile and enter “My commute is 20 minutes.” The [private example alone changes in the preview](chromium-384-P02-preview.png).

I reproduced both retries on all four layouts. Each preview was canceled and the original profile remained intact. Keep the selected commute clear in the field, example, voice sample and error. A private correction should show only 45 → 20. Require an explicit change of subject before offering a date edit. A link straight to the selected private detail would also reduce the 11 Tab presses.

## Evidence

[Saved observations](results.json) · [Engineering evidence](../../../../../validation/commute-context/README.md) · [Original 41-case interaction review](../README.md)

I ran the earlier ten paths in Chromium at 384 × 749. On the fix I ran the ten paths plus five extra checks in Chromium at 384 × 749 and 749 × 820 and WebKit at 320 × 568 and 402 × 874. All 60 checks passed. The two additional Direct Review retries per layout are separate. The results record when Save was offered. No Save was pressed.

Each run used an isolated copy of the application source and a fresh fictional profile. Only the test database connection was redirected to a disposable private socket. The responder was local and scripted. The original cases and observations were left unchanged. This is a browser interaction review. Physical keyboards, live inference and the earlier S22 visual decision are outside this result.

Run `node resources/docs/mobile-design/assistant/review/interaction/commute/verify.cjs` to verify the receipts, application versions, links and captures offline.
