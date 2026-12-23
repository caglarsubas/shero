# Speech recognition and the local Ask classifier · Initial comparison

[See the follow-up on explicit correction, unchanged limits and regressions](recovery/README.md). This page preserves what happened on the earlier build.

**23 December 2026 UTC · Fictional accounts · [Measured results](results.json)**

Typed input and one synthesized voice each passed **79/79**. The other synthesized voice passed **73/79**. Three misheard questions caused six misses before inference. Switching from the simulated classifier to the live local model added **zero failures** on identical input.

**Human speech remains unmeasured.** The [15-line script](short.json) covers 22 complete cases. Recordings, synthesized audio, scripted callbacks and device playback are separate evidence.

## Compared with the [frozen baseline](../verification/77169ac.json)

The application files tested at `38890b506250b149b99d9fb291e76cb87c6e3434` matched the service digest from `77169ac`. The [fixture loader](inputs.mjs) checks the original hashes, case IDs and order. Both typed and clean spoken-word controls reproduced every original scored step and simulated call count.

| Input | Normalized exact lines | Conversation | Direct Review | All checks | Correct actual calls in suite | Additional eligible checks reached |
|---|---:|---:|---:|---:|---:|---:|
| Typed control, simulated responses | — | 62/62 | 17/17 | 79/79 | 0 calls | — |
| Clean script, simulated responses | — | 62/62 | 17/17 | 79/79 | 0 calls | — |
| Typed, live enabled | — | 62/62 | 17/17 | 79/79 | 19/19 | 7/7 |
| Samantha, synthesized | 64/65 | 62/62 | 17/17 | 79/79 | 19/19 | 7/7 |
| Daniel, synthesized | 61/65 | 56/62 | 17/17 | 73/79 | 15/15 | 4/7 |

The same transcripts with simulated responses scored 79/79 and 73/79, with identical failure codes to the live runs. Substituting just three questions into the clean script reproduced all six misses and their response steps. Both voices passed the original 12 family-intent checks and 14 travel checks, including the time qualifier and the corrected travel limit. The 15-line subset scored 22/22 typed, 22/22 Samantha and 17/22 Daniel. Punctuation-only variants share spoken lines, so the cases are dependent.

## What failed

| Daniel input change | Checks | Observed effect |
|---|---|---|
| U48 · “Is my jogging visible?” became “Is my jog invisible?” | G3-09 | The local service returned unavailable. It gave no audience or deadline. The reversal must not be silently corrected. |
| U07 · “Could folks tell how far I travel?” began “Good folks…” | D02 | No date limit read. The next request for 20 minutes prompted clarification instead of the expected date preview. |
| U08 · “Could folks tell that I jog?” began “Good folks…” | R01 | The read and refresh were unavailable. Following through to the matching choice hit a stale selection. |
| Same U08 | R07, R08 | Both correctly withheld the answer. They still failed because neither the simulated outage nor the incorrect-label path ran. |
| Same U08 | R09 | The test withdraws sharing in the fictional account when classification starts. That trigger never fired. This check cannot establish how an actual withdrawal was handled. |

**Independent withdrawal check.** In a separate fictional account, I withdrew sharing before the misheard question. It stayed local. The server rejected the previous selection with HTTP 409. A corrected lookup hid the withdrawn wording, matching remained on and the read made no writes. G3-14 and G3-15 also passed in both voice runs. R09 remains a miss.

**Private route.** Both voices misrecognized the fictional route marker in R11. Both requests stayed local and unavailable with no actionable context. In separate [routing probes](probes.mjs) the private-route request and five commute prompts stayed local on all three inputs.

**Separate edit defect.** I reproduced UI&UX’s finding with both the [scripted correction](../../../../packages/providers/voice.ts) and identical typed text. With a private 45-minute commute and matching on for a 30-minute date limit, “I can travel 30 minutes” offered 30 → 30. Preview left the profile alone. Confirmation advanced the revision and switched matching off. The commute stayed unchanged. A real 30 → 20 correction correctly cleared matching. The [original preview logic](https://github.com/caglarsubas/shero/blob/38890b506250b149b99d9fb291e76cb87c6e3434/packages/db/interview.ts#L1134-L1143) set the reset flag on an active fact even when the value was unchanged. This defect sits outside the 79 checks. Its introduction date is unknown.

## Acceptance criteria used for follow-up

1. **Developer and UI&UX · Recover from a misheard question.** Reproduce U07, U08 and U48 with the [offline diagnostic](REPLAY.md). Before correction, require a local, reversible retry with no new permission, preview, action or disclosure. Offer an editable transcript, retry, typing and cancel. After explicit correction, rerun the intended lookup once and verify D02’s date preview and R01’s use choice. Keep the [eligibility checks](../../../../packages/providers/ask-engine.ts#L134). Exercise R07, R08 and R09 again on eligible input. Track actual withdrawal independently of dispatch.
2. **Developer and UI&UX · Treat unchanged travel as unchanged.** Repeat both 30 → 30 paths. Show “Your date travel limit is already 30 minutes.” Offer no confirmation for the unchanged value. Assert an unchanged revision, permissions and commute even on a repeated request. Retain the 30 → 20 confirmation and separate matching approval.
3. **AI Intelligence · Human comparison.** Use the consented recording only for the script actually supplied, score the same complete cases, and report anonymous results separately. Measure qualifier, amount, subject, negation and privacy errors alongside word errors. A microphone-to-app test remains open because the [current adapter](../../../../packages/providers/voice.ts#L9) accepts scripted clip IDs.

## What the numbers establish

- The [local classifier](../../../../packages/providers/ask-engine.ts#L242) returned the right label on 53 primary calls and 18 additional calls. They repeat seven eligible prompts across **only two labels**, running and travel visibility. Three Daniel prompts never reached the additional classifier check. Of the 71 successful calls, 64 concerned running and seven concerned travel. The application supplied the actual facts, deadlines, follow-ups and effects.
- Of 114 observed Ask responses per run, typed and Samantha each used 87 local, 19 model-assisted and eight simulated fallback paths. Daniel used 93 local, 15 model-assisted and six simulated fallback paths. Intentional outage, timeout, cancellation and wrong-label injections remain simulations. No completed live call timed out or returned a wrong label.
- The [offline recognizer](speech.py) decoded 65 distinct sentences per synthesized voice, reused in 140 member turns per run. Normalized word errors were 2/310 (0.65%) and 6/310 (1.94%). Only scoring normalized case, punctuation, numbers, minute abbreviations and the fictional marker. Shero received the unedited recognition result.
- Ask used the voice input mode after consent. The interview and edit checks exercised the service with recognized text. The [interview and edit callback checks](../../../../packages/db/voice.ts#L188) rejected mismatched scripted text without writes. Before voice consent, during consent and after withdrawal, eligible requests reached a simulated classifier zero, one and zero times. No microphone, browser playback or physical-device test is counted here.

See [reproduction, timings and limits](REPLAY.md) and the [nine separate diagnostics](boundary.mjs). The original 62+17 and their expectations are unchanged.
