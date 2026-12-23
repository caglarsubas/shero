# Ask Shero · Model response time and sharing preview

**22–23 December 2026 UTC · Build `7p2ki40q9AtxBgZSbIATR` · [Implementation a556fdc](https://github.com/caglarsubas/shero/commit/a556fdc7e8bb9e044341f1d150d40fc6326caa1b) · EXT-18 / CAP-214 · Fictional accounts only**

[Gallery](index.html) · [Sharing comparison](comparison.png) · [Checks and commands](checks.txt) · [Workbook verification](workbook.txt) · [Source hashes](sources.sha256) · [Evidence hashes](evidence.sha256)

## Why a working request could fall back

The original classifier gave up after 4.5 seconds. A fresh load of the local model or waiting for other requests can use most of that time before the response starts. A cold J07 request to the configured service returned fallback at 4,504 ms. The next three requests took 535–795 ms. The [controlled replay](queue.csv) reproduced cold and queued timeouts for J05 and J07. An absent badge alone cannot tell us why a particular historical call failed.

The [request handler](../../../../apps/web/app/api/v1/%5B...path%5D/route.ts) passes cancellation through to the [classifier](../../../../packages/providers/ask-engine.ts). Its single clock starts before permission checks. It allows up to eight seconds for eligibility, queueing, model load and response body, leaving a nominal two seconds of the existing [ten-second browser budget](../../../../packages/contracts/ask.ts) for transport and final state checks. Database or transport stalls can still exhaust the outer budget. An abandoned request cannot start a late classification or apply a late answer. There is one attempt, no automatic resubmission, no cross-member cache and no write authority. The service still rechecks authorization. The member sees local rules or a supported way to continue if the classifier fails.

## Model measurements

A success in this table means **a real, accepted model classification for the expected journey**. A rules answer counts as fallback even if it resolves the same task.

| Condition | Original 4.5 s | First 8 s test | Integrated 8 s repeat | Final response range |
| --- | ---: | ---: | ---: | ---: |
| Model absent at dispatch | 3/4 | 4/4 | 4/4 | 4,850–6,558 ms |
| Warm, sequential | 12/12 | 12/12 | 12/12 | 590–708 ms |
| Both worker slots occupied | 1/4 | 4/4 | 4/4 | 4,704–5,022 ms |
| **Total** | **16/20** | **20/20** | **20/20** | |

**Method.** [Raw requests and timings](queue.jsonl) and [probe source](bench.mjs.txt) cover “Help me start a conversation.” and “When will I hear back?” in alternating order. Each test used the real application adapter, a fictional permitted request and a local copy of LLM Engine `df0aa53` with `ministral-3:8b`, a 32,768-token context and two local slots. The [original adapter](https://github.com/caglarsubas/shero/blob/38b1f61a10ed397bca0ab88e786c88c52d9b1154/packages/providers/ask-engine.ts) matched the pre-change file byte for byte. Every request made one classification call. Cold means absent from the private daemon’s resident list, without clearing the operating system file cache. For queued requests, start two 210-token generations, wait 100 ms, then send the application request. The four final queue waits were 3,996–4,333 ms. Headers are unavailable when a request times out before receiving them. These small samples measure completion under a deadline. They do not establish faster inference or a production success rate.

Use two disposable loopback services only for the probe. The test uses an isolated model directory with one model and disabled cloud fallback. Port 31566 is the disposable Ollama daemon and 31567 is the test engine. The script checks both listener PIDs, unloads the private copy between cold samples and aborts on a mismatch. Never point it at a shared service. From the checkout root, save the [probe](bench.mjs.txt) under a temporary `.mjs` filename, then run `SHERO_DISPOSABLE_MODELS=1 BENCH_PID_31566=<private-daemon-pid> BENCH_PID_31567=<private-engine-pid> node --import tsx <probe.mjs>`. Both disposable listeners were stopped after the run.

**Configured service.** On the final source the [12 direct calls](configured.jsonl) all returned expected engine results in 583–752 ms. The [authenticated browser run](browser/engine.json) also returned 5/5 model results, including requests outside the local phrase rules. An authorized classification may still lead to a truthful unavailable state. The browser never receives the provider key.

**Residual limit.** With the Mac under severe concurrent load (one-minute load average 120.26 on 18 logical CPUs), 4/4 direct requests fell back after 8,002–8,012 ms. One separate diagnostic with a 30-second allowance timed out before headers. That allowance was never used in the app. While the load was easing, 3/4 requests reached the model and one fell back in 8,004 ms. These samples are retained alongside the successful runs in [configured.jsonl](configured.jsonl). Load average describes host activity. It cannot identify the time spent in the model queue. It does not establish a safe threshold. Capacity isolation remains worth testing if sustained contention is expected.

## Safe failure and recovery

[Chromium and WebKit](checks.txt) passed 40/40 Ask tests each. The [provider fixture](../../../../tests/browser/ask-outage.spec.ts) sent three synthetic requests to a controlled loopback responder. A response delayed five seconds was accepted in both browsers. The next response sent headers but stalled mid-body. The connection closed and local rules appeared after 8,381 ms and 8,369 ms respectively. A new request then succeeded in 79 ms and 56 ms. Each prompt reached the responder once. Refreshes did not invoke inference. There were no other POSTs, changes to the profile or exposure of the private day or route.

A separate [simulated 503](browser/provider-outage.png) for a model-only paraphrase offers [examples without resending](browser/supported-examples.png). [Interruption](browser/interrupted.png) is a distinct test. The [service tests](../../../../tests/ask-engine.test.ts) also exercise a canceled lookup, a provider that returns after cancellation, invalid classifications and eligibility changes. The application suite passed 444 tests in 61 files. The unchanged [41-case suite](../conversation-checks/README.md) passed again on the integrated source. See [AI Intelligence’s independent replay](../../ai-intelligence/verification/README.md) and [UI&UX’s interaction review](../../mobile-design/assistant/review/interaction/README.md) for the separate conversation fix.

## Sharing preview

The first change removed extra vertical space around the matching fieldset. An [intermediate Safari capture](interrupted/ios-before-short-layout.png) on build `0h0XHyEgzrfIl_-vbxM3b` showed that the secondary link could still be clipped when browser controls were expanded. The final layout uses the dialog’s actual height to adjust spacing without reducing text or target sizes. At normal size the exact line, audience, deadline, privacy consequences, matching status, Cancel and Share this wording remain visible together. At 200% text a member can scroll through the [wording](browser/large-320-opening.png), [paired decisions](browser/large-320-decision.png) and [secondary link](browser/large-320-review.png). A [separate explicit approval](browser/approved.png) leaves matching off.

Each completed target ran the same 19 read-only checks. These cover all 15 journeys, an unapproved sharing preview, simulated voice and two closed-connection cases. Each recorded 11 real local model responses across nine journeys. Android captures include only the temporary WebView. Android reports keyboard visibility at capture time. Safari’s [keyboard frame](ios/keyboard.png) documents the typing position in the Simulator.

| Target | Result | Sharing preview |
| --- | --- | --- |
| iPhone 17 Pro Simulator, iOS 27.3 Safari | [19/19, 23 frames](ios/run.json) | [55 XCUI points](ios/checks.txt) from the link to the text field including composer padding. [Image](ios/J04-preview.png) |
| Pixel 7 emulator, Android 16 | [19/19, 22 frames](pixel/run.json) | [44 px target, 109.1 CSS px clearance](pixel/checks.txt) to the divider. [Image](pixel/J04-preview.png) |
| Galaxy S22 Ultra, physical SM-S908E, Android 16 | [19/19, 22 frames](s22/run.json) | [44 px target, 18.9 CSS px clearance](s22/checks.txt) to the divider. [Image](s22/J04-preview.png) · [Before and after](s22-comparison.png) |

On 23 December the S22 Ultra ran over USB on its default display without an override. The [opening preview](s22/J04-preview.png) shows the exact sentence and both decisions with matching off. The upper and lower edges of “Review my choices” both registered. With the keyboard open, the [short](s22/J07-unsent.png) and [multiline](s22/J07-multiline.png) drafts kept the recipient, message and Send visible, with 127.9 CSS px below Send in a 384 × 406.4 viewport. The [unsaved plan](s22/J08-unsaved.png) showed both times and both areas. All 22 frames had zero horizontal overflow. The run created no messages, consents or disclosures. Cleanup removed the temporary app and its USB mapping and restored the prior WebView forwards.

Chromium and WebKit also checked the entire link, top and bottom hit tests and at least 8 CSS px of space at six normal viewport sizes. The [384 × 748 browser check](browser/preview-384.png) is a viewport test. Earlier [physical verification](../ask-landing/README.md) belongs to another build.

## Interrupted attempts and reproduction

On an earlier timeout-only build, `5e0KSHx1Wwj8OpcQ62mvO`, two Safari runs stopped on required model indicators during interview and connected scenarios. Two Pixel runs stopped after 10 and 17 checks during contention. Emulator cleanup initially refused removal when the host could not be verified. After the dedicated emulator recovered, guarded cleanup succeeded for each. The [earlier physical S22 Ultra preview](interrupted/s22-earlier-preview.png) is from a run that completed 13 checks before the J03 model indicator was missing. Cleanup removed that test app and USB mapping. A subsequent screen-off attempt stopped before testing because the app could not gain focus. None of these attempts contributes a passing receipt. The final run began after the phone reported an awake display and no active keyguard.

Use an isolated local test database and synthetic fixtures. Run `pnpm build` once. Keep the same `apps/web/.next/BUILD_ID` for the mobile commands below. Tests using real loopback inference require the existing server-only settings and `SHERO_ASK_ENGINE=1`. Keep the environment file out of version control.

- `pnpm test:rotation --ask` runs the dedicated iPhone Simulator.
- `pnpm test:fold --ask-avd` runs the dedicated Pixel emulator.
- `pnpm test:fold --ask-s22` requires the authorized, awake, unlocked SM-S908E in the owner profile. Check that the keyguard is absent. Run the Android targets in sequence. Verify removal of the stamped temporary app and its own ADB mappings after each run.
- `pnpm test:acceptance` ran WebKit and contrast checks. [Additional commands and results](checks.txt) include the offline Android guards and workbook checks.

[Workbook](../../Shero_Capabilities.xlsx) status remains Partial locally at rank 14. J04 is primary with 14 supporting journeys. Voice is simulated. No physical iPhone or Fold7 result is claimed. No external inference, enrollment, payment, outreach or deployment occurred.
