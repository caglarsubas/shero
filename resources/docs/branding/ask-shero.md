# Ask Shero · What can others see?

**23 December 2026 · 15-second cartoon · Internal concept preview**

## One question, one choice

The fictional runner has a weekend running habit. She has allowed neither sharing nor matching for this detail. The camera stays with her throughout. No potential match appears.

| Time | What happens |
|---|---|
| 0–3.4 s | She types “What can others see about my runs?” once. |
| 3.4–7.1 s | Shero answers in place. “Nothing about running is shared.” Matching is off for that detail. She taps **Preview exact wording**. |
| 7.1–10.6 s | The shoe reappears on a note. The suggestion “I enjoy weekend runs” is marked **Not shared**. She taps **Cancel**. |
| 10.6–12 s | The envelope closes. “Still private.” |
| 12–15 s | The orb becomes the final letter of Shero. “You decide what to share.” |

The script changed after a local check. At revision `384b418`, the [deterministic text router](../../../packages/providers/ask.ts) returned unknown for “Who can see my running route?” and “What can a match see about my runs?” The final question returned J04, read, running_day. The [domain rules](../../../packages/domain/interview.ts) keep a route private and allow the weekend wording for the separate running-day detail. No route, place or day is shown.

The film uses [the privacy answer](../../../packages/db/ask-review.ts), [existing action labels](../../../apps/web/app/ask-choices.tsx) and the [tested preview layout](../validation/ask-landing/s22/J04-preview.png) as references. It condenses the preview. It omits approval details such as audience and expiry because the person cancels. It must not be used to teach approval. The text check does not establish end-to-end or live model behavior.

## Verification and review

- Decoded six H.264 exports at 30 fps, 450 frames each. The music and silent versions in each aspect ratio have byte-identical video streams. All three music tracks match. The vertical mix measured −17.1 LUFS and −5.9 dB true peak.
- Reviewed the framing and tap positions in vertical, square and widescreen layouts. Extended the drawn sleeve past the portrait frame, moved the orb clear of the laces and redrew the envelope fold. Reviewed the corrected exports.
- Checked six still images, six continuous WebVTT cues, written descriptions and all 14 files in the review ZIP. A clean extraction of the 20-file source ZIP reproduced the six-frame square proof exactly.
- **Pending** · UI&UX and AI Intelligence should check that the shortened preview and question are representative. Trust & Safety should check the privacy language. Ask an authorized viewer what others saw, whether matching changed and what Cancel did. No independent response or release approval is recorded.

[Branding roadmap](README.md) · [Welcome guide draft](welcome.md)
