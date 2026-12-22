# Ask Shero · Drafts, decisions and recovery

**22 December 2026 · EXT-18 / CAP-214 · Build `Lw7bAftDeoO4QpdixrvXv` · Local rehearsal with fictional accounts**

[Simulator and emulator gallery](index.html) · [Browser sizes only](viewports/index.html) · [Checks and commands](verification.txt) · [Workbook verification](workbook.txt) · [Second design review](../../mobile-design/assistant/review/FOLLOW_UP.md)

## What a member can do

| Journey | Result | Evidence |
| --- | --- | --- |
| J07 · Review an opener | The recipient, editable message and full Send button stay together after the keyboard settles. The optional opener disappears while text is present. Nothing is sent. Moving focus to the plan link while the editor grows keeps the new focus. | [Short draft](chat.png) · [Two lines](multiline.png) |
| J08 · Review availability | The heading, unsaved summary and first checked area appear together. Thursday evening in Central DC is added alongside the member’s Monday evening and West DC. Both dates and both areas are visible in the summary. The other person’s view remains unchanged. Save and mutual confirmation are separate. | [Arrival](availability.png) · [Exact request](browser/prefilled.png) |
| J08 · Recover a rejected transfer | A change between preflight and arrival keeps the newer plan and explains the rejection once. A request with no valid time focuses the actual planner from Home or chat. Occupied text, session changes and closure remain protected. No private text is replayed into a different account. | [Changed plan](browser/rejected.png) · [Arrival tests](../../../../tests/browser/ask-arrival.spec.ts) · [Destination tests](../../../../tests/browser/ask-handoff.spec.ts) |
| J04 · Decide what may be shared | The matching status and both controls stay together at double text size, including landscape. Correcting travel distinguishes matching that is active from matching already off. The wording, audience and effective end date remain separate from permission to match. | [Preview](approval.png) · [Landscape at 200%](browser/large-844-decision.png) · [Matching off](browser/travel.png) · [Matching on](browser/travel-active.png) |
| J13 · Report someone | Report comes first. It follows the Safety Center’s current destination for evidence about an open or closed connection. A member without history reaches the category form. Block is offered only when its target is available. Help stays accessible. No report is submitted by Ask. | [Report first](report.png) · [Open](browser/report-open.png) · [Closed](browser/report-closed.png) |
| J14 · Understand disclosure history | Three authorized deliveries appear together under their DC date. The two records for the reviewer remain distinct. Current permissions and withdrawal are separate from delivery history. | [Simulator and emulator](deliveries.png) |
| Model outage | A simulated HTTP 503 for a question outside the local rules exposes **Show examples**. One tap restores supported questions without sending the previous text again. A lost reply is a separate scenario. | [Outage](browser/provider-outage.png) · [One tap later](browser/supported-examples.png) · [Lost reply](browser/unknown.png) |

## Comparable planning actions

Both [Chromium](handoff-chromium.json) and [WebKit](handoff-webkit.json) reached the same unsaved four selections. One click, complete text entry or selection counts once. Login, exit and fixture reset are excluded.

| Starting at Home | Actions | Confirmations |
| --- | ---: | ---: |
| “Could we meet Thursday, February 11 at 6 pm in Central DC?” | 4 | 0 |
| Direct controls | 5 | 0 |
| “Could we do Thursday after six?” | 6 | 0 |

The shorter question leaves two eligible Thursdays and the area unresolved. The extra step is still necessary in this example. Ask can prefill a permitted exact date and named DC area. A bare “for two” cannot choose 2 pm. Unsupported or conflicting constraints do not silently select a slot. J04’s visibility lookup still takes three assisted actions and four direct in [Chromium](chromium.json) and [WebKit](webkit.json).

## Device evidence

The 19 checks cover 15 journeys plus the J04 preview and simulated voice, a closed introduction and reporting after closure. Each receipt contains 11 local LLM results spanning nine distinct journeys. The remaining paths use protected or local handling. The 22 comparable frames per target include three transfer destinations. Safari also has a separate keyboard frame.

| Target | Base size | Command | Receipt |
| --- | --- | --- | --- |
| iPhone 17 Pro Simulator, iOS 27.3 Safari | 402 × 874 points | `pnpm test:rotation --ask` | [19/19](ios/run.json) |
| Pixel 7 emulator, Android 16 WebView | 412 × 839 CSS px | `pnpm test:fold --ask-avd` | [19/19](pixel/run.json) |

**Physical validation pending.** The owner unlocked the open Fold7 for a trial. A fixture reset interrupted that trial before a complete receipt. Its temporary WebView and USB mapping were removed. The [USB preflight](fold7-preflight.txt) ended before launch with the inner screen locked. The corrected build has no verified physical run on either panel. Use `pnpm test:fold --ask-inner` on the unlocked open screen and `pnpm test:fold --ask-cover` on the unlocked closed phone. The supplementary [411 and 749 px browser views](viewports/index.html) use Chromium without physical hardware.

**What the keyboard images establish.** [Safari typing](ios/keyboard.png) shows the Simulator keyboard and input field. It does not establish a physical iPhone result or a full Safari reopen and dismiss sequence. On the Pixel emulator [reopening the keyboard](keyboard/keyboard-reopened.png) shrinks the visible area. [Android Back](keyboard/preview-restored.png) restores the decisions without writing. The [measurements](keyboard/run.json) check the sharing controls with the keyboard dismissed. The [explicit approval](keyboard/approved.png) grants only the displayed wording with matching still off.

## Reproduce locally

Use one build, a marked disposable PostgreSQL database and the repository’s dedicated test devices. The [regression commands](verification.txt) use deterministic routing. For the engine checks use the ignored local credentials only on the server. Run each mobile command above individually with its target ready. Run the Pixel keyboard check on the dedicated emulator.

```sh
export SHERO_ASK_ENGINE=1
export SHERO_ASK_ENV_FILE="$PWD/.env"
SHERO_RUNTIME=test SHERO_TEST_SLOT=asklive pnpm exec tsx tests/ask-live.ts
SHERO_RUNTIME=test SHERO_TEST_SLOT=rotation pnpm exec tsx tests/ask-viewports.ts
SHERO_RUNTIME=test SHERO_TEST_SLOT=ios pnpm exec tsx tests/android/ask-keyboard.ts
```

[Authenticated local inference](engine.json) checks five paraphrases, access, no off-origin browser requests and no profile change. Compare the [source manifest](sources.sha256) from the repository root and the [evidence manifest](evidence.sha256) from this directory. The [earlier gallery](../ask-engine/index.html) remains unchanged.

**Test history.** A pilot run exposed an account-reset redirect on the inner screen. The runner now unloads the polling page before replacing a fixture. Tests also caught a party-size ambiguity, a late focus change, missing report and planning destinations and a simulator selection race. The final Safari run waits for the software keyboard before replacing a draft. Earlier trial captures are excluded. In the first Chromium run of this build the simulated account-recovery case timed out waiting for a link. The complete 93-test group passed on rerun with the same build and assertions.

**Still open.** CAP-214 remains partial. The classifier covers limited English and voice is simulated. Trusted sharing and invitations stay unavailable. Venue advice needs prior member input. No enrollment, payment, external inference or deployment occurred. Human comprehension, screen readers, continuous folding and a physical iPhone remain unverified.
