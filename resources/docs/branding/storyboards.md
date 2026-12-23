# Shero · Two sides of a first introduction

**23 December 2026 · Internal cartoon concepts · J06, J07, J08, J10**

Each six-frame board includes proposed timing and optional direction notes. The ink portraits, shoe, stationery, typography and orbit sphere come from the original Shero cartoons. The calendar pair, blender and two venue slips extend that artwork. Emma and Ryan are fictional. The [finished cartoons](story-films.md) preserve the wording and timing of these boards. Watch in English or Turkish.

| Story | English | Türkçe |
|---|---|---|
| Why Ryan? · 27 s | Board · Script | Neden Ryan? · Metin |
| Somewhere quieter · 32 s | Board · Script | Daha sakin bir yer · Metin |

## Why Ryan?

Emma has already received a reviewed card. She asks once, “Why this introduction?” Shero can draw on what they each approved. Both want a committed relationship. Both run, but they usually run on different days. That gives Emma a possible first question. No message goes out. The story pauses on a sealed answer before the second yes opens chat.

The [roadmap example](../Shero_Product_Roadmap.md#what-the-experience-should-feel-like) uses different planning styles. The [current card composer](../../../packages/domain/candidates.ts) supports a difference in running routines. This story uses that supported difference. In the fictional input, both explicitly allow the commitment line and their respective weekend or weekday running description to be shared and explained. No actual running day, route, private interview or availability window appears. The calendar shading represents broad categories.

- [J06](../Shero_Customer_Journeys.md#j06--decide-on-an-introduction) and the [assistant check](../../../packages/db/ask.ts) require a current authorized card. The explanation cannot be the first delivery. Omit a reason without both permissions. Stop if the card expires or is withdrawn.
- The [decision screen](../../../apps/web/app/introduction.tsx) allows a private pass and withdrawal before both accept. No second yes means no chat. An introduction does not authorize a date, a booking or assistant participation in chat.

## Somewhere quieter

The pair made a plan and met off screen. Emma has confirmed the meeting herself. The blender interrupted a story she wanted to hear. The remark about missing the ending sets the scene. Only the explicit line “The place was loud” is the private venue feedback in this example. Emma reviews a suggestion and chooses **Keep**. In a later private plan the reading café appears first. The food hall remains available. The two chairs stay empty.

- The [private check-in](../../../apps/web/app/meetings.tsx) separates a proposed change from approval. Dismiss leaves priorities alone. Forget removes the suggestion and its source from future use. No interest in another meeting is inferred. The story omits the other check-in fields.
- The [venue selector](../../../packages/domain/meetings.ts) reorders public options when the owner prefers quiet. The example uses the fictional central area with no existing proposal. No claim is made about a real café, actual noise level or availability. The preference applies to Emma’s venue list. Ryan’s view contains no note. A shared plan still needs [separate agreement](../Shero_Customer_Journeys.md#j08--plan-or-change-a-date).
- One explicit request is enough to preview a venue adjustment. It supplies no evidence of a recurring partner preference. See [J10](../Shero_Customer_Journeys.md#j10--reflect-and-refine-my-search) and [acceptance cases P0-05, P1-02, M3-03 and M4-04](../Shero_Acceptance_Tests.md).

## Local checks and limits

At revision `11eb02b`, the first synthetic pair had no travel allowance and failed the travel check. Added fictional travel limits and overlapping availability before verifying the eligible pair. Checked the approved card in both directions, suppressed the running difference when either explanation permission was absent and obtained no card when either side had no sharing grants. The English introduction question resolved to J06. The loud-place line triggered a preview while the story opener alone did not. A quiet preference reversed the two suggestions without dropping either. The original order returned without that preference. The editable kit contains the separate product check.

Checked the four final boards visually. Adjusted the cup inside its paper slip, extended the reading times and revised the opener to speak in Emma’s voice. Both languages, both stories, keyboard operation, scene notes, direct links, text exports and layout passed offline in Chromium and WebKit at 320, 390, 768, 1024 and 1440 pixels. No HTTP request was observed. All 12 review entries and 23 source entries matched their archives. Extracted source reproduced all 12 drawings and nine reader, board and script files byte for byte. No external wait.

These checks cover the artwork, offline reader and selected local functions. They do not establish live product behavior, consent enforcement end to end, Turkish intent routing, audience comprehension or release clearance. Independent language, privacy, UX and product review remain open.

For the next rehearsal, ask when chat opened, which detail was private, who heard the feedback and what changed at the next planning step. A belief that a message was sent, a café booked or a partner filter changed would require a revised panel and retest.
