# Welcome to Shero · Shero’ya hoş geldin

**23 December 2026 · Internal concept preview · 35 seconds · CAP-220, EXT-22, J01**

**Original café edition.** Use the [updated Saturday runs guide](welcome-run.md) for the current product example. The links below preserve the earlier concept.

Choose a language before pressing Play. **Read the guide** opens all nine illustrated scenes without playing the video. Switching languages pauses the film in place. **Skip** and **Continue** finish the local preview immediately. No registration, microphone, external connection or real member information is involved.

| Language | Illustrated booklet | Vertical | Square | Widescreen | Accessible text |
|---|---|---|---|---|---|
| English | 3 pages | 9×16 | 1×1 | 16×9 | Transcript · WebVTT |
| Türkçe | 3 sayfa | 9×16 | 1×1 | 16×9 | Video metni · WebVTT |

## One answer, two decisions

In the concept, someone describes reading in a quiet café. They imagine using the café preference for matching and showing just “I love reading” in an introduction. The film performs no approval or disclosure. The three-page booklets expand the example. The player and plain transcripts follow the film.

**Product check · 23 December** · The local English editor found no supported fact in “Quiet cafés” and classified “I love reading” as private. Keep both films labeled as concepts. The [fictional rehearsal](rehearsal.md#an-example-that-works-in-the-local-editor) gives English and Turkish alternatives using Saturday runs. Only the English input was checked against the local functions. The original media are unchanged.

| Seconds | English | Türkçe |
|---|---|---|
| 0–4.75 | Hi, I’m Shero. I’m your AI matchmaker. | Merhaba, ben Shero. Sana uygun biriyle tanışmana yardımcı olan bir yapay zekâyım. |
| 4.75–9 | How do you spend your weekends? Type or turn on voice to answer. | Hafta sonunu nasıl geçirirsin? Yazabilir ya da sesli yanıtı açabilirsin. |
| 9–11.5 | “A good book in a quiet café.” | “Sakin bir kafede kitap okurum.” |
| 11.5–14.75 | Did I get that right? You can correct my notes. | Seni doğru anladım mı? Notlarımı düzeltebilirsin. |
| 14.75–19 | “Quiet cafés”<br>You can let me use this for matching without sharing it. | “Sakin kafeler”<br>İstersen bu bilgiyi sadece eşleştirmede kullanırım. |
| 19–23 | “I love reading.”<br>You choose the exact words the other person sees. | “Kitap okumayı severim.”<br>Hangi cümleyi paylaşacağına sen karar verirsin. |
| 23–27 | Before an introduction, review your photos and verify your identity. | Tanışmadan önce fotoğraflarını gözden geçir ve kimliğini doğrula. |
| 27–30.5 | Someone on our team reviews each introduction. | Her tanışma önerisini ekibimizden biri inceler. |
| 30.5–35 | You each decide whether to meet. | İkiniz de isterseniz buluşabilirsiniz. |

The original ink profiles, warm paper and orange orb return in the final scene. The orb settles into the Orbit-O Ink wordmark. The instrumental score joins the existing *Sunday*, *Books and Coffee* and *Little Notes* recordings at 10 and 20 seconds. There is no voice-over. All dialogue appears on screen. The separate caption files are for players that need timed text. Avoid displaying a second copy over the artwork.

## What the local checks established

- Both languages passed offline tests in Chromium and WebKit. Checked language choice, immediate skip, the transcript before and during playback, keyboard play and pause, seeking, mute, a switch at 17.4 seconds, replay after the end and Continue. Injected an invalid video source at startup. The transcript, Skip and Continue still worked in both languages. No HTTP requests, page exceptions or microphone calls were recorded.
- Checked for horizontal overflow at 320, 375, 390, 430, 768, 1024 and 1440 pixels. Reviewed phone and desktop screenshots, including failure and replay. The mobile controls show elapsed time at the narrowest widths.
- Decoded all six 30 fps H.264 exports and both embedded player videos. Each ran 35 seconds with 1,050 frames. The six full-resolution AAC tracks matched. Listened through the final edit, including both joins and the closing notes. The final mix measured −18.4 LUFS and −7.9 dB true peak.
- Reviewed ten frames per export. Moved the orb clear of the artwork, shortened the Turkish input prompt, separated adjacent caption phrases and gave the weekend example more reading time than the first script. Each WebVTT file has 15 continuous cues matching the text in its film. Checked all six booklet pages visually and verified text extraction after fixing the label weight. Included Turkish font coverage.
- Checked all 22 review files and 34 editable source files against their ZIP entries. A clean source extraction reproduced all ten stills byte for byte. Production used local assets with no material external wait.

## Review before use

Compare the film with [the welcome requirement](../Shero_Technical_Blueprint.md), [joining](../Shero_Customer_Journeys.md#j01--discover-shero-and-join), [account checks](../Shero_Customer_Journeys.md#j02--set-up-and-verify-my-account), [sharing choices](../Shero_Customer_Journeys.md#j04--review-my-story-and-sharing-choices) and [acceptance cases](../Shero_Acceptance_Tests.md). The planned pilot includes voice, identity checks and review by a person. Confirm actual behavior, availability and staffing before making any public claim. Independent Turkish review, accessibility testing with people, product review, Trust & Safety review, and release approval remain open. The local proof does not establish app integration or device acceptance.

Ask an authorized reviewer what the other person could see, whether matching permission alone would show the café, who reviews a proposed introduction and who decides to meet. Record misunderstandings separately in each language.

## Recovery wording

| Situation | English | Türkçe |
|---|---|---|
| Playback failed | The video couldn’t play. Read the guide or continue. | Video oynatılamadı. Rehberi okuyabilir veya devam edebilirsin. |
| Speech cut off before sending | I heard only part of that. Check the draft or type instead. Nothing was sent. | Söylediklerinin bir kısmını duydum. Taslağı kontrol et veya yazarak devam et. Hiçbir şey gönderilmedi. |
| Correction before approval | Here’s the revised sentence. Would you like to change it again? | Cümleyi düzelttim. Tekrar değiştirmek ister misin? |
| Help | You can pause here and open Help. | Burada duraklatıp Yardım bölümünü açabilirsin. |

The playback failure state ran in the offline player. The other three lines are copy drafts for app checks. Use the unsent message only if the app confirms that state. If delivery is uncertain, check the saved result first.
