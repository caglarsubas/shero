# How Shero speaks · Shero’nun dili

**Brand & Creative · 23 December 2026 · English and Turkish · Internal draft**

[Screen review](../screens/README.md) · [80 bilingual messages](messages.csv) · [Product story](writing.json) · [Roadmap](../README.md)

For the microphone rehearsal, interrupted checks and introduction decisions, consult the [screen-specific wording](../screens/strings.psv) alongside these examples. The consent dialog also needs to explain when sample permission makes the microphone option available.

## One introduction at a time

**Who would you like to spend an ordinary Sunday with?**
**Sıradan bir pazar gününü kiminle geçirmek isterdin?**

Our starting point is an ordinary detail that means something different to different people. Someone who loves running might want company, or the run might be their only time alone. A good introduction gives them a reason to ask. The product story should leave them curious about another person and confident about what they chose to share.

| Use | English | Türkçe |
|---|---|---|
| Brand line | One introduction at a time. | Her seferinde bir kişiyle tanış. |
| Who it’s for | Shero is an AI matchmaker for people looking for a committed relationship. | Shero, ciddi bir ilişki arayan insanları tanıştıran bir yapay zekâ. |
| The choice | Tell Shero what matters to you. Check what it understood and choose what someone else can see. You both decide whether to talk. | Senin için nelerin önemli olduğunu Shero’ya anlat. Ne anladığını kontrol et, karşındaki kişinin neleri görebileceğini seç. Sohbet için ikiniz de evet demelisiniz. |
| Current status | We’re planning a small, invitation-only pilot in Washington, DC. Enrollment is closed. We don’t have an opening date yet. | Washington, DC’de küçük bir grupla, yalnızca davetlilere açık bir pilot çalışma planlıyoruz. Başvurular kapalı. Açılış tarihi henüz belli değil. |

The first three lines describe the [proposed service](../../Shero_Product_Description.md). Keep the status visible. No public signup, guaranteed introduction, operating safety team, time-to-match or on-device promise follows from this work. No application strings, campaigns or release settings changed.

## One request, one answer

Try the four combinations with the same fictional detail. Shero already knows the person runs on Saturdays. In this example the person has allowed matching and withheld card sharing.

| Speaker | English | Türkçe |
|---|---|---|
| Member | What would someone see about my running? | Başkaları koşularımla ilgili ne görebilir? |
| Shero | I can use your Saturday runs to find someone. Your card won’t mention running. | Cumartesi günleri koştuğunu eşleştirmede kullanabilirim. Kartında koşudan söz edilmez. |

Stop there. An answer to a visibility question should be useful by itself. If the person asks for a change, show the exact proposed line and the effective audience before approval. Keep correction, cancel, privacy and safety controls within reach. Never switch on sharing just because someone asked about it.

English uses everyday words and a single speaker. Turkish uses the informal singular **sen**, often carried by the verb alone. A person can skip a question with **Geç**, decline a proposed introduction with **Öneriyi reddet** and withdraw a prior answer with **Yanıtımı geri çek**. All three deserve different consequences. See voice principles and terminology.

## Changes that matter on screen

| Decision | Local evidence | Proposed use |
|---|---|---|
| Can Shero hear me? | The [interview](../../../../apps/web/app/voice.tsx) uses generated samples. The Ask Shero test sends audio to a Mac on Stop & review. | Keep the two notices separate. Keep the 15-second limit, destination, evaluation and retention notice before access. Show the full [consent text](../../../../apps/web/app/account.tsx). |
| Will it send my words? | The [review form](../../../../apps/web/app/ask-voice.tsx) permits eligible visibility questions. Switching input clears the voice draft. | Review first. Editing here retains the draft. Typing instead starts over. Only Ask requests an answer. Commute questions require typing. |
| What will another person see? | [Matching and card projection](../../../../packages/domain/interview.ts) depend on separate permissions. [Reviewers and recipients](../../../../packages/db/ask-review.ts) can have access. | Show the broader, approved sentence and who could see it. Keep the exact day off the card. Separate approval, delivery and reading. Recheck after corrections. |
| Can I change my mind? | [Declining and withdrawing](../../../../apps/web/app/introduction.tsx) both close the introduction. [Declining excludes the pair](../../../../packages/db/proposals.ts). | Explain the lasting effect to the person declining. Keep an earlier yes private. Use one neutral closure for the other person. If the save is uncertain, check status before resubmitting. |
| What changed after a date? | [Quiet venue preferences](../../../../packages/domain/meetings.ts) can alter venue ordering. | Ask before changing anything. A noisy room says nothing about whether two people want to meet again. |
| Does reporting stop contact? | [Reporting an introduction](../../../../apps/web/app/introduction.tsx) ends it and excludes the pair. [Reporting a connection](../../../../apps/web/app/evidence.tsx) leaves contact settings unchanged unless blocking is chosen. | Keep the two contexts separate. Say that nobody monitors the rehearsal. Keep the urgent-help notice, protected forms and direct block control. |
| What remains after leaving? | [Deletion](../../../../apps/web/app/controls.tsx) retains specific local records. | The short summary belongs above the complete retention list and separate confirmation. Preserve the full disclosure. |

## Review record

- Source audit connects 80 keys to 72 excerpts plus 14 context checks in 22 working-tree files. It includes unpublished local work. A matching anchor shows where a decision came from. It cannot prove a live outcome.
- Local function checks covered eight example questions, twelve standard prompts, two contexts for all four permission combinations, card explanations with and without permission, stale wording after a change and venue ordering. **The English running question returned J04 and read. The Turkish question returned no journey and unclear.** Turkish wording is available for review. The sample did not produce a Turkish product answer. No accounts, recordings, persistent writes or live messages were used.
- Offline checks covered Chromium and WebKit at 320, 390, 768, 1024 and 1350 px. After correcting narrow-screen overflow and the WebKit section control, both passed the section, language, keyboard, permission, search, deep link and simulated clipboard checks. The print check found the paired text and labels on their expected pages. Guide layout checks apply only to the guide.
- Independent Turkish editing, product review, in-app accessibility and recovery, privacy review, user comprehension and scoped approval are open. The [release review](../release-review.md) remains in effect.

## Using the files

Read the relevant section note and the state before copying a line. Labels describe proposed actions. The app determines which controls are available. Each entry in the catalog has a source, status and stable key. The English and Turkish dictionaries are review exports. Do not import every row as live UI. Keep test-only and fictional examples out of production.

Edit [messages.csv](messages.csv) for member copy, [writing.json](writing.json) for the product story and voice, and [guards.json](guards.json) for context. Follow [the build instructions](BUILD.md) to refresh all formats. The [screen audit](../screens/README.md) records consent, uncertain-save recovery and the difference between declining and withdrawing. Record the actual screen, operative action, first unaided interpretation and retested revision in each language.
