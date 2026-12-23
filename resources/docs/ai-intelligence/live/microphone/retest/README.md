# Shero microphone follow-up

**The S22 Ultra completed all nine prompts. Recognition remains open.** Four of the eight scorable first readings matched the script. Both synthetic voices matched all eight. The [earlier Fold7 read-through](../README.md) remains a separate historical result. Fresh Fold7 cover and inner screen checks are both open.

## S22 microphone

| Comparison | Exact matches | Word errors | Expected reviews |
| --- | ---: | ---: | ---: |
| Each synthetic voice on the eight comparable prompts | 8/8 | 0/48 | 8/8 |
| S22 first attempts with scores | 4/8 | 4/48 (8.33%) | 6/8 |
| S22 U07 retake only | 0/1 | 2/7 | 0/1 |
| Completed S22 run including the retake | 4/9 | 6/55 (10.91%) | 6/9 |

The [initial U07 attempt](../../../../validation/voice-microphone/s22-first/interrupted.json) reached masked review and an answer. The volunteer reported a closure after Next. There was no numeric receipt. The first reading is unscored. The [comparison](s22.json) counts the new session's U07 as a retake. Its two errors led to unclear review. Literal and normalized match counts agree.

- **Two first readings changed the review.** U08 lost the jogging visibility check. U03 lost the explanation directing a commute question to typing. Each had one word error and showed unclear review.
- **Two other first readings had one word error each.** U12 lost its route marker to a homophone. It remained private. U54 still directed the speaker to typing. U48, U13, U53 and U56 matched exactly.
- **All nine scores in the [completed run](../../../../validation/voice-microphone/live/s22/run.json) matched their checkpoints.** Listening stopped on every prompt. Eight reviews were dismissed. The only requested lookup was U48. Its answer showed the model indicator. There were no manual corrections, premature lookups, active tracks left open, profile changes or writes. Cleanup passed. This run had no background rechecks. The separate timed probes below exercised that path.

**Follow-up for Developer and UI&UX.** Keep explicit review and an easy return to typing when the subject is unclear. Recheck U07, U08 and U03 on new voluntary readings before claiming reliable voice routing. Score U12 wording separately from its privacy outcome. Test new audio against the same synthetic controls and keep failed first attempts visible. One speaker on one phone cannot establish a change caused by the decoder. With no retained audio we cannot distinguish a reading difference from a recognition error. The 79-case service replay below used synthetic input only.

## S22 recovery control

The [first scripted control](../../../../validation/voice-microphone/s22-first/controlled/run.json) and the [corrected run](../../../../validation/voice-microphone/controlled/s22/run.json) each passed four checks on the 384 × 748 display. Both used a tone and fixed responses with microphone permission disabled. The unclear U08 review stayed open for 13.476 and 13.458 seconds, respectively. A simulated HTTP 429 discarded the review. An explicit access check returned to consent with the microphone off. The [commute explanation](../../../../validation/voice-microphone/controlled/s22/10-commute.png) offered typing directly. The [keyboard check](../../../../validation/voice-microphone/controlled/s22/11-typed.png) kept the first character and left Finish test and Exit test visible. Next prompt and Finish test each advanced once. The new runner saved both scores before review. Neither control performed a lookup or write. These scripted prompts contribute zero volunteer observations.

## Keeping the first score

The earlier runner counted automatic permission checks as extra questions and wrote the first score only after navigation. A fictional Chromium replay advanced after 0.2 seconds. After 8.1 seconds on U07 or U48 and 54 seconds on U07, it exited with `TRACK_OR_LOOKUP` and no score. This reproduces a failure consistent with the interruption. The phone did not record the exact cause.

The [corrected runner](../../../../validation/voice-microphone/runner.sha256) writes a count-only checkpoint before review. In the [independent checks](durability.mjs), one explicit Ask stayed separate from the immediate recheck following a 1.45-second delay, two rechecks during an 8.1-second pause and 15 during a 54-second pause. Closing the page preserved the checkpoint. An exact retry left the first score of three word errors intact. Six probes were refused before reaching the resolver. They covered a request before Ask, a different subject, a second initial request, the previous prompt after Next, a changed input mode and a reused request ID. U07 used a scripted first answer. U48 and the permission rechecks used the local resolver. These checks used no live model or microphone.

## Recognition tests

The decoder receives mono 16 kHz PCM only. It uses the same [pinned Whisper models](../../route-marker/decoder.py). If the lead-in below one percent of peak lasts at least 100 ms, [the new version](decoder.py) keeps 5 ms before the first sample above that threshold and up to 220 ms after the last. It retains internal pauses. The speaker's words, prompt ID and expected answer never enter decoding. There is one model pass and no text substitution.

| Fictional input | Previous | Candidate | New misses |
| --- | ---: | ---: | ---: |
| Direct synthetic speech | 130/130 | 130/130 | 0 |
| Short clips with extra trailing silence | 21/21 | 21/21 | 0 |
| Contrasts and commands, direct or delayed | 72/72 | 72/72 | 0 |
| Nine lines, two voices, three timing and noise conditions | 48/54 | 51/54 | 0 |
| Timed Web Audio delivery | 17/18 | 18/18 | 0 |

Both [batch hashes](recognition.json) matched the prior transcripts for all 130 originals. An independent 16 kHz worklet check retained every input byte across 28,472 blocks. The 72 controls include genuine uses of “root” and “route”, negative questions and stop commands. Word edits fell from seven to three. All three remaining misses were U12. The quieter GB and noisy US clips substituted “root” and stayed private. The noisy GB clip went to unclear review. [None of the six U12 variants](markers.json) enabled Ask. Noise crossed the activity threshold within the first 100 ms of both noisy clips, so those inputs reached the original model unchanged. The [GB](../../../../validation/voice-microphone/transport/gb.json) and [US](../../../../validation/voice-microphone/transport/us.json) browser transport runs both kept U12 private. Timing and noise controls reuse the same voices and words.

## Independent browser checks

[All 25 checks](browser.json) passed at each screen size in Chromium using a tone, scripted decoder responses and the real resolver. These simulations ran independently of the physical tests. The four commute questions offered typing and produced the approved privacy answer only after explicit submission. Neither the date limit nor the commute duration appeared in the answer.

U08 stayed open for 10.5 seconds. After a network loss or HTTP 408, 429 or 503, the transcript disappeared and the microphone stayed off. Checking access again required a tap. HTTP 403 and actual consent withdrawal blocked further use. Refusal, cancellation with a late response, backgrounding, prior drafts, a change request, private markers, genuine negation and stop controls all passed. Both runs ended with no unexpected submissions, no active tracks and an unchanged profile. The original unexpected U08 exit remains unexplained.

## Matched service replay

On [the pinned service](service.json), all 79 cases passed separately for GB and US in deterministic and live modes. Every original expected step and dispatch count matched, including all 17 Direct Review checks. Neither control used a model. Each live replay made 19 classifier calls in the suite and seven more across 13 separate probes. All 52 calls across both voices returned the expected label. D02 and R01 exercised real travel and jogging visibility labels. R07, R08 and R11 made no live classifier calls. The application controls the answer and whether any action is allowed.

The isolated browser intentionally disabled the language model. For U07 and U08 it offered review followed by the unsupported-request message after Ask. U48 had a local answer. The actual classifier handled the supported U07 and U08 wording in the separate service replay. No volunteer recording or transcript entered that replay.

## Evidence and timing

On 23 December 2026 UTC, candidate `-XGSbfKevlt-D3m-lOn6R` matched all 232 [app](../../../../validation/voice-microphone/app.sha256) and 13 [S22 runner](../../../../validation/voice-microphone/runner.sha256) entries. The [first S22 runner](../../../../validation/voice-microphone/s22-first/runner.sha256) `edf5e73f` changed four files from `43566725` to support the single display. The final `bb9c7ef3` changed two test files from `edf5e73f`. Decoder `84a849f2`, service `57f1c963`, scorer, prompts and review logic stayed unchanged. The original [five speech segments](../results.json) still reproduce exactly. A private copy matched all 86 compiled files checked.

The published application revision was `017a90cbaf1620ca9c84062d4f0985227c8e2446`. The [engineering check](../../../../validation/voice-microphone/verify.py) verified 166 evidence files and all three source lists against an isolated copy of that commit. The independent comparison reproduced the same first-attempt and retake scores from its receipts.

The paired synthetic run took 6 minutes 16 seconds with other CPU work active. The two offline controls took 140 seconds. The isolated live engine ran from 13:44:06 to 13:45:58 UTC. The six marker diagnostics finished at 13:46:20. These are run times, with no inference speed claim. Browser setup was corrected to use the test sign-in helper, distinguish model-off responses and keep the evidence file’s source fields separate. The 50-check run included additional refusal and withdrawal tests. A second private copy reproduced the same results byte for byte in 93 seconds.

The S22 handoff began at 16:37 UTC. The first interruption was recorded by 16:41. The old runner failure reproduced by 16:45. The final independent browser checks passed at 16:50. A [clean repeat](durability.json) took 125 seconds, including deliberate waits. The independent phone comparison finished at 16:54. The roughly 17 minutes include the volunteer handoff, test repair and retest. No speech or private transcript is included in the comparison.

See [replay commands](REPLAY.md) for checks that need only the saved results and the separate steps requiring a provisioned local host.
