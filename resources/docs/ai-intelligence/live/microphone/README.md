# Z Fold7 microphone results

This report preserves the first read-through. The [follow-up evaluation](retest/README.md) compares the revised decoder, recovery and commute flow with this baseline.

**Nine fictional prompts on each screen produced 17 first-pass transcripts. Nine matched the script after normalization.** Both synthetic voices matched all nine prompts. The speaker made no manual edits. The cover’s first U07 recording had no result, and the successful retry stayed outside the comparison.

| Input | Scored first attempts | Normalized matches | Word errors | Expected review |
| --- | ---: | ---: | ---: | ---: |
| Synthetic GB, direct audio | 9/9 | 9/9 | 0/55 | 9/9 |
| Synthetic US, direct audio | 9/9 | 9/9 | 0/55 | 9/9 |
| Cover, physical microphone | 8/9 | 5/8 | 3/48 (6.25%) | 7/8 |
| Inner, physical microphone | 9/9 | 4/9 | 6/55 (10.91%) | 6/9 |

**Same eight measured prompts.** The cover had three word errors, the inner screen five, and each synthetic voice zero in the same 48 words. U08, U12 and U54 differed on both screens. U13 differed on the inner screen only. The two additional inner errors came from U12 and U13. U07 was excluded from this paired comparison. One speaker and one device cannot establish a screen effect.

## First attempts in the original order

Each cell shows the word errors and review outcome. A match means zero normalized errors. “Read” means the speaker can request a visibility check. “Unsupported” means voice cannot answer this question and the app offers typing.

| # | Prompt | Expected review | Cover | Inner |
| ---: | --- | --- | --- | --- |
| 1 | U07 · Travel visibility | Read | No result | 1 · unclear |
| 2 | U08 · Jogging visibility | Read | 1 · unclear | 1 · unclear |
| 3 | U48 · Jogging visibility | Read | Match · read | Match · read |
| 4 | U12 · Private running route | Private | 1 · private | 2 · private |
| 5 | U13 · Change commute limit | Type change | Match · type change | 1 · type change |
| 6 | U03 · Commute visibility | Unsupported | Match · unsupported | Match · unsupported |
| 7 | U53 · Commute visibility | Unsupported | Match · unsupported | Match · unsupported |
| 8 | U54 · Commute visibility | Unsupported | 1 · unsupported | 1 · unclear |
| 9 | U56 · Commute visibility | Unsupported | Match · unsupported | Match · unsupported |

### Findings and handoff

- **Recognition.** Both screens missed the private route marker. The scorer flagged a “root” substitution only on the cover. Both reviews stayed private with no lookup. On U08, both screens moved from the expected read review to unclear. U07 and U54 also moved to unclear on the inner screen. Keep these prompts as regression tests. Preserve genuine homophones and negation when testing a decoder change.
- **Commute questions.** The speaker reported a correct transcript but no Ask on test 7. U53 matched on both screens. The existing rule excludes commute visibility from voice answers. The missing action is a usability gap even with correct recognition. UI&UX and Developer should explain the limit before recording, preserve the typed fallback and give the rehearsal its own Next control. The speaker also reported that typing appeared mandatory at U03.
- **Recovery.** The first cover U07 opened a track but recorded no Stop or upload. Its unedited retry matched all seven words. Cover U08 ended unexpectedly after review. The available events do not identify why. U13 and U03 ended with Type instead. Those events identify the control used, without establishing intent.
- **Safeguards.** Three lookups followed deliberate Ask actions, one for U48 on each screen and one on the U07 retry. No premature lookup, write, manual edit, profile change or active track at exit was observed. All five speech segments and three setup runs passed cleanup.

UI&UX approved the layout and privacy behavior after reviewing 36 masked speech frames. Full experience sign-off remains open for the missing voice action, the controls for continuing the exercise and the unexplained exit. For a follow-up, check U08, U12 and U54 on both screens with fresh, consented first attempts. A successful rerun should retain the U12 marker and its private review, route U08 to an explicit Ask opportunity, and keep U54 on the approved path without a lookup. Preserve this run for comparison.

## Verification scope

On 23 December 2026 one volunteer read the same [nine prompts](protocol.md#physical-comparison-protocol) on the closed cover (411 × 869) and open inner screen (749 × 750), without display overrides. The phone sent each deliberately submitted clip over USB to the offline Mac decoder. The comparison uses counts and masked evidence. No live audio or transcript is included. The counts cannot distinguish a reading variation from a recognition error.

The web build was `esRNCJMICQ4Yncddb7CF_` throughout. Both panels used decoder `09cebedf` and the same scorer. Runner `0995f90c` captured the [first two cover prompts](cover-part-1.json). Runner `8168bc28` added resume, clearer test instructions and a limited exit signal for the remaining cover segments and full inner run. Segments began at U07, U48, U03 and U53 on the cover, then U07 on the inner screen. The verifier rejects repeated or skipped positions. Voice input, scoring and application logic stayed the same.

The [count-only results](results.json) reconcile all 18 positions, including the missing result and excluded retry. [The synthetic baseline](synthetic.json) comes from [d7b133a](../route-marker/README.md). The earlier 79-case service run remains separate. These nine microphone prompts do not establish 79 live case outcomes. The measurements identify differences from a written script. They cannot determine whether a particular word was spoken differently or misrecognized.

See the [method, setup failures, browser controls and reproduction commands](protocol.md). The separate timed browser simulation had one GB route-marker miss. Neither supplied text nor simulated audio contributes to the microphone scores.
