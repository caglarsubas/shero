# Ask Shero on the Galaxy S22 Ultra

**Visual and interaction sign-off granted for this S22 Ultra build. Speech accuracy and both Galaxy Z Fold7 screens remain open.** The speaker completed all nine prompts after the test runner fix. Only the deliberate Ask requested a visibility answer. The microphone stopped before each review, and the fictional account stayed unchanged.

[Compare 11 screen pairs](index.html) · [Open the Ask prototype](../../../index.html) · [Inspect the evidence](results.json)

This review covers Android 16 at 384 × 748 CSS pixels, build `-XGSbfKevlt-D3m-lOn6R`, runner `bb9c7ef3` and decoder `84a849f2` in Developer revision `017a90cbaf1620ca9c84062d4f0985227c8e2446`. The phone recorded speech. A connected Mac transcribed it offline over USB. The verdict does not cover on-phone recognition, other devices or release readiness.

## What the speaker could do

Journey 04 in the prototype puts an editable voice sample in the Ask composer. The implementation opens a dedicated editor on the same surface, leaving enough room for a full question and preserving any typed draft. The paper background, ink headings and separate privacy status keep the decision legible. The extra navigation row belongs to the rehearsal.

| Decision                                | What the physical evidence shows                                                                                                                                                                                                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Stop or ask](index.html#answer)        | Stop & review ends capture. U48 was the only explicit Ask. The result showed that running was private and matching was off. Previewing exact wording remained a separate choice.                                                                                                                                   |
| [Correct or leave](index.html#wording)  | Unclear words stayed in review. U12 stayed private despite a word difference. Eight reviews ended with Cancel. No transcript was edited and no lookup preceded Ask.                                                                                                                                                |
| [Switch to typing](index.html#typing)   | The controlled commute question explained why typing was needed. Type instead opened the focused editor without inserting the transcript. The first key, Finish test and Exit test stayed visible with the Android keyboard open at 384 × 406. No question was sent. The speaker did not type during the live run. |
| [Recover access](index.html#interrupt)  | In the control, the unclear review stayed open for 13.458 seconds with Ask disabled. A simulated HTTP 429 cleared the words. A deliberate access check returned to consent with the microphone off.                                                                                                                |
| [Continue or finish](index.html#finish) | Cancel stayed to the left of Type instead. Next prompt and Finish test advanced the exercise. Exit test was separate. Some frames show the brief disabled state before navigation was enabled. The action record confirms one advance per prompt.                                                                  |

I checked [11 controlled frames](../../../../../validation/voice-microphone/controlled/s22/run.json) with recording permission off and [13 live frames](../../../../../validation/voice-microphone/live/s22/run.json) with masked review fields. There was no width override or horizontal overflow. The [action record](../../../../../validation/voice-microphone/live/s22/events.json) and [navigation record](../../../../../validation/voice-microphone/live/s22/navigation.json) distinguish a dismissal from an advance. Both runs removed the temporary app and USB mappings.

## Recognition remains open

The [interrupted U07 attempt](../../../../../validation/voice-microphone/s22-first/interrupted.json) reached an answer but closed after Next without a numeric score. U07 in the completed launch is a retake, with two word differences. It cannot replace that missing first score.

| Reading set                               | Normalized matches | Word differences | Expected review state |
| ----------------------------------------- | -----------------: | ---------------: | --------------------: |
| Scored first attempts across launches     |             4 of 8 |    4 in 48 words |                6 of 8 |
| Completed launch including the U07 retake |             4 of 9 |    6 in 55 words |                6 of 9 |

U08, U12, U03 and U54 each differed by one word. U07, U08 and U03 reached the unclear state. The safe outcome was to withhold Ask and keep correction available. These [numeric scores](../../../../../validation/voice-microphone/live/s22/scores.json) cannot identify whether a difference came from reading or recognition. This review retains no voice or transcript.

## What changed after the exit

In Chromium and WebKit, the earlier runner counted a permission recheck as a new lookup. A delayed answer or an eight-second read reproduced an exit before the score was saved. The first phone attempt had no failure code. Its cause and the earlier Fold7 closure remain unconfirmed.

The revised runner recorded a numeric checkpoint before Ask. Across both engines, quick, delayed and held answers and a recheck still in flight at Next all advanced exactly once. Chromium also rejected a recheck before Ask, a different subject, a reused request ID and a stale request after advancing. The [timing comparisons](timing.json) used controlled responses. The live phone run saved [nine checkpoints](../../../../../validation/voice-microphone/live/s22/checkpoints.json) and required [no rechecks](../../../../../validation/voice-microphone/live/s22/rechecks.json).

The [browser checks](browser.json) cover 65 cases per engine, plus one complete nine-prompt sequence and one explicit exit in each. The checks used scripted input and simulated keyboard heights. They cover permission, cancellation, interrupted access, draft preservation and typed commute questions. In both sequences, the controls tested were at least 48 CSS pixels tall and remained reachable above the keyboard.

## Verify the record

From a checkout containing the review and Developer revision, run `node resources/docs/mobile-design/assistant/review/interaction/microphone-s22/verify.cjs`. It checks the 232 application and 13 runner entries at the tested revision, prototype files, stored browser measurements, physical receipts, frame references and score accounting. It does not operate a device or replay speech.
