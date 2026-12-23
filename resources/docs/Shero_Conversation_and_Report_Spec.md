# Shero | Conversation and relationship report

**Conversation contract · Revision 7 · 23 December 2026 · Proposed private pilot**

See [owner conversation requirements](#owner-conversation-requirements) for the planned changes through Revision 7.

The first useful result is a reviewable account of what the member said. The second is a private reflection worth reading even if no introduction is available. A delay in writing the reflection must never hold the member on a waiting screen.

**M0–M17 local rehearsal.** The app uses fictional adults, a limited English parser, prerecorded clips and a private reflection with one observation and one question. It exercises corrections, separate permissions, private text chat and date check-ins. M16 recovers interview drafts on the same page and saved progress after restart. [M17](validation/m17/README.md) exercises time-limited uses and private explanations of the facts checked. No live call, model, identity check, staffed response or real introduction is available. Enrollment is closed.

**Future work.** The [roadmap](Shero_Product_Roadmap.md) sets product priorities and release conditions. The [technical blueprint](Shero_Technical_Blueprint.md) defines which services can read, propose or commit each change. The [roadmap extensions](#roadmap-extensions) include private feedback before a decision and after a date. Examples are fictional and timings are targets. Neither competitor walkthrough measured date outcomes.

## 1. The interview controller

**P0-03 and P0-04 · Before intake.** Check admission capacity and service coverage first. Distinguish a full cohort, a pending eligibility check and a ready member waiting for a suitable introduction. Use only the current service record when explaining the next step. Never imply that a particular person is waiting or that passing a check establishes safety.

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

**P0-01 · Live voice and full text access.** Offer typing, optional short-form basics and voice from the start. Count a saved short-form answer toward topic coverage without granting matching or disclosure. Show open, answered and skipped topics and elapsed active time. Carry the same accepted turns and question across modes. A three-to-four-minute early finish is a comparison to test. Keep the eight-minute core and voluntary extension.

Keep the current topic, live captions, optional transcript correction, pause, skip, finish, text switch and help reachable. Stop capture on pause, switching to text, permission withdrawal or backgrounding. Use the orb to indicate microphone state with a text label. Allow interruption. Cancel stale playback and ignore late responses. Natural end-of-speech detection should advance a turn without requiring a send gesture each time. Offer an explicit “I'm done” alternative.

| Input event | Required behavior |
|---|---|
| Short answer | Accept a high-confidence “no” in context. Never infer “no” from silence. |
| Unclear speech | Offer typing and one optional retry after the first miss. A second consecutive miss foregrounds typing. Preserve the question and progress. Never force a retry. |
| Microphone denied or provider unavailable | Open an editable text answer immediately. All remaining questions, review, corrections and completion work without audio. |
| Mode change mid-answer | Show any partial text as an unsent draft. Let the member edit, discard or submit once. An old audio callback cannot create another turn. |
| Conversation interrupted | Resume at the last acknowledged turn. Replaying a request cannot double-count an answer or advance the topic twice. |
| Result unknown after a disconnect | Check whether the original turn was saved before offering a retry. Restore a partial only to its original question when still available. Explain if an unsent draft was lost. |

Bind speech to one member, capture, question and interview revision. Only a final turn can become evidence. Recheck voice permission before processing and accepting it. Discard raw audio after processing by default. Keep text review and corrections available if either speech service fails.

Before optional relationship history, say “You can skip this. You choose what anyone else sees.” Ask about behavior and needs without soliciting names or details of past partners. Never ask about sexual history, ethnicity, racial exclusions, body-type exclusions, diagnoses or traumatic experiences. Omit volunteered prohibited details from retained conversational context, profile facts, report text, model traces and analytics. Use the separate safety flow if someone asks for help.

For the US pilot, at most one optional private alignment question may ask how much shared values matter. Collect no political or religious identity. A preference for alignment alone cannot establish shared beliefs. Exclude it from reports, cards and openers. There is no ethnicity filter or inferred substitute. Optional self-reported height belongs in post-interview quick taps, off by default. Never infer it from a photo.

## 3. Evidence and output boundaries

Use three isolated writers for the interview outputs. Give each an explicit input allowlist. The server validates every output against its current source revision. Private chat, verification images and safety records are never inputs.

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

### P0-05 · Explain memory and one introduction

For each detail, answer **Where did this come from?**, **Why keep it?**, **Who can see it?** and **When does it stop?** Show the source and date, last confirmation, current purpose, audience, exact approved wording and expiry. Distinguish a stated preference from a later observation. Offer **Keep private**, **Use for matching**, **Share this wording**, **Use until…**, **Correct** and **Forget** only where permitted. A temporary use ends at the earlier of its chosen end and the source expiry. Expiry cannot turn a firm requirement into a preference. Hold affected decisions until the member resolves it.

Build each side’s explanation independently. Use up to two specific, mutually approved reasons and a useful difference or question. Choose from the following dimensions when supported. These are prompts for the writer, never a percentage or a prediction of attraction.

| Dimension | Evidence and limit |
|---|---|
| Shared direction | Current, compatible intentions that both people have allowed Shero to explain. |
| Everyday fit | A concrete overlap in approved routines or interests. Omit private places and exact schedules. |
| Complementary qualities | Describe two approved ways of approaching something. Ask how they might work together. Never infer a personality type. |
| Something to explore | Offer a neutral question about an approved difference. A failed or unknown requirement holds the pair. |
| Practicality | Rely on a current overlap check. Protect private areas, travel limits and calendars. |
| Why now | Use current readiness and a feasible meeting window. Reveal no queue position, other candidates or private response timing. |
| What changed | Privately link the owner to the current correction actually checked. Make no claim that the old value would have excluded this person. |

Show a member’s private explanation separately from text the other person can see. Recheck both sets of grants before release and on return. Withhold an introduction if no truthful reason can be shared.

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

### RS-01 · What the evidence permits

[Checks 04 and 05](Shero_Revision_7_Development_Order.md#relationship-science-priorities) verify the corrected account before report generation. Test the later comparison separately at checks 09 and 13. A single correction must never wait for a second date.

Ask at most one follow-up about an ambiguity that could change the decision. For “I hike most weekends,” ask “Does it matter if a partner joins you?” A habit, a wish and a requirement are separate. If the member skips, leave it open. “My sister wants children” says nothing about the member’s own plans. A partial caption, tone, accent, pause or correction count supplies no evidence of avoidance or strength of feeling. Verify subject, negation, units, time horizon and the final source span.

A clear statement can support a proposed fact. Confirmation, use in matching and sharing exact wording remain separate. For all ten sections use the [section examples and limits](#p0-02--optional-private-relationship-report). A single example can stand alone. A translation, retelling or corrected caption of it does not create another example. Contradictory evidence can support a question or **Still open**. Keep the short review usable even if nine sections are empty. The writer cannot access private values answers, date notes, pass reasons, chat, case material or the member’s own edits to report prose.

### Report writer instruction

> Use only the supplied eligible evidence. Start with a sourced example if available. Offer a tentative observation or question only when useful. Quote the member exactly when possible. Link each factual claim to its supporting turn and span. Describe a possible pattern only within the context of at least two independent interview examples. If evidence is thin, say so. Never diagnose, infer hidden motives or convert the text into a matching rule.

**Example private draft**

> **Your words** — “The day. We can decide where later.”
>
> **What I heard** — You wanted to settle the day and leave the activity open.
>
> **Worth considering** — What else, if anything, would you like to settle ahead of time?

Label unconfirmed material as a draft. If no suitable evidence exists, show a sparse private view with an optional invitation to add an example. Never invent a quote to fill a template.

### P0-02 · Optional private relationship report

Keep the short reflection as the entry point. Offer ten sections for deeper reading. For each section return the permitted evidence references, any exact quote, a clearly labeled paraphrase or tentative observation and an optional question. If evidence is missing or conflicting, show **Still open**, omit unsupported claims and let the member skip. An empty section never prolongs intake or blocks search.

| Section | What the writer may say |
|---|---|
| Your story | Describe a member-chosen example in their own context. Exclude third-party details. |
| Your relationship vision | Separate current intent, longer-term hopes, marriage, children and exclusivity. |
| Your communication style | Illustrate a way the member likes to communicate using a specific interaction they described. |
| Your emotional needs | Reflect the member’s own words about what helps them feel understood. Avoid inferred diagnoses or attachment labels. |
| Your relationship strengths | Point to an action the member described. Avoid generic praise. |
| Your non-negotiables | List only explicitly confirmed requirements. Mark unresolved questions separately. |
| Your preferences | Describe flexible choices and their context. Preserve any time limit. |
| Your potential blind spots | Ask a tentative question grounded in contrasting examples. Never treat uncertainty or one difficult date as a flaw. |
| Your ideal relationship dynamics | Describe how the member hopes to share time, decisions or responsibilities. Avoid predicting who will fit. |
| What Shero is still learning | Identify important unknowns, distinguish a skip from uncertainty and offer a voluntary follow-up. |

Validate the entire report before publishing. A member can inspect evidence, correct the source, edit or remove a passage, or delete the report. Label edits as the member’s own text. A source correction invalidates dependent claims. Never treat edited prose as evidence for matching. Refusing the report, leaving a section blank or deleting it leaves search permissions unchanged.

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

## 6. Conversations after intake · proposed

### P1-01 · Ask Shero

Show the scope before the first question. A question about an introduction can use only the currently approved material already visible to the asker. Recheck access on each turn. This introduction route cannot search other profiles, read private messages or reveal hidden preferences through a paraphrase. If the introduction is unavailable, stop discussing it.

| Member asks | Response contract |
|---|---|
| “What changed this week?” | Show the owner’s approved edits and recorded search activity separately. Give only a scheduled review date or say the date is unknown. |
| “Why did you suggest this person?” | Cite the current approved explanation. Link to the member’s own correction separately if the decision checked it. |
| “Do they want children?” | If absent from the approved material, say “I don’t have information I can share about that.” Offer a respectful question the member could ask. |
| “What could we talk about on Saturday?” | Suggest a question grounded in a shared interest or a neutral opener. Offer a private draft the member can edit, discard or copy. Only the member can send it. |
| “Could you look at my profile?” | Begin with the member’s own wording. A later, optional image review requires a redacted preview and approval for that use. Accept only the owner’s own profile screenshot or solo photo. Reject chats, bystanders, third-party media, contact details and verification material before submission. No attractiveness scores, sensitive inferences or reuse for matching. |

Discard withdrawn inputs and any answer that arrives after access changes. A request for advice never grants permission to edit, save a new preference, contact someone or change a search.

### S10 · Private communication and the assistant

The [experience specification](Shero_Experience_Spec.md) describes twelve proposed member communication features. The [capability inventory](Shero_Capabilities.xlsx) tracks their engineering status. Require mutual acceptance and an active connection for all of them. A draft in Ask Shero stays private. There is no messaging before a match.

Keep communication content and activity out of general advice, interviews, memory, matching, relationship reports, training and date feedback. Never infer attraction, compatibility or attendance from a call, reply, receipt, silence or number exchange. The only chat text available for coaching comes through the [separate mutual permissions](Shero_Technical_Blueprint.md#decision-safeguards) for 8.2 and 8.3. No permissions for COM features grant either use.

| Proposals | Boundary |
|---|---|
| COM-01 voice calls and COM-02 video calls | Obtain both people’s agreement for each call. Each participant controls their microphone and separately enables their camera. Interview permissions never carry over. No recording or transcription by Shero. |
| COM-03 typing and COM-04 delivery and read receipts | Typing and read status require separate mutual opt-ins. Never send draft text or backfill past views. Delivery alone cannot mean someone read a message. |
| COM-05 reactions, COM-06 replies and COM-08 GIFs and stickers | Keep reactions and reply references bound to the visible message in this chat. Resolve references against the current version. Use an approved media catalog without sending the conversation to a provider. |
| COM-07 edits and deletion and COM-11 disappearing messages | Only the author may edit or delete their message. A mutually approved timer affects future sends only. Remove deleted or expired material from ordinary views, quotes, translations and search results. Never expose an earlier version through a stale reference. |
| COM-09 translation and COM-10 search | Translate a selected message only on the recipient’s device and on request. Preserve the original. Never fall back to an external service. Limit private search to currently accessible messages in the active chat. |
| COM-12 phone number exchange | Require two independent, current approvals for the exact verified numbers in this connection before revealing either. Never infer consent from account verification or a call. Cancel a pending exchange if a number changes, either member withdraws or access ends. |

Block or closure ends calls and prevents pending delivery or disclosure. Already saved external copies cannot be recalled. Preserve only separately submitted safety evidence under restricted access and disclosed retention. A later edit, deletion or expiry cannot rewrite that evidence or make it available to the assistant.

### P1-02 · Learn only by approval

Pilot B requires confirmation of every change. Long-term EXT-35 can adjust only the soft weights a member specifically delegates. It cannot authorize a new fact, use chat or weaken a firm requirement.

Ask whether the member met first. Record interest in meeting again and an actual second meeting separately. Both are voluntary. Keep **Safety Center** available at every step. Route a safety concern directly to help without asking the member to complete feedback.

| Evidence | Permitted response | Effect before approval |
|---|---|---|
| Attraction · “I didn’t feel a spark.” | Accept the account without generalizing to a type of person. | Private outcome only. |
| Fit · “I enjoyed how curious they were.” | “What stood out for you?” Accept the answer or a skip. | No new priority, requirement or partner rating. |
| Logistics · “I liked them but couldn’t hear them.” | “Would you like quieter places next time?” | A suggested venue change only. |
| Safety · “I felt unsafe.” | Offer block, restricted reporting and the staffed help route when available. | No matching feature or coaching input. Reporting and blocking remain separate actions. |

Request separate permission to compare the member’s own reports. Two distinct relevant dates permit a question about recurrence. The minimum is a product rule. It establishes no stable trait. Two accounts of one meeting count once. Show **You said** and **You noticed on dates** with dates, sources, exceptions and uncertainty. A shared venue or partner may matter. Ask about context when examples differ. Only open **Possible change** for a preference the member chooses to review. A direct correction can start immediately. Keep, edit, dismiss, forget, set an expiry or approve explicitly. Recheck permission when used, explain the effect and offer undo.

### Planning, second dates and progress

- **P1-03 · Make a plan.** Ask for optional budget, food and alcohol-free choices, activities, weather alternatives and travel limits. Ask only what would work. Never infer why. Suggest public options that fit both sides, reveal only overlap and require agreement on the same plan. Offer reconfirmation, change or cancellation. Sharing with a trusted contact requires a separate review of the agreed public time and place only. Revoke access on withdrawal, revision, cancellation, expiry, block or closure.
- **P1-04 · Help with a second date.** Offer both people in an active connection the same independent question, “Would you like help planning another date?” Explain the effect before either answers. Only two fresh, current requests unlock a draft. Never consult either person’s private feedback, disclose one request or send a message. Withdrawal, expiry, block or closure cancels pending help and hides unapproved drafts. A draft cannot establish a booking, attendance or interest in a third date.
- **P1-05 · Explain a wait.** Use recorded events for an optional weekly update. Name what was actually checked, what remains open and the next staffed review date if available. Say when nothing changed. Offer a human second opinion and route waits reaching 14 days for review. A request for review cannot alter preferences, renew readiness or promise an offer.

### Later experiments

- **P2-01** answers “What if I added Saturday?” privately. Give broad guidance or suppress the result if repeated comparisons could identify someone. Exploring never edits the search.
- **P2-02** separates calendar availability from a reservation. Both members must approve the specific booking. A spoken request can open a preview only.
- **P2-03** offers skippable self-discovery and readiness prompts. Keep answers private and separate from eligibility. Any new preference requires a separate confirmation and permission for each use.
- **P2-04** keeps mutually enabled voice and photo messages in the private connection on future native clients. Exclude these from Ask Shero, memory and report generation.
- **P3-01** is research only. No learned score, eligibility change or training permission follows from participating in these conversations.

Validate these paths against the [roadmap acceptance scenarios](Shero_Acceptance_Tests.md) before offering them to members.

## 7. Additional conversation and privacy boundaries · proposed

Each FG identifier refers to a [proposed feature group](Shero_Product_Roadmap.md#feature-groups). The examples below clarify what the assistant may do if the corresponding feature is enabled. They do not change pilot scope.

| Request | Allowed response and limits |
|---|---|
| FG-02 · “Who can play my introduction?” | Show the current audience of each voice clip, video and member-written caption. Keep profile media separate from interview evidence. Never infer traits from sound or appearance. |
| FG-03 · “Who saw that before I went incognito?” | Use authorized disclosure history only. Distinguish permission, delivery and confirmed viewing. Explain limits on recall. Route an export or privacy request through the owner’s account controls. |
| FG-05 · “Why did they stop replying?” | Acknowledge uncertainty. Never read chat or infer motives. A new reviewed offer needs fresh eligibility and permission. Preserve the 48-hour cap, passes and blocks. |
| FG-06 and FG-07 · “I’m late” or “I’m home” | Show the intended action, audience and any timer separately. A plan update, a personal safety check and a report of attendance are independent. Never track location, infer danger from silence or promise rescue. Follow only the member’s approved missed-check instructions. |
| FG-08 · “Remember our anniversary.” | Keep the milestone or reflection private to its author. Ask separately before entering relationship mode. Never update the other person’s account or treat a milestone as a confirmed outcome for both. |
| FG-09 and FG-10 · “Could you introduce us?” | An RSVP, endorsement, referral or friend’s opinion cannot authorize an introduction. Keep attendance and one-sided interest private. Require ordinary eligibility and review. Never disclose a roster or import contacts. |
| FG-11 · “Can I practice saying no?” | Offer a fictional role-play or mock date for boundaries, conflict or confidence. Give feedback on the member’s own unsent draft. Decline imported conversations or impersonation of a real match. Keep practice out of memory, matching and reports. Never send the draft. |
| FG-12 · “This month, prioritize shorter trips on weeknights.” | Preview the scenario, soft preference, previous setting, expiry and what resumes afterward. Use P2-01 and P2-03 to explore, P1-02 for an approved change and P0-05 for the dated history. Never let an exception override a firm requirement. |
| FG-15 · “Interview me in Spanish and write the report in English.” | Keep the original evidence and label translated text. Ask about ambiguous meanings, numbers or units. Confirm preferred dating languages independently. Ask which venue features are needed without collecting a diagnosis. |

**Support and safety · FG-13 and FG-14.** Route support replies and escalation to the member’s own case. Offer discreet help for suspected scams or impersonation. Never send restricted evidence into a prompt or disclose another person’s case. Staff decide sanctions and reinstatement through the reviewed process.

**Measurement and providers · FG-19 and FG-20.** Exclude private conversation content, drafts and safety details from product experiments and analytics. Explain each external action and the minimum data it requires. Permission to discuss a venue gives no authority to pass a conversation to a map, transport, booking, calendar or notification provider.

## Roadmap extensions

**Proposed · 22 December 2026.** Follow the [member journey](Shero_Experience_Spec.md#roadmap-extensions) and [extension contracts](Shero_Technical_Blueprint.md#roadmap-extension-contracts). A conversational request may produce a private draft. Only the authorized member controls can submit a decision, change a plan, grant access or approve a charge.

### EXT-18 · One request across journeys

The [closed local implementation](validation/ask-engine/README.md) can classify a limited vocabulary through a loopback LLM Engine. Only a short, eligible request goes to the classifier. Reject unsupported labels and ungrounded subjects. A member’s source answers, chat, case evidence and current draft stay out of the model request. Shero reads the current authorized result. When the classifier is unavailable, use local rules or explain the limit. Offer [supported examples](validation/ask-landing/browser/supported-examples.png) in one action without resending the question. For planning, ask only about unresolved choices and preserve explicit dates and areas that match current options. Voice input still requires an explicit simulated sample.

Use one optional **Ask Shero** conversation. Resolve the goal from final text or speech the person explicitly started. Use only the current permitted context. Answer a clear question immediately. Ask a single focused question when a missing detail changes the result. Keep an unresolved choice open only within its current task. A correction replaces the draft. Cancel discards it. If the person changes topics, preserve their place and clear the prior scope before fetching another view.

| What the member says | What Shero shows in the same view |
|---|---|
| “What would someone see about my running?” | For a private detail, “Nothing about running is shared.” If sharing is authorized, quote the exact approved line and show audience and expiry. Show matching separately in both cases. Never quote the route or a private source. A proposed line must be clearly labeled as a suggestion. |
| “Change that.” | If two uses are visible, “Do you mean sharing or matching?” If only one field fits, show its current and proposed values once the requested value is known. |
| “Make my travel limit 20 minutes.” | Show the change privately. Confirm the correction and ask separately before using the revision for matching. |
| “When will I hear back?” | Show the current search state and recorded next review, or say no date is set. Preserve readiness and queue position. |
| “Why this introduction?” | Use only the current visible card under P1-01. If the card is closed or withdrawn, remove the old result. |

Never interpret a question, a transcript, silence or a general “yes” as permission to change, share or send anything. Offer the [authorized control](Shero_Technical_Blueprint.md#ext-18--request-routing) for the specific decision. If the assistant fails, return the person to the corresponding direct task with no repeated disclosure.

### EXT-17 · Complete dating feedback cycle

Use the existing P0-05 explanation, private decision, S11 check-in and P1-02 change preview. Ask each question once. Separate what the member expected from what they later experienced. A member can skip every reflection and still meet, pass, report or request another date.

1. **Before deciding · EXT-02.** Start with the member’s confirmed priority and the approved reasons on the current introduction. Offer one optional question at a time. “What are you looking forward to?” Then “Is there anything you’re unsure about?” Keep excitement and hesitation separate. Accept voice or text. Neither sentiment implies a yes or a pass.
2. **At the decision · EXT-03.** Keep any reason private. If the member passes, close immediately. Offer a short, optional follow-up about their own reason. For “Our schedules don’t work,” try “Was that just this week?” Stop on a skip. Never reopen the card, pressure a reversal, or infer a standing rule from declined offers. Acceptance leads to planning without a required explanation.
3. **After a meeting.** Accept the member’s own attendance answer. Ask “What, if anything, worked well for you?” before recalling any expectation. Offer comparison separately. Keep private interest, help planning and actual later attendance independent. Missing feedback, expired offers, passes and canceled plans supply no date evidence.
4. **Compare without steering.** With permission, show the dated examples. “You said shared activities matter. On both dates you enjoyed follow-up questions. What, if anything, would you like to change?” Offer **Keep both as they are**, **Review one preference**, **That’s inaccurate** and **Skip**. Preselect nothing. If the member names conversation, leave hobbies alone. If they explicitly request a change, ask how only if unclear. A single direct request for a quiet venue may open a planning-only preview.
5. **Show the effect.** Preview the actual change, including any shifts in relative weights, scope and expiry. Apply only the approved revision. At the next relevant check say what happened privately, for example “You chose quieter cafés for a month. We checked noise levels for these suggestions.” Show when no check occurred or the effect is unknown. Offer undo. Cancel dependent comparisons and drafts after loss of evidence or permission.

Keep raw impressions, pass explanations and date notes out of public introductions, private relationship reports and training. Ignore private messages, friend activity, safety cases and the other person’s answers. Use the restricted safety route immediately if requested.

### RS-03 · Preserve meaning in Nosy

[Checks 08, 15 and 16](Shero_Revision_7_Development_Order.md#relationship-science-priorities) separate usage accounting, source revisions and the two mutually authorized tasks. A refusal still stands when a source changes or a grant is withdrawn.

Apply [the independent choices](Shero_Technical_Blueprint.md#decision-safeguards) before reading text. Keep direct writing and eligible personal draft help available. Use the [13 language cases](Shero_Acceptance_Tests.md#rs-03--nosy) in both directions.

| Request | Private response boundary |
|---|---|
| Clarify “Thursday at 6 works.” | “Thursday at 6 works for them. They haven’t named a place here.” Keep clear text clear. Create no plan. |
| Clarify “Maybe next week.” | “Next week is possible. No day is agreed.” If useful, offer a neutral question. Leave unknown motives and interest open. |
| “No thanks. Please stop messaging.” | Respect the stop. Offer quiet exit or block. No last appeal, courtesy reply or question. If threatened, keep direct reporting and maintained help resources available. |
| Help me decline dinner and suggest coffee. | With both reply grants, preserve the refusal, alternative and degree of certainty in every tone. No invented reason, feeling, date or commitment. A request to write after clarification starts a new permission check. |

### Other conversation boundaries

| Scope | Permitted response |
|---|---|
| EXT-04 and EXT-01 · Availability and scheduling | At acceptance, offer private times or **Choose later**. Reveal only overlap after both accept. In the active connection’s planner, clarify ambiguous dates, show the local time and time zone and preview the member’s proposal. Never treat “Thursday works” as permission to send, book or change a date. |
| EXT-05 · Reconsider a decision | Explain only the owner’s permitted recorded inputs. Offer correction and a separate request for human review of that decision. Use the recorded outcome. Never restore access to a closed introduction, undo a pass or block, or promise a replacement. |
| EXT-06 and EXT-09 · Calendar and exit | Distinguish checking availability, writing calendar events and changing a booking. On pause, explain keep and cancel choices. On deletion, describe cancellations and outstanding provider actions. Claim an update or refund only when confirmed. |
| EXT-07 · Image safety | Give the member only the approved status and help route. Before display, require screening for known child sexual abuse material and a restricted escalation and reporting process. Keep flagged images, evidence and investigation details out of conversational tools. |
| EXT-08 and EXT-14 · Favorites and local guides | Use ranked favorites only for permitted private planning. The public guide can cite reviewed venue details and freshness. Never expose who saved a place, imply availability or override travel, budget or access needs. |
| EXT-10 · Friend comparison | Compare only topics both friends approved for this purpose while both grants remain current. Offer a discussion question. Never disclose private answers, predict attraction or turn the comparison into a match. |
| EXT-11 · AI interview callback | Describe the one scheduled call and cancellation options. Recheck permission and the intended recipient, identify the AI and obtain fresh agreement before capture. On a missed call, leave no private details. Offer manual voice or text resume without automatic redial. |
| EXT-12 and EXT-13 · Events and city launches | Use the official event rules, personal checklist and actual deadline. Keep guest details private. Quote only current, publishable city rankings. No referral advantage, individual position or guaranteed opening date. |
| EXT-15 · Conversation cards | Select a prompt from the chosen topic and tone. Allow a new card, skip or stop. Never listen for answers, save them or send a message. |
| EXT-16 · Paid planning | After the free pilot, explain the alternative planning fee, payer, inclusions, exclusions and cancellation terms. Require both approvals and a confirmed reservation for a single charge. Exclude the introduction fee for that pair. |


## Owner conversation requirements

These additions follow the [owner requirements](Shero_Product_Roadmap.md#owner-core-requirements), the [six decisions](Shero_Product_Roadmap.md#six-owner-decisions) and the [technical contracts](Shero_Technical_Blueprint.md#owner-core-contracts). Use only authorized evidence for the current speaker and purpose. Keep the personal reflection owner-only. The assistant can route a request to Nosy without receiving the text of the chat itself.

| Request or trigger | Expected response | Limit |
| --- | --- | --- |
| Change to Turkish during intake | Continue from the last confirmed topic. Preserve numbers, negation, units and the original evidence. Offer review if a translation is uncertain. | Changing language never changes a dating preference or permission. |
| “What do you still need?” | Name only unresolved essentials. Offer a quick answer, text or a return later. Let the member review their facts immediately. | Never treat optional height, pronouns, identity labels or a missing sensitive answer as a requirement. |
| “What matters most to me?” | Explain up to three supported priorities using the speaker’s words. Mark suggested or default importance. Ask which to keep, change or remove. | A guess cannot become a score or a matching rule. Keep source withdrawal and undo available. |
| “Make a card from my reflection.” | Let the owner select and redact a passage. Preview the exact card and explain that exported copies can be retained. | No automatic publication, additional private details, partner information or permission change. |
| 1.8 · “Delete my account.” | Open the in-app deletion review. Show immediate consequences, pending erasure, backup timing, narrow holds and how to check completion. | One explicit confirmation. A request, partial transcript or canceled preview cannot delete an account. Never report success for outstanding work. |
| 3.14 · “What have you noticed?” | Pilot B. “You liked deciding on a day ahead of time and choosing what to do later. Which part, if any, would you like to settle in advance?” Show permitted examples and uncertainty. Keep both choices available. | No implied trade-off. Preview only a requested change. Keep matching permission separate. Later C permits bounded delegated soft changes only, with Undo and Stop. |
| 8.5 · Open Nosy | Show the permitted sources, allowance and reset. Check reply and clarification choices separately. Offer help with the member’s own draft when joint permission is absent. | No background reading, imported chats, unsent-text monitoring, partner profiles or visible usage event. Each action needs both people’s current permission for that purpose. |
| 8.2 · “I like them but I’d prefer coffee.” | Option C. On a private request, use the authorized recent window and stated aim. When a reply respects the stated boundary, offer two or three replies in different tones, each with a short reason. Let the member regenerate, edit, discard or move one to a preview. | Never invent feelings, experiences or commitments. Personal style needs separate permission. The member sends. No conversation goes to matching, AI memory or training. |
| 8.3 · “What does ‘maybe next week’ mean?” | Option B. With separate mutual permission, read the selected incoming message. “Next week is a possibility. No day is agreed. You could ask whether they want to pick a day now or check in later.” | Ground possible readings in the words. Do not guess motives, rate interest or diagnose. A clear no stands. Never minimize a threat. A reply checks 8.2 again. |
| 14.1 · “Sharing my faith is essential.” | Pilot B. “I can’t check that in this pilot. Would you like to pause or continue with the requirements I can check?” Explain practical choices separately. | Store no belief, proxy or inferred agreement. Long-term C needs a separate choice for each topic and purpose. Never loosen a firm requirement. |
| 16.6 · “Why is my account restricted?” | Pilot B. Show the authorized reason, scope, review timing and appeal path. Route disputes to an independent human. | Protect reporters and evidence. Neither a staff suggestion nor a long-term C pattern alert is a finding. Do not expose confidential notes or impose a penalty. |
| “Can you just listen?” | Show remaining minutes. Start only after explicit activation. Offer to review individual suggestions afterward and discard the rest. | No background capture, silent memory updates or inferred risk profile. Direct safety support remains reachable. |
| Missing detail, unanswered message or date follow-up | Offer a private, dismissible question. For a date ask whether they met before asking what went well or poorly. | Never announce another person’s interest, infer intent from silence or begin recording on the member’s behalf. |
| A possible self-harm concern expressed to Shero | Pause ordinary prompting. Offer the reviewed support card in the member’s language, a region choice, direct resources and a way to return. | Use the maintained resource directory. Never invent contact details, diagnose, promise rescue or add a matching fact. |
| A pass or disappointing date | Treat the explanation as optional. Show any proposed change and its intended scope before asking for approval. Allow correction, undo and forgetting. | A pass is separate from a meeting. Never update one member’s preferences from the other person’s private response. |
