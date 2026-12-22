# One place to ask Shero

[Open the interactive prototype](index.html) · [Portable single file](../../../../output/Shero-Assistant-Prototype.html) · [Journey guide](../../Shero_Customer_Journeys.md#ask-shero-across-journeys) · [Original study](../index.html) · [Latest comparison](review/decision.html) · [Design decision](review/DECISION.md) · [Earlier four-screen review](review/follow-up.html)

**Design review · 22 December 2026 · EXT-18 / CAP-214.** The fictional member is Emma. Start with the introduction, or select **01 · Join by invitation** to play her story in order. The numbered list, example prompts, counters and simulated events are controls for this study. Selecting another numbered journey loads a fresh example. To keep your decisions, stay inside the phone and use its actions.

Use the orange orb to see suggestions, type into **Ask Shero** or tap a question beside the phone. On narrow screens the same questions follow the phone. The microphone previews a sample transcript that you can edit. Nothing is recorded. Use fictional information only.

## Walk through Emma’s story

| Example | Try this | Watch for |
|---|---|---|
| 01 · Join | Use the invitation or simulate a full city. | A full city offers a waitlist before any interview. |
| 02 · Account | Try the photo check separately, then retry or continue by text. | The earlier interview can proceed while search waits for verification. |
| 03 · Interview | Use the sample answer, pause, resume and review. | An unsent draft returns in text. This example begins at the last topic. |
| 04 · Review | Ask “What would someone see about my running?” Then approve the suggested wording and ask again. | Saturday stays private. The audience and expiry belong to the approved sentence. Matching remains off. Try a travel correction or an optional reflection. |
| 05 · Search | Ask “When will I hear back?” Change availability or pause. Simulate the reviewer’s decision. | Readiness and the scheduled review are different. An optional incognito hold waits for approval of one audience. |
| 06 · Introduction | Ask why Theo was selected or what he sees. Say yes, then simulate his answer. | One yes keeps chat closed. A pass or withdrawal closes the offer. |
| 07 · Chat | Ask for an opener and edit it. | Only the member can send. An unsent chat draft survives an unrelated question. |
| 08 · Planning | Ask for Thursday after six, propose the café and simulate agreement. | A proposal waits for the other person. The venue is fictional. |
| 09 · Meeting day | Share with Maya, then move the date to Saturday. | The old reminder and link disappear. Agree again, then choose **I’m home**. |
| 10 · Feedback | Answer the attendance and interest questions. Ask for quieter places. | The venue preference can be undone and leaves partner criteria alone. |
| 11 · What’s next | Request another plan, withdraw, or simulate two separate requests. | Only two fresh requests unlock a draft. Pausing and closing have different effects. |
| 12 · Events | RSVP privately. Check what Maya would see. | Joining, inviting, profile visibility and matching are separate. |
| 13 · Safety | Block Theo, then report unwanted contact. | Reporting remains available after closure. No live responder receives anything. |
| 14 · Privacy | Compare what went out with what is visible now. Try revoking, requesting a copy or cancelling deletion. | A historical delivery cannot tell you whether someone read it. |
| 15 · Costs | Check the pilot price, then simulate a future offer and dispute. | The pilot stays free. All receipts and amounts are fictional. |

## How to evaluate it

Try the same private review once through the orb and once through the direct controls. Can you predict which words will appear, what stays private and whether matching changed? Interrupt a plan to check your profile, then go back. Disable the assistant from the account menu and check that safety, privacy and recovery still work.

The counter records submitted requests, explicit decisions, selected account and navigation controls, and clarifying turns. It excludes simulated events and the study selector. It is a prototype diagnostic, not a total interaction count or a user study. The assistant uses local rules and a fixed set of example facts. Its fallback cannot understand arbitrary speech or language. There is no live service, payment, verification, messaging or account access. Time, permissions and recovery are illustrated within one page. Reloading discards member edits.

## Verification

Run `node resources/docs/mobile-design/assistant/verify.cjs` and `node resources/docs/mobile-design/assistant/layouts.cjs` from the repository root. Either accepts an optional path to the single-file prototype.

Chromium and WebKit each passed 132 interaction and state checks, all 15 example requests and 90 starting layouts at 320 × 568, 390 × 844, 411 × 869, 749 × 750, 1360 × 960 and 320 × 667 with double root text. These are browser viewport tests. Physical-device, screen-reader and participant evaluation of this concept remain open.

The original design study supplies the [artwork and type](../assets/README.md). This prototype is separate from the production app and the earlier S04 implementation reviews.
