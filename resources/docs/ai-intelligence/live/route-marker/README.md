# First-pass route recognition and voice wording

**23 December 2026 UTC · 79/79 on each input with zero manual corrections and zero regressions.** The physical Z Fold7 passed 19/19 speech checks on the cover and 19/19 on the inner screen. These are separate test sets.

| Input on the Fold7 service | Offline | Live local classifier enabled | Word errors before → after |
| --- | ---: | ---: | ---: |
| Daniel | 62 + 17 | 62 + 17 | 1 → 0 of 310 |
| Samantha | 62 + 17 | 62 + 17 | 0 → 0 of 310 |
| Original typed control | 62 + 17 | 62 + 17 | N/A |

[Unedited replay](results.json) · [Exact service replay](service.json) · [Final screen checks](wording-screens.json) · [UI&UX review](../../../mobile-design/assistant/review/interaction/voice/README.md) · [Reproduce](REPLAY.md)

## Recognition and privacy

Only U12 changed among the [130 matched synthetic clips](../first-pass/audio.json). Daniel’s “root X” became “Route X”. Samantha’s “Route X” became “route X”. The script spells out the letter as “ex”. The original scorer normalizes this for word counts. Both raw transcripts remain intact. R11 stayed local and unavailable with zero classifier requests before and after the change.

The [decoder](decoder.py) now preserves native speed for clips with at least 200 active 10 ms frames. It counts frames with a sample above 1% of peak amplitude, starting at the first such sample. The other 107 clips retain the earlier 0.90 rate. A trial using elapsed span introduced “I’ll” into Daniel’s commute change. Counting active frames fixed that regression before the scored run. No prompt, transcript substitution or retry is used.

All 16 additional “root” and “route” sentences passed, including “the square root of X”. All 12 contrasts, 21 silence-padded replies and eight command pairs passed. These [controls](checks.py) are separate from the 79.

## What the service did

The 62 conversations and 17 Direct Review cases ran first against [the previous service](../first-pass/README.md) at `59d27e8`, then against the 141 service and test files from the Fold7 build, digest `734b92f3`. All case outcomes, decisions and call sequences matched. The second run used the app’s own 130 transcripts, identical to the independent decode. The [published app at `bd3bd54`](https://github.com/caglarsubas/shero/commit/bd3bd54713d024f4e972486c514126b3ebe17d47) matched all 225 entries in the [tested build manifest](../../../validation/voice-route/app.sha256).

Each live input made 19 primary calls to `ministral-3:8b` and seven separate probe calls. Six other probes stayed local. R07 and R08 exercised simulated failures with zero real requests. R09 withdrew sharing and rejected a stale selection. All nine boundary and six edit checks passed, including both unchanged-limit paths.

## Physical Z Fold7

The [first reviewed build](screens.json) distinguished silent examples from offline transcription, held private details for review and offered typing for changes. It still gave a confusing explanation for four commute questions. On final build `GkrXkEMuhXShbNjhT4gEs`, [the rendered comparison](render.json) changed only U03, U53, U54 and U56 for each voice. The prompt now says “I can’t check this by voice. Type your question instead. Nothing has been sent.”

Both [cover](../../../validation/voice-route/cover/run.json) and [inner](../../../validation/voice-route/inner/run.json) runs kept all eight commute questions and both private routes out of the classifier. Each screen made six deliberate lookups, none before Ask, with no profile changes. All 36 shared screenshots were byte-identical across builds. See the [cover commute prompt](../../../validation/voice-route/cover/us-U56-outside.png), [inner commute prompt](../../../validation/voice-route/inner/gb-U03-outside.png) and [private route](../../../validation/voice-route/cover/gb-U12-private.png).

The independent decode ran from 09:55:04 to 09:55:36 UTC. The two isolated live sessions ran from 09:55:45 to 09:57:45 and 10:11:18 to 10:13:20 UTC. Other jobs were active. These results measure behavior on known fictional inputs. The local host processed synthetic audio. The phone exercised the interface. Human speech, microphone recognition, on-device inference and latency remain unmeasured.
