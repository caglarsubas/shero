# Ask Shero · First implementation review

**22 December 2026 · EXT-18 / CAP-214 · Design sign-off pending**

[Latest design decision](DECISION.md) · [LLM Engine follow-up](FOLLOW_UP.md) · [Compare all 15 journeys](index.html) · [Try the prototype](../index.html) · [Inspect the device evidence](../../../validation/ask-shero/README.md)

The assistant answers the 15 scripted requests in place, including clear explanations of unavailable features. The largest gap appears **after the answer**. From Home, someone can edit an opener or choose a date and then lose that work when moving to the next screen. Preserve the low effort of asking through the point where the person reviews a real draft.

The paper background, dark type, orange orb and prominent green quotation work across the four screens. Keep the restrained column on the inner Fold7. Use the available vertical space for the answer, one useful next action and the composer. In a read-only answer, let the person close or ask again. Reserve **Cancel** for a draft or pending decision. Keep direct safety, privacy and recovery controls available.

## Four priorities for Developer

**1. Carry the [edited opener](index.html#J07) into the intended conversation.** From Home, the editable draft leads to **Open conversation**. The current transfer is available only inside an already open conversation. Keep the neutral wording when the original interest is no longer available. Offer **Use as a draft** from either starting point.

- Try a distinctive edit from Home and from the conversation. It should appear once in an empty composer for the same active connection. Sending still needs the member's action.
- Preserve existing text. Distinguish an occupied draft from a busy, paused or unavailable chat. An unavailable composer currently produces the same advice to clear the draft. Discard stale handoffs on cancellation, closure or account change. Keep private text out of URLs and analytics.
- Inspect [the draft control](../../../../../apps/web/app/ask-choices.tsx#L138-L175), [the receiving composer](../../../../../apps/web/app/chat.tsx#L34-L50) and [the current test](../../../../../tests/browser/ask-scope.spec.ts#L265-L288).

**2. Continue the [date draft](index.html#J08) without re-entry.** Shero correctly restricts the options to Thursday evenings in DC. A second choice is reasonable when several dates fit. The [selected time and area](../../../validation/ask-shero/browser/plan.png) stay inside the dialog. **Plan together** opens the connection or dismisses the dialog if already there. It does not populate the planning form.

- Choose February 11, 6–8 pm and Central DC. Continue once and confirm that both selections appear in the unsaved planning form. Preserve existing offers and require an explicit save. A changed connection or revision must trigger a fresh review. Keep mutual agreement separate from availability.
- Apply the same principle to [pause](index.html#J11). **Review pause options** should focus the [pause explanation and control](../../../../../apps/web/app/account.tsx#L941-L953). It currently returns to Home without locating them. Never pause automatically.
- Inspect [local date state](../../../../../apps/web/app/ask-choices.tsx#L206-L244), [the generic link](../../../../../apps/web/app/ask.tsx#L354-L370) and [the cancellation test](../../../../../tests/browser/ask-scope.spec.ts#L289-L307).

**3. Keep [exact sharing approval](index.html#preview) understandable at the decision.** The [approved lookup](index.html#J04) and [voice sample](index.html#J04-voice) show the quotation, audience and independent deadlines. The browser approval example is a different state with matching off. At 390 × 844, the first view cuts across both action labels. At 320 × 568 with doubled text, scrolling to the actions leaves an isolated “No”. [The reachability test](../../../../../tests/browser/ask-scope.spec.ts#L323-L383) scrolls to the controls successfully.

- Keep the wording, audience, effective cutoff and consequences before the controls. Use a self-contained phrase such as **Matching is off**. Compact the composer during confirmation and keep a clear way to ask another question. Test the decision with the software keyboard open and dismissed.
- Replace “Sharing ends … No separate end date” with one accurate sentence when the source expires first. For this example, “Sharing ends May 9, 2027 at 11 am DC when this detail expires.” Preserve exact local cutoffs. Call a punctuation-only adjustment **Add a period** and preview the resulting sentence again.
- Check the initial iPhone view for partially visible secondary actions on J04 and the area field on J08. On Fold7 inner, check the J08 action row and J14 footer. These are visible boundaries of a scrollable area. No inaccessible action was established by the screenshots.

**4. Give [closed introductions](index.html#J06-closed) an accurate exit.** The card and reasons stay hidden on all four screens. The remaining **View introduction** link leads to Home. [The resolver](../../../../../packages/db/ask.ts#L243-L265) chooses a safe destination while [the label](../../../../../apps/web/app/ask.tsx#L53-L68) depends only on the journey. Use **Back to Home** or omit a redundant action. Check unavailable chat and plan requests too. Preserve [reporting after closure](index.html#J13-closed) and never reveal who ended the introduction.

## What to keep and refine

| Journey                              | Review                                                                                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [J01 · Join](index.html#J01)         | Public eligibility is clear. Keep enrollment closed and the invitation step explicit.                                                                                          |
| [J02 · Checks](index.html#J02)       | Lead with the actual next check. Keep verification data in its protected form.                                                                                                 |
| [J03 · Interview](index.html#J03)    | Emphasize the saved question. Restore the existing answer without reading it into the assistant.                                                                               |
| [J04 · Sharing](index.html#J04)      | Keep each permission beside its deadline. One approval applies only to the exact sentence.                                                                                     |
| [J05 · Search](index.html#J05)       | Show the active status first. The study has a review date and this member has none.                                                                                            |
| [J06 · Introduction](index.html#J06) | Lead with the shared goal. Separate the suggested question from approved reasons.                                                                                              |
| [J07 · Conversation](index.html#J07) | Preserve edits from Home. Never import chat or send on behalf of the member.                                                                                                   |
| [J08 · Planning](index.html#J08)     | Preserve selected availability. The study shows a later stage with mutually suitable times.                                                                                    |
| [J09 · Plan access](index.html#J09)  | Trusted contact sharing is unavailable. No recipient, expiration or revocation has been demonstrated.                                                                          |
| [J10 · Preferences](index.html#J10)  | This member needs a prior check-in. Use the actual destination for the link label. Venue choices stay independent of partner criteria.                                         |
| [J11 · Pause](index.html#J11)        | Search, chat and plans have distinct consequences. Bring the member to the decision.                                                                                           |
| [J12 · Invitations](index.html#J12)  | Friend invitations are unavailable. Keep community participation independent.                                                                                                  |
| [J13 · Safety](index.html#J13)       | For a report request, put **Report a concern** first. Preserve immediate Block and Help access and protected evidence entry.                                                   |
| [J14 · History](index.html#J14)      | Show one date with three distinct deliveries, including both reviewer rows. Separate historical recipients from active access and avoid inferring that anyone read a delivery. |
| [J15 · Cost](index.html#J15)         | Lead with **The pilot is free**. No payment data or billing action is needed.                                                                                                  |

## What was checked

[Prototype fb319df](https://github.com/caglarsubas/shero/commit/fb319df765b5b2a8c0968e0b25368b75ba3fc89e) and [implementation 835f845](https://github.com/caglarsubas/shero/commit/835f84522f585d6acd3a3fc5aafc9aaedb59ae25) · Build `PSHPRNLHKXNMVxmEVHEGo`

| Capture                                                               | Screen                                                    | Recorded result          |
| --------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------ |
| [iPhone 17 Pro Simulator](../../../validation/ask-shero/ios/run.json) | iOS 27.3 Safari · 402 × 874 XCUI points                   | 18/18 plus focused input |
| [Pixel 7 emulator](../../../validation/ask-shero/pixel/run.json)      | Android 16 WebView · 412 × 839 CSS px                     | 18/18                    |
| [Fold7 cover](../../../validation/ask-shero/cover/run.json)           | Android 17 WebView · 411 × 869 CSS px · physically closed | 18/18                    |
| [Fold7 inner](../../../validation/ask-shero/inner/run.json)           | Android 17 WebView · 749 × 750 CSS px · physically open   | 18/18                    |

I inspected 60 primary captures, the voice and two closure cases on each target, one Safari focus image and 15 supplemental browser captures. Device runs cover the lookup and return. Draft transfer findings also use source and test inspection. The app uses local rules and simulated voice. The [Safari focus image](../../../validation/ask-shero/ios/keyboard.png) shows the accessory bar. Full keyboard clearance, continuous folding, VoiceOver, TalkBack, live AI and participant comprehension remain unverified.

[Chromium](../../../validation/ask-shero/chromium.json) and [WebKit](../../../validation/ask-shero/webkit.json) each recorded zero intermediate menus, clarifications or approvals for the 15 scripted text requests. Opening, typing and submitting counted as three actions. J04 took four actions directly. J14 tied at three. On J08 the direct path selected a day while Ask only displayed the draft. Several direct answers were already visible. Compare equivalent endpoints through the unsent draft before claiming fewer steps overall.

The 16 study images use the [portable prototype](../../../../../output/Shero-Assistant-Prototype.html) in Chromium at 390 × 1250 CSS pixels and 2× scale. Each shows the full member surface after the [scripted request](../../../Shero_Customer_Journeys.md#ask-shero-across-journeys). J04 first enables matching and separately approves sharing. The additional approval preview starts with both off. All app images link to Developer’s original evidence. Run `node resources/docs/mobile-design/assistant/review/verify.cjs` from the repository root to check receipts, evidence and the comparison viewer.
