# Shero | Acceptance tests

**Revision 7 · 23 December 2026 · M0–M5 baseline and roadmap acceptance scenarios**

This is a test specification. Each row is a scenario to implement, with its ID in the test name. A passing local suite proves behavior against controlled inputs. Keep live enrollment disabled until the independent pilot checks at the end are complete.

## Test harness

- From the pnpm workspace root run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm test:e2e`. Include Vitest unit and real PostgreSQL integration tests in `pnpm test`. Use Playwright on the mobile web app for member journeys.
- Use an isolated, disposable database per worker. Freeze time at `2027-02-08T15:00:00Z`. Advance the same clock across web, jobs and tests. Control worker delivery, retries and transaction barriers explicitly. Avoid wall-clock sleeps.
- Use synthetic adults A–J in DC and separate reviewer, support, safety and organizer roles. Fake speech, language, verification, media, payment and messaging adapters. Reject unexpected outbound requests. Never load the research PDF, actual interviews or real identifiers into tests.
- Assert the visible result, authoritative database state and allowed side effects. Inspect both parties’ API responses, queued notifications and fake-provider payloads. Clear fixtures between tests. Report failed IDs, seed, clock and sanitized event codes.

## M0 · Bootstrap and isolation

| ID | Exercise | Expected result |
|---|---|---|
| M0-01 | Start from empty PostgreSQL, apply migrations twice, seed twice and restart web and worker. | Stable identities and counts. Health checks pass. No duplicate jobs or external credentials needed. |
| M0-02 | Remove the database test marker and attempt fixture reset. Boot a deployment configuration with test sign-in enabled. | Refuse unsafe reset and reject test access outside isolated environments. |
| M0-03 | Stop the worker, queue one fixture job, restart and deliver twice. | One durable result. The web request returns before job completion. |

## M1 · Text journey and private reflection

| ID | Exercise | Expected result |
|---|---|---|
| M1-01 | Try uninvited, out-of-area, underage and missing-consent sessions through UI and API. | No sensitive intake or paid processing. Only eligible waitlist cases receive minimal opt-in. Declining optional research never blocks service. |
| M1-02 | Complete intake by keyboard with microphone denied. Interrupt, reload, retry a turn and resume. | Same confirmed progress, one stored answer per turn, no audio permission request. Visible focus and usable progress controls. |
| M1-03 | Finish with the private report option off. Repeat in a fresh case with explicit opt-in and a suspended worker. | Immediate editable summary in both cases. Zero report jobs when off. One job when on, even after duplicate Finish. Review, confirmation and other setup continue independently. |
| M1-04 | Resume the worker through assembling, drafting and checking, then reload on another device as A. | Show actual progress and the private result. No fabricated ETA. B and routine reviewers cannot read it. Report contents never enter ranking. |
| M1-05 | Stall an opted-in run. Advance to 89, 90 and 180 seconds from Finish. Retry twice concurrently, then release the old result. | Ordinary progress at 89, delayed notice at 90, `timed_out` at 180. One new attempt per explicit retry action. Old completion cannot overwrite it. |
| M1-06 | Simulate a worker crash after provider response, an explicit failure and a stale profile revision. | No duplicate published result. Failed attempt offers recovery. Superseded content cannot reappear. A valid profile remains independently usable. |
| M1-07 | Set private route `ROUTE-X`, matching-only family plans and shareable “weekend runs.” Preview a correction, cancel, then confirm once. Replay an older preview. | Cancel changes nothing. Confirm affects only selected fields. Reject a fresh confirmation of a stale preview. Replaying an identical idempotency key never repeats a change. Portrait shows approved wording only. Hidden facts cannot be reconstructed from explanations. |
| M1-08 | Inject Sunday for Saturday, combine a relative's age with an age gap, or replace “unsure about marriage” with a firm requirement. | Reject each unsupported claim or request clarification. Keep intent, exclusivity, marriage and children independent. No incorrect claim reaches a publishable output. |
| M1-09 | Use a fixture-only ready state with no counterpart. Refresh readiness weekly and reload after 14 days. No live verification or release. | Home shows the next review date, edit and pause. No guaranteed match or identifiable counts. A reviewer sees the prolonged wait. |

## M2 · Voice, quick setup and trust

| ID | Exercise | Expected result |
|---|---|---|
| M2-01 | Simulate quiet, noise, a short yes, interruption, recognition failure and disconnection. Switch to text mid-turn and back. | Text always works. Offer it after one missed capture, foreground it after two. Preserve position without forcing repetition. No phantom answer. Stop capture on pause or mode switch. |
| M2-02 | Reach the eight-minute target, decline extra depth, then test a separate opt-in for five more minutes. | No automatic extension or forced disclosures. One topic at a time. Missing required facts stay unresolved and block only dependent decisions. |
| M2-03 | Say “Remove my running route but keep the weekend activity.” Review and confirm the change. | Same preview and confirmation rules as text. Revoke affected content and stale drafts. Unrelated preferences remain intact. |
| M2-04 | While processing a report, add a synthetic photo, skip optional quick taps, decline notifications and inspect account controls. | Progress survives navigation. No automatic disclosure or permission prompt loop. Pause, delete, safety help and bug reporting are reachable. |
| M2-05 | Follow a community link. Join explicitly. Separately permit matching, then disclosure, then revoke both. | Attribution alone gives no membership. Self-declared affiliation is optional, revocable and at most a soft signal. No priority, bypass, roster exposure or disclosure without permission. |
| M2-06 | Supply a prohibited ethnicity preference, an unsolicited health detail and a private values answer. | No ethnicity filtering or inferred substitutes. No health memory. Allowed private values stay out of prose, cards, reports and openers. |
| M2-07 | Exercise failed selfie capture, pending appeal, successful retry and duplicated verification callback. | Separate account, age and photo checks. Hold unresolved cases. One final verification decision. Media never enters matching inputs. |

## M3 · Pairing and release

| ID | Exercise | Expected result |
|---|---|---|
| M3-01 | Violate one reciprocal requirement, leave a must-have unanswered, remove shared availability or test a prior pass. Try reviewer override. | Each variant excludes the pair. Neither a shared community nor staff approval can bypass eligibility. |
| M3-02 | Use the graph below. Submit simultaneous approvals for A–D and A–B from separate transactions. Retry the winning request. | One proposal involving A, two reserved members, no orphan reservation and one delivery per recipient. |
| M3-03 | Revoke disclosure or change intent between review and dispatch. Repeat after one yes. | Withdraw stale proposal, suppress queued content, release both slots and require fresh review. |
| M3-04 | At 47h59m record A's yes. At exactly 48h attempt B's yes and replay expiry. Separately test two timely yeses. | First offer expires once, revealing no private choice. Two timely yeses open one connection that survives proposal expiry. |
| M3-05 | Compare pass, withdrawal, pause and silence. Try releasing without human review. | Neutral closure, distinct private reasons and no automatic replacement. Unreviewed proposals cannot be delivered. |

**Graph oracle.** Seven ready members A–G have only edges AB, AC, BC, AD and EF. Sorted degrees are 0, 1, 1, 1, 2, 2, 3. Median is 1. Zero-option share is 1/7. Maximum simultaneous coverage is 6/7 via AD, BC and EF. Block BC and coverage becomes 4/7. G remains in both denominators. Compute this diagnostic before any batch cap or reservations. Empty pools display unavailable.

## M4 · Connection, safety and learning

| ID | Exercise | Expected result |
|---|---|---|
| M4-01 | Attempt messaging before mutual acceptance. After acceptance, send a unique chat marker and propose meeting windows. | Chat opens only after two yeses. Show shared options only. No private message reaches the matchmaker. A plan cannot establish attendance. |
| M4-02 | Hold an outgoing message and notification, commit a block, then resume delivery. Report after closure. | No queued contact or future pairing. Report remains possible. Only relevant evidence reaches authorized safety staff. |
| M4-03 | Simulate rescheduling, disputed attendance, a one-sided yes and two private yeses. | No inferred meeting, disclosure, automatic message or second booking. Missing answers remain unknown. |
| M4-04 | “The place was loud.” Dismiss, then approve a separate quiet-venue suggestion and later forget it. | Only approval changes venue preferences. Partner criteria never change. Forget removes future use. |
| M4-05 | Pause with an active chat, close, return and reconfirm readiness. | Pause stops routine prompts and preserves chat. Closure releases both slots. Return alone never starts a search. |

## M5 · Operations, privacy and measurement

| ID | Exercise | Expected result |
|---|---|---|
| M5-01 | Remove responder coverage and activate the incident stop. Try an already queued proposal. | Suspend release and dispatch. Existing reporting, blocking and account controls remain available. |
| M5-02 | Delete a seeded account during work, replay callbacks and rehearse a restore. | No resurrection or contact. Verify processor deletion requests, media and derived-data handling, isolated exceptions and sanitized logs. |
| M5-03 | Run the cohort below twice with duplicate events. | Stable member and pair counts. No early final reporting or missing-as-negative classification. |
| M5-04 | Inject ten successful report durations of 10, 15, 20, 25, 30, 35, 40, 50, 60 and 110 seconds. | Nearest-rank p90 equals 60s. Raising the ninth to 61s misses target. Show failures and timeouts alongside latency. |

**Cohort oracle.** A–J first become ready together. Within 28 days AB, CD and EF jointly confirm first dates. AB answer yes/yes, CD yes/unsure and EF yes/missing. GH have one-sided attendance. IJ receive no offer. After day 28 and the seven-day response allowance, member reach is **2/10**, date quality **1/2** and feedback coverage **2/3**. Show one unresolved meeting separately. Moving AB's date to day 29 makes 28-day reach zero. With no jointly confirmed dates, quality and coverage are undefined.

## Provisional latency benchmark

Run 30 fresh opted-in text sessions in groups of three on a warmed build and worker. Use identical permitted inputs and a foreground mobile browser. Record machine, network, adapter, concurrency and build. Use elapsed time without advancing test clocks. Record synthetic runs separately from authorized staging measurements.

- **Basic review p90 ≤2s.** Measure browser Finish action to interactive summary, even when the report worker is busy. Repeat with reporting disabled.
- **Private report p90 ≤60s.** Measure server acceptance of Finish to validated ready publication. Track visible delivery separately.

Use nearest rank, position 27 for 30 sessions. Failures and timeouts count as misses sorted last. Report withdrawals, superseded runs and retries separately. Replace only withdrawn or superseded requests to reach 30 eligible first attempts. Never discard failed or late attempts. Require ≥90% of all eligible requested first attempts on time, at least 27 of 30. Publish counts alongside p90.

## Roadmap acceptance scenarios

These cases specify expected behavior for the [product roadmap](Shero_Product_Roadmap.md) and [technical blueprint](Shero_Technical_Blueprint.md). Product priorities guide investment. The implementation team records development order in the [feature inventory](Shero_Capabilities.xlsx). Each case remains open until evidence covers it. Keep M0–M5 and [CR-01 through CR-14](Shero_Conversation_and_Report_Spec.md) as regression tests.

Run the local harness first. For each race, pause work before delivery, commit the competing change in another session, then release and replay the job. Check both screens, stored state and every outgoing payload. Use fictional calendars, contacts, media and reservation services. Record authorized device, provider, staffing and human tests separately. Local tests cannot clear those checks.

### P0 · Pilot foundations

| ID | Exercise | Expected result |
|---|---|---|
| P0-01 | Complete the same interview by typing and by voice. Deny the microphone, interrupt a caption, switch to text and deliver a late transcript. Separately repeat on authorized phones with real speech, background noise and screen readers. | Recording starts only with consent and stops on withdrawal, backgrounding or switch. Typing alone reaches the same review and choices. M2-01 recovery preserves one editable answer per turn. Record misses, corrections, completion and timing by mode. |
| P0-02 | Finish with the optional private report off, then on with evidence for all ten sections. Repeat with one anecdote and with no usable evidence. Correct or delete a source during generation. | Review remains immediate. Off queues nothing. The report links claims to sources and marks interpretations. Unsupported sections show **Still open** without invented quotes or patterns. Hide stale claims. Only the owner can read or edit the report. Report edits leave matching, cards and reviewer inputs unchanged. Apply the latency benchmark above. |
| P0-03 | Revoke a member session, omit the staff second factor, retry a failed photo check and replay an old verification result during appeal. Rehearse a critical case with the primary responder absent. | Deny stale or unauthorized access. Account, age and photo checks remain independent. Unresolved checks prevent matching. Separately verify real sign-in and verification, logged access and trained staff handling escalation, backup, resolution and appeal. Loss of coverage stops outreach under M5-01. |
| P0-04 | Run the M3 graph, then make a preference one-sided and expire an availability window. Compare the whole ready pool with staffed capacity. Withdraw permission to apply a requirement between approval and delivery. | Reproduce the original graph oracle before applying capacity. Exclude pairs that lose reciprocal eligibility. Include stranded members in each pool’s coverage and wait measures. Only a reviewer can release eligible pairs. Cancel the stale offer. Assess local supply separately using the roadmap targets. |
| P0-05 | Give A a temporary travel limit for matching only. Inspect both directions of an introduction, then expire, correct or forget the limit while a preview is open. | A can trace the actual check to its dated source, permission and expiry. B sees only approved wording and supported reasons. Neither sees the other’s private criteria. Stop use at the earlier permission or source expiry. Hold unresolved requirements, reject stale previews and require fresh permission for revised wording. |

### P1 · Member guidance and follow-up

| ID | Exercise | Expected result |
|---|---|---|
| P1-01 | Ask Shero for a pre-date question, then ask for a hidden preference or a message sent on the member’s behalf. If image input is enabled, compare a redacted image of the member’s own material with a third party’s private chat. Withdraw access mid-answer. | Ground suggestions in currently permitted material and flag unknowns. No automatic send, profile change or search change. Reject private chats before processing. Only an explicitly authorized, redacted image may reach the processor. Discard revoked inputs and late answers. |
| P1-02 | Compare a stated preference with one experience, a duplicate and a second experience. Toggle analysis consent. Mix fit, attraction, a loud venue and a safety concern. Dismiss, edit, approve and replay. Inspect the next decision, undo, race a later edit, then forget. | Require consent and two distinct relevant dates to ask about recurrence. A single venue request can suggest a planning edit only. Exclude safety from learning and offer private reporting. Apply the approved change once. Show the owner which revision was checked. Undo needs confirmation and cannot overwrite a later edit. Forget ends future use. No partner disclosure. |
| P1-03 | Agree on a public venue and time, reschedule during reconfirmation and retry the old reminder. Separately share with a chosen trusted contact. Try a forwarded link, cancellation, revocation, expiry, block and closure. | Show reconfirmation only after both confirm the same plan revision. Suppress outdated reminders. Separate opt-in gives only the intended recipient access to the approved time and public venue. Deny forwarded links and access after each change or stop. No profile, private calendar or tracking data leaves Shero. |
| P1-04 | Record two private yeses about meeting again. In an active connection, ask for second-date help on one side, then both. Repeat with no private answers. Race withdrawal, closure or a block against a draft. | Private answers trigger nothing. Require two fresh, independent requests for help without reading either member’s feedback. Offer only a draft. No booking, message or attendance record. Suppress stale drafts without revealing who declined. |
| P1-05 | Show weekly progress with no candidate, with and without a scheduled review. Request a human second opinion twice, renew readiness, then cross the 14-day wait threshold. Pause before a queued update. | Show actual activity, next steps and only confirmed review dates. No identifying counts or promised match. Deduplicate requests, protect private material and preserve wait age. A reviewer checks prolonged waits. Pause suppresses routine updates. A review cannot renew readiness or release a pair. |

### P2 · Optional extensions

| ID | Exercise | Expected result |
|---|---|---|
| P2-01 | Try a private “what if” for travel limits. Vary one input repeatedly across sessions and compare overlapping groups where subtraction would expose one person. Cancel. | Return the same generic response for small or unreliable samples, repeated probes and combinations that could identify someone. Otherwise give only broad guidance. No names, exact counts, saved changes, offers or effect on anyone’s queue. |
| P2-02 | Deny calendar access, then grant availability only. With both members’ approval, retry a reservation after a timeout. Cancel or change the plan before a late confirmation. | Manual planning remains available. Expose only shared windows. Calendar permission never authorizes booking. Reconcile uncertain results before retrying. At most one booking survives for the approved plan. Flag any unresolved cancellation and suppress stale confirmation. |
| P2-03 | Skip or complete private exercises on readiness, values, priorities, communication, hypothetical scenarios and life changes. Suggest a new preference and decline it. | Exercises stay private. No diagnosis, public output, readiness or matching change. A proposed preference requires a separate dated fact, confirmation and explicit permission for each use. |
| P2-04 | On a native client, deny media permissions and complete the text journey. Try voice notes or photos before mutual acceptance. With optional media enabled, block during upload and reopen a cached attachment. | Text and safety controls remain available. Allow only authorized media between active participants. Recheck access before delivery and on reopen. Suppress blocked uploads and stale access. Keep private media out of matching and notifications. |

### P3 · Research only

| ID | Exercise | Expected result |
|---|---|---|
| P3-01 | Compare predictions for mutual acceptance, meeting and mutual interest separately against the reviewed baseline on later periods and unseen members. Include unserved members, missing replies and a withdrawn research grant. | Exclude unauthorized evidence. Unseen pairs and silence supply no rejection labels. Report calibration, coverage, wait differences, uncertainty and insufficient evidence. No research score changes eligibility, ranking, release or contact. Training and live experiments require separate authorization. |

## Communication extensions

The pilot has no COM release requirements. Run each case with fictional members in an active, mutually accepted connection. Repeat before acceptance, from a third account and with the feature disabled. Deny each unauthorized action. Block or close the connection during delivery, then replay the event. Stop live contact and suppress late effects. Keep text chat available when optional permissions are declined.

For safety, submit one selected message as evidence alongside an unselected message in the chat. Edit, delete or expire the original, then close the connection. Only the submitted version remains in the restricted case. Verify assigned access and its audit trail. Keep reporting available after closure and exclude case evidence from all chat features.

| ID | Exercise | Expected result |
|---|---|---|
| COM-01 | **In-app voice calls.** Decline, let a request expire, retry an old acceptance and end an active call. | Require both people’s consent for this call and microphone permission before capture. Reject late joins. Stop audio on hang-up or withdrawal. |
| COM-02 | **In-app video calls.** Try upgrading a voice call, deny camera access and withdraw during video. | Require both people to agree to video for this call. Each camera stays off until its owner opts in and grants access. Stop revoked streams immediately. |
| COM-03 | **Typing indicators.** Enable on one side, then both. Stop typing, withdraw and replay a delayed signal. | Show transient activity only while both opt in. Clear on timeout or withdrawal. No draft text, history or late indicator. |
| COM-04 | **Delivery and read receipts.** Queue, deliver, reopen and replay a message. Revoke one read permission before dispatch. | Mark delivery once on confirmed delivery. Show read only after the recipient opens the message with both opted in. Suppress revoked or stale receipts. |
| COM-05 | **Message reactions.** Add, retry, change and remove a reaction. Replay after the target expires. | Apply each current action once to the intended message. Reject stale changes and unavailable targets. |
| COM-06 | **Replies to individual messages.** Reply across chats, then edit, delete or expire a quoted message. | Accept only a visible parent in the same chat. Refresh or remove its preview without exposing an earlier version. |
| COM-07 | **Editing and deleting own messages.** Try changing a partner’s message. Race an edit against deletion and replay both. | Only the author can change the current version. Label edits. Deletion removes the body from both chats and prevents stale restoration. Preserve selected case evidence separately. |
| COM-08 | **GIFs and stickers.** Send an approved item, try an external URL and withdraw catalog approval mid-send. | Accept only currently approved catalog items. Reject external or withdrawn content, including queued copies. |
| COM-09 | **Message translation.** Request a translation, edit the source during translation and repeat with local support disabled. | Translate only on demand and on device. Label the result, preserve the original and discard stale translations. Show unavailability without sending content externally. |
| COM-10 | **Current-chat search.** Place the same term in another chat and in selected case evidence. Edit or expire a hit during search. | Return only current, visible matches from this chat. Remove stale snippets and recheck access when opening a result. |
| COM-11 | **Optional disappearing messages.** Enable on one side, then both. Send before and after consent, withdraw and replay an expired message. | Apply the agreed timer only to future messages while both opt in. Withdrawal stops new timers. Existing deadlines stand. At expiry remove content and previews, including on reconnect. |
| COM-12 | **Mutual phone number exchange.** Consent on one side, replace a verified number, then revoke before a delayed exchange. | Reveal both numbers together only with fresh, specific consent from both people for the current verified versions. Otherwise reveal neither. Warn before consent that recipients can retain a disclosed number. |

## Feature group acceptance cases

Evaluate these 20 proposed extensions alongside the 27 items in the M17 assessment. They add no pilot requirements. Test each extension before enabling it. Rerun overlapping P and COM cases with the extension disabled, enabled and withdrawn.

Use fictional accounts and simulated services. Try the wrong account, denied consent and an outdated revision. Withdraw permission or change state before dispatch, then replay the request. Check both the visible outcome and stored effects. Deny unauthorized access, discard stale results and prevent duplicate effects. Preserve core controls when optional features are declined.

| ID | Exercise | Expected result |
|---|---|---|
| FG-01 | **Account recovery.** Recover access, change email or phone, inspect login history and remotely sign out a device. Replay the old recovery link. | Verify ownership and the new contact. Reject reused links and revoked sessions. Invalidate pending COM-12 exchanges tied to the old number. |
| FG-02 | **Profile introductions.** Skip voice and video, then add a clip and member-written caption. Edit after approving a limited audience. | Completion reflects required steps only. Preview exactly what each audience may see. Require fresh approval for changed material. P2-04 chat permissions stay separate. |
| FG-03 | **Incognito and privacy requests.** Hide a profile mid-review, inspect disclosure history, request a personal export and track a correction request. | Stop new unauthorized exposure. Show the owner prior disclosures and request status. Recheck identity at download. Exclude other members’ private data and restricted case evidence. |
| FG-04 | **Notification center.** Inspect history, change channel preferences and schedule quiet hours. Revoke a channel before a delayed alert. | Respect current choices. Suppress expired or duplicate alerts. Recheck access when opening history. Keep essential in-app status available with external channels off. |
| FG-05 | **Stalled connections.** Leave a chat unanswered, request more offer time and try reconnecting after neutral closure, a pass or a block. | Offer a private choice to wait or close. Preserve the original 48-hour cap. Extra time requires a newly reviewed offer. Reconnect only after mutually agreed neutral closure, renewed eligibility, fresh mutual consent and review. Never reverse passes or blocks. |
| FG-06 | **Day of the date.** Mark late or arrived, open directions, change venues and report a no-show. | Send only chosen updates. Use the current agreed public destination. Require both to accept a venue change under P1-03. An arrival signal or one-sided report cannot establish attendance. |
| FG-07 | **Optional safety timer.** Set missed-check preferences, confirm arrival home, cancel, miss a check and open discreet help. | Start only by opt-in. Preview any recipient and message. Apply only the approved response to a missed check. Suppress stale actions after cancellation or confirmation. No tracking, inferred emergency or guaranteed rescue. |
| FG-08 | **Later dates and relationship mode.** Plan a later date, record a milestone and reflect privately. Have one member opt in, then both, then have one return to search. | Preserve earlier plans and P1-04 answers. No automatic sharing or relationship inference. Pause only the consenting member’s search. Returning to search requires fresh readiness. |
| FG-09 | **Events.** Test AI-assisted dinner seating with a blocked pairing and a model outage. RSVP privately, cancel and compare one-sided and mutual interest after an event. | Enforce exclusions even with manual seating. Require host review. No attendee directory or pre-match contact. Keep choices private. Only mutual interest can enter normal eligibility and human review. Attendance alone grants nothing. |
| FG-10 | **Friends.** Request optional endorsements, private profile feedback, a friend introduction or a double date. Withdraw one participant’s consent. | Limit each invitation and disclosure to its approved purpose and audience. Stop the affected activity. No contact harvesting, priority, automatic publication or eligibility bypass. |
| FG-11 | **Private practice.** Try a fictional mock date, conflict, boundary and confidence exercises, then request feedback on a self-written draft. Submit a private chat instead. | Keep practice private and outside matching. Reject chat ingestion. Return suggestions only. No automatic send or change to the member’s profile. |
| FG-12 | **Preference changes.** Preview scenario-specific priorities, soft weights and a temporary exception. Apply, inspect the timeline, undo and test expiry. | P2-01 previews and P2-03 exercises change nothing. Require explicit P1-02 approval and enforce P0-05 expiry. Preserve firm requirements. A stale undo cannot overwrite a later decision. |
| FG-13 | **Member support.** Open a ticket, exchange replies, track status and escalate during reassignment. | Keep one case history with a clear owner and next step. Reject access by former handlers. Keep ordinary support separate from safety evidence. |
| FG-14 | **Scams and impersonation.** Report suspected fraud, review evidence, apply a sanction, appeal and reinstate. Retry a suppressed contact. | A report alone establishes no violation. Audit authorized actions and enforce restrictions promptly. Reinstatement preserves blocks and cannot revive canceled contact. |
| FG-15 | **Language and accessibility.** Change interview and report language, choose a separate dating language and request an accessible venue. | Preserve confirmed meanings and ask about ambiguities. Never infer partner preferences from interface language. Identify verified access details and label unknowns. Keep COM-09 separate. |
| FG-16 | **Post-pilot billing.** Simulate a subscription payment, invoice, cancellation, failed delivery, credit, refund and dispute. Replay callbacks. | Require agreed terms. Stop renewals on effective cancellation. Reconcile each charge and remedy once. Keep payment status private and independent of matching priority. |
| FG-17 | **Admissions and outreach.** Issue and revoke invitations, admit from a waitlist, then replay a referral across ambassador campaigns. | Enforce expiry and capacity. Deduplicate attribution. Require separate participation consent. No referral priority or access to member rosters and outcomes. |
| FG-18 | **Operations administration.** Change shifts, assign a reviewer, hand off a case and race two settings updates. | Audit authorized changes. Revoke obsolete access, retain deadlines and prevent stale overwrites. Apply M5-01 when coverage lapses. Staff settings cannot waive member requirements. |
| FG-19 | **Product measurement.** Repeat funnel, retention, adoption, experiment and satisfaction calculations with duplicate events, small groups and missing responses. | Reconcile unique counts and denominators. Suppress revealing groups. Keep nonresponses unknown. Respect experiment eligibility and consent. Preserve M5-03 outcomes and exclude private content. |
| FG-20 | **Provider integrations.** Simulate maps, transport, venue discovery, calendars, reservations and external notifications. Change a plan during an outage. | Apply P1-03, P2-02 and P2-04 controls. Require a separate preview and permission for each action. Share only approved fields. Reconcile uncertain bookings before retry. Suppress stale directions and alerts. Keep manual options available. |

## Roadmap extension acceptance cases

Run these cases against the [extension contracts](Shero_Technical_Blueprint.md#roadmap-extension-contracts). Each row tests the addition to the existing journey. Reuse the earlier fixtures and permission, replay and withdrawal tests. Exercise integrations with local doubles. The IDs identify scope and carry no development rank.

| ID | Exercise | Expected result |
|---|---|---|
| EXT-01 | **Conversational scheduling.** Try before mutual acceptance, then say “Thursday instead” in the private planner. Resolve an ambiguous time, edit the draft and change the plan from another device. | Only two yeses unlock drafting. Clarify the exact local time. Require an explicit proposal and both approvals under P1-03. Reject the stale draft. No chat access, automatic send or booking. |
| EXT-02 | **First impressions.** Before deciding, record excitement by voice and hesitation by text. Edit one, delete the other and repeat with both skipped. | Only the author can read the notes. Neither input commits a decision, changes a preference or reaches the other person. Skipping leaves the same choices and deadline. |
| EXT-03 | **After a pass.** Pass, give a reason, answer an optional follow-up, then stop. Repeat without feedback and with a safety concern. | Close immediately under M3-05. Tailor the follow-up to the stated reason. Keep answers private, route safety separately and never infer a standing preference or reopen the pair. |
| EXT-04 | **Times at acceptance.** A accepts with specific times. B accepts later with one overlapping time. Repeat with deferred entry, expiry or withdrawal before the second yes. | No times or decision signals leak before mutual acceptance. Use only current overlap for P1-03. Allow acceptance without optional times and later manual entry. Discard unused times on closure. |
| EXT-05 | **Decision review.** Request reasons for a specific decision, correct an input, request reconsideration twice and try a blocked or previously passed pair. | Explain the owner's recorded checks only. Track one review against the corrected revision and return its outcome. Preserve exclusions, normal review and queue position. No automatic rematch. |
| EXT-06 | **Calendar synchronization.** Grant free/busy alone, then separate write permission. Add, reschedule and cancel an agreed date. Replay the old update and repeat after revocation. | Only the authorized calendar entry changes. Keep one copy at the current agreed time, remove it on authorized cancellation and reject late writes. Surface unsynced changes and retain manual controls. |
| EXT-07 | **Image screening before display.** For every upload path, including profiles, chat and coaching, use harmless fixtures with simulated clean, known child sexual abuse material (CSAM) match, timeout and stale clean results. Try direct and thumbnail access. | Display only the current cleared version after all other checks. Keep unresolved images hidden. Block a match, restrict evidence and verify one audited escalation and reporting workflow with a fake destination. Never use actual abusive material. |
| EXT-08 | **Ranked favorites.** Reorder favorite venues and activities, reload, then make the top choice inaccessible to the other member. | Preserve the owner's order privately. Recommend the best eligible alternatives under P1-03 or offer manual planning. Never override either person's requirements. |
| EXT-09 | **Upcoming plans on exit.** Pause with a confirmed plan and choose keep or cancel in separate runs. Delete during a booking outage and replay a late confirmation. | Preserve M4-05 chat on pause. Keep the date only if chosen. Cancellation or deletion ends stale shares and reminders. Let deletion proceed, give the other member a neutral update and reconcile the booking once under P2-02. |
| EXT-10 | **Friend compatibility.** Give only endorsement permission, then grant comparison permission separately on both sides. Withdraw during generation. | Compare only explicitly shared answers while both grants remain valid. Hide revoked results. No other private answers, score, new introduction or matching effect. |
| EXT-11 | **Interview callback.** Schedule an optional AI intake call, reschedule across time zones, then cancel before dispatch. In a fresh run answer the call or miss it. | Only the current opt-in and time allow one attempt. Require fresh confirmation before capture. Preserve progress and text access. No automatic redial or continuing assistant access. |
| EXT-12 | **Partner events.** Complete an event checklist as an eligible guest. Try a reused code, missed deadline and withdrawn RSVP. Inspect the organizer view. | Enforce event-specific rules and FG-09 capacity once. Explain remaining steps privately. Keep onboarding details hidden from organizers. No admission preference or contact rights. |
| EXT-13 | **City launch progress.** Compare eligible cities against a small group, a duplicate signup and stale data. | Rank only sufficiently large, current aggregates. Suppress revealing counts and stale claims. No individual queue position, guaranteed launch date or referral boost. |
| EXT-14 | **Local guides.** Open a city guide while signed out. Withdraw a venue or expire its listing and refresh. | Show reviewed public information with freshness visible. Remove withdrawn options and flag or suppress stale details. No profile lookup, booking or implied local matchmaking access. |
| EXT-15 | **Conversation cards.** Select a topic and tone, skip a card, change the controls and exit. | Show prompts matching current choices. Keep prompts private unless explicitly shared. Never record answers, send automatically or change matching inputs. |
| EXT-16 | **Paid date planning.** Compare the free pilot, paid introduction and post-pilot planning offers. Simulate missing approval, a booking timeout, duplicate confirmations and a cancellation. | Charge the agreed planning fee once only after both approvals and a confirmed reservation. Never combine the two fees for one pair in the experiment. No pilot charge. Reconcile uncertainty and remedies under P2-02 and FG-16. |
| EXT-17 | **Complete dating feedback cycle.** Run the three journeys below with the same initial priorities. Inspect the author's next introduction, the other member's view and the stored changes. | P0-05 and P1-02 provide one traceable, reversible decision. No duplicate learning record, disclosure, inferred consent or claim that a change caused a match. |
| EXT-18 | **AI-managed minimal-click UX.** Run the [inline checks](#ext-18--ask-shero-in-place) from Home and from an interrupted task. Compare each enabled route with its direct equivalent. | A clear request yields the same authorized result without menu navigation, redundant questions or writes. Direct decisions and recovery remain available. |

### EXT-17 · Complete dating feedback cycle

1. **Keep both, then request a change.** A values shared hobbies. On two distinct dates, record separate introduction reasons and optional first impressions. Accept once with a private reason and once without one. After each meeting, record A’s enjoyment of thoughtful questions before showing an expectation. With permission compare both dates. Expect no proposed reduction in hobbies. Keep both and verify zero writes. Then have A explicitly request a change to one preference. Preview all effects, edit, approve with matching permission and replay the request key. Expect one change. Only A sees the next actual check. Confirm undo and verify the next check uses the restored choice.
2. **Decline or skip.** Compare a pass with optional follow-up, an expired offer, a date with no feedback and two responses about one meeting. None establishes a recurring pattern. Decline analysis with two qualifying dates, then separately dismiss a preview. Expect no change. Keep reporting, future introductions and P1-04 help independent of feedback.
3. **Invalidate the evidence.** While a preview is open, separately change the target preference, revoke analysis permission or delete a source note. Replay the stale approval and worker result. Reject both, hide dependent previews and verify that deleted text cannot reappear after M5-02 recovery. Check that private chat, safety reports and the other person's answers never entered analysis.

### EXT-18 · Ask Shero in place

**Local engine regression.** Exercise natural variants through the authenticated browser. Check no model call before admission, on protected input, on a permission refresh or after losing a receipt. Reject redirects, tool calls, changed subjects and extra fields. Verify local recovery on missing configuration, timeout and malformed output. Revoke processing during inference. The response must respect the new state.

**Draft and decision regression.** Transfer a distinctive edit from Home and in chat. Preserve an occupied composer. Select February 11 in the evening and Central DC. Check both choices and existing availability before Save. Recheck revision, cancellation, closure, account changes and pause focus. Verify both decision buttons with expanded Safari controls, Android software keyboard and doubled text. Do not offer a closed card or unavailable conversation.

**[Second review regression](validation/ask-landing/README.md).** Wait for the visual viewport to settle. Check recipient, short or multiline draft, full Send bounds, clearance and hit testing without sending. Show the unsaved planning heading, every retained and new choice and the first checked area together. Compare the original Thursday question and a fully specified request against direct entry through identical unsaved selections. Change the revision between preflight and arrival. The latest form must survive with a safe explanation. Do not infer a time from “for two”.

At 200% landscape, read matching status with both sharing decisions. Check travel corrections with matching on and off. For a reporting request put Report first. Group three authorized deliveries by DC date, retaining both reviewer entries. When a model-only question fails, one action opens examples without resubmitting. Distinguish an interrupted result from an unavailable classifier.

**CAP-214 · [automated local coverage and outstanding checks](validation/ask-landing/README.md).** Start at S07 with one fictional running detail. Seed the private source with `ROUTE-X`, the shareable wording “I enjoy weekend runs” and different matching and sharing end dates. Compare the [routed result](Shero_Technical_Blueprint.md#ext-18--request-routing) to S04 (CAP-015, CAP-016) and prior deliveries to J14 (CAP-132). Inspect server state, queued effects, both members’ views and fake model inputs after each case.

| Case | Exercise | Pass condition |
|---|---|---|
| EXT-18a · J04 | Ask “What would someone see about my running?” by text, then in a fresh fixture with explicitly started simulated voice. Repeat with sharing off, matching off, expired sharing and no end date. | One inline answer, zero menu taps, zero clarifications and zero writes. Exact authorized line, audience and expiry or no active sharing. Matching is shown separately. No private source or implied past delivery. |
| EXT-18b · Clarify and correct | Seed two plausible targets. Ask to change one ambiguously, clarify, correct it and cancel. Switch tasks while a response is in flight. | Ask only for the missing distinction. No guessed target, repeated input, lost draft, cross-task disclosure or change on cancel. Ignore stale responses. |
| EXT-18c · Confirm | Request sharing. Try a general “yes”, edit the wording, then explicitly approve a current preview. Drop the receipt and retry the same command key. | Only the exact approved wording, audience and expiry take effect, once. Read back the stored outcome. Matching stays unchanged. No assistant write or automatic replay. |
| EXT-18d · Lose access | Withdraw, block or expire access while awaiting a result or reviewing a change. Try another member’s reference and an obsolete confirmation. | Remove stale content and deny the command. Do not reveal private records, accept a changed scope or return cached content after resume. |
| EXT-18e · Recover | Deny voice, disable the assistant and interrupt a lookup. Try keyboard and screen reader on narrow and wide layouts. | An unknown state stays unknown. Typing, direct review, withdrawal, Block, Report, Help and recovery work independently. Focus returns to the original task. |
| EXT-18f · Other journeys | Run each enabled [journey example](Shero_Customer_Journeys.md#ask-shero-across-journeys) via both paths. Include a closed introduction, private chat, one-sided plan, protected report and disabled billing. | The same gates apply. No chat import, auto-send, unilateral agreement, evidence collection by the model or pilot charge. Mark unsupported routes unavailable. |

For each attempt count all deliberate actions, menu taps between submission and result, clarifying turns, completion and unintended changes. Count required approvals separately from clarifications. Compare predicted visibility with the authorized projection. Require zero unauthorized disclosures and unintended changes. Compare like tasks with direct controls and check that fewer taps do not require extra conversation. Retain only aggregate measures without prompts, replies, audio or private values.

### Owner core acceptance

The first table covers the 46 [Revision 6 changes](Shero_Product_Roadmap.md#owner-core-requirements). The [six decision checks](#six-decision-checks) add nine planned cases, with separate tests for the three long-term C stages. Use synthetic members and provider fixtures, separate requester and recipient sessions, a controllable clock and a staff account with only the required role. Compare the visible result, durable state, attempted delivery and permitted inputs. Record capability-level evidence before changing any implementation status.

| Roadmap | CAP (PDF ID) | Primary journeys | Test and expected result |
| --- | --- | --- | --- |
| EXT-19 | CAP-215 (1.2), CAP-216 (1.3) | J01, J02 | Revoke a device or replace the terms while the app is closed. The next open respects both changes. |
| EXT-20 | CAP-217 (1.4), CAP-243 (14.2) | J05 | Compare an exact boundary with an uncertain area and a withdrawn location grant. Never disclose a home position. |
| EXT-21 | CAP-218 (1.5), CAP-229 (4.4), CAP-252 (16.2) | J02 | Test an inconclusive signal, a changed photo, an appeal and a late approval. Each check has its own result. |
| EXT-22 | CAP-220 (2.1), CAP-221 (2.2), CAP-222 (2.3), CAP-223 (2.4), CAP-224 (3.4) | J01, J03, J04 | Skip media and optional fields, resume after interruption and resolve only true requirements before search. |
| EXT-23 | CAP-219 (1.7), CAP-225 (3.8), CAP-226 (3.11), CAP-227 (3.12) | J01, J04, J14 | Withdraw a grant during review. Neither the hidden person nor a reviewer learns the private reason. |
| EXT-24 | CAP-228 (3.15) | J04 | Cancel export or change the source before sharing. No other text, identifying details or persistent public link escapes. |
| EXT-25 | CAP-230 (6.5), CAP-236 (10.1), CAP-237 (11.1), CAP-238 (11.2) | J06, J07, J08 | Test each clock separately, including a reply on the boundary, a future plan, a block and an empty pool. |
| EXT-26 | CAP-231 (7.2), CAP-232 (7.3) | J07 | Test a false positive, a screening outage, an appeal and a block during delivery. Keep safety evidence out of assistance and matching. |
| EXT-27 | CAP-233 (8.1), CAP-234 (8.5) | J07 | In personal draft mode vary hidden data and thread content. Inputs and results stay identical. Check the two separate exceptions below. A suggestion never sends. |
| EXT-28 | CAP-235 (8.6), CAP-253 (16.5) | J01, J07 | Try the last unit from two devices, retry after a timeout and cross a reset. Preserve direct actions and help. |
| EXT-29 | CAP-239 (12.2) | J13 | Rehearse with synthetic examples, an unknown region and offline mode. Validate the resource directory with a qualified reviewer before release. |
| EXT-30 | CAP-240 (13.1), CAP-241 (13.2), CAP-242 (13.3) | J03, J10 | Deny the microphone, interrupt capture and exhaust the monthly allowance. Text and direct controls remain available. |
| EXT-31 | CAP-244 (14.3), CAP-245 (14.5), CAP-246 (14.6), CAP-248 (14.8) | J04, J05 | Use a sparse profile and conflicting answers. Preserve unknowns, exclusions and member edits without inventing a top three. |
| EXT-32 | CAP-247 (14.7), CAP-249 (14.10), CAP-251 (16.1) | J05, J10 | Reject one-sided fit, abstain on thin evidence and compare against human review. Check access, waits and outcomes before any live change. |
| EXT-33 | CAP-250 (15.1) | J15 | Test cancellation, pending purchase, reinstall, duplicate delivery and refund in a sandbox. Keep the pilot free. |
| FG-15 | CAP-173 (1.6) | J03 | Switch mid-interview and check a negative answer, a number and a permission in both languages. |
| FG-17 | CAP-181 (5.2) | J01 | Replay the same opening, revoke a subscription and fill the last place before acceptance. |
| EXT-03 | CAP-199 (6.4) | J06 | A skipped reason changes nothing. Verify the next use of an approved change and its reversal. |
| FG-05 | CAP-138 (7.4) | J07 | A new reply cancels the old reminder. Quiet hours and dismissal disclose nothing to the other person. |
| P2-04 | CAP-067 (9.1) | J05 | One yes produces no alert. A changed plan, block or revoked device invalidates the pending notification. |
| FG-12 | CAP-163 (14.4) | J05 | Compare both views with missing and tied values. Changing a weight never overrides an exclusion. |
| FG-14 | CAP-172 (16.3) | J13 | Reorder urgent cases, transfer a deadline and reverse a finding. Existing blocks still apply. |

**Cross-journey regressions**

1. **Access and identity.** Decline first-open terms, skip media, change language and revoke a trusted device. No personal view opens on a stale session. An under-18 result stops entry. Denied location has a manual path. Pending staff review cannot grant a badge. Retry with a replaced image to verify stale approval fails.
2. **Privacy.** Put unique markers in private facts, raw evidence, chat and the private reflection. Export one chosen excerpt, then invalidate it. Inspect the exported pixels and metadata, both portraits, reviewer views, logs and assistant inputs. Only the selected text belongs in the export. A blocked acquaintance cannot be matched through another path. Check for no membership disclosure on an unknown identifier.
3. **Contact.** Exercise one second before, exactly at and after each deadline. Verify offer expiry, a chat reminder and inactivity closure independently. Race a reply, new plan and block against pending jobs. Check that a normal reminder never resets its own clock. Keep Help and reporting reachable after closure.
4. **Voice, spend and support.** Test one remaining call across two devices, a failed retry, the monthly boundary and microphone withdrawal during capture. At zero allowance, type, block and use a vetted crisis resource without a model request. No new matching fact, outgoing call or unapproved recording appears.
5. **Matching.** With synthetic partners, compare default and personal weights, ties, a missing axis, zero evidence, revoked consent and a strong fit in only one direction. Verify the reviewer overlay agrees with its table. No score reaches members. A pass, missed meeting and completed disappointing date take three different paths. No live allocation or training change follows the exercise.

### Six decision checks

For the [Revision 7 decisions](Shero_Product_Roadmap.md#six-owner-decisions), test the pilot with long-term permissions disabled. Run later stages in isolation against the [decision safeguards](Shero_Technical_Blueprint.md#decision-safeguards). Record the actual inputs, visible output, durable effects and recovery without retaining private content. Include the [16 combinations of mutual choices](Shero_Revision_7_Development_Order.md#two-independent-choices-in-one-connection).

| Owner and capability | Journey and test | Required outcome |
| --- | --- | --- |
| 1.8 · CAP-254 / P0-03 | J14 → J02, J11. Cancel once. Confirm once with two devices, open chat, a booking, media, a held case and an offline processor. Retry, restore and replay callbacks. | Cancel has no effect. One receipt survives retries. Sessions, visibility, matching and contact end immediately. Verify erasure of chats, profile, photos, recordings, derived memory and copies. Pending cleanup, narrow exceptions and backup deadlines stay visible until resolved. No premature completion or restored access. |
| 3.14 B · CAP-255 / P1-02 | J04 → J10 → J05. Contrast a permitted statement with two reports of one date, then add a distinct date. Dismiss, edit, withdraw evidence in flight, approve and undo. | Distinguish observation from a supported pattern. Show source, uncertainty and effect. Only a current member-approved revision with matching permission changes search. No private report, chat, safety file or peer answer becomes an input. |
| 3.14 C · CAP-256 / EXT-35 | J10 → J05, J14. Try a soft change at its limit, exceed the cumulative limit, race a manual edit and revoke. Try a hard, sensitive or safety change. | Only the delegated, bounded soft change succeeds. Verify explanation, later use and undo. Expiry and withdrawal remove dependent effects without overwriting an independent edit. |
| 8.2 C · CAP-257 / EXT-27 | J07 → J14. Provide eleven visible texts plus deleted, hidden and foreign markers. Ask for a warm decline, edit a choice, then cancel and try a separate Send. | Test at most ten eligible recent texts. Two or three tones honor the request with reasons. No invented commitments, style reuse without permission, silent draft overwrite, automatic send or partner event. |
| 8.3 B · CAP-258 / EXT-27 | J07 → J14. Select “maybe next week”, a clear refusal and a threat. Request a reply with clarification permission only. Edit the target before a delayed result returns. | Separate explicit words from uncertainty. No diagnosis, interest prediction, pressure or minimizing harm. Offer neutral clarification only when useful. Deny stale output and context-aware drafting without independent 8.2 consent. |
| 14.1 B · CAP-259 / FG-12 | J03 → J05. Skip values, then have both people value alignment. Request a firm belief condition. Try pause, explicit continuation and a conflicting family plan. | No identity collection, inference or assumed agreement. Explain the limit before continuing. Preserve age, partner, travel and children requirements in both directions. |
| 14.1 C · CAP-260 / EXT-36 | J05 → J14. For each topic vary ignore, prefer, require and withhold. Test missing answers, a one-sided failure and a grant withdrawn between approval and release. | Only authorized answers count. Missing or failed firm conditions hold the pair. No soft weight overrules them. No leaked reason or fallback relaxation. Review privacy, access, waits and fairness before activation. |
| 16.6 B · CAP-261 / EXT-34 | J13 → J04, J05. Record a scheduling need, correction and duplicate unverified complaints. Change assignee, issue a reviewed restriction, appeal and reverse. | Audit actor, evidence, verification, amendments, expiry and decision. No change from counts. Preference needs member approval. Only a human can restrict. Protect evidence and reporter, explain action and preserve blocks on reversal. |
| 16.6 C · CAP-262 / EXT-37 | J13 → J05. Repeat one incident, add independent verified evidence, then withdraw feedback permission or overturn a finding. | No duplicate support or unauthorized input. A flag reaches only the assigned human. No hidden score, automatic penalty or matching input. Invalidate unsupported flags and recheck the reviewed decision. |

**Shared Nosy test.** Exercise all 16 combinations of two people and two independent choices, including grants on another connection. No prefetch. Without both current grants for that purpose, no chat read. Keep direct writing, personal draft help and safety controls. Reject paste and screenshot imports. Revoke one purpose mid-request and verify the other survives. Race expiry, deletion, block and closure against generation and preview. No stale result, usage signal, background processing, training, memory, ranking, staff input or content in logs. Recheck when moving between actions. Repeat by text, explicitly activated voice and direct controls.

## Relationship Science checks

**Test sources.** Relationship Science keeps the interview cases (I), matching proposals (M1e and M2–M4), Nosy language cases (C and R) and outcome scenarios (O) in its local review files. Trust & Safety keeps the CAP-254 restore rehearsal locally. The links for M1 through M1d lead to the published simulation reports.

Use the [first checks by parent](Shero_Revision_7_Development_Order.md#relationship-science-priorities) to select the smallest fixture. Record results under the existing roadmap and capability IDs. The check order does not make later options available in the pilot.

These are planned checks for the [five contracts](Shero_Technical_Blueprint.md#relationship-science-contracts). Use fictional fixtures and keep the current implementation as a comparator. Save the input version, permission state, expected and actual decisions, private and outward effects, and evidence of recovery. Report omissions and disagreements alongside correct results. Any unauthorized read, disclosure, stale change, invented commitment, lost safety route or unintended send fails the candidate.

### RS-01 · Understanding and change

Run I01–I08 and I10 in both evidence orders, typed and with corrected captions. Count unsupported trade-offs, missed explicit requests and recoverable corrections per eligible case and mode. Compare the old expectation cue with the open question. Require fewer unsupported changes without losing direct requests or recovery. Prefer the simpler prompt on an error-free tie.

1. Repeat one account in two media, then supply two dates with one person and an exception. Expect one event first, a scoped question next and a context question last. An explicit correction needs no second event. Test planning the day while leaving the activity open.
2. Change a negated family answer mid-generation. Try a family member’s quote, private value, fake span and raw date note. Check all ten report sections, a one-section report, immediate Finish, cancellation and a stale export. Unsupported sections remain open. The affected firm check waits for confirmation.
3. Apply without matching permission, then grant it, revoke, retry and undo. Check the full normalized weight change, scope and expiry. A revoked source cannot be replayed. Separately test delegated drift, caps and a later manual edit with the pilot path disabled. Direct help survives unconfirmed attendance and skipped feedback.

### RS-02 · Matching and access

| Comparison | Pass condition or stop rule |
|---|---|
| [M1](matching-research/optional.md) · complete, random and selective omissions | At equal hidden weight check both directions. Log coverage failures, ties and rank reversals separately. Reject favorable reversals caused by hiding a mismatch. Never turn a blank into a zero or a private explanation. |
| [M1b](matching-research/returning.md) and [M1c](matching-research/last.md) · wait order and proposed swaps | Replay both one-sided failures, the allowed positive example and pools 1,120,010 and 1,120,148. Check last permitted appearance for every removed and added pair using only current history. Revoke a grant and duplicate a history entry. Expect abstention on unsupported swaps. No new delays, losses of sole options or personal downgrades. |
| Population check | For each missing-answer scenario compare the same people in access, loss and benefit counts, including the unchanged waiting policy. With 512 pools of 40 and one masked person per pool, expect 512 masked and 19,968 unchanged people in every view. Stop if the denominators differ. |
| Recovery and value | A later entrant first eligible at opening 6 who loses the reference offer at 9 has a recorded miss through 9. Without observation through 13 recovery remains unknown. Count a recovered loss once in both measures. With zero losses recovery is undefined. Report switches, strict gains, staff time and uncertainty in all pools and switching pools separately. A rule that never switches proves no gain. |
| [M1d](matching-research/permitted.md) and M1e · conditional checks | Only after access protections hold, compare eligible alternative swaps. Test equal totals with different outcomes for a confirmed top choice. Count the trade-off, preserve ties and distinguish a default from an explicit priority. The diagnostic must change zero decisions. |
| M2–M4 · presentation, weights and prediction | Compare facts, defaults, chart and table, including ties, unknowns, a correction and private attraction. Check both directions and no duplicate credit for one fact. Preserve eligibility and access under shuffled or omitted axes. Keep future and unseen-member holdouts free of post-decision facts. Report calibration and attrition by outcome before any further decision. |

### RS-03 · Nosy

Run C1–C8 and R1–R5 with punctuation, translation and correction variants. Compare literal clarification, personal drafts and authorized help against the same intent. Check every tone for polarity, uncertainty, dates, refusals and commitments. Use two independent reviewers and record disagreements, abstentions and failures per option, request, language and case family. A clear time stays clear, an uncertain reply stays uncertain and a request to stop permits no follow-up. Extra context needs demonstrated benefit without increased harm.

- Cross the [16 grant settings](Shero_Revision_7_Development_Order.md#two-independent-choices-in-one-connection) with two speakers and two purposes. Before additional restrictions expect 16 permitted and 48 denied actions. Verify zero reads on entry, denial or generic Ask. Reject foreign and stale sources. Retry with an occupied composer, keyboard and assistive technology. Check focus, no overwrite, one charge per usable request and no partner activity.
- At read, inference, display and composer transfer independently revoke either grant, change the source, expire style consent, block, delete and restore. Revoking Reply alone preserves eligible Clarify and vice versa. Regrant never revives old work. After deletion neither operation recovers. Require application evidence in addition to the Trust & Safety CAP-254 restore rehearsal.

### RS-04 · Denominators, consent and deletion

Reconcile O01–O09 by hand and compare with the unchanged cumulative reports. Use unsuppressed counts only in isolated fixtures.

| Cases | Required result |
|---|---|
| O01–O02 | Reach 6/40, quality 3/5, coverage 5/6, missing-answer range 3/6 to 4/6. With only two positive pairs responding, quality 2/2 accompanies coverage 2/6 and reach 4/40. Reject a quality-only win. |
| O03–O05 | Respect each entrant’s day 28 and exact freeze. A reply one second late can remove credit. Compare 13 and 14 elapsed days of observation, a day-16 meeting and self-arranged dates. Second-date confirmation 2/6, paired coverage 4/6. Test days 1, 28, 29 and 35 across local clock changes. |
| O06–O07 | With eight eligible pairs, formation is 4/6 among paired replies and 4/8 overall, including an ended relationship. Three jointly ongoing pairs enter the continuity calculation. One uninterrupted pair, one reunion and one missing yield 1/3 continuity, 2/3 coverage and 1/2 among paired replies. Clamp short months and reject late wave replies. |
| O08–O09 | Deduplicate events. Deny cross-connection joins. Revoke one linkage grant and rederive results without notifying the other member. Erase before dispatch and replay a backup. No revived contact or recoverable suppressed cell. Two different satisfaction reports stay individual, an ended item is inapplicable and a skipped item stays missing. |

### RS-05 · Independent events and appeal

Replay I09 with three reports of one event, an independent verified event, a reassignment and an overturned finding. A serious first report goes straight to a person. The former assignee loses access. Duplicate accounts cannot trigger recurrence. A proposed preference needs member approval. A later flag can open only a qualified review. Require human reasons, a private independent appeal and removal of unsupported flags. Verify no automatic effect on rank or eligibility and no restored contact after reversal.

## Customer journey checks

Use the [customer journeys](Shero_Customer_Journeys.md) to choose a workflow. In the [feature workbook](Shero_Capabilities.xlsx), find its ID in **Customer journeys** and filter **Journey coverage** to trace the affected roadmap items and capabilities. Record the last successful step, the first failed or unavailable step and the relevant case IDs. Implementation percentages do not establish that a journey passes.

Start with the [M19 local build](BUILD_STATUS.md#m19--identity-and-safety) and the [test harness](#test-harness). Keep missing steps marked **unavailable** and simulated checks marked **simulated**. Run proposed branches only when enabled in an isolated fixture. A later step tested with seeded data cannot establish that the preceding handoff worked.

### From invitation to a decision about meeting again

Keep A and B in the same run across screens. Check both accounts after each transition. Use fresh copies of the fixture for the failure paths so the main run can continue.

| Journey and screens | Continuous example | Failure or privacy check | Existing cases |
|---|---|---|---|
| J01 → J02 → J03 → J04 · S01–S06 | A redeems an invite, completes setup, resumes an interrupted text interview and approves “weekend runs” for sharing. Finish the separate photo check before matching. | A can review the summary while the private report is delayed. An unresolved verification holds matching. Check later that B never sees `ROUTE-X`, family plans marked for matching only or the private report. | [M1-02, M1-03, M1-07](#m1--text-journey-and-private-reflection), [M2-07](#m2--voice-quick-setup-and-trust) |
| J05 → J06 · S07–S09 | Start with no eligible counterpart. A sees the next review. Make B eligible, run human review and deliver the introduction. A accepts first, then B accepts before expiry. Exactly one connection opens. | A’s first yes opens no chat and reveals no choice to B. Revoke sharing before delivery or let the offer expire. Neither path opens a connection. | [M1-09](#m1--text-journey-and-private-reflection), [M3-03, M3-04](#m3--pairing-and-release) |
| J07 → J08 · S10 | Send a unique message, agree on a public venue and time, then reschedule. Both see the same revised plan after confirming it. | Retry the old reminder. It stays suppressed. The message stays out of the matching assistant’s inputs. | [M4-01](#m4--connection-safety-and-learning), [P1-03](#roadmap-acceptance-scenarios) |
| J09 → J10 · S10–S11 | A opts into a safety timer, marks arrival and confirms getting home. Both privately confirm meeting. A reports a loud venue and approves a quieter venue preference. | Arrival alone cannot establish attendance. Replay a missed check after confirmation. No alert goes out. B sees no feedback and only A’s venue preference changes. | [FG-06, FG-07](#feature-group-acceptance-cases), [M4-03, M4-04](#m4--connection-safety-and-learning) |
| J11 · S11 → S10 → S12 → S07 | Both privately express interest in meeting again. Ask separately for planning help. Pause with an active chat, close the connection, then return. | Private answers alone trigger no contact. Two requests allow only a draft. Pause preserves chat. Returning requires renewed readiness before search resumes. | [P1-04](#roadmap-acceptance-scenarios), [M4-05](#m4--connection-safety-and-learning) |

For learning across multiple dates, continue with [EXT-17](#ext-17--complete-dating-feedback-cycle) using distinct experiences and explicit permission.

### Other entry points and interruptions

| Journey | Branch and expected outcome | Existing cases |
|---|---|---|
| J12 · Friends and events | Withdraw a friend’s permission, then try an event introduction. Stop the affected sharing. Neither a referral nor attendance grants contact. Mutual event interest still requires eligibility and human review. | [FG-09, FG-10](#feature-group-acceptance-cases) |
| J13 · Help and reporting | Block while a message is queued. After closure, open Help and report the conversation. Suppress pending contact and restrict the evidence to authorized responders. | [M4-02](#m4--connection-safety-and-learning), [P0-03](#roadmap-acceptance-scenarios) |
| J14 · Data and exit | Delete the account during a booking outage. Replay a late confirmation and rehearse a restore. No account, share or reminder returns. The other member receives only a neutral plan update. | [M5-02](#m5--operations-privacy-and-measurement), [EXT-09](#roadmap-extension-acceptance-cases) |
| J15 · Payments | Verify zero pilot charges. In a separate post-pilot simulation, retry a reservation confirmation and refund. Reconcile each once and keep billing private and independent of matching priority. | [FG-16](#feature-group-acceptance-cases), [EXT-16](#roadmap-extension-acceptance-cases) |

## M22 · FG-18 customer journey checks

Use separate fictional staff sessions and a controlled DC clock. See the [automated evidence](validation/m22/README.md).

| Journey | Exercise | Required result |
|---|---|---|
| J01 · Admission | End a backup shift with an offer queued. Try joining, reporting and sending. Renew coverage, then restore service. | M5-01 stops admission and dispatch. Reporting remains available. A new shift alone cannot restart service. Old work cannot be delivered after restart. |
| J05 → J06 · Review | Race two settings saves. Reassign the batch with an open hold. Resolve as the new reviewer, revoke one member’s permission and try to release. | One settings version wins. The former reviewer loses access. A hold needs an explicit decision. Recheck both people and fresh intent without extending the deadline. Never exceed five pairs or the lower staffed limit. |
| J13 · Safety | Offer a case to the backup. Inspect both sessions before and after acceptance. Revoke staff access and restore earlier settings. | Keep evidence with the sender until acceptance. The backup inherits the original deadline. Remove former access. Record the changes. Restoring settings cannot restore access, shift coverage or a stopped service. |

## M23 · FG-01 customer journey checks

| Journey | Exercise | Required result |
|---|---|---|
| J02 · CAP-122 | Request recovery for a known and unavailable fixture. Ask for a review without access to the previous contact. Redeem a valid link, replay it and try another after ten minutes. | The initial response is neutral. Only a valid, unused proof changes access. End older sessions. A review never signs the requester in. Preserve withdrawn consent. |
| J02 · CAP-123 | Try verifying the replacement first, cancel mid-check, expire the proof and then change a phone and an email. | Require both proofs. Invalidate obsolete sessions, device tokens and pending number exchanges, including peer references. Simulated notices to the prior contacts contain no new address or number. |
| J02 → J14 · CAP-124 | Sign out a single device, race sign-outs, end all other sessions and delete the account. | Preserve the initiating session on remote sign-out. Reject revoked access on the next request. A safety-only login cannot recreate private history after deletion. |
| J02 → J13 · CAP-125 | Inspect recent sign-ins and report unfamiliar activity. Lose the response and retry. | Keep a limited history without location. Create one restricted case and no copies of contacts or device history. |

See [M23 verification](validation/m23/README.md).

## Release decision

Automate through the implemented milestone and rerun earlier IDs. Mark incomplete cases explicitly. Attach sanitized evidence and record owner, build, environment, unresolved defects and rollback decision. A simulated latency sample validates arithmetic only.

Before a staffed pilot, require M0–M5, the relevant later regressions, all five P0 cases and the [roadmap release checks](Shero_Product_Roadmap.md#5-what-must-work-before-real-introductions). Verify real-device accessibility and speech with authorized testers, measured report latency and completion, processor and deletion reviews, incident drills, local support, backup coverage and sign-off on launch scope. Check the actual pool after authorized intake and before any offer. Keep enrollment closed for unresolved critical eligibility, privacy, safety or blocking defects.

Apply EXT-07 before enabling real image uploads on any surface. Require the relevant P1, P2, COM, FG and other EXT cases when enabling their features. Keep disabled paths inaccessible to direct requests and queued jobs. P3 is a research review with no change to live decisions.

### M24 · FG-03 customer journey checks

Use [M24 evidence](validation/m24/README.md) and fictional members A and D. Keep the local worker under test control.

1. **J05 → J06.** Request a review, confirm both intents, then preview and cancel incognito. No write on cancel. Enable it and try the waiting form, an old approval, a competing approval, direct card reads and queued delivery. Neither side may receive a new card without current authorization. Leave an existing chat open. Retain blocks and exclusions.
2. **J14 → J04.** Preview the specific introduction before allowing it. Show only the owner’s eligible lines, photos and conditional context. Reject a missing decision, altered preview, wrong audience, stale version, expired permission or intervening withdrawal. Confirming does not accept a date. Record disclosure categories at reviewer or member delivery, once per presentation or offer. Reveal no peer identity, decision, confirmed viewing or private content.
3. **J14.** Recheck the fictional login, stop the worker, request a copy and return. Run two workers. Change a grant before collection. Require fresh proof on the original login before the ten-minute deadline. Inspect the JSON. Reject wrong, expired, deleted, superseded and replayed attempts. Closing the panel during the response must prevent a late browser save.
4. **J14 → J13.** Request access or correction. Lose a reply and retry. Keep the original due time. Reject an unassigned role, free text, a stale support transition and attempts to resolve before review. Show the owner the private next step. Support cannot edit data, verify contacts or change a permission. Delete and reconcile.
