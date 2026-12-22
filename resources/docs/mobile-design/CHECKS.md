# Shero mobile study · Evidence and limits

**21 December 2026** · [Study](index.html) · [Build sequence](README.md) · [Rivals](RIVALS.md)

## What was inspected

The review used the working tree around commit `f60e600`, which already included uncommitted app work. The live signed-out page, current source and earlier [M21](../validation/m21/README.md) and [M20](../validation/m20/README.md) captures were examined separately. Milestone captures are historical, including an earlier wordmark. Two fresh guest visits encountered a transient session error before later successful visits. Its cause was not established. We made no changes to the running application.

- **First-time visitor.** In separate Chromium and WebKit checks at 320 × 568, the live welcome button started around y=568. On the 390 × 844 guest page it fit. Move “Fictional details only” into the narrow banner. Use page-specific retry copy when session loading fails before input. [Welcome](../../../apps/web/app/account.tsx) · [shell](../../../apps/web/app/shero.tsx)
- **Privacy-conscious member.** The [recorded review](../validation/m21/mobile/android-review.png) exposed eight links or actions before full permission editing. The [existing portrait preview](../validation/m21/mobile/android-portrait.png) already correctly limits what appears. Put it beside the proposed wording and preserve the dedicated payload. Four of eight cognitive-load checks raised concerns in this state, covering focus, hierarchy, simultaneous decisions and option count.
- **Interrupted typist.** The [keyboard capture](../validation/m21/mobile/android-keyboard.png) preserves draft and send but the question has left the visible area. Keep a short cue within reach. Real keyboard behavior still needs device checks.
- **Waiting member.** [Hold](../validation/m21/mobile/android-looking.png) and [scheduled wait](../validation/m21/mobile/android-wait.png) share the same title. Promote what determines the next action.
- **Recipient.** In the [earlier offer](../validation/m21/mobile/iphone-webkit-proposal.png), the question and deadline precede the person. [Decision controls](../validation/m21/mobile/android-offer-actions.png) follow several disclosures. A CSS reproduction of three photos showed a jump from 92/92/92 px at 365 px to 89/41/41 at 366 px. Verify the breakpoint with the real three-image component before changing it. [Source](../../../apps/web/app/introductions.css)

### Independent expert inspection

| Usability heuristic | Score out of 4 | Main observation |
|---|---|---|
| System status | 3 | Accurate deadlines. Hold and wait need different titles. |
| Everyday language | 2 | Administrative headings and error codes add interpretation. |
| Control and freedom | 3 | Corrections, skips, withdrawals and safety options persist. |
| Consistency | 3 | Stable navigation. Similar links have different consequences. |
| Prevention | 3 | Permission and revision safeguards already exist. |
| Recognition | 2 | Keyboard hides context. Permissions and preview are distributed. |
| Flexibility | 3 | Several input and recovery paths. |
| Visual restraint | 2 | Too much competes before a decision. |
| Recovery | 3 | Strong draft protection. First-load errors can blame the visitor. |
| Help | 3 | Help and post-closure reporting remain available. |

**27/40** is a reviewer’s assessment of the existing experience. It is subjective and has no measured relationship to satisfaction, conversion or dates. There was no participant score or before-and-after uplift. An independent Impeccable 4.8.2 scan of 44 shared and member files flagged two accent rules. The live detector’s concern about the warm background conflicts with the explicit identity. Retain the paper. Guest inspection found no visible sub-44 px targets in six tested sizes in either engine. These checks do not cover signed-in app states.

## Prototype verification

Run `node resources/docs/mobile-design/verify.cjs` at the repository root with the installed Playwright browsers and project dependencies. It serves only local files through Playwright interception. No app server, database or account is needed.

- **144 layout combinations passed.** Eight base scenes × two engines × nine configurations. Width and height in CSS pixels were 1380 × 944, 1031 × 768, 768 × 1024, 749 × 823, 568 × 320, 412 × 915, 390 × 844, 320 × 568 and 320 × 667 with the root text size doubled. No detected horizontal overflow beyond the one-pixel rounding tolerance in the document, reading area or shell.
- **16 automated accessibility scans.** Axe-core 4.11.1 reported no violations for the selected WCAG A/AA rule tags on the eight starting screens at 390 × 844 in Chromium and WebKit. The 16 corresponding comparison images opened. This is limited automated coverage.
- **Both engines passed the scripted examples.** Simulated voice draft and pause, separate matching and wording, generic portrait exclusions, revoking, stale preview, correcting 30 to 20, private decision and withdrawal, safety after closure, plan replacement, check-in validation and draft return, and three Home states. The 320 × 667 preview controls were at least 52 px with 12 px separation at default and double text. At default size both cleared the bottom 64 px. The 320 × 568 standalone welcome action fit around y=439–491. Copy and control differ from the live page.
- **Manual visual review.** Inspected browser renders of the eight states, the desktop study and key privacy steps. Verified the offline file view. Original artwork, fonts and prompts are in the [asset notes](assets/README.md).

Use [WCAG 2.2 reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow), [focus visibility](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html) and [target sizing](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) for implementation review. The 44 and 52 px values here follow Shero’s design and [touch tests](../../../tests/browser/touch-comfort.spec.ts). WCAG’s minimum criterion has a different threshold and exceptions.

**Still unverified.** These are illustrations of future interactions. Test the integrated flow on a real phone with the keyboard, browser controls, reduced motion, accessibility settings, VoiceOver, TalkBack and fold transitions. Repeat with a slow or interrupted connection and two separate authorized test members. No human research, production verification, real matching or live safety work occurred.

## S04 implementation reviews · 22 December 2026

The [first review](s04-review/index.html), [second review](s04-review/follow-up.html) and [Fold7 comparison](s04-review/fold7.html) each refer to a specific build. The [latest app records](../validation/s04-follow-up/README.md) cover the iPhone Simulator, Pixel emulator and both physical Galaxy Z Fold7 screens. Each passed 11 automated checks on the same build. These are separate panel runs. They do not establish behavior during folding, assistive technology use or the proposed AI routing experience.

Run `node resources/docs/mobile-design/s04-review/verify.cjs` to verify the comparison pages offline. Chromium and WebKit each passed 190 comparisons across five viewport and text configurations. The script checks build identifiers against device receipts, local file targets, original image links, image decoding and horizontal fit. It does not rerun the app tests.
