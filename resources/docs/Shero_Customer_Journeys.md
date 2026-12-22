# Shero | Customer journeys

**22 December 2026 · Product and engineering guide · M24 baseline and planned journeys**

Use these workflows to decide what a member should be able to do, what happens if something goes wrong and how to test the outcome. The numbers identify journeys. Members can skip optional steps, return later or leave.

**Start with the member’s goal.** In [Shero Capabilities](Shero_Capabilities.xlsx), find the J number in **Customer journeys**. Filter **Journey coverage** to see the capabilities that serve it, including those shared with other journeys. Use **Roadmap-Capability Mapping** for implementation progress and development order. Count a shared capability once in platform totals. A high implementation percentage alone cannot establish that a member can finish the workflow.

**Reading progress.** In **Shero features**, each CAP ID has one roadmap ID and one primary journey. A primary assignment is the workflow where the capability delivers its main benefit, or where a staff or measurement function supports that outcome. Other uses appear as Supporting rows. For example, **CAP-038 · Block and report** belongs to **J13** under **P0-03**. Filtering for **J07** also shows it because blocking must stop chat delivery. Test both effects.

The workbook divides capabilities marked **Built locally** by all capabilities assigned to the roadmap item or primary journey. Each has equal weight. Partial work and simulations are shown separately. For the overall percentage, divide total built by total capabilities. Use the customer journey checks in the [acceptance tests](Shero_Acceptance_Tests.md) to verify that the steps work together, including supporting capabilities.

**Scope.** The proposed pilot serves invited adults in Washington, DC and is free. Enrollment is closed. [M24 evidence](validation/m24/README.md) covers local visibility, disclosures, personal copies and private requests. [M23 evidence](validation/m23/README.md) covers private account recovery, sign-in history and contact changes using fictional inboxes. [M22 evidence](validation/m22/README.md) covers simulated service hours, reviewer holds and protected handoffs. [M19 evidence](validation/m19/README.md) covers local simulations including separate identity checks, revocation and backup response. [M21 evidence](validation/m21/README.md) compares typing and simulated speech, including interruption and return. [M20 evidence](validation/m20/README.md) covers the optional ten-section report with scripted examples. Real authentication, uploads, providers, staffing and release checks remain open. The journeys below describe intended behavior across milestones. Optional extensions apply only when enabled.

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
| J07 | “Help me start a conversation.” | Review an editable opener from an approved interest in an active connection. Only I can send it. Shero cannot read chat. |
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

**If full or paused** show the next known review or offer an eligible visitor a minimal, optional waitlist. Collect no intimate answers. Referrals give no priority.

**Measure** unique admissions per valid invitation, with capacity holds separate. **Verify** FG-17, FG-18, EXT-14, M1-01, M5-01.

## J02 · Set up and verify my account

**S02, S06, S12 · Admitted or returning member.** I need private access and a clear way to resolve a failed check.

1. Sign in or request a single-use recovery link. If the usual channel is unavailable, request review without getting signed in. Review required processing and choose optional permissions individually. Recovery never restores a withdrawn choice.
2. Check account control and adult eligibility. Continue to J03 when eligible for intake. Photo consistency can be checked separately during setup.
3. Review each result. Unresolved requirements hold J05. Verification alone shares nothing and starts no search.
4. Review masked contacts, active devices and recent sign-ins. Verify both the current and replacement contact before a change. Report unfamiliar activity through J13.

**If a check fails** retry, withdraw or request review. Revoke a lost device’s session or all other sessions. An expired link requires a new request. Before real uploads, require EXT-07 screening and keep unresolved images hidden.

**Local photo checks** use [M25’s synthetic examples](validation/m25/README.md). Check progress, retry an interrupted check or remove the hidden item. Help remains available. Approval shows the illustration privately and leaves disclosure off. Sharing and identity checks are separate. J04 uses only cleared, authorized photos. J07 has no image upload.

**Measure** time to resolve each check and successful retries per failed attempt. **Verify** P0-03, FG-01, EXT-07, M2-07.

## J03 · Tell Shero about myself

**S03 · Member starting or resuming intake.** I want to describe my everyday life and priorities at my own pace.

1. Type or explicitly enable speech. Answer one prompt at a time, skip a topic or pause.
2. Clarify ambiguities. Keep firm requirements separate from preferences and leave unanswered details open.
3. Finish at any time. Offer review around eight active minutes. Ask before adding up to five more. Open J04 immediately.

**If interrupted** stop capture, recover the last confirmed turn and offer the same question in text. Never submit an unfinished transcript automatically.

**Local coverage** includes [J03 to J04 in both modes](validation/m21/README.md#customer-journey-checks). With simulated speech, **Type instead** keeps just the partial caption. **Edit full sample** opens the complete sample for correction. Both stay unsent until the member chooses to send. If the connection drops after submission, check the saved result before offering a draft. If another tab advanced, separate the earlier draft from the new question. On this page Pause hides the draft and Resume restores it. Closing the page clears unsent text.

**Measure** completion by mode and successful resumptions per interruption. **Verify** P0-01, M1-02, M2-01, CR-01 through CR-05.

## J04 · Review my story and sharing choices

**S04, S05, S06 · Member finishing or editing.** I want to know what Shero heard, uses and shows.

**Optional shortcut from Home (S07).** Ask the [running question](#ask-shero-across-journeys) once. For one unambiguous detail, compare the inline result with the S04 introduction preview (CAP-016) and matching permission (CAP-015). Expect zero menu taps, clarifications and writes. An expired grant hides the wording. If the service cannot check, show that the status is unknown and offer direct review. A separate decision to share requires approval of the exact wording, audience and expiry. Matching and previous deliveries (CAP-132) stay unchanged.

1. Inspect the source of each statement. Correct the facts and confirm selected edits.
2. Approve search use separately from the exact wording and photos another person may see. Compare these permissions with the categories actually delivered in J14 (CAP-132).
3. Optionally request a private reflection at Finish. Read the short opening, then choose any of ten sections. Check the exact words behind a passage, edit or remove the passage, or delete the report independently. Skip open questions. Finish any checks in J02 or continue to J05.

**Local coverage** includes the [typed handoff from J03](validation/m20/README.md#customer-journey-checks). CAP-009 brings the member to review even when the worker is stopped. CAP-017 and CAP-018 cover optional generation and recovery. CAP-088 and CAP-089 cover the ten sections and their evidence. Changing report text never changes matching or sharing.

**If the report stalls** show a delay at 90 seconds and offer retry at 180. Keep review available. Hide outdated passages after a correction or withdrawal.

**Measure** 90th percentile time from Finish to usable review, with a two-second target. For assisted review also record menu taps, clarifying turns, incorrect visibility predictions and unintended changes. **Verify** P0-02, P0-05, M1-03, M1-05, CR-13, CR-14, EXT-18.

## J05 · Start my search and understand the wait

**S07 · Verified member seeking an introduction.** I am ready to meet and want to know what happens next.

1. Confirm current intent, availability within 14 days and travel limits. Renew readiness within seven days.
2. Shero checks both people’s requirements, availability, exclusions and free slots. Only the assigned reviewer can approve an eligible pair within the staffed limit of at most five. A hold blocks release until the reviewer resolves it. Recheck eligibility and both members’ intent before a new approval. With incognito on, first hold the previews for specific audience approval in J14 (CAP-131).
3. Check actual progress, edit availability, request review or pause in J11. Show a review date only when scheduled.

**If nobody fits** retain the member in coverage counts. Route a 14-day wait to a person without resetting it at renewal or relaxing requirements.

**Measure** share of ready members with zero eligible options and waits reaching 14 days. **Verify** P0-04, FG-18, P1-05, M1-09, M3-01, M3-02.

## J06 · Decide on an introduction

**S09 · Member receiving a reviewed offer.** I want to understand why we might fit and decide privately.

1. Recheck visibility before delivery (CAP-131). Inspect the approved portrait, reasons, personal checks and exact deadline. Optionally note hopes or doubts.
2. Accept, pass or withdraw. Optional times stay private until both accept and only overlapping windows appear.
3. Two yeses before 48 hours open one J07 connection. A pass closes the offer immediately. Any follow-up is private and optional.

**If time expires or facts change** close neutrally and return to J05 without an automatic replacement. Correct an input and request fresh review. Passes and blocks stand.

**Measure** mutually accepted pairs per resolved offer, counting expiries. **Verify** P0-05, EXT-02, EXT-03, EXT-04, EXT-05, M3-03 through M3-05.

## J07 · Get to know a match

**S10 · Two connected members.** We want to talk directly while keeping personal contact details private.

1. Open the mutual text chat. Write an opener or edit a suggested draft and send it yourself.
2. Choose optional communication features separately. Keep chat out of assistant and matching inputs.
3. Move to J08 when ready, wait or close. Blocking stops queued contact and future pairing. J13 remains available.

**If responder coverage lapses** make chat read-only, preserve an unsent draft and require the member to send it after service resumes.

**Measure** connections with a two-way exchange per mutual acceptance and any deliveries after a block. **Verify** BASE-01, COM-01, COM-04, COM-12, M4-01, M4-02, M5-01.

## J08 · Plan or change a date

**S10 · Connected pair.** We want a time and public place that work for both of us.

1. Enter times and constraints privately. Review shared options, access details and costs or plan manually.
2. Propose a specific place and local time. Both approve the same version before J09. A change needs fresh agreement and cancels stale reminders and shares.
3. Request calendar access, calendar updates and reservations separately. Require both approvals for a booking.

**If booking times out** show uncertainty and reconcile with the provider before retrying. Keep manual options available. Route a billing issue to J15.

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

1. Answer “Did you meet?” privately. Handle rescheduling in J08. Separately record interest in meeting again or skip to J11.
2. With permission, compare personal expectations and observations across at least two distinct dates before suggesting a pattern. A single explicit venue request can change planning alone.
3. Dismiss, edit or approve one change. Show the owner which revision a later J06 or J08 decision used. Offer undo.

**If evidence disappears** discard dependent suggestions. Exclude chat, the other member’s answers and safety reports. Route harm directly to J13.

**Measure** jointly confirmed dates with two interest answers divided by all jointly confirmed dates. **Verify** EXT-17, P1-02, M4-03, M4-04, M5-03.

## J11 · Meet again, pause or return

**S07, S10, S11, S12 · Member deciding what comes next.** I may want another date, a break or a new search.

1. Arrange another meeting independently or request help. Only two fresh requests in an active connection unlock a J08 draft. Private feedback initiates nothing.
2. Pause personal search and routine prompts. Keep chat and choose whether to keep or cancel each upcoming date.
3. Close the connection to release both slots. Return to J05 only after fresh readiness. Longer-term check-ins require their own opt-in.

**If one request expires or is withdrawn** discard pending help privately. Neither person learns the other’s choice.

**Measure** pairs independently reporting the same later meeting day per jointly confirmed first-date pair at equal follow-up. **Verify** P1-04, FG-08, EXT-09, BASE-02, M4-05.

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

**If coverage fails** restrict pending evidence, pause admissions, new interviews, offers and outbound messages. Keep reporting, blocking and account controls available.

**Measure** time to acknowledgment and unresolved cases past deadline, including handoffs. **Verify** P0-03, FG-13, FG-14, FG-18, M4-02, M5-01.

## J14 · Manage my data or leave

**S12, S04 · Member reviewing privacy or leaving.** I want to limit further sharing, retrieve my information or close my account.

1. Check active devices and end one or all other sessions. In **Privacy controls**, review delivery categories and dates. A receipt cannot tell you whether someone read or saved a copy.
2. Preview incognito before hiding new cards. Open offers close. Existing chats stay open. Inspect a held introduction and allow only the audience you choose. The separate intent and review steps still apply.
3. For a personal copy, verify the fictional account when requesting and again on the original login before download. The copy expires ten minutes after request. A revoked detail stays out. If the worker is offline, check again or request a new copy after expiry.
4. For access or correction, track the private request through J13. Check its simulated due date, any delay and the returned instructions. Confirm changes yourself.
5. Offer J11 for a break. Before deletion, explain affected plans, costs and any restricted retention.
6. On confirmation, stop contact, revoke access and cancel pending activity. Give the other member only a neutral update.

**If a provider is unavailable** let deletion proceed, reconcile external cleanup and replay deletion records after restore. Prevent old callbacks from restoring data.

**Measure** outstanding deletion requests and any reappearance of deleted data after recovery. **Verify** FG-01, FG-03, EXT-09, M5-02, CR-14.

## J15 · Understand charges and resolve payments

**S10, S12 · Member considering a future paid offer.** I need to know what I would pay, when and how to challenge a charge.

1. Keep the pilot free. In a separately approved trial, show the price, payer, terms and remedies before agreement.
2. Apply one offer per pair. **Introduction** requires both people to agree and receive it. **Planning** requires both approvals and a confirmed reservation. Never combine the fees.
3. Provide a receipt, refund and dispute route through J13. A future subscription would require separate terms and a clear end to renewal.

**If delivery fails or confirmation is uncertain** reconcile before charging or retrying. Release holds or refund failed delivery once. Payment never changes search priority.

**Measure** duplicate or ineligible charges and time to resolve disputes. **Verify** BASE-03, FG-16, EXT-16, P2-02.
