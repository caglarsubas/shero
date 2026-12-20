# M15 · Samsung Galaxy Z Fold7

**20 December 2026 · Android 17, API 37 · Physical phone · Fictional data**

[Open the gallery](index.html) · [Selected output and panel readings](verification.txt) · [M15 build](../README.md) · [Build status](../../../BUILD_STATUS.md#m15--keeping-decisions-and-help-in-reach)

![Shero introduction on the Galaxy Z Fold7](preview.png)

## What ran

The phone was a USB-connected SM-F966B. Its WebView reported Chrome/159.0.8154.107. We ran the local production build `zkJbOZaE__78N0BMVwwWl` from [b5a7244](https://github.com/caglarsubas/shero/commit/b5a72440d0d36ec682f7102ba74a7214ff6cd4f4). No member-facing code changed for this follow-up. The web server and isolated `shero_test_fold` database ran on loopback. Port 33217 was reserved for the test host.

| Run | Observations |
| --- | --- |
| [Cover](cover/run.json) | **7/7 passed**. The 1080 × 2520 panel showed a WebView of 411 × 543 CSS pixels during typing and 411 × 869 for the introduction. All nine captures had zero measured horizontal overflow. |
| [Inner panel](inner/run.json) | **7/7 passed**. The 1968 × 2184 panel showed 749 × 428 CSS pixels while typing and 749 × 750 for the introduction. All nine captures had zero measured horizontal overflow. Android reported OPENED and the test override was off throughout this run. |
| [Separate display switch](transition/observation.json) | **Draft check passed, later steps incomplete.** The same draft stayed editable as the width increased from 411 to 749 CSS pixels. Android selected the physical inner panel through a temporary OPENED request. This does not measure a hand-operated hinge transition. |

The two complete runs used `pnpm test:fold --usb`, each on a single panel. Each used the same seven checks and a fresh fixture. The [gallery](index.html) pairs the original captures. The two complete runs provide 18 images. Four additional images document the transition and a separate interrupted attempt.

![The same unsent text during an Android-triggered display change](draft-preview.png)

## What the seven checks establish

1. Two simulated missed answers brought back typing on the original question. Only one turn was saved.
2. A muted partial caption became an editable draft. In the uninterrupted run, pausing and resuming in the same tab kept the text. Discard left the saved answer unchanged.
3. A fresh A–D fixture opened one minute before the 48-hour deadline. Reading [the introduction](cover/offer-deadline.png) and [its choices](cover/offer-actions.png) sent no decision.
4. The test opened [Pass](cover/offer-pass.png) and switched to Android Home. [On return](cover/offer-return.png), the dialog was gone, the deadline was unchanged and the server still had zero decisions.
5. After one private yes, the app went to the background again. The service clock advanced to the exact deadline. On return, focus reached neutral closure.
6. D’s view stayed unchanged after A’s [private answer](cover/offer-yes.png). [Closure](cover/offer-expired.png) survived reload. No partner card or chat remained.
7. A opened [Safety Center](cover/safety.png), reported a fictional scam and retrieved the same private receipt after reload. The app recorded one case, the block list stayed unchanged and D could see no receipt. The last screenshot shows the entry point. The runner checked the receipt in the UI and against server state.

The [journey](../../../../../tests/fold/journey.ts) uses [shared decision checks](../../../../../tests/offer-checks.ts) and the [fixed-clock fixture](../../../../../tests/deadline-journey.ts). The [WebView runner](../../../../../tests/fold/usb.ts) detaches during each trip to Android Home, checks the stopped activity and reconnects before validating the result.

## Interrupted attempts

The first attempt waited 90 seconds and timed out on the cover. A second attempt used a scratch copy with the waiting period extended to ten minutes. During that wait, the phone locked and Shero left the foreground. After resuming the app, Android still reported the cover active. A temporary Android OPENED request switched the active internal panel to 1968 × 2184. The [earlier draft](interrupted-cover.png) and [subsequent Home screen](interrupted-inner.png) show different states. The second capture offered **Resume interview**. This attempt stopped without a completed receipt. It does not establish whether the unsent draft survived the interruption or when the page changed.

We stopped the interrupted attempt, removed its temporary host and restored automatic display selection. In a fresh run, the phone still reported CLOSED at the draft. Android’s temporary OPENED test request switched the actual active panel from 1080 × 2520 to 1968 × 2184. The [cover draft](transition/draft.png) and [inner draft](transition/draft-continued.png) match. Pause, resume and discard passed. The test later stopped on its foreground check after the private yes and the return at expiry. Two launch attempts also stopped at the foreground check. No partial attempt counted toward either full result.

After the override was reset, Android reported OPENED with the inner panel on. A fresh run then completed all seven checks with the override off. The [panel readings and selected output](verification.txt) separate these runs. We confirmed the temporary package, port mapping, host marker and test listener were absent after cleanup. No device setting or screen reader was enabled for the test.

## Evidence boundaries

The [temporary host](../../../../../tests/fold/Rehearsal.java) used PixelCopy on its own WebView region. The screenshots exclude the phone’s keyboard, system bars and other apps. The dimensions in each receipt describe CSS pixels. The image files contain the rendered device pixels. A zero overflow measurement covers the sampled document width only.

This was automated interaction with a mobile web app on Samsung hardware. It did not score manual touch comfort, TalkBack speech, microphone quality or independent participant comprehension. Those checks remain on the [moderator worksheet](../../m14/device/README.md). The original [Pixel foldable rehearsal](../fold-run.json) is separate.

Follow [the Samsung procedure](../README.md#authorized-samsung-session) to repeat the checks. Keep the connected phone unlocked and in Shero. For the hand-operated transition, open it promptly at the draft prompt. After testing, confirm the [installer](../../../../../tests/fold/host.sh) removed its package and reverse mapping.
