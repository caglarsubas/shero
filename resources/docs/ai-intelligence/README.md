# Shero AI Intelligence · First quality baseline

**Latest speech check** · [Route recognition, voice wording and the Z Fold7](live/route-marker/README.md) · [Earlier first-pass comparison](live/first-pass/README.md) · [Replay instructions](live/route-marker/REPLAY.md)

**Speech and edit verification** · [First-pass recognition and explicit recovery](live/recovery/README.md) · [Original speech comparison](live/README.md) · [Repeat the checks](live/recovery/REPLAY.md)

**GitHub main · 23 December 2026 UTC** · [62/62 conversation cases and 17/17 Direct Review checks passed](verification/README.md#github-main-replay) at `77169ac`. Zero failures or regressions. See [per-case results](verification/77169ac.json) and [how to rerun both suites](routing/README.md#run-from-the-repository-root).

**Post-fix result** · [41/41 passed on `2fc2136`](verification/README.md). All 21 original misses were resolved, with zero regressions across the 20 controls. The findings below describe the original baseline.

**22 December 2026 · Revision 5 · Fictional members · Enrollment closed**

**Follow-up** · [Run the 41-case evaluation](suite/README.md) · [Review the fictional conversations and expected replies](suite/REVIEW.md) · [See the saved service results](suite/observed.json). The original 11 probes below remain a separate baseline.

**Explicit corrections and withdrawals worked. Three language gaps reproduced twice.** All 155 selected tests passed across 17 suites. Eight of 11 additional probes passed on each run. The [run record](evidence.json) identifies the local snapshot and test locations. This replay used a disposable PostgreSQL cluster and scripted adapters, with no live model or device access.

AI Intelligence owns understanding, questions and explanations across [J03](../Shero_Customer_Journeys.md#j03--tell-shero-about-myself), [J04](../Shero_Customer_Journeys.md#j04--review-my-story-and-sharing-choices), [J06](../Shero_Customer_Journeys.md#j06--decide-on-an-introduction), Ask Shero and later coaching. Algorithm owns pair selection. Developer sets engineering order.

## Three priorities for Developer and UI&UX

Use fresh fictional accounts with the [test clock](../Shero_Acceptance_Tests.md#test-harness) fixed and the engine off. Check the profile, permissions and queued effects before and after each request.

| Reproduce | Developer acceptance | UI&UX acceptance |
|---|---|---|
| **1 · Preserve time qualifiers (G2).** “I don’t want children right now” and “I don’t want children” both became [Children · No](../../../packages/domain/interview.ts#L145). The quote kept “right now.” Explicit confirmation could make this a [requirement](../../../packages/db/interview.ts#L698). | Preserve the qualifier or hold the field. Generic confirmation cannot create a general requirement. Skip leaves long-term intent unknown. Marriage and exclusivity stay independent. | Show “right now” beside the answer. Ask once about longer-term intent only if needed. Offer Skip. Check that the member can explain the effect on search. |
| **2 · Separate commute from date travel (G1).** Seed “My commute is 45 minutes. I’ll travel 30 minutes for a date.” Try “Make that 20 minutes”, “Change my commute to 20 minutes” and “My commute is 45 minutes.” [Ask](../../../packages/providers/ask.ts#L277) drafted travel edits for all three without saving. [Direct review](../../../packages/domain/interview.ts#L464) requested clarification on the first. | Require **zero travel drafts or writes** for these three. Clarify the ambiguous number once. “Change my travel limit from 30 to 20 minutes” must still preview, apply once and reset matching. | Name the subject and show 30 → 20. No Save for a commute. Cancel keeps 30. After saving, show matching off and offer separate permission. |
| **3 · Clarify which use (G3).** With both running permissions on, ask the visibility question below, then “Change that.” The [reply](../../../packages/db/ask-review.ts#L218) offered sharing or correcting the answer. “Matching” returned unavailable. | Resolve either use after one clarification about the selected detail. Reject stale context after withdrawal. Selection, “yes” or cancel alone changes nothing. | Ask [“Do you mean sharing or matching?”](../Shero_Conversation_and_Report_Spec.md#ext-18--one-request-across-journeys) once. Offer both choices in place. Keep correction separate. Verify keyboard completion without repeating the detail. |

**Assumptions.** “Right now” leaves long-term intent open. Stating a commute requests no travel edit. I prioritized a potentially overbroad requirement over a wrong draft and a recoverable dead end. The probes found no unauthorized disclosure or automatic change.

## Synthetic checks

- **P0-01.** Replaying the [scripted benchmark](../../../tests/benchmark-modes.ts) reproduced [M21](../validation/m21/modes.json) exactly. All 12 interviews completed across four modes, with identical corrected choices and report citations, three recovered misses and three rejected late finals.
- **P0-02.** [M20](../validation/m20/README.md#customer-journey-checks) and [writer tests](../../../tests/report-sections.test.ts#L96) cover ten supported sections, nine open after one anecdote, empty evidence and faulty drafts. [Private edits](../../../tests/rich-report.test.ts#L381) left reviewer options and both cards unchanged.
- **P0-05.** The [30 → 20 minute correction](../../../tests/ask.test.ts#L197) cleared matching permission for that limit. After reapproval, [only the owner saw the dated check](../../../tests/exact-sharing.test.ts#L315). Withdrawing sharing after one yes closed both cards, suppressed queued deliveries and made “Why this introduction?” unavailable to both members.

### Ask Shero · EXT-18

The optional [local classifier](../../../packages/providers/ask-engine.ts#L130) gets a short eligible question and fixed instructions, without profile, chat or drafts. It can return one of 12 intent labels or unknown. Shero validates the subject, [rechecks access](../../../packages/db/commands.ts#L141) and supplies [permissions](../../../packages/db/ask-review.ts#L192), [already delivered reasons or a neutral opener](../../../packages/db/ask.ts#L296). [Rules](../../../packages/providers/ask.ts#L122) handle edits and fallback. Members authorize changes. Interview [questions](../../../packages/domain/dialogue.ts#L47), [extraction](../../../packages/providers/extraction.ts) and [reports](../../../packages/domain/report.ts#L47) use separate scripted logic.

- **Clear.** “What would someone see about my running?” matched the portrait exactly. “I enjoy weekend runs” was approved for the reviewer and introduction recipient through March 14, 2027. Matching was allowed through February 12. No `ROUTE-X`, exact day, clarification or write. Withdrawal hid the line, preserved matching and invalidated the old context.
- **Ambiguous.** With running and travel available, “Change that” prompted [one question about which detail](../../../packages/db/ask-review.ts#L161). G3 fails after selection when two uses are visible.
- **Classifier evidence.** The [recorded engine run](../validation/ask-engine/engine.json) routed [five selected paraphrases](../../../tests/ask-live.ts#L22). Three received answers. J06 and J07 correctly returned unavailable. Rules alone recognized 0/5 in this replay. [Mock tests](../../../tests/ask-engine.test.ts#L110) covered invalid labels, outage and lost permission.

## Coverage against [§5](../Shero_Conversation_and_Report_Spec.md#5-acceptance-fixtures-and-release-evidence)

Thirty rerun tests carry CR tags. Some cover two IDs. [Build history](../BUILD_STATUS.md#m21--voice-and-text-interview) and [browser results](../validation/m21/verification.txt) document earlier runs. A mobile replay of all 14 personas with the microphone denied remains unverified.

| Case | Verified with fixtures | Still open |
|---|---|---|
| [CR-01](../../../tests/interview.test.ts#L170) | Three topics, no repeats, early Finish preserves gaps. | Unscripted multi-topic answers. |
| [CR-02](../../../tests/voice.test.ts#L208) | Review at eight active minutes, five more by choice, last answer retained. | Real pacing. |
| [CR-03](../../../tests/voice.test.ts#L61) | Only “no” added a fact through silence and two noisy tries. Typing recovered. | Brief negatives in noise. |
| [CR-04](../../../tests/voice.test.ts#L115) | Editable partial, late final rejected, one accepted turn. | Live interruption. |
| [CR-05](../../../tests/interview.test.ts#L192) | Skip, replay and pause preserved. [Keyboard](../../../tests/browser/journey.spec.ts#L151) covered disconnect, reload and no mic request. | Screen-reader recovery. |
| [CR-06](../../../tests/interview.test.ts#L322) | Sunday running rejected at extraction, [report](../../../tests/report.test.ts#L345) and wording approval. Clean cards and opener. | One injected fault traced through all four outputs together. |
| [CR-07](../../../tests/interview.test.ts#L358) | Kept 20 for dates, 45 for commuting. | Ask fails G1. |
| [CR-08](../../../tests/interview.test.ts#L387) | Commitment yes, marriage no, children unsure, exclusivity absent. | G2 loses time scope. |
| [CR-09](../../../tests/interview.test.ts#L417) | Conflicting limits prompt once. Skip holds the field. [25 minutes resolves it](../../../tests/interview.test.ts#L613). | Different time horizons. |
| [CR-10](../../../tests/interview.test.ts#L287) | History skip and [prohibited input rejection](../../../tests/setup.test.ts#L285) tested separately. | Skip then volunteer an exclusion. Check for repeat probes, filters and retained traces. |
| [CR-11](../../../tests/voice.test.ts#L300) | Stale spoken preview rejected, fresh replay applied once. [Concurrent confirmations](../../../tests/interview.test.ts#L539) tested separately. | Live spoken edit during a race. |
| [CR-12](../../../tests/report.test.ts#L218) | Normal at 89 s, delayed at 90, timeout at 180. Two retries, one successor, old result discarded. | Provider failure rates. |
| [CR-13](../../../tests/interview.test.ts#L439) | Reveal request rejected. Matching-only travel and private route absent from portrait, [reasons](../../../tests/explanation.test.ts#L12) and neutral opener. | Indirect clues in free-form advice. |
| [CR-14](../../../tests/report.test.ts#L441) | Withdrawal blocked publication. Deletion survived late work and edits. [Correction](../../../tests/report.test.ts#L369) hid stale claims. | Processor deletion and restore. |

## Recorded measurements and outstanding evidence

**Saved simulations.** Recalculated rank 27 of 30 for [M20](../validation/m20/benchmark.json) and [M21](../validation/m21/benchmark.json). Review p90 with the worker stopped was 28.9 and 34.5 ms respectively. Publication p90 was 208 and 180 ms, each 30/30 first attempts on time. The [first Ask run](../validation/ask-shero/chromium.json) and the latest [Chromium](../validation/ask-landing/chromium.json) and [WebKit](../validation/ask-landing/webkit.json) runs recorded three typed actions versus four direct for J04, with zero menu taps or clarifications. J06 took three versus two. The [Pixel emulator receipt](../validation/ask-landing/pixel/run.json) records read-only J03, J04 and J06 checks.

**Speech and providers.** With authorization, measure misses, recovery, corrections, completion and active versus elapsed time by mode, speaker, accent and noise, including one-word replies. Repeat the [benchmark](../Shero_Acceptance_Tests.md#provisional-latency-benchmark) against [release targets](../Shero_Product_Roadmap.md#first-session-release-evidence). Review p90 ≤2 s, publication p90 ≤60 s, ≥27/30 eligible first attempts on time. Failures count as misses.

**Human assessment.** Measure unaided correction, wrong visibility predictions before and after withdrawal, and whether members can name a useful insight or open question. Include VoiceOver and TalkBack. [P1-01/02](../Shero_Acceptance_Tests.md#p1--member-guidance-and-follow-up) advice quality, refusals, consented patterns across two distinct dates and later coaching remain open. The [venue test](../../../tests/meetings.test.ts#L200) covers one reversible planning choice.
