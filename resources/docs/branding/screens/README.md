# Shero on screen · Ekranda Shero

**23 December 2026 · Editorial review of the web rehearsal · No changes to the app**

[Brand roadmap](../README.md) · [Voice guide](../voice/README.md) · [24 screen reviews](review.psv) · [English and Turkish wording](strings.psv)

## Keep the answer on the page

**The highest priority is a lost draft after two interruptions.** In a fictional interview, the final sample answer failed to reach the service. The first status check succeeded on the service but its reply never arrived. The [global banner](../../../../apps/web/app/shero.tsx) advised trying the same action again and offered Reload. The [interview](../../../../apps/web/app/conversation.tsx) offered a separate, safe check. In Chromium and WebKit we tried each route from the same starting conditions.

| Action | Observed outcome | Proposed English | Türkçe öneri |
|---|---|---|---|
| Check again | Original sentence returned as an editable draft, no answer saved. | Your answer wasn’t saved. Your draft is here to check before you send it. | Yanıtın kaydedilmedi. Taslağın burada. Göndermeden önce kontrol edebilirsin. |
| Reload, then Resume | Same question, zero characters, zero answers. The example in the field was a placeholder. | I couldn’t check whether your answer was saved. Stay here to keep your draft. | Kaydı doğrulayamadım. Taslağın silinmemesi için bu sayfada kal. |
| Check after the answer was saved but the reply was lost | Exactly one answer, no repeat submission. | Your voice answer was saved. You don’t need to repeat it. | Sesli yanıtın kaydedildi. Tekrar söylemene gerek yok. |

**Proposed change.** While a voice check is unresolved, replace the generic retry guidance with the second row’s warning. Keep **Check saved answer** / **Kaydı kontrol et** and dismissal. Remove Reload and the visible technical code from this state. Preserve the unsent label next to the text field and announce the result on focus. Retest loss before save, loss after save and loss of the status reply separately. This change needs implementation. A copy edit alone cannot protect the draft.

**Türkçe.** İlk kontrolün yanıtı gelmezse kullanıcıyı aynı sayfada tut. Tekrar kontrol ettiğimizde metin taslak olarak geri geldi. Sayfayı yenileyip devam ettiğimizde ise soru duruyordu ama alan boştu. “Kaydı kontrol et” seçeneğini koru. Bu durumda sayfayı yenilemeyi önerme.

## Consent before each choice

**In the microphone-enabled test only**, accepting [simulated voice](../../../../apps/web/app/voice.tsx) changed the voice preference. Ask Shero then offered **Use microphone**. Keeping typing selected, or withdrawing permission later, left that option unavailable. There were zero browser microphone requests. The button still requires a separate choice for each recording.

| Moment | English | Türkçe |
|---|---|---|
| Sample permission | In this test, Ask Shero will also offer a microphone. It stays off until you choose “Use microphone”. | Bu denemede Shero’ya Sor’da mikrofon seçeneği de açılır. “Mikrofonu kullan” demeden kayıt başlamaz. |
| Withdraw access | The microphone and voice examples are off. You can still type. | Mikrofon ve ses örnekleri kapalı. Yazarak devam edebilirsin. |
| Approve one sentence | Approve this wording | Cümleyi onayla |

Preserve the 90-day text limit, the option to withdraw, and a separate notice for USB transfer to the Mac, offline scoring, retention and the 15-second limit. Keep commute questions on the typing path. Use the ordinary sample-only notice when the microphone rehearsal is disabled.

Canceling [the sharing preview](../../../../apps/web/app/review.tsx) left both permissions off. Approving the sentence put “I enjoy weekend runs” in the fictional portrait while matching stayed off. The full preview explains the audience, expiry, exact day and possible effect on an open introduction. Preserve those details and distinguish approval from delivery.

**Türkçe.** Örneği dinlemek için izin vermek mikrofonu açmıyor. Bu denemede mikrofon seçeneğini de kullanılabilir hâle getiriyor. Kartta paylaşım izniyle eşleştirme iznini ayrı göster. Bir cümlenin onaylanması, başka birinin onu gördüğü anlamına gelmez.

## Whose decision is it?

| Current control | Proposed English | Türkçe öneri | Evidence |
|---|---|---|---|
| Pass | Decline introduction | Öneriyi reddet | Closed the offer and added one [pair exclusion](../../../../packages/db/proposals.ts). Make that consequence clear before the first tap. |
| Withdraw | Withdraw my answer | Yanıtımı geri çek | Closed the offer without adding an exclusion. The other person saw the same neutral closure as after a decline. Never promise a future pairing. |
| Something is wrong | Flag a mistake | Hata bildir | The confirmation described an accuracy hold. It was canceled. Keep blocking and reporting separate. |
| Try again | Check status | Durumu kontrol et | The card stayed hidden while offline. Safety Center remained visible. |
| You’re connected | You both said yes | İkiniz de evet dediniz | The second yes opened the conversation. The suggested opener was still a draft. |

When the decision request failed before arrival, the [introduction](../../../../apps/web/app/introduction.tsx) refreshed and reported no saved answer. Losing the response after the write returned a saved yes instead. Each case sent one attempt. The other person’s introduction stayed unchanged after the first yes.

**Türkçe.** Reddetmek aynı kişinin yeniden önerilmesini engeller. Yanıtı geri çekmek de öneriyi kapatır ama aynı engeli oluşturmaz. Kararı verene sonucu açıkça söyle. Diğer kişiye iki durumda da “Bu tanışma önerisi kapandı” mesajını göster.

## Scope and reproduction

The pinned candidate matched all 258 compared client, public and package inputs in the working checkout. Its microphone changes were under separate review. The capture used an isolated copy with a disposable database, fictional accounts and a denied microphone stub. No physical device, external model, real recording, live member or public release was involved.

Both browsers used a Turkish locale at 390 × 844. All 24 observed states displayed English. Each proposal uses a static copy of the captured screen with the original styles. The failed-check example also removes the generic Reload control and error code. Across 288 preview layouts at widths 320, 390 and 749, the horizontal overflow checks found no failures. These layout checks do not test Turkish input, comprehension, screen-reader performance or physical devices.

Run `python3 resources/docs/branding/screens/build.py --table` from the project root to validate the editorial keys and produce two UTF-8 tables from the checked-in sources. The pipe-delimited source files use a blank English proposal to mean keep the original. The screen-specific recommendations take precedence over the shorter guide examples. The optional offline comparison requires separate local captures and approved artwork. Only the editable review and reusable source are in Git.

The next check is to repeat the draft-loss and permission paths on a revised build, then test both languages with independent readers. The current recommendation remains internal.
