# Saturday runs · Cumartesi koşuları

**23 December 2026 · Welcome guide, second edition · CAP-220, EXT-22, J04 · Internal concept**

A person answers one question about their weekend. Shero hears “I run on Saturdays.” The running shoe lands in the park, reappears under a magnifying glass and finally appears on a note. The note says only “I enjoy weekend runs.” The person can leave it off their introduction entirely.

Use this version for internal product review. The [first edition](welcome.md) stays available as a creative reference. The [fictional rehearsal](rehearsal.md#an-example-that-works-in-the-local-editor) found that its reading example could not produce the depicted matching and sharing choices in the local English editor. The new drawing comes from [Ask Shero](ask-shero.md) and connects to [Why Ryan?](storyboards.md#why-ryan). The ink portraits, paper, music and orange orbit remain from the original cartoons.

## Watch or read

| Language | Cartoon, 35 seconds | Illustrated booklet | Accessible text |
|---|---|---|---|
| English | Vertical · Square · Wide | Three pages | Transcript · Captions |
| Türkçe | Dikey · Kare · Yatay | Üç sayfa | Video metni · Altyazı |

The films have instrumental music and all dialogue on screen. The offline player lets someone read the illustrated transcript before playing, change language without losing the current time, skip or continue. The example is optional. No microphone, account or network connection is needed.

## Try two separate decisions

Both boxes start empty. The exercise displays the effect beside the controls. The person's report stays private in every example. Reset clears both choices. Leaving the exercise also clears them.

| Use the detail for matching | Show the sentence | What Shero uses about running | What the other person could read |
|---|---|---|---|
| Off | Off | Nothing | Nothing |
| On | Off | Saturday runs | Nothing |
| Off | On | Nothing | “I enjoy weekend runs.” |
| On | On | Saturday runs | “I enjoy weekend runs.” |

**Türkçe** · “Cumartesileri koşarım.” Bu bilgi eşleştirmede kullanılabilir. Tanışma kartında “Hafta sonları koşmayı severim.” yazıp yazmayacağına ayrıca sen karar verirsin. İki seçenek de başlangıçta kapalıdır. Örnekten çıktığında seçimler sıfırlanır. Hiçbir şey kaydedilmez veya gönderilmez.

## What was checked

- Read the English answer and proposed sentence directly from the film script. The local [interview functions](../../../packages/domain/interview.ts) returned Saturday and accepted the broader wording in both the interview and review contexts. All four combinations above passed in each context. The exact-day sentence failed the sharing check, as did the weekend wording after changing to Tuesday. The [Ask Shero question](../../../packages/providers/ask.ts) routed to J04.
- Moved the orb away from the laces and adjusted the trees after reviewing the two landings. Visually inspected ten frames per final export, reviewed all six PDF pages and checked their extracted text. Listened through the instrumental track. All six full-resolution audio streams matched.
- Decoded the six films and both embedded versions. Each contained 1,050 frames at 30 fps with stereo 48 kHz audio, H.264 video and fast-start playback. Covers matched each size. Both caption tracks had 15 consecutive cues spanning 35 seconds. Compared the captions and transcripts with their scripts.
- Offline Chromium and WebKit passed player checks at seven widths, including keyboard control, language changes, replay and forced media failure. The transcript, Skip and Continue remained accessible after a failed load. The exercise passed all four states in both languages at 320, 390, 740, 768 and 1280 px. Changing languages kept the choices. Exit and reload cleared them. No HTTP requests, microphone calls or page errors were observed.
- Verified all 23 review entries and 37 source entries byte for byte. A clean extraction of the sources reproduced the ten drawings, both silent square renders, music, complete offline player with both embedded films, captions and transcripts byte for byte. The original 22-file café kit also matched its loose files. No material external wait or generation credits.

## Before use

Independent review still needs to assess whether people can explain the report, matching and sharing unaided. The Turkish version translates the story and example. Turkish input handling has not been verified. The local player changes only its illustration and text. It performs no actual approval, enrollment, identity check or delivery. Human review, voice availability, recovery and privacy enforcement still need separate verification on the intended build. Keep both versions internal. The [release holds](release-review.md) remain in effect.
