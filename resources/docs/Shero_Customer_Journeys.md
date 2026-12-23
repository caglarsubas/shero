# Shero | Customer journeys

**23 December 2026 · Product and engineering guide · Revision 7 · Local evidence and planned journeys**

Use these workflows to decide what a member should be able to do, what happens if something goes wrong and how to test the outcome. The numbers identify journeys. Members can skip optional steps, return later or leave.

**Start with the member’s goal.** In [Shero Capabilities](Shero_Capabilities.xlsx), find the J number in **Customer journeys**. Filter **Journey coverage** to see the capabilities that serve it, including those shared with other journeys. Use **Roadmap-Capability Mapping** for implementation progress and development order. Count a shared capability once in platform totals. A high implementation percentage alone cannot establish that a member can finish the workflow.

**Reading progress.** In **Shero features**, each CAP ID has one roadmap ID and one primary journey. A primary assignment is the workflow where the capability delivers its main benefit, or where a staff or measurement function supports that outcome. Other uses appear as Supporting rows. For example, **CAP-038 · Block and report** belongs to **J13** under **P0-03**. Filtering for **J07** also shows it because blocking must stop chat delivery. Test both effects.

The workbook divides capabilities marked **Built locally** by all capabilities assigned to the roadmap item or primary journey. Each has equal weight. Partial work and simulations are shown separately. For the overall percentage, divide total built by total capabilities. Use the customer journey checks in the [acceptance tests](Shero_Acceptance_Tests.md) to verify that the steps work together, including supporting capabilities.

**Scope.** The proposed pilot serves invited adults in Washington, DC and is free. Enrollment is closed. [M24 evidence](validation/m24/README.md) covers local visibility, disclosures, personal copies and private requests. [M23 evidence](validation/m23/README.md) covers private account recovery, sign-in history and contact changes using fictional inboxes. [M22 evidence](validation/m22/README.md) covers simulated service hours, reviewer holds and protected handoffs. [M19 evidence](validation/m19/README.md) covers local simulations including separate identity checks, revocation and backup response. [M21 evidence](validation/m21/README.md) compares typing and simulated speech, including interruption and return. [M20 evidence](validation/m20/README.md) covers the optional ten-section report with scripted examples. Real authentication, uploads, providers, staffing and release checks remain open. The journeys below describe intended behavior across milestones. Optional extensions apply only when enabled.

## Owner core workflows

The [initial owner requirements](Shero_Product_Roadmap.md#owner-core-requirements) and [six decisions](Shero_Product_Roadmap.md#six-owner-decisions) extend the same 15 journeys. For 3.14, 14.1 and 16.6, pilot B and long-term C have separate CAP IDs. Each **Planned owner steps** table identifies the primary journey for a requirement in the 21 December list. The [workbook](Shero_Capabilities.xlsx) also lists supporting handoffs. Use the [original checks](Shero_Revision_6_Development_Order.md#verification-by-capability) and the [nine new checks](Shero_Acceptance_Tests.md#six-decision-checks) to test each stage. A direct control stays available when assistance, media or a provider is unavailable. [Acceptance cases](Shero_Acceptance_Tests.md#owner-core-acceptance) cover both the intended outcome and recovery. The [engineering order](Shero_Revision_7_Development_Order.md) maps the nine additions to the same journeys.

**Example.** A member skips the video in J01, confirms their age in J02 and switches to Turkish in J03. They approve a travel preference in J04 while keeping their reflection private. In J05 that preference can constrain search without revealing a location. If a J06 offer expires, J05 resumes review. Only a mutual acceptance opens J07. A J10 comment can become a proposed update. The member must confirm it before the next check.

## Relationship Science in the journeys

The [five refinements](Shero_Product_Roadmap.md#relationship-science-review) describe planned behavior within existing journeys. Use the [acceptance checks](Shero_Acceptance_Tests.md#relationship-science-checks) to verify both the ordinary path and recovery. Keep direct controls available when using Ask Shero. The [engineering checks](Shero_Revision_7_Development_Order.md#relationship-science-priorities) start with J14 exit and J13 urgent help. Check J05 waiting access before testing optional priorities. A J10 outcome never enrolls a member in J11 contact.

| Review | Start and handoff | What the member can rely on |
|---|---|---|
| RS-01 | J03 → J04, J06 → J10 → J04 | Tell my story before a prompt suggests an answer. Keep two preferences or correct just one. |
| RS-02 | J04 → J05 → J06, J10 | See missing evidence and firm limits. I keep my place in the reviewed process if optional information is absent. |
| RS-03 | J07 ↔ J14 | Choose reply help and clarification independently. Stop either, keep my draft and decide whether to send. |
| RS-04 | J01, J10 → J11 ↔ J14 | Skip feedback, report a meeting I planned myself, decline a later check-in or leave without restarting contact. |
| RS-05 | J13 → J05 or J14 | Seek help immediately, challenge a decision and retain my blocks after an appeal. |

## How members move through Shero

```mermaid
flowchart TD
    A["J01 Join"] -->|Admitted| B["J02 Account and checks"]
    B --> C["J03 Interview"] --> D["J04 Review and sharing"]
    D -->|Checks complete and ready| E["J05 Search or wait"]
    A -->|Optional| L["J12 Friends and events"]
    L -->|Eligible members only| E
    E -->|Human review| F["J06 Introduction"]
    F -->|Pass or expiry| E
    F -->|Two yeses| G["J07 Chat"] --> H["J08 Plan"]
    H --> I["J09 Meeting day"] --> J["J10 Private feedback"]
    I -->|Reschedule| H
    I -->|Skip feedback| K["J11 Meet again, pause or return"]
    J --> K
    K -->|Another date| H
    K -->|Free slot and fresh readiness| E
    X["Available when relevant"] --> M["J13 Help and safety"]
    X --> N["J14 Privacy and exit"]
    X -->|Post-pilot only| O["J15 Payments"]
```

**Example.** Emma approves “weekend runs” for her introduction and keeps her route private. She accepts Ryan’s card and adds Thursday evening. Ryan sees no signal until he accepts too. They agree on a café, then both confirm a change to Saturday. The Thursday reminder disappears. After meeting, Emma requests quieter venues. She approves that one change and keeps her partner preferences intact. Even if both privately want a second date, Shero offers a shared draft only if each separately asks for help.

**Primary outcome.** Count distinct members who had a jointly confirmed first date within 28 days of first readiness and both wanted another date. Divide by everyone first ready in that cohort, including those who received no offer. Allow seven more days for responses. Keep missing answers unknown. The measures below help explain where members succeed or get stuck. Use aggregate counts, suppress small groups and exclude private content.

**How to verify.** S numbers refer to the [screen inventory](Shero_Experience_Spec.md#2-screen-inventory). Each journey names relevant [roadmap decisions](Shero_Product_Roadmap.md) and [acceptance cases](Shero_Acceptance_Tests.md). CR cases belong to the [conversation specification](Shero_Conversation_and_Report_Spec.md). BASE decisions are in the [implementation assessment](BUILD_STATUS.md#m19-development-order). Run the main path and the recovery path with fictional members. Check both views and queued effects after a retry or withdrawal. Record local results and live evidence separately.

## Ask Shero across journeys

**Optional AI-managed minimal-click UX · EXT-18 / CAP-214 · partial local rehearsal.** State a goal once by text or explicitly activated voice. Shero brings the answer, draft or decision into the same view, using only permitted context. A clear request needs no menu navigation or extra questions. Ask only for missing essentials. Keep direct controls available, including correction, cancellation, privacy, safety and recovery. Return to the same task without losing the member’s work.

J04 is the primary journey. The other rows are supporting uses as each workflow becomes available. The [routing contract](Shero_Technical_Blueprint.md#ext-18--request-routing) preserves the admission, consent and availability rules below. No prompt grants permission. Compare the assisted and direct paths with the [EXT-18 acceptance cases](Shero_Acceptance_Tests.md#ext-18--ask-shero-in-place).

| Journey | What I ask | What appears and what stays under my control |
|---|---|---|
| J01 | “Can I join in DC?” | See public eligibility and the invitation or waitlist step. No intake or automatic enrollment. |
| J02 | “What check is left?” | See the next permitted setup step. Enter verification details only in the protected control. |
| J03 | “Where did I stop?” | Recover the saved interview question. Continue typing or start voice explicitly. |
| J04 | “What would someone see about my running?” | See current wording, audience and expiry or a private state. Matching is separate. Decide whether to change anything. |
| J05 | “When will I hear back?” | See my status and next review if scheduled. My place and readiness stay unchanged. |
| J06 | “Why this introduction?” | See only current card reasons. I decide whether to respond. |
| J07 | “Help me start a conversation.” | Review an editable opener from an approved interest in an active connection. Only I can send it. This opener uses no chat. Nosy checks separate permissions for writing and clarification. |
| J08 | “Could we do Thursday after six?” | See a private draft. Resolve the date and time zone if needed. Both people still confirm the plan. |
| J09 | “Who can still see my plan?” | Review authorized recipients and expiry. I can revoke access directly. |
| J10 | “Could we try quieter places?” | Review a venue-only preference. I can approve, edit or dismiss it without changing partner criteria. |
| J11 | “Can I pause?” | Review the effect on search, chat and upcoming plans. I choose what to keep before confirming. |
| J12 | “What would my friend see?” | Review the proposed invitation and scope before choosing whether to share. |
| J13 | “I need to report someone.” | Reach Block, Report and Help immediately. I choose any evidence inside the protected form. |
| J14 | “What have I already shared?” | See the authorized disclosure history separately from current permissions. Withdrawal remains directly available. |
| J15 | “Will this cost me anything?” | See that the pilot is free. In an enabled future trial, review the exact fee and terms before any payment decision. |

**Local coverage.** The [draft and recovery checks](validation/ask-landing/README.md) extend the [LLM Engine review](validation/ask-engine/README.md) and [first rehearsal](validation/ask-shero/README.md). J04 is primary. J06 closes to Home. J07 shows the recipient, unsent edit and Send together. J08 can preselect an exact permitted date and DC area. Review the new and previous choices together before saving. A changed plan stays intact if a transfer fails. J11 focuses the pause choices. For J09 and J12, trusted sharing and invitations remain unavailable. J10 needs a prior venue preference. J15 stays free. For a report request, J13 leads with Report. J14 separates dated deliveries from current permissions. See the [comparison](validation/ask-landing/index.html) for all fifteen journeys.

## J01 · Discover Shero and join

**S01 · Visitor.** I received an invitation or found a city guide. Can I join here?

1. Review the service area, human review, one introduction at a time and the option to type.
2. Redeem an invitation. Shero checks its validity, local capacity, DC service hours and responder coverage. A change of shift cannot restart a paused service.
3. Continue to J02 if admitted. A public guide or event link grants no matchmaking access.

**RS-04 · Optional participation.** Joining, accepting an invitation or opening a feature does not enroll me in follow-up. Keep service access, feedback, research and later contact separate. Count people who never reach an offer when assessing access.

**If full or paused** show the next known review or offer an eligible visitor a minimal, optional waitlist. Collect no intimate answers. Referrals give no priority.

**Planned owner steps**

| PDF | Capability / roadmap | Action and recovery |
| --- | --- | --- |
| 1.3 | CAP-216 / EXT-19 | Read both notices before joining. Accept or leave without creating a profile. Choose optional permissions later in J02. |
| 2.1 | CAP-220 / EXT-22 | Play, read or skip the welcome guide. See what the interview, photos, verification and introduction will involve. Continue even if media fails. |
| 3.12 | CAP-227 / EXT-23 | See which data helps match you, why the service needs other information and what is optional. Decline optional uses without losing the basic path. |
| 5.2 | CAP-181 / FG-17 | If your city is closed, request an opening alert or leave. When it opens, review availability and accept or defer an actual place. An alert alone never admits you. |
| 16.5 | CAP-253 / EXT-28 | See a clear capacity message and the next reset. Staff can check reserved and spent amounts, pause new starts and preserve previously saved work. |

**Supporting steps**

- CAP-173 · Select English or Turkish before watching the welcome guide or reading notices.
- CAP-217 · Check a city on request without starting an interview or retaining a location trail.
- CAP-235 · Show service availability and the next reset without disclosing another member’s usage.

**Measure** unique admissions per valid invitation, with capacity holds separate. **Verify** FG-17, FG-18, EXT-14, M1-01, M5-01.

## J02 · Set up and verify my account

**S02, S06, S12 · Admitted or returning member.** I need private access and a clear way to resolve a failed check.

1. Sign in or request a single-use recovery link. If the usual channel is unavailable, request review without getting signed in. Review required processing and choose optional permissions individually. Recovery never restores a withdrawn choice.
2. Check account control and adult eligibility. Continue to J03 when eligible for intake. Photo consistency can be checked separately during setup.
3. Review each result. Unresolved requirements hold J05. Verification alone shares nothing and starts no search.
4. Review masked contacts, active devices and recent sign-ins. Verify both the current and replacement contact before a change. Report unfamiliar activity through J13.

**If a check fails** retry, withdraw or request review. Revoke a lost device’s session or all other sessions. An expired link requires a new request. Before real uploads, require EXT-07 screening and keep unresolved images hidden.

**Local photo checks** use [M25’s synthetic examples](validation/m25/README.md). Check progress, retry an interrupted check or remove the hidden item. Help remains available. Approval shows the illustration privately and leaves disclosure off. Sharing and identity checks are separate. J04 uses only cleared, authorized photos. J07 has no image upload.

**Planned owner steps**

| PDF | Capability / roadmap | Action and recovery |
| --- | --- | --- |
| 1.2 | CAP-215 / EXT-19 | Choose to stay signed in on a personal device. Reopen without a password. On a lost or expired device, verify again before any personal view appears. |
| 1.5 | CAP-218 / EXT-21 | Use the available age check. A missing or unclear result offers another route with no sensitive intake until eligibility is confirmed. A confirmed underage result stops admission. |
| 4.4 | CAP-229 / EXT-21 | Capture a live selfie or choose an accessible review route. See pending status, retry or appeal. A changed photo clears the old badge. The badge makes no safety promise. |
| 16.2 | CAP-252 / EXT-21 | While staff review the current selfie, see a pending state. A failed attempt offers a clear next step and an appeal. A reviewer cannot approve a replaced image. |

**Supporting steps**

- CAP-216 · At sign-in, verify that the accepted terms and privacy versions are still current.
- CAP-254 · End trusted sessions on every device and reject sign-in with an old access link after deletion.

**Measure** time to resolve each check and successful retries per failed attempt. **Verify** P0-03, FG-01, EXT-07, M2-07.

## J03 · Tell Shero about myself

**S03 · Member starting or resuming intake.** I want to describe my everyday life and priorities at my own pace.

1. Type or explicitly enable speech. Answer one prompt at a time, skip a topic or pause.
2. Clarify one point if it affects a decision. “I hike most weekends” can prompt “Does it matter if a partner joins you?” Keep my habit, partner preference and firm requirement separate. Skip leaves it open. A corrected caption replaces the earlier reading.
3. Finish at any time. Offer review around eight active minutes. Ask before adding up to five more. Open J04 immediately.

**If interrupted** stop capture, recover the last confirmed turn and offer the same question in text. Never submit an unfinished transcript automatically.

**Local coverage** includes [J03 to J04 in both modes](validation/m21/README.md#customer-journey-checks). With simulated speech, **Type instead** keeps just the partial caption. **Edit full sample** opens the complete sample for correction. Both stay unsent until the member chooses to send. If the connection drops after submission, check the saved result before offering a draft. If another tab advanced, separate the earlier draft from the new question. On this page Pause hides the draft and Resume restores it. Closing the page clears unsent text.

**Planned owner steps**

| PDF | Capability / roadmap | Action and recovery |
| --- | --- | --- |
| 1.6 | CAP-173 / FG-15 | Choose English or Turkish before starting. Switch while answering and check that earlier answers, units, permissions and unanswered questions survive. |
| 2.2 | CAP-221 / EXT-22 | Set an adult age range and optionally add height after the interview. Switch units or clear the value. Correct a reversed range before search. |
| 2.3 | CAP-222 / EXT-22 | Choose how to describe yourself, skip if preferred and separately state whom to meet. Review your choices before allowing search. |
| 2.4 | CAP-223 / EXT-22 | Choose a gender label, write your own or leave it blank. Add pronouns if desired. Check the J04 preview and remove them from future introductions at any time. |
| 13.1 | CAP-240 / EXT-30 | Use the orb from any eligible screen. Choose voice, then tap to start or stop. Switch to typing, cancel or resume after an interruption with the microphone off. |
| 13.2 | CAP-241 / EXT-30 | Start an open conversation, pause it or use text when time runs out. Review any proposed memory in J04 and choose whether to keep, edit or forget it. |

**Supporting steps**

- CAP-224 · Defer an uncertain answer to Finish and return to the same question if needed.
- CAP-239 · Pause a Shero conversation to offer a reviewed help route without creating a matching fact.
- CAP-242 · Offer to resume missing profile details by voice or text. Stop after completion or dismissal.
- CAP-253 · Reserve one interview start and retain typed progress if the shared allowance runs out.
- CAP-259 · Skip the private values question or describe a concrete lifestyle need without declaring beliefs.

**Measure** completion by mode and successful resumptions per interruption. **Verify** P0-01, M1-02, M2-01, CR-01 through CR-05.

## J04 · Review my story and sharing choices

**S04, S05, S06 · Member finishing or editing.** I want to know what Shero heard, uses and shows.

**Optional shortcut from Home (S07).** Ask the [running question](#ask-shero-across-journeys) once. For one unambiguous detail, compare the inline result with the S04 introduction preview (CAP-016) and matching permission (CAP-015). Expect zero menu taps, clarifications and writes. An expired grant hides the wording. If the service cannot check, show that the status is unknown and offer direct review. A separate decision to share requires approval of the exact wording, audience and expiry. Matching and previous deliveries (CAP-132) stay unchanged.

1. Inspect the source of each statement. Correct the facts and confirm selected edits.
2. Approve search use separately from the exact wording and photos another person may see. Compare these permissions with the categories actually delivered in J14 (CAP-132).
3. Optionally request a private reflection at Finish. Read the short opening, then choose any of ten sections. Check the exact words behind a passage, edit or remove the passage, or delete the report independently. Skip open questions. Finish any checks in J02 or continue to J05.

**RS-01 · Review with very little evidence.** One supported example is enough to show me something useful. The remaining sections can say **Still open**. A repeated or translated story is one example. Correcting it retires any outdated suggestion or export preview. Show me the exact revised excerpt before I export again.

**Local coverage** includes the [typed handoff from J03](validation/m20/README.md#customer-journey-checks). CAP-009 brings the member to review even when the worker is stopped. CAP-017 and CAP-018 cover optional generation and recovery. CAP-088 and CAP-089 cover the ten sections and their evidence. Changing report text never changes matching or sharing.

**If the report stalls** show a delay at 90 seconds and offer retry at 180. Keep review available. Hide outdated passages after a correction or withdrawal.

**Planned owner steps**

| PDF | Capability / roadmap | Action and recovery |
| --- | --- | --- |
| 3.4 | CAP-224 / EXT-22 | At Finish, review every missing requirement. Fill it with a quick choice or defer it. See what still holds search while the rest of the review remains available. |
| 3.8 | CAP-225 / EXT-23 | Compare “Only me” with what an introduction would show. Keep a family preference private and separately decide whether it can guide search. |
| 3.14 | CAP-255 / P1-02 | In the pilot, see the examples, context and uncertainty. Keep both preferences, correct an example, skip or ask for a change. Preview every affected value and expiry. Confirm matching separately and undo later. |
| 3.15 | CAP-228 / EXT-24 | Pick a passage, review the redacted card and cancel or save it for sharing. See that external copies cannot be recalled. A changed report requires a new preview. |
| 14.5 | CAP-245 / EXT-31 | Review a suggested priority alongside what you actually said. Clarify uncertainty or reject it. No suggestion takes effect until you approve it. |
| 14.6 | CAP-246 / EXT-31 | Keep ties, choose up to three supported priorities or choose none. Correct the order or skip. No missing rank is filled in for you. |

**Supporting steps**

- CAP-173 · Review the report in the chosen language and resolve uncertain translations before approving.
- CAP-223 · Preview the pronouns approved for display and withdraw them independently.
- CAP-226 · Separate the private report from facts permitted for matching and the recipient preview.
- CAP-229 · Verify that the current badge applies to the photo revision before preview.
- CAP-240 · Use explicit voice mode for a correction and review the result before saving it.
- CAP-241 · Approve or discard individual suggestions from a voluntary listening session.
- CAP-244 · Show which interview details support a dimension and which are unavailable.
- CAP-261 · Review a staff-suggested preference correction yourself. Declining leaves your profile unchanged.

**Measure** 90th percentile time from Finish to usable review, with a two-second target. For assisted review also record menu taps, clarifying turns, incorrect visibility predictions and unintended changes. **Verify** P0-02, P0-05, M1-03, M1-05, CR-13, CR-14, EXT-18.

## J05 · Start my search and understand the wait

**S07 · Verified member seeking an introduction.** I am ready to meet and want to know what happens next.

1. Confirm current intent, availability within 14 days and travel limits. Renew readiness within seven days.
2. Shero checks both people’s requirements, availability, exclusions and free slots. Only the assigned reviewer can approve an eligible pair within the staffed limit of at most five. A hold blocks release until the reviewer resolves it. Recheck eligibility and both members’ intent before a new approval. With incognito on, first hold the previews for specific audience approval in J14 (CAP-131).
3. Check actual progress, edit availability, request review or pause in J11. Show a review date only when scheduled.

**If nobody fits** retain the member in coverage counts. Route a 14-day wait to a person without resetting it at renewal or relaxing requirements.

**RS-02 · When options are scarce.** A missing optional answer stays blank. A missing firm answer holds the affected pair. If I have just one time slot or arrive later, I still get a human review of a prolonged wait. Use fictional cases to check whether a proposed pairing would delay a first offer or hide the loss of an explicitly chosen top preference.

**Planned owner steps**

| PDF | Capability / roadmap | Action and recovery |
| --- | --- | --- |
| 1.4 | CAP-217 / EXT-20 | Choose a one-time area check or type an area. A refusal keeps setup open. Changing the area triggers a new distance check. |
| 9.1 | CAP-067 / P2-04 | Choose event categories or decline push. Open a neutral alert to see only current authorized details. An acceptance notice appears only after both say yes. |
| 14.1 | CAP-259 / FG-12 | In the pilot, review concrete choices such as plans for children. If shared politics or faith is essential, see that Shero cannot enforce it. Pause search or explicitly continue with the supported criteria only. |
| 14.1 | CAP-260 / EXT-36 | Later, choose separately for politics and faith. Withhold, ignore, prefer or require. Preview the effect on both sides. Unknowns cannot meet a requirement. Change or withdraw permission without revealing anyone’s answer. |
| 14.2 | CAP-243 / EXT-20 | Set a maximum distance and a separate travel-time limit. If an estimate is unclear, confirm a better area or wait. Neither member sees the other person’s location. |
| 14.3 | CAP-244 / EXT-31 | Explore seven optional topics. Say what you enjoy and what you hope for separately. Skip any topic. Attraction stays private. Neither a shared interest nor an unanswered question establishes a match. |
| 14.4 | CAP-163 / FG-12 | Review the same scale, gaps and labels in a chart or accessible table. Before confirming one priority see each change in relative importance. Firm requirements stay fixed. Undo remains available. |
| 14.7 | CAP-247 / EXT-32 | In the proposed test, a strong preference on one side cannot compensate for poor fit on the other. If evidence is thin, remain in search without a guessed score. |
| 14.8 | CAP-248 / EXT-31 | On first use, distinguish common starting weights from your own choices. Replace them, use the regular reviewed path or leave uncertain topics unanswered. |
| 16.1 | CAP-251 / EXT-32 | In offline review, assigned staff compare permitted axes by chart or table. They can hold, decline or approve an eligible pair. Members receive only approved wording after a fresh check. |

**Supporting steps**

- CAP-219 · Recheck private exclusions before selecting a pair or sharing a new offer.
- CAP-221 · Apply the confirmed partner age range. An unanswered height field has no effect.
- CAP-222 · Check explicit partner choices reciprocally without inferring them from an orientation label.
- CAP-226 · Supply only match-enabled facts to eligibility and scoring checks.
- CAP-230 · Queue the next eligible review once without circumventing a hold or promising an immediate introduction.
- CAP-245 · Use only confirmed, currently authorized priorities in an offline fit comparison.
- CAP-246 · Carry the member’s confirmed priorities to the next relevant review.
- CAP-249 · Compare an offline rule with the reviewed baseline without changing live access.
- CAP-255 · Use a proposed pilot preference only after the member confirms the revision for matching.
- CAP-256 · Later, show which authorized weight affected a search and recheck all firm requirements.
- CAP-261 · Show reviewers eligibility only. Never rank someone using case notes or complaint counts.
- CAP-262 · Only a current human restriction can affect eligibility. Recheck after appeal without exposing the case.

**Measure** share of ready members with zero eligible options and waits reaching 14 days. **Verify** P0-04, FG-18, P1-05, M1-09, M3-01, M3-02.

## J06 · Decide on an introduction

**S09 · Member receiving a reviewed offer.** I want to understand why we might fit and decide privately.

1. Recheck visibility before delivery (CAP-131). Inspect the approved portrait, reasons, personal checks and exact deadline. Optionally record hopes or doubts in private. A later edit stays distinct from the first impression. Neither answer commits you to meeting or later comparison.
2. Accept, pass or withdraw. Optional times stay private until both accept and only overlapping windows appear.
3. Two yeses before 48 hours open one J07 connection. A pass closes the offer immediately. Any follow-up is private and optional.

**If time expires or facts change** close neutrally and return to J05. On expiry, queue a new review without releasing an unchecked replacement. Correct an input and request fresh review. Passes and blocks stand.

**Planned owner steps**

| PDF | Capability / roadmap | Action and recovery |
| --- | --- | --- |
| 6.4 | CAP-199 / EXT-03 | Pass without explanation or answer a brief why question. Review a suggested change separately and see its effect at the next relevant search. Skipping changes nothing. |
| 6.5 | CAP-230 / EXT-25 | After expiry, see neutral closure and a return to search. Receive the next reviewed match when available or see the next check. No immediate replacement is guaranteed. |

**Supporting steps**

- CAP-225 · Render only the wording and photos approved for this recipient.
- CAP-067 · Deliver an offer alert and a separate notice only after mutual acceptance.
- CAP-251 · Recheck the reviewer’s evidence before a permitted introduction leaves the queue.

**Measure** mutually accepted pairs per resolved offer, counting expiries. **Verify** P0-05, EXT-02, EXT-03, EXT-04, EXT-05, M3-03 through M3-05.

## J07 · Get to know a match

**S10 · Two connected members.** We want to talk directly while keeping personal contact details private.

1. Open the mutual text chat. Write an opener or edit a suggested draft and send it yourself.
2. Choose each optional feature separately. Each person can enable or withdraw either Nosy permission at any time for this connection. Use help privately on request. Chat stays out of matching.
3. Move to J08 when ready, wait or close. Blocking stops queued contact and future pairing. J13 remains available.

**If responder coverage lapses** make chat read-only, preserve an unsent draft and require the member to send it after service resumes.

**RS-03 · Two independent choices.** Both switches start off. With mutual clarification, “Thursday at six works” needs no invented doubt. “Please stop messaging” ends suggestions to reply. With reply help separately enabled by both, state your aim and use at most ten eligible texts. A stale or revoked result disappears without disturbing your own draft. Re-enabling starts fresh. Neither person sees the other’s use. Cancel returns to the composer. Only a deliberate Send can deliver.

**Planned owner steps**

| PDF | Capability / roadmap | Action and recovery |
| --- | --- | --- |
| 7.2 | CAP-231 / EXT-26 | See the screening notice. A held message has a private explanation and a review route. Never show an uncleared image or interfere with access to Help. |
| 7.3 | CAP-232 / EXT-26 | Block in one tap or open Report directly. Choose the messages to submit and receive a case receipt. You can still report after leaving the conversation. |
| 7.4 | CAP-138 / FG-05 | After 48 hours without a reply, see a gentle private reminder if it is your turn. Dismiss it, write later, ask for help, reschedule or close. |
| 8.1 | CAP-233 / EXT-27 | Tap Nosy for private help, review an unsent draft, then edit, copy or discard it. Return to the conversation without a visible assistant event. |
| 8.2 | CAP-257 / EXT-27 | Both enable Help me write replies for this connection. State the goal by text or activated voice. Compare two or three tones and reasons, then edit, discard or send personally. Without both grants, use your own draft. |
| 8.3 | CAP-258 / EXT-27 | Both separately enable Help me understand messages. Select an incoming text to see what is clear, what is uncertain and a possible question. Take a refusal literally. Help me reply checks 8.2 afresh. |
| 8.5 | CAP-234 / EXT-27 | See the permitted sources, turn either choice off and keep the other. If consent is missing or changes, discard the result and offer personal draft help or a fictional example. Keep writing, blocking and reporting available. |
| 8.6 | CAP-235 / EXT-28 | Check remaining requests. When the daily limit is reached, return to writing directly, see when help resets and keep access to safety controls. |
| 11.1 | CAP-237 / EXT-25 | Read the farewell before tapping Close. Choose a polite service notice, close quietly or block. The conversation ends once and past messages remain reportable. |
| 11.2 | CAP-238 / EXT-25 | See the inactivity deadline and choose to keep talking or let the chat close. A reply resets the clock. Existing agreed dates are protected. Return to search by choice. |

**Supporting steps**

- CAP-067 · Suppress a stale new-message notice after blocking or closing the connection.
- CAP-236 · Invite the member to plan using mutual activity times without reading messages.
- CAP-253 · Reconcile a Nosy request against the service budget once.

**Measure** connections with a two-way exchange per mutual acceptance and any deliveries after a block. **Verify** BASE-01, COM-01, COM-04, COM-12, M4-01, M4-02, M5-01.

## J08 · Plan or change a date

**S10 · Connected pair.** We want a time and public place that work for both of us.

1. Enter times and constraints privately. Review shared options, access details and costs or plan manually.
2. Propose a specific place and local time. Both approve the same version before J09. A change needs fresh agreement and cancels stale reminders and shares.
3. Request calendar access, calendar updates and reservations separately. Require both approvals for a booking.

**If booking times out** show uncertainty and reconcile with the provider before retrying. Keep manual options available. Route a billing issue to J15.

**Planned owner steps**

| PDF | Capability / roadmap | Action and recovery |
| --- | --- | --- |
| 10.1 | CAP-236 / EXT-25 | After a few days of conversation, accept a private invitation to plan, defer or dismiss it. A draft is private until you choose to propose it. |

**Supporting steps**

- CAP-233 · Keep the conversation draft private when a member moves into date planning.
- CAP-067 · Cancel a reminder when the plan revision changes.
- CAP-238 · Protect an agreed future plan from inactivity closure.
- CAP-243 · Check an agreed area against travel limits without exposing exact origins.

**Measure** time from mutual acceptance to agreement and duplicate reservations. **Verify** P1-03, P2-02, EXT-01, EXT-06, FG-20.

## J09 · Meet and get home safely

**S10, S11, S12 · Member with an agreed date.** I need practical updates and control over who sees my plan.

1. Optionally share only the agreed public place and time with a chosen contact. Preview access expiry and revoke at will.
2. Send a voluntary arrival or delay update. Return to J08 for changes. Open J13 for help at any point.
3. Confirm arrival home or cancel an optional timer. Continue to J10 or skip to J11.

**If a check is missed** perform only the action approved in advance. Explain that Shero provides no tracking or guaranteed rescue. Leave attendance unknown.

**Measure** canceled timers or revoked links that still trigger an action or allow access, with a target of zero. **Verify** P1-03, FG-06, FG-07, M4-03.

## J10 · Reflect and refine my search

**S11, S04, S09 · Member after a planned meeting.** I want to decide what, if anything, changes next.

1. Answer “Did you meet?” privately. Reschedule in J08 if needed. If you met, describe the experience in your own words before seeing earlier expectations. Record interest separately or skip to J11. Even if nobody else confirms, keep your account private and access J13 directly.
2. Choose whether to compare your own examples. Two distinct dates allow a question about recurrence. A repeated note counts once. See exceptions and context. “I liked the questions they asked” can coexist with wanting shared hobbies. Keep both, correct the record, skip or choose one to review.
3. Preview the values, other affected priorities, purpose and expiry. Edit, dismiss or explicitly apply. A direct correction needs no second date. A quiet venue request changes planning alone. See which revision J06 or J08 actually used, including no effect or no use yet. Undo remains available.

**If evidence disappears** discard dependent suggestions. Exclude chat, the other member’s answers and safety reports. Route harm directly to J13.

**Planned owner steps**

| PDF | Capability / roadmap | Action and recovery |
| --- | --- | --- |
| 3.14 | CAP-256 / EXT-35 | Later, choose which soft priorities Shero may adjust, within what limits and until when. Inspect each change and its next use. Undo it or stop delegation and return to individual approval. |
| 13.3 | CAP-242 / EXT-30 | Choose whether to accept a post-date invitation by voice or text. Confirm whether you met, defer or decline. A separate profile prompt returns to unfinished information without exposing a date response. |
| 14.10 | CAP-249 / EXT-32 | If a promising introduction disappointed you, explain why or skip. Review a personal correction separately from consent to research. A missed date is never treated as poor compatibility. |

**Supporting steps**

- CAP-239 · Offer the same direct help from a voluntary post-date check-in.
- CAP-255 · Compare only permitted personal feedback from distinct dates. Withdraw an example to retire an unsupported observation.

**Measure** jointly confirmed dates with two interest answers divided by all jointly confirmed dates. **Verify** EXT-17, P1-02, M4-03, M4-04, M5-03.

## J11 · Meet again, pause or return

**S07, S10, S11, S12 · Member deciding what comes next.** I may want another date, a break or a new search.

1. Arrange another meeting independently or request help. Only two fresh requests in an active connection unlock a J08 draft. Private feedback initiates nothing.
2. Pause personal search and routine prompts. Keep chat and choose whether to keep or cancel each upcoming date.
3. Close the connection to release both slots. Return to J05 only after fresh readiness. Longer-term check-ins require their own opt-in.

**RS-04 · A relationship can form and end.** Report a self-arranged second date even if you previously chose “unsure.” A later pause or an invitation to plan again says nothing about commitment. In an optional future check-in, choose the three- and six-month questions separately. Say whether a relationship formed by that date, whether it was ongoing and, if applicable, whether it continued without a break. A reunion is a separate answer. Report your own satisfaction only if ongoing. Wellbeing and freedom to stop are separate optional questions. Skip any without affecting help. Nobody sees the other person’s answers or participation.

**If one request expires or is withdrawn** discard pending help privately. Neither person learns the other’s choice.

**Supporting steps**

- CAP-237 · Allow a polite close without automatically resuming search.
- CAP-238 · Explain a timed closure and offer a separate return to search.
- CAP-254 · Stop reminders and reconcile canceled plans without delaying account exit.

**Measure** keep the cumulative second-date view and compare equally observed first-date pairs separately. Report paired coverage and unknowns. Test formation, current status and continuity on fictional records only. **Verify** P1-04, FG-08, BASE-02, FG-19, EXT-09, M4-05 and RS-04.

## J12 · Meet through friends and events

**S08, S04, S10 · Guest or member with a social invitation.** I want to participate on my own terms.

1. Inspect eligibility, host visibility and deadlines. Join a community or RSVP privately. Matching and disclosure require separate choices.
2. Approve a friend’s role and audience for each activity. Let each double-date participant opt in independently.
3. Express post-event interest privately. Only mutual interest can enter normal J05 eligibility and human review. Guests still need J01 admission.

**If someone withdraws** stop the affected activity. Never expose an attendee directory, import contacts or open pre-match chat.

**Measure** mutually interested event pairs passing ordinary review and unauthorized disclosures. **Verify** M2-05, FG-09, FG-10, EXT-10, EXT-12.

## J13 · Get help or report harm

**S09, S10, S11, S12 · Current or former connection participant.** I need help even after contact ends.

1. Report an unfamiliar sign-in from J02 without attaching contacts or device history. For other concerns, check simulated hours in Help. Choose ordinary support or a restricted safety report. Block independently. Select only the messages needed as evidence.
2. For J14 access or correction requests, support reviews only the category and timing, then sends a private next step (CAP-134). For safety concerns, Shero confirms receipt and routes the case to an authorized handler. During a planned handoff the backup sees the deadline but cannot open the case until accepting. Acceptance ends the previous responder’s access. If a responder becomes unavailable without a pending offer, the on-duty backup inherits the case. Neither path extends the deadline.
3. Review status, resolution and appeal options privately. Reinstatement preserves blocks and canceled contact.

**RS-05 · A single serious concern is enough to ask for help.** No attendance check, second report or completed feedback is needed. Several accounts of the same event can inform one review. They do not make it recurring. Correct or appeal privately. When a finding changes, staff recheck dependent flags and keep the block in place.

**If coverage fails** restrict pending evidence, pause admissions, new interviews, offers and outbound messages. Keep reporting, blocking and account controls available.

**Planned owner steps**

| PDF | Capability / roadmap | Action and recovery |
| --- | --- | --- |
| 12.2 | CAP-239 / EXT-29 | Open crisis help directly or see it during a conversation with Shero. Choose a region and a contact option, dismiss or return. No contact is made on your behalf. A missing local listing offers a reviewed fallback. |
| 16.3 | CAP-172 / FG-14 | Follow the report receipt and escalation deadline. Affected members can appeal a reasoned action. A reversal restores eligible access while preserving blocks and reporter privacy. |
| 16.6 | CAP-261 / EXT-34 | In the pilot, staff separate scheduling help, proposed corrections and safety reports. Check the reason for a restriction and appeal independently. A reversal restores eligible access while protecting reporters and blocks. |
| 16.6 | CAP-262 / EXT-37 | Later, qualified reviewers can examine a pattern flagged by AI. They check independent evidence and record a reasoned decision. Challenge mistakes through the same appeal route. A flag alone changes nothing. |

**Supporting steps**

- CAP-173 · Offer the same help choices in English and Turkish independently of dating language.
- CAP-218 · Route an inconclusive or disputed age result to restricted review.
- CAP-231 · Restrict a held item to its review and appeal process.
- CAP-232 · Carry only selected evidence into a report and keep it available after closure.
- CAP-252 · Allow an independent appeal without opening verification media to match reviewers.
- CAP-253 · Protect direct crisis resources and reports even when the service budget is exhausted.

**Measure** time to acknowledgment and unresolved cases past deadline, including handoffs. **Verify** P0-03, FG-13, FG-14, FG-18, M4-02, M5-01.

## J14 · Manage my data or leave

**S12, S04 · Member reviewing privacy or leaving.** I want to limit further sharing, retrieve my information or close my account.

1. Check active devices and end one or all other sessions. In **Privacy controls**, review delivery categories and dates. A receipt cannot tell you whether someone read or saved a copy.
2. Preview incognito before hiding new cards. Open offers close. Existing chats stay open. Inspect a held introduction and allow only the audience you choose. The separate intent and review steps still apply.
3. For a personal copy, verify the fictional account when requesting and again on the original login before download. The copy expires ten minutes after request. A revoked detail stays out. If the worker is offline, check again or request a new copy after expiry.
4. For access or correction, track the private request through J13. Check its simulated due date, any delay and the returned instructions. Confirm changes yourself.
5. Offer J11 for a break. Keep Delete account directly accessible. Before confirmation explain affected plans, costs, backup expiry and the purpose and limit of any exceptional retention.
6. On confirmation, end sessions, visibility, matching and contact immediately. Cancel queued activity and give the other member only a neutral update. Check the receipt without reopening the account.

**RS-03 and RS-04 · Withdraw one choice.** Turn off reply help while keeping eligible clarification, or withdraw a follow-up wave without restarting search. Stop pending work without notifying a partner. Restoring permission cannot bring back an old result. Account deletion cancels both chat purposes, future contact and any dependent research linkage. The receipt stays pending until deletion checks, including backups and processors, are complete.

**If a provider is unavailable** let deletion proceed, show cleanup as pending and reconcile external work. Replay deletion records after restore. Prevent old callbacks from restoring data.

**Planned owner steps**

| PDF | Capability / roadmap | Action and recovery |
| --- | --- | --- |
| 1.7 | CAP-219 / EXT-23 | Enable incognito, add or remove a private exclusion and see the same confirmation whether the person belongs to Shero or not. Existing blocks stay in force. |
| 1.8 | CAP-254 / P0-03 | Choose Delete account in the app. Review effects, backup expiry and narrow exceptions, then cancel or confirm once. Leave immediately and keep a private receipt to check cleanup through completion. |
| 3.11 | CAP-226 / EXT-23 | Check the audience and lifetime of a fact. Remove its matching permission and verify that the private summary stays separate from search and staff views. |

**Supporting steps**

- CAP-215 · End the trusted session on a lost device and check that it cannot reopen a private view.
- CAP-217 · Revoke location permission and invalidate derived distances before the next review.
- CAP-227 · Review permitted purposes again before withdrawing a choice.
- CAP-256 · Inspect or revoke delegation and remove its effects without reviving expired permissions.
- CAP-257 · Withdraw reply assistance on one connection without changing clarification permission.
- CAP-258 · Withdraw clarification independently and discard a pending interpretation.
- CAP-260 · Later, change the use or visibility of each belief separately. Invalidate any stale proposal.

**Measure** outstanding deletion requests and any reappearance of deleted data after recovery. **Verify** FG-01, FG-03, EXT-09, M5-02, CR-14.

## J15 · Understand charges and resolve payments

**S10, S12 · Member considering a future paid offer.** I need to know what I would pay, when and how to challenge a charge.

1. Keep the pilot free. In a separately approved trial, show the price, payer, terms and remedies before agreement.
2. Apply one offer per pair. **Introduction** requires both people to agree and receive it. **Planning** requires both approvals and a confirmed reservation. Never combine the fees.
3. Provide a receipt, refund and dispute route through J13. A future subscription would require separate terms and a clear end to renewal.

**If delivery fails or confirmation is uncertain** reconcile before charging or retrying. Release holds or refund failed delivery once. Payment never changes search priority.

**Planned owner steps**

| PDF | Capability / roadmap | Action and recovery |
| --- | --- | --- |
| 15.1 | CAP-250 / EXT-33 | In an enabled iOS trial, review the price, cancel or authorize with the App Store. Check a pending result, restore a purchase or seek a refund. Payment never changes ranking. |

**Measure** duplicate or ineligible charges and time to resolve disputes. **Verify** BASE-03, FG-16, EXT-16, P2-02.
