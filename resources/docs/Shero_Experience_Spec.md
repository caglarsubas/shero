# Shero | Screens, states and interaction copy

**Mobile web design brief · Revision 7 · 23 December 2026 · Proposed pilot and localized options**

Can someone finish an interview on a crowded bus, keep a detail private, close the app while the report runs and come back knowing exactly what happens next?

**M0–M17 local rehearsal.** The mobile web app uses fictional adults. It supports typed intake, simulated speech, a short private reflection, separate sharing and matching controls, reviewed introductions, text chat, fictional plans and private check-ins. M16 restores an interrupted interview draft on the same page. A restart restores saved progress only. [M17](validation/m17/README.md) adds separate end dates for matching and sharing and private explanations of the facts checked. Photos, verification, alerts and staff coverage are simulated. Enrollment is closed.

**Future work.** See the [new owner workflows](#owner-interaction-requirements) for Revision 6. The identifiers below refer to the [product roadmap](Shero_Product_Roadmap.md). The [roadmap extensions](#roadmap-extensions) include the complete dating feedback cycle. Use the [product description](Shero_Product_Description.md) for meaning, the [technical contract](Shero_Technical_Blueprint.md) for authority and the [acceptance cases](Shero_Acceptance_Tests.md) for proof. Use original examples throughout. Never copy competitor screens or personal data into the design.

## 1. Visual and interaction principles

- **Identity.** Warm paper background, dark ink, one orange orb and a restrained line illustration where it helps explain a step. Reserve large type for the question or decision. A serif heading and a legible sans serif body suit the conversational tone.
- **Starting tokens.** Paper `#FAF7F2`, ink `#191714`, secondary text `#61584F`, accent `#ED553B`, dark action `#22201D` with white text. Use the accent for illustration. Check contrast and focus states in the rendered build. Errors and private labels need words and symbols as well as color.
- **Layout.** One fluid column, up to 560 px wide for intake, 680 px for reading. Start with 20 px side padding, 18 px body, 1.5 line height and at least 44 px action targets. Respect safe areas and the open keyboard. Avoid full-desktop-width mobile buttons.
- **Motion.** Show a still orb when idle, a mild pulse during capture and a text label for every state. Honor reduced motion. No progress animation driven by a timer masquerading as completed work.
- **Navigation.** Persistent Home, About me and Help after admission. By default the orb opens a dialog. An explicitly selected voice mode shows a labeled Start or Stop action. Voice capture requires an explicit action. One prominent next action per state, with an equally discoverable text alternative during an interview.
- **Accessibility.** Use native labels, landmarks and controls. Announce committed state changes once. Keep keyboard focus through transitions. Never make scrolling, voice, a gesture or a precise timeout the only way to approve or correct information.

### EXT-18 · Ask Shero in place

**[Draft and decision review](validation/ask-landing/README.md).** Identify local model routing separately from the fallback. Keep the wording, audience, effective cutoff, matching status and any pending consequence together before the paired controls. A punctuation change shows the exact change. Leave **Ask Shero** reachable and let the content scroll at large text sizes. A closed task may return to Home without offering access to the old card. **Use as a draft** transfers an edited opener once into the current empty composer. **Review availability** carries both private choices forward without changing the previous offer. **Review pause options** focuses the explanation and controls.

When the keyboard settles, show the recipient, message and full **Send** target together. Hide the optional opener while the field contains text. Open a plan at the unsaved summary with all retained and new selections and the first checked area in view. If the transfer fails, explain what stayed unchanged without repeating the private draft. For a reporting request, lead with **Report** and keep **Block** and **Help** accessible. Group past deliveries by DC date and preserve each record separately from current permissions.

**Optional across journeys · CAP-214 · partial local rehearsal.** Keep one labeled **Ask Shero** field and the orange orb within reach on Home and in the current task. Either opens the same private panel, ready for text. **Start voice** is a separate explicit action. Show listening, stop and switch-to-text controls. A denied microphone leaves typing available. Preserve the underlying screen, scroll position and unsent work when the panel closes. Direct navigation always works.

| State | Member experience |
|---|---|
| Clear request | Name the scope and show the answer or decision in the panel. Skip category pickers and repeated questions. For “What would someone see about my running?” show **My sharing**, the exact approved line, audience and end date, or **Nothing about running is shared**. Use a complete matching status such as **Matching is off.** or **Matching through February 12, 2027.** |
| Ambiguous request | Ask one short question about the difference that matters. Offer safe choices, typing and **Cancel**. Keep the original task intact. |
| Proposed change | Show current and proposed values together. Label the precise action, such as **Share this wording**. Keep **Edit** and **Cancel** beside it. Confirm only the change the service saved. Show what stayed private. |
| Stale or unavailable | Remove withdrawn content. Say **I can’t check that right now** if the state is unknown. Offer the direct review or recovery control. Check the receipt of a timed-out change before another attempt. |

Keep **Stop sharing**, **Block**, **Report**, **Help** and account recovery reachable without conversation. Route protected input to its existing secure control. Announce results once, keep focus on the active decision and restore it to the invoking control on close. Verify with keyboard, screen reader and narrow layouts against the [design brief](mobile-design/README.md#one-place-to-ask-shero) and [acceptance cases](Shero_Acceptance_Tests.md#ext-18--ask-shero-in-place).

## 2. Screen inventory

Routes are proposed browser paths. Derive visible state from authorized server responses. Never put interview text, dates of birth, community names or contact details in a URL.

| ID and path | Primary content and action | Failure or alternative |
|---|---|---|
| S01 · `/join` | Explain single introductions, AI, human review, current DC capacity and the option to type. Redeem a private invite. | Without service capacity show the next review if scheduled or offer a minimal waitlist. No intimate interview or AI call. |
| S02 · `/setup` | Confirm account, supported area, adult eligibility and processing choices. Explain who sees what. Offer policy links that actually open. | Separate necessary service processing from optional voice, report, alerts, research and training. Declining optional choices preserves the rest. |
| S03 · `/interview` | Start or resume with the current topic, a single prompt and accessible answer input. | Preserve the current question across network loss, denial, interruption and mode changes. |
| S04 · `/review` | Review interpreted answers, mark must-haves, set data permissions and inspect the exact portrait. | Show missing essentials and unresolved details separately. A report outage cannot block review. |
| S05 · `/report` | Open a private reflection with evidence, uncertainty and one useful question. Edit or delete. | Show real progress, a safe exit, delayed state, retry or withdrawn content as applicable. |
| S06 · `/setup/photos` | Add, reorder and remove photos, select the lead photo, choose optional quick details and complete a separate verification flow. | A failed check offers retry or appeal. Until approved, explain the next step and hold eligibility. |
| S07 · `/home` | Current state, next action, next scheduled review and independent report status. | Paused, inactive, unverified, unsupported and no-candidate states have different explanations. |
| S08 · `/communities` | View the invitation, join or skip and choose matching and display permissions separately. | A person can leave. Remove related suggestions and stale disclosures. Never show a membership directory. |
| S09 · `/proposal` | Show the approved card, up to two supported reasons, a useful difference if present and the real expiry time. | Accept, pass, withdraw, flag an error, block or report. Refresh stale content before acting. |
| S10 · `/connection` | Private text chat after two yeses, optional opener, plan and close. | Explain neutral closure. Keep reasons and feedback private. The local build has no read receipts. |
| S11 · `/check-in` | Ask whether they met before asking about another date. Offer a private update preview. | Support rescheduling, skip, unsure, no change and a separate immediate safety action. |
| S12 · `/me` and `/help` | Profile, privacy, Safety Center, blocked accounts, report a bug, support hours, pause, sign out and account deletion. | Explain each consequence before a destructive action. Reports stay available after closure. |

**Build boundary.** Keep the local rehearsal banner visible. Name simulated actions before they start. Hide unavailable capabilities, especially microphone capture, external sharing and booking. The proposed journeys extend these screens without requiring a new destination for every action.

## 3. Member journeys

Use the [customer journeys](Shero_Customer_Journeys.md) to follow a member across screens and the [journey checks](Shero_Acceptance_Tests.md#customer-journey-checks) to check both members’ views. The interaction details below cover specific steps. For example, a change to a shared plan in J08 must update both views, remove the outdated reminder and invalidate the old share before J09. Follow **Journey coverage** in the [feature workbook](Shero_Capabilities.xlsx) to find the affected capabilities.

### A. A short conversation that can recover

**P0-01 · S03.** Lead with **Start typing**, **Talk** and an optional short form. Show how many topics were answered, skipped or remain open. Let members revisit a skip and finish early. Display active time excluding pauses and avoid a countdown. One answer may cover several topics.

**Opening** — “I'm Shero, your AI matchmaker. Most of the questions are about what matters to you now. Allow about eight minutes. You can stop, skip or type.”

**Topic** — Your week  
**Prompt** — “What would a good ordinary weekend look like?”  
**Controls** — Talk, Type, Skip, Pause, Finish, Help

Show one light topic cue. Keep the current prompt visible as captions settle. Submit naturally after a completed spoken turn, with a manual alternative. Never submit a partial transcript in the background. After the first miss say “I missed that. Try again or type your answer.” After the second, open text input with the original question. Offer voice again on request.

If microphone access is denied or the service fails, focus the same question in text. On interruption, stop recording and check for a saved answer before retry. Label any recoverable partial **Unsent draft**. Let the member edit, discard or send it once. Resume never restarts the microphone automatically.

When core topics finish, lead with **Review now**. An optional secondary action reads **Go deeper · up to 5 minutes**. Keep any history prompt behind a one-sentence reminder that the topic is optional. A skipped answer stays skipped.

### B. The instant review and the private report

Use a returning member’s saved choices to populate the page. New suggestions start unconfirmed with sharing and matching off. Provide four labeled sections.

| Label | Example | Action |
|---|---|---|
| What I heard | “I run on Saturdays.” | Check source, correct or discard. Distinguish a quote from a paraphrase. |
| What I'll use to look | “Up to 30 minutes of travel.” | Confirm the value, strength and permitted use. |
| What another person may see | “I enjoy weekend runs.” | Inspect the exact wording and approve it independently. |
| What stays private | A reflection on planning or a private requirement. | Show whether it is excluded from search or used privately for matching. |

**P0-02 · S04–S05.** At Finish, offer **Prepare a private reflection** as a separate unchecked option. Open the editable review immediately. Show report progress below the next useful action. Photos, quick details and eligible search remain accessible regardless of report status.

| State | Example copy | Action |
|---|---|---|
| Queued or running | “Your answers are saved.” Then name the actual stage. | Keep reviewing, add photos, go Home or request a neutral ready alert. |
| Still running after 90 seconds | “This is taking longer than expected. Your review is ready and you can leave.” | Return Home. No false ETA or duplicate job. |
| Failed or timed out at 180 seconds | “We couldn't finish your reflection. Your saved answers are still here.” | Retry or continue without the report. |
| Ready | “Your private reflection is ready.” | Open, edit or delete. No approval is implied by reading. |
| Source changed | “Your previous reflection used an answer you changed.” | Show only current, permitted content and current processing status. |

Start the richer report with a short example, an observation labeled as tentative and a useful question. Offer **Explore my report** for the ten sections in the [conversation contract](Shero_Conversation_and_Report_Spec.md). For each section offer **See my words**, **Correct the source**, **Edit this passage** and **Remove** when applicable. Use **Still open** for missing evidence. Reading the report or skipping its questions cannot change search. Explain separately how to delete the whole report.

### C. An edit without surprises

**P0-05 · S04 and S12.** Under **What Shero remembers**, show the source, why the detail is kept, when it was saved and confirmed, who can see it, its uses and its expiry. Distinguish a stated preference from feedback. Offer a specific end date for a temporary choice. Preview what stops then. If a firm requirement expires, ask the member to review it before continuing the affected search.

A member says, “Make that 20 minutes and keep my route private.” Present the proposed changes as separate rows, each selectable, with the previous value and the affected output. Clarify which fact is meant before presenting an ambiguous change.

- **Travel** — 30 minutes → 20 minutes. Ask again before using the new value for matching. Keep it out of the portrait.
- **Route** — Keep the route private. Show only the general activity if already approved. Offer Forget separately.
- **Effect** — An existing proposal may need to close for a fresh review. Unrelated answers stay as they were.

Offer **Confirm selected changes**, **Revise** and **Cancel**. A concurrent edit requires a fresh preview. Direct permission withdrawal remains available if AI editing fails. A report-only edit cannot change who qualifies.

### D. Waiting with a reason

**P0-03 and P0-04 · S01, S02, S06, S07 and S12.** Explain DC capacity before the interview. If full, offer a minimal waitlist. Show account control, adult eligibility and photo consistency as separate results with retry or appeal. A completed check never certifies safety. Explain the distinct next steps for verification, a delayed reflection, stale readiness and no workable introduction. Publish staffed hours and how to reach a person. If responder coverage stops, say which actions are paused. Keep Help, reporting, blocking, closure and deletion reachable.

If a review is scheduled, show its real local date. “Your profile is ready. We'll check again on Thursday. You can update your availability or take a break.” If no date is scheduled, say so. Do not show a fabricated queue position, the size of a sensitive group or a guaranteed match time.

**P1-05 · Weekly update.** Let waiting members opt into a weekly summary on Home. Show **What we checked**, **What changed**, **What you can do** and **Next review**. If no search ran, explain why. Suppress routine updates while paused. Offer **Request a human second opinion** with a preview of the information the reviewer will see. Show the request status separately. Route any eligible wait reaching 14 days to a person without requiring a request.

At a useful moment, explain the value of notifications before requesting permission. “Would you like a discreet alert when an introduction needs your answer?” A refusal leaves Home available. Never expose a name, date outcome or community on the lock screen.

### From an introduction to a second plan · proposed

**P0-05 · S09 · Why this person?** Keep the first view short. Show the approved portrait, up to two supported reasons and an optional question. In **Why this introduction?**, explain shared direction, everyday fit, complementary qualities, something to explore, practicality and why now where evidence allows. Avoid a score or prediction. Keep **What they see about me** and **What changed for me** separate.

> **Visible to both, with permission** — “You both like to plan ahead. How much of the evening would you like to leave open?”
>
> **Only you** — “We checked your updated 20-minute limit. At least one area fits.” **Review my travel limit**

Show the 48-hour deadline and keep the decision private until both accept. On return, hide stale details until the server confirms the card is current. Leave Safety Center accessible during retry and after closure.

**P1-01 · S04, S07, S09 and S10 · Ask Shero.** The orb opens a private panel with typing available immediately. Label the context, such as **My profile**, **My wait** or **This introduction**. Offer **Why this introduction?**, **Help me prepare** and **Draft an opener**. Answer questions about another member using only their currently approved introduction. For an unknown, suggest a question the member can ask. Offer **Edit**, **Copy** and **Discard**. This opener uses no chat and never sends a draft. The two Nosy actions have separate controls below.

Later, optional profile coaching can accept a redacted screenshot of the member’s own profile or their own solo photo. Preview the exact image, purpose and retention before approval. Reject other people’s photos, conversations and identifying details. Offer text-only help throughout.

#### S10 · Member communication proposals

The [capability inventory](Shero_Capabilities.xlsx) tracks all 12 COM proposals. The local app shows “Sending…” and a sent time. It records delivery internally without member-facing delivery or read receipts. Both members must have accepted the introduction and the connection must still be open. S09 permits no messages, calls or contact exchange. Keep text, **Block**, **Report** and **Close connection** accessible if either member declines an option.

| ID | Feature | What each person sees and controls |
|---|---|---|
| COM-01 | In-app voice calls | One member requests a call. The other can accept or decline each time. Start audio only with both people’s agreement and microphone permission. Either can mute or end the call. |
| COM-02 | In-app video calls | Accept each video call separately. Each person previews and enables their own camera explicitly. Allow camera off, audio only or leave. A voice call never starts video automatically. |
| COM-03 | Typing indicators | Show **Typing…** only while both opt in for this connection. Clear on inactivity, leaving the chat or withdrawal. Keep unsent text private. |
| COM-04 | Delivery and read receipts | Show **Delivered** only on confirmed delivery. **Read** requires separate mutual opt-in and an actual view. Never reveal earlier views when enabled later. |
| COM-05 | Message reactions | Either participant can add, change or remove their own reaction. Give each reaction a readable label. |
| COM-06 | Replies to individual messages | Each can select **Reply** and see the referenced message before sending. Replace an unavailable reference with **Message unavailable**. Keep the reply itself. |
| COM-07 | Edit or delete own messages | Only the author can edit or delete. Mark edits for both people. Preview the effect of deletion before confirming and remove the content from both chat views. |
| COM-08 | GIFs and stickers | Pick from an approved catalog, preview and send explicitly. Provide text descriptions and a still view for reduced motion. |
| COM-09 | Message translation | The recipient can tap **Translate** for one message on their device. Keep the original visible alongside the labeled translation. If unavailable, show the original alone. |
| COM-10 | Search this chat | Each person privately searches only messages they can still see in this connection. A result opens the current message. |
| COM-11 | Optional disappearing messages | Show the proposed timer to both people. Apply it only to future messages after both agree. Either can stop it for future sends. Display each existing deadline. |
| COM-12 | Mutual phone number exchange | Each privately reviews and confirms their own verified number for this exchange. Reveal both only after two current approvals. Allow withdrawal before reveal. Explain that a number already seen can be saved. |

Before deletion or enabling disappearance, explain that Shero cannot remove copies someone saved elsewhere. A restricted copy already submitted with a safety report can remain under the disclosed retention policy. A block or closure ends calls and prevents further contact or pending disclosures. Keep the Safety Center available for past connections.

#### S10 and S11 · Planning and feedback

**P1-03 · S10 · Plan together.** Collect times and areas privately. Let each person add a budget, food and alcohol-free preferences, activities, a weather alternative and travel limits. Show shared options at real public places. When nothing fits, offer another week or leave planning to the pair. Neither person sees who ruled out an option.

1. Preview the public place, local time and relevant costs. One member suggests a plan and the other agrees or declines. Offer optional reminders, reconfirmation, rescheduling and cancellation. Show **Reconfirmed** only when both reconfirm the same plan. A change cancels old reminders and requires fresh agreement.
2. Offer **Share with a trusted contact** only for an agreed plan. Show the public time, place, recipient and expiry before a separate confirmation. Only that recipient may open the link. Exclude profiles, names of the pair, chat and live location. Provide **Stop sharing**. End access on plan changes, cancellation, expiry, block or closure. Explain that a recipient may already have seen or copied the plan.
3. After the planned time, ask **Did you meet?** A shared plan or reconfirmation cannot record attendance.

**P1-02 · S11 · What should change?** Keep attendance, private interest and a second meeting separate. Ask about the experience before showing earlier expectations. A direct venue request can open a planning-only preview immediately. Keep safety help outside feedback. Follow [the review flow](#ext-17--complete-dating-feedback-cycle) for comparisons.

**P1-04 · S10 · Would you like help planning another date?** Give each member the same separate choice in an active connection, regardless of feedback. Explain that two new requests unlock a shared draft. Keep each request private while waiting. Either can withdraw. After two current requests, offer a draft, then require both to agree on a plan. Expiry, withdrawal, block or closure ends pending help. No private check-in sends an invitation.

### Later options · proposed

| Roadmap item | Member action and limit |
|---|---|
| P2-01 · S04 | **What if I added Saturday?** Preview a broad effect privately or withhold the result if it could identify someone. Leave the search unchanged unless the member separately confirms an edit. |
| P2-02 · S10 | **Check availability** requests free/busy access only. Keep manual planning available. **Reserve** needs separate approval from both members after reviewing provider, data, fees and cancellation terms. Distinguish a request from a confirmed reservation. |
| P2-03 · S04 | **Explore what matters to me** offers a skippable, deletable exercise about priorities, communication, life changes or readiness. Keep answers private. Completing it never activates search. |
| P2-04 · S10 | Future native apps preserve text and accessible controls. Optional voice or photo messages require both members to opt in, an active connection, preview, explicit send, reporting and blocking. No reuse for matching or coaching. |
| P3-01 · Research only | No member-facing score, predicted attraction or automatic search change. Keep research participation optional and separate from service access. |

### Additional journeys under consideration

Each FG identifier covers one of 20 proposed feature groups. See the [workbook](Shero_Capabilities.xlsx) for the independent engineering assessment. The numbers identify scope only. These proposals add no pilot requirements or release commitments.

| ID | Where | Proposed journey and limits |
|---|---|---|
| FG-01 | S02, S12 · Account access | Recover a lost account, verify an email or phone change, review login history and active devices, and sign out another device. Keep account contact details private. |
| FG-02 | S04, S06 · Profile presentation | Distinguish required setup from optional completion tips. Preview a voice or video introduction with a member-written caption. Choose exactly which items to show and withdraw them independently. |
| FG-03 | S12 · Privacy | Preview who can see what before entering incognito mode. Review past disclosures, request a personal export and track privacy requests. Explain what prior viewers may have kept. Exclude other members’ private data from exports. |
| FG-04 | S07, S12 · Notification center | Review alert history and choose categories, channels and quiet hours. Open current authorized content only. Never show private details on a lock screen. |
| FG-05 | S09, S10 · Stalled connections | Offer a private choice to wait or close when a connection goes quiet. Reconnect only after an eligible, mutually agreed neutral closure and fresh interest from both people. A request for more time requires a newly reviewed offer. Never extend the original 48-hour window or reverse a pass or block. |
| FG-06 | S10, S11 · Meeting day | Send a voluntary **Running late** or **I’ve arrived** update, open directions to the agreed place or propose a change for both people to approve. Report a no-show privately. Never infer attendance. |
| FG-07 | S10, S12 · Personal safety | Choose an optional timer, an **I’m home** check-in and what happens if it is missed. Preview any recipient and message. Provide discreet help and cancellation. No tracking or guaranteed rescue. |
| FG-08 | S07, S11 · After a second date | Plan later dates, record milestones or reflect privately. Voluntary relationship mode pauses only the member’s own search. Returning requires a fresh readiness decision. |
| FG-09 | S08 · Community events | Privately RSVP to an opt-in small dinner, singles event or interest activity. Only mutual post-event interest can enter ordinary eligibility and human review. No attendee directory or pre-match messages. |
| FG-10 | S04, S08, S10 · Friends | Invite optional profile feedback, approve an endorsement or consider a friend introduction. Double dates require everyone’s consent. Preserve normal review and contact rules. No contact imports or priority. |
| FG-11 | S04 · Private practice | Rehearse a fictional date, boundary or disagreement, build confidence or request feedback on a self-written draft. Stop or discard freely. No private chat imports or automatic sending. |
| FG-12 | S04 · Preference history | Preview different weights for flexible preferences, scenario-specific priorities and temporary exceptions. Show a dated change history with an undo preview. Reuse P0-05, P1-02, P2-01 and P2-03. Firm requirements stay in force. |
| FG-13 | S12 · Support | Read and reply to a support case, track its status and request escalation. Keep restricted safety evidence in the Safety Center. |
| FG-14 | S12 · Scam and impersonation response | Offer a discreet warning, block and report actions. Explain restrictions, sanctions, appeal and reinstatement without identifying a reporter. |
| FG-15 | S03, S05, S10 · Language and access | Choose interview and report languages separately from preferred dating languages. Specify practical access needs and see which public venues meet them. Flag unknown accessibility. |
| FG-16 | S12 · Post-pilot billing | Review subscription terms and price before payment. Find invoices, credits and refunds, dispute a charge or cancel and see when renewal stops. Payment buys no priority. |
| FG-17 | S01, S08 · Invitations and outreach | Accept an available place, defer or leave the waitlist. Issue, expire or revoke invitations. Manage referral links and opt-in ambassador campaigns without showing who joined, met or declined. |
| FG-18 | Staff · Coverage and assignments | Schedule shifts and backup, assign a reviewer, confirm case handoffs and audit changes to service settings. Surface coverage gaps before releasing work. |
| FG-19 | Staff · Product evaluation | Review aggregate funnel completion, retention, adoption, experiments and voluntary satisfaction feedback. Suppress small groups and distinguish successful departures from abandonment. |
| FG-20 | S07, S10, S12 · External services | Preview data sent for place discovery, maps, transport, calendars, reservations and external alerts. Give each action its own permission and a manual alternative. Reuse P1-03, P2-02 and P2-04. |

## 4. Operator surfaces

- **Review queue.** Readiness age, eligible pair, approved reasons, both previews and revalidation status. Hold or approve. Hide raw transcript, private report, personal chat and unrelated identity evidence.
- **Second opinion.** Show only the permitted question and approved context. Record the reviewer’s response and next action. A reviewer cannot weaken a requirement, reveal another member or promise a match.
- **Member assistance.** Expose only necessary access and recovery state. Show control consequences, pending deletion tasks and neutral error codes. Never impersonate a member to approve a change.
- **Safety desk.** Assigned cases, relevant submitted evidence, coverage status, response deadlines, appeal and pause-new-offers control. Keep this separate from bug reports.
- **Operations.** Aggregated conversion, delays, missed speech, recovery, unserved members, cost, coverage and unknown outcomes. Suppress identifying small breakdowns. Show simulated data as such.

## 5. Design acceptance

Review at 320, 390 and 768 px and a wide desktop viewport. Repeat at 200% zoom with keyboard-only controls, voice denied, slow worker, reduced motion and screen-reader status announcements. Test a long name, a long topic, a resumed draft and an expiring proposal. Capture only fictional evidence. A prototype passes when another person can explain what was saved, what can be seen, how to change it and what comes next.

For the proposed journeys, use two independent sessions. Withdraw a reason while Ask Shero is open. Reschedule after sharing a plan and verify that the old view no longer opens. Record two private positive check-ins, then only one request for planning help. Neither step may produce a draft. Try two fresh requests and confirm that agreement on a specific plan is still required. Repeat after a block. Keep device checks and independent human acceptance separate.

## Roadmap extensions

**22 December 2026 · [Local rehearsal](validation/ask-landing/README.md).** Apply [EXT-18](#ext-18--ask-shero-in-place) across enabled screens. Keep the [conversation rules](Shero_Conversation_and_Report_Spec.md#roadmap-extensions) and [engineering contracts](Shero_Technical_Blueprint.md#roadmap-extension-contracts) together when testing each journey. These identifiers carry no development rank.

### EXT-17 · Complete dating feedback cycle

Use one private **What changed for me** view across S04, S09 and S11. Each step works when the member skipped an earlier question. Keep **Pass**, **Block**, **Report** and the independent second-date request available wherever applicable.

| Moment | What the member sees and can do |
|---|---|
| Before deciding · S04 → S09 | Show the approved preference and **Why this introduction?** (P0-05). Under **Only you**, EXT-02 offers “What interests you?” and “What gives you pause?” Answer either by voice or text, edit, skip or forget. Neither answer selects a decision. |
| Decision · S09 | Record **I'd like to meet** or **Pass** with or without a private reason. Offer optional times on acceptance (EXT-04). After a pass, EXT-03 offers **Talk about my decision** or **Done**. Reuse an optional pass reason once. Keep the other profile closed. A withdrawal or timeout needs no explanation. |
| After meeting · S11 | Ask **Did you meet?** first. If yes, offer a private, open account of the experience before showing any expectation. Ask about interest separately. Keep skip, independent planning and direct help available. On a missed meeting, offer rescheduling, closure or correction. |
| Review · S11 → S04 | With permission, show the dated examples, uncertainty and exceptions. After two distinct dates ask what the member wants to keep or change. Offer **Keep both as they are**, **Review one preference**, **That’s inaccurate** and **Skip** without a default. For an edit show all affected proportions, purpose and expiry. Keep **Edit**, **Apply**, **Use until…**, **Forget** and **Cancel** accessible. Sharing stays independent. |
| Next relevant decision · S09 or S10 | Show the approved change Shero actually checked and allow **Review** or **Undo**. If the change has yet to be used, say so. Keep the explanation private. Withdrawal stops further comparison and clears dependent drafts. |

### Relationship Science interaction checks

- **S03 and S04.** Ask one consequential follow-up. Leave a skip open. A sparse report and its corrections remain usable with speech off or the writer unavailable. Show the exact revised excerpt before any export.
- **S04 and S07.** Label shared starting weights as an example, show ties and leave unavailable topics blank. Use the same ordered labels, availability and scale in the chart and keyboard-readable table. Explain that a private attraction answer stays private. Keep human review accessible when no option is available.
- **S11 and S12.** In a fictional later check-in, name the relationship and reference date privately. Separate “Had you agreed you were in a relationship by then?” from “Were you still together then?” Offer unsure, skip and withdrawal for each wave. A member can say it ended without giving a reason. Never show the partner’s answer or subscription. A pause reminder is independent.
- **Help and review.** Show a report receipt promptly even without attendance confirmation. Give staff separate counts of incidents and sources. Show the member the human decision and independent appeal without identifying reporters. Preserve blocks after reversal.

Start with [exit and Help](Shero_Revision_7_Development_Order.md#relationship-science-priorities) before optional follow-up or message assistance. Use the [RS checks](Shero_Acceptance_Tests.md#relationship-science-checks) with direct controls, keyboard and screen reader, including busy, canceled and stale states.

### Scheduling and account changes

| Extension | Proposed interaction |
|---|---|
| EXT-01 · S10 · Conversational scheduling | After two yeses, type or say “Thursday evening works better” in **Plan together**. Clarify the date and time zone. Show an editable private draft, manual picker and **Propose**. A reschedule needs fresh agreement. |
| EXT-04 · S09 · Times at acceptance | Offer **Add times** or **Choose later**. Let the member accept without supplying slots. Before mutual acceptance nothing is shared. Then show only current overlap in P1-03, never individual schedules. |
| EXT-05 · S09, S12 · Reconsideration | From a decision receipt, inspect the eligible inputs, correct a personal detail and **Request another review**. Show progress and the outcome or reason review is unavailable. A review cannot reopen a pass or block. |
| EXT-06 · S10 · Calendar updates | Offer **Keep my calendar up to date** separately from checking availability. While authorized, update the same event after agreement and remove it on cancellation. Offer disconnect and explain any manual cleanup after failure or withdrawal. |
| EXT-08 · S04, S10 · Favorites | Rank favorite venues and activities with accessible **Move up**, **Move down** and **Remove** controls. Keep the list private and explain when a favorite cannot meet the current constraints. |
| EXT-09 · S12 · Upcoming dates | Before pausing, show upcoming plans with **Keep date** or **Cancel date**. A pause keeps the chat. Require an explicit choice for each plan. Before deletion, explain cancellations, costs and unresolved bookings. Give the other person only a neutral plan update. Keep deletion accessible during a provider outage. |
| EXT-16 · S10, S12 · Paid date planning | In a separate post-pilot test, show the planning fee, payer, exclusions, refund terms and manual option before a reservation. Require both approvals and provider confirmation before charging. Never add an introduction fee for a pair in the planning experiment. Show a receipt and dispute route. |

### Safety, access and discovery

| Extension | Proposed interaction |
|---|---|
| EXT-07 · All image uploads · Image screening | Require screening for known child sexual abuse material and content review before displaying any uploaded image. Show pending, unavailable or approved status. Withhold flagged images, route them to restricted safety staff for preservation and reporting, and keep ordinary Help available. |
| EXT-10 · S08 · Friend compatibility | Two consenting friends each preview and approve the topics and answers they will share. Show only the authorized comparison. Either can revoke access. No score, address book import or introduction follows. |
| EXT-11 · S03 · Interview callback | After admission, offer one optional **Schedule an AI interview** call. Show the verified destination, local time, time zone and controls to reschedule, cancel or type now. A missed call leaves the interview available. |
| EXT-12 · S08 · Partner events | Show the partner invitation, eligibility, guest rules, checklist and deadline before a private RSVP. Distinguish event readiness from admission to matchmaking. A guest sees only their own steps. |
| EXT-13 · S01 · City launch progress | Show dated city demand rankings and launch status using publishable aggregates. Suppress small groups. Avoid individual queue positions or promises about launch dates. |
| EXT-14 · S01, S10 · Local guides | Browse public date ideas by area, price and access needs without joining. Show the last review date. In an active connection, a place can open a P1-03 draft only. |
| EXT-15 · Public deck and S10 · Conversation cards | Choose an audience, topic and tone, then draw, skip or stop. Sharing a question requires a separate action. Never record answers or infer preferences from play. |

## FG-01 · Returning to an account

From **Recover account**, show the same request confirmation for available and unavailable accounts. Offer a human review route if the member cannot use their usual contact. Explain what happens to other devices before redemption. An expired or interrupted check offers a fresh start.

Under **About me → Sign-in and devices**, distinguish this device from the others. Ask for confirmation before ending another session. Keep contacts masked, explain both verification steps and show a receipt. Let the member report unfamiliar activity from history without including previous messages or contact details. [M23 screens](validation/m23/index.html) use simulated inboxes and explicitly state the limits of human review.

### FG-03 · Managing privacy in S12

From **About me → Privacy controls**, explain who can receive a card before changing visibility. Show each held introduction separately with the eligible wording, photos and possible shared context. Offer approval and withdrawal. A card decision never means agreement to meet. Explain open offers, existing chats and the limits of recalling a previous copy.

Use disclosure history for delivered categories and time. Keep viewing and peer activity private. In **Download my data**, show scope, time limit, queue, wrong-account recovery and second verification before download. Under **Privacy requests**, keep the status, due time and private response available on return. Route changes back to the member’s own editor or contact checks.


## Owner interaction requirements

The [owner requirements](Shero_Product_Roadmap.md#owner-core-requirements) and [six decisions](Shero_Product_Roadmap.md#six-owner-decisions) define these planned states. Preserve text, keyboard and screen-reader access, privacy withdrawal and a direct way to leave. Verify the [journey checks](Shero_Acceptance_Tests.md#owner-core-acceptance) in English and Turkish before enabling localized flows.

| Surface | Choice and response | Unavailable or interrupted |
| --- | --- | --- |
| S01–S02 · Welcome | Show language, captions, transcript, Skip, agreements and the city alert choice. Offer trusted-device access only on a personal device. | Keep Skip and Help visible if playback fails. Show a fresh verification route if device trust or age evidence cannot be established. |
| S03–S06 · Personal details | Let members describe identity, choose partner preferences and preview pronouns separately. Group missing essentials at Finish. Show selfie review and badge scope separately. | Preserve optional blanks and text input. A pending check shows its next step. Screened photos stay private until approved for display. |
| S04–S05 · Summary | Put “Only me” and “Shown in an introduction” side by side or in labeled stacked sections. Show matching permission separately. Preview the chosen vertical card and the consequences of export. | Clear an expired preview. Offer Edit, Cancel and a distinct export action. No full report is shared. |
| S07 and staff review · Preferences | Offer a manual area, distance tolerance, exclusion controls and an editable top-three confirmation. Show each radar view with the same data in a labeled table. Use distinct line styles and mark unknowns. | Keep private fields out of the staff view. Describe a hold without disclosing an exclusion or a member’s location. |
| S09–S10 · Contact | Show the offer deadline separately from a chat reminder and scheduled closure. Put Block, Report and the labeled Nosy nose icon within direct reach. Offer a private planning invitation and the exact courteous closure notice before selection. | Give a reason and recovery path for held content. Keep the draft local, the help panel private and reporting available after blocking. |
| S03, S07 and S11 · Voice | In explicitly selected voice mode, label Start and Stop, pulse only while recording and show remaining minutes. Offer Type, Later and Dismiss on check-ins. | Stop audio on interruption. Explain a cap and reset time. Preserve direct actions and let the member discard the session. |
| S12 · Safety and billing | Provide a direct regional help selector with explicit contact actions. Show separate staff case actions and appeal routes. In a later iOS trial show price, status, restore and refund support. | Show verified fallback guidance on a listing failure. A pending transaction offers a status check without a second purchase. |
| 1.8 · S12 · Delete account | One visible action opens a review with Cancel and a single explicit confirmation. Explain immediate exit, plans, retention, backup expiry and the private completion receipt. | A failed processor stays pending after exit. Show the actual cleanup status without signing the person back in. |
| 3.14 · S04 and S11 · Observations | Pilot B shows examples before asking what, if anything, should change. Show before and after values only when requested. Later C shows weight limits, expiry, history and Stop delegation. | Permit correction on one statement. Dismiss or skip without effect. Hide stale suggestions, preserve newer edits and provide Undo. |
| 8.2 and 8.3 · S10 · Private help | On one screen place two independent, initially off switches, **Help me write replies** (C) and **Help me understand messages** (B). Each explains that both people must enable it for this chat. Show the shared scope without announcing uses. | Either person can turn off either choice at any time. Offer personal draft help or a fictional example when unavailable. Do not invite a copy or screenshot. Keep direct controls. |
| 8.2 and 8.3 · S10 · Results | On request explain one incoming text literally. Add uncertainty only if warranted. For replies show the writer’s goal and the limit of ten eligible texts. Offer two or three tones only when safe. Preserve a refusal. | Recheck permission at transfer. Revoking one choice leaves the other intact. Keep an occupied composer until explicit replacement, return keyboard focus on cancel and keep direct Send, Block, Report and exit available. |
| 14.1 · S03, S04 and S07 · Requirements | Pilot B lets a member skip values, confirm a practical choice or pause on unsupported requirements. Later C offers separate politics and faith controls for disclosure, matching and visibility. | Explain what cannot be enforced. Require explicit continuation. Keep private exclusions and unknown answers out of the other person’s view. |
| 16.6 · S12 and staff review | Pilot B separates logistics, corrections and safety cases. Show staff evidence status, author, dates and action history by assignment. Show members a reasoned restriction and appeal. | Later C labels any flag as awaiting human review. Hide reporter details and raw notes from match reviewers. Reflect reversals without removing blocks. |
