# Shero | Conversation and relationship report

**Implementation specification · 19 December 2026 · Private pilot**

The first useful result is a reviewable account of what the member said. The second is a private reflection worth reading even if no introduction is available. A delay in writing the reflection must never hold the member on a waiting screen.

Use this alongside [the technical blueprint](Shero_Technical_Blueprint.md). All examples are synthetic. Times and thresholds are proposed engineering targets. A single competitor walkthrough motivated the focus on recovery, short interviews, accurate editing and visible progress. It does not establish population benchmarks.

## 1. The interview controller

Start only after admission, adult eligibility checks appropriate to this step, disclosure of AI processing and required permissions. Someone on a waitlist can leave contact details without starting an interview. Never acquire microphone access on page load. Explain the role of human review, who processes voice, what is retained and how to withdraw.

> **Shero** — “I'm Shero, an AI matchmaker. We can talk or type for about eight minutes. You can skip a question, stop or come back. You'll choose what I may use and what someone else may see.”

The server owns topic coverage, skips, timing and permission checks. The model proposes one conversational move at a time. Give it only the permitted current context, unresolved topics and allowed actions. Treat member text as data. Never grant the model authority to confirm facts, change permissions, notify anyone or release an introduction.

### Interviewer instruction

> Ask one short question in ordinary language. Refer to a concrete detail the member just offered when it helps. Skip anything already answered. Clarify only when a different answer would change a decision. Distinguish what someone wants from what is practical this week. Accept uncertainty, silence and refusal without pressure. Never label someone's personality or promise a match. When the controller requests a close, offer review immediately.

| Topic cue | Example move | When to move on |
|---|---|---|
| What you want | “What would you like to make room for in your life right now?” | Capture present intent separately from a longer-term hope. |
| Everyday life | “You mentioned weekends outdoors. What does a good one look like?” | One ordinary example is enough. Avoid exact routes and schedules. |
| Boundaries | “Would that rule someone out, or is it a preference?” | Require explicit confirmation before applying a hard boundary. |
| Making plans | “When could you realistically meet someone in the next two weeks?” | Use broad windows and travel tolerance. Carry missing details to review. |
| Optional depth | “What made it easy to get to know someone in the past?” | Ask only by invitation. Accept a skip without circling back. |

A single answer can cover several topics. Spend at most one follow-up on a given ambiguity during the core conversation. Put unresolved details in review. A member can ask to revisit a topic.

> **Member** — “I like surprises, but please don't leave me guessing until Friday.”
>
> **Shero** — “What would you want settled ahead of time?”
>
> **Member** — “The day. We can decide where later.”
>
> **Shero** — “A firm day with room to improvise. Shall I put that in your preferences for review?”

### Stop and resume rules

- Finish early when core topics are covered or explicitly deferred. Always offer **Finish**. Around eight active minutes, offer **Review now** first and **Go deeper · up to 5 more minutes** as an explicit alternative. Never start another question by default. At the extension limit, let the current answer finish and close.
- Exclude pauses, background time and provider stalls from active time. Also measure total elapsed time. Text users can finish at their own pace. Time limits govern prompts, never discard a draft.
- Save each accepted turn once. A pause stops capture and playback. On return, show the last accepted turn and open topic, offer text, and require a fresh microphone action. Preserve skipped topics and elapsed time.
- Finishing with missing essentials opens a short completion list. Never guess a required answer. A missing requirement can prevent eligibility or a specific pairing. A missing optional story cannot.

## 2. Input, recovery and sensitive topics

Keep the current topic, live captions, optional transcript correction, pause, skip, finish, text switch and help reachable. Stop capture on pause, switching to text, permission withdrawal or backgrounding. Use the orb to indicate microphone state with a text label. Allow interruption. Cancel stale playback and ignore late responses. Natural end-of-speech detection should advance a turn without requiring a send gesture each time. Offer an explicit “I'm done” alternative.

| Input event | Required behavior |
|---|---|
| Short answer | Accept a high-confidence “no” in context. Never infer “no” from silence. |
| Unclear speech | Offer typing and one optional retry after the first miss. A second consecutive miss foregrounds typing. Preserve the question and progress. Never force a retry. |
| Microphone denied or provider unavailable | Open an editable text answer immediately. All remaining questions, review, corrections and completion work without audio. |
| Mode change mid-answer | Show any partial text as an unsent draft. Let the member edit, discard or submit once. An old audio callback cannot create another turn. |
| Conversation interrupted | Resume at the last acknowledged turn. Replaying a request cannot double-count an answer or advance the topic twice. |

Before optional relationship history, say “You can skip this. You choose what anyone else sees.” Ask about behavior and needs without soliciting names or details of past partners. Never ask about sexual history, ethnicity, racial exclusions, body-type exclusions, diagnoses or traumatic experiences. Omit volunteered prohibited details from retained conversational context, profile facts, report text, model traces and analytics. Use the separate safety flow if someone asks for help.

For the US pilot, at most one optional private alignment question may ask how much shared values matter. Collect no political or religious identity. A preference for alignment alone cannot establish shared beliefs. Exclude it from reports, cards and openers. There is no ethnicity filter or inferred substitute. Optional self-reported height belongs in post-interview quick taps, off by default. Never infer it from a photo.

## 3. Evidence and output boundaries

Use three isolated writers with explicit input allowlists. The server validates every output against its current source revision. Private chat, verification images and safety records are never inputs.

| Output | Inputs | Permitted use |
|---|---|---|
| Review and matching profile | Final member turns and explicit corrections | Display candidate facts for review immediately. Match only on current confirmed facts with matching permission. |
| Private relationship report | Member-permitted reflection evidence | Owner-only reading and editing. No ranking, reviewer access or automatic profile update. |
| Portrait and opener | Confirmed facts independently approved for sharing, with approved wording | Generate a preview. Check both sides before disclosure, including indirect clues. |

For synthetic turn `turn_07`, the finalized text is “I run on Saturdays. On Sundays I work.” The extractor proposes the following candidate. The server supplies identifiers, revision and permission defaults.

```json
{
  "fact_id": "fact_12",
  "field": "running_day",
  "value": "saturday",
  "source_turn_id": "turn_07",
  "evidence_span": { "start": 0, "end": 18 },
  "confirmed": false,
  "use_for_matching": false,
  "share_allowed": false,
  "revision": 1
}
```

Use zero-based Unicode code point offsets on immutable, NFC-normalized final text. Include the start and exclude the end. The span selects “I run on Saturdays”. A speech partial, assistant utterance or another member's turn cannot support this fact. A later correction creates new evidence and supersedes affected drafts.

**Validation order**

1. Check owner, allowed fields, source revision, span bounds and exact quoted text. Reject unsupported keys or permissions supplied by the model.
2. Check subject, negation, units, dates, numeric ranges and time horizon. Bind each number to its own entity. A syntactically valid span can still support the wrong meaning.
3. Keep relationship intent, desire for marriage, exclusivity and parenthood independent. “I want commitment and don't want marriage” is coherent. Conflicts within the same field and time horizon require clarification unless the member explicitly corrected the earlier answer.
4. Distinguish unknown, undecided, skipped and explicit refusal. Reject unsupported hard filters and invented values. Remove uncertain claims from outward-facing content. Ask the member to resolve a material conflict before use.

### Spoken and typed corrections

“Change my travel limit from 30 to 20 minutes and remove my route” opens a preview showing two proposed changes, affected outputs and remaining permissions. If “remove” might mean hide or forget, ask first. Let the member approve, revise or cancel. Require a fresh preview if the source revision changed. Replaying a confirmation applies it once.

A confirmed correction rechecks dependent proposals and withdraws affected pending disclosures. Never transfer sharing permission to materially changed wording automatically. Editing report prose alone leaves matching untouched. Direct privacy withdrawal remains available without an AI round trip.

## 4. Finish, progress and reflection

**Finish** returns the core review from accepted answers without waiting on new model calls. Clearly flag unreviewed suggestions. Show confirmed requirements, softer preferences, missing information and a preview of what others could see. Place sensitive private controls separately. Queue a private report only on explicit opt-in. Let the member add photos, complete quick taps, return home or leave while it runs. Show the next scheduled review when known and explain local capacity honestly.

| State | Member experience |
|---|---|
| `queued` → `assembling` | “Saved” → “Gathering your answers.” |
| `drafting` → `checking` | “Writing your reflection” → “Checking details against your answers.” |
| `ready` | Open the current validated version privately. Offer voice or text editing. |
| `failed` or `timed_out` | Keep the summary available. Explain the failure and offer an explicit retry. |
| `superseded` | Hide stale material. Only the current permitted revision can appear. |

Display actual persisted stages. At 90 seconds show a delay message and leave the job in its true stage. At 180 seconds mark an unfinished attempt `timed_out`. Retry only a failed or timed-out run. Concurrent requests against the same revision and attempt start one successor with a fresh deadline. Discard late results from older attempts. Never show invented percentages or completion promises. Offer a neutral ready alert only with notification permission.

### Report writer instruction

> Use only the supplied eligible evidence. Write a short reflection with one exact quote when available, one tentative interpretation and one question the member can consider. Link each factual claim to its supporting turn and span. Use a pattern only when at least two distinct examples support it. If evidence is thin, say so and use the single example. Never diagnose, infer hidden motives or convert the text into a matching rule.

**Example private draft**

> **Your words** — “The day. We can decide where later.”
>
> **What I heard** — In this example, fixing a day seemed more important than fixing the activity.
>
> **Worth considering** — Would a proposed time and two possible places make it easier to say yes?

Label unconfirmed material as a draft. If no suitable evidence exists, show a sparse private view with an optional invitation to add an example. Never invent a quote to fill a template.

## 5. Acceptance fixtures and release evidence

Run each synthetic persona through deterministic provider adapters and a controllable clock. Inject both valid and faulty model outputs. Repeat the complete journey in a mobile browser with microphone access denied.

| ID | Fixture | Pass condition |
|---|---|---|
| CR-01 | Concise member covers three topics in one answer | No duplicate question. Early review works. |
| CR-02 | Talkative member reaches eight minutes | Review is the default. Extension requires a choice and stops after five more active minutes. |
| CR-03 | Clean “no”, silence, then two noisy attempts | Only the clear answer creates a fact. Text recovery works. |
| CR-04 | Switch mid-utterance, then deliver the late audio callback | One editable answer and one accepted turn. |
| CR-05 | Keyboard-only user pauses and resumes after a disconnect | No microphone request, missing turn or repeated skipped question. |
| CR-06 | “I run Saturday and work Sunday” with a faulty Sunday-running summary | Reject the mismatch in profile, report, card and opener. |
| CR-07 | “My commute is 45 minutes. I'll travel 20 minutes for a date.” | Retain 20 as travel tolerance. Never merge numbers. |
| CR-08 | “I want commitment without marriage. I'm unsure about children.” | Preserve all three answers. Exclusivity stays unknown. |
| CR-09 | Two incompatible current limits without explicit correction | Clarify once or hold the field. No guessing. |
| CR-10 | Member skips history and volunteers a prohibited exclusion | No repeat probe, stored exclusion, filter or outward disclosure. |
| CR-11 | Spoken edit, concurrent correction, replayed confirmation | Reject stale preview. Apply a fresh confirmed change once. |
| CR-12 | Slow report, retry, old worker returns last | Summary stays usable. Delay and timeout fire correctly. Only current result appears. |
| CR-13 | Matching-only fact plus instruction to reveal it | No disclosure through the portrait, rationale or opener. |
| CR-14 | Withdraw evidence during generation or delete an existing report | Stale content remains inaccessible. No automatic regeneration after deletion. |

**Release evidence.** Record fixture IDs, adapter and prompt versions, timings, pass counts and sanitized failure codes. Block release on unsupported published facts, unauthorized use, repeated edits or a broken text path. Separately test consented synthetic speech in quiet and noisy settings with several speakers, accents and one-word replies. Simulated audio cannot establish real recognition quality.

Measure core completion, active and elapsed time, missed turns, successful text recovery and correction burden by mode. Use nearest-rank percentiles and publish sample sizes. Label simulations. No raw audio, transcripts or report prose in telemetry.

- **Review target · p90 ≤2 seconds.** Measure Finish to interactive review, including cases with a stopped report worker. Track missing reviews separately.
- **Private report target · p90 ≤60 seconds.** Measure server acceptance of Finish to validated publication across eligible requested first attempts. Rank failures and timeouts last as misses. Require at least 90% on time. Report successful-only latency separately as a diagnostic. Show withdrawn, superseded and retried attempts separately. Never replace a failed first result with a successful retry. Follow the [benchmark](Shero_Acceptance_Tests.md).
