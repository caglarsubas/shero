# Shero | Product roadmap

**Revision 7 · 23 December 2026 · Washington, DC pilot and three-year direction**

> **Meet someone you can actually make plans with. Know why Shero thought of you. Decide what it remembers next time.**

Shero is a personal AI matchmaker for people seeking a committed relationship. It searches for people who could actually meet, explains each introduction and helps both people make a plan. Afterward, members can compare what they thought would matter with what they enjoyed and decide what Shero should change.

**Success means more people meet someone they want to see again, and the feeling is mutual.** A member who leaves because they found a relationship has achieved the goal.

[Delivery priorities](#delivery-priorities) · [Member communication](#member-communication) · [Feature groups](#feature-groups) · [Roadmap extensions](#roadmap-extensions) · [Owner requirements](#owner-core-requirements) · [Relationship Science](#relationship-science-review) · [Six decisions](#six-owner-decisions) · [Feedback cycle](#complete-dating-feedback-cycle) · [Customer journeys](Shero_Customer_Journeys.md) · [Feature inventory](Shero_Capabilities.xlsx) · [First ten weeks](#4-first-ten-weeks) · [Release checks](#5-what-must-work-before-real-introductions) · [Outcome measures](#6-how-we-will-know-whether-shero-works) · [Engineering contracts](Shero_Technical_Blueprint.md#7-priority-contracts) · [Acceptance tests](Shero_Acceptance_Tests.md#roadmap-acceptance-scenarios)

**Current position.** The [build record](BUILD_STATUS.md) documents a local mobile web rehearsal with fictional members. The team can demonstrate typed intake, a short rule-based reflection, reviewed introductions, private chat, shared planning, a quiet-venue preference and separate first- and second-date check-ins. Speech, verification, venues and delivery use simulations. Human acceptance, live AI quality, staffed operations and member outcomes remain unproven. Enrollment is closed.

## 1. Product strategy

| Decision | Direction |
|---|---|
| First members | Adults in Washington, DC ready to meet within two weeks. Recruit through one opt-in community, initially focusing outreach on ages 28–38. |
| First product | Free, invited mobile web. About eight minutes by voice, full text alternative and five optional minutes of depth. One open introduction per member, reviewed by a human. |
| Distinctive experience | Useful review at Finish, an optional private reflection, voice or text corrections with an explicit preview, and a later introduction that shows the effect of approved changes. |
| Optional way to use Shero | [Ask once from anywhere](#ext-18--ai-managed-minimal-click-ux) and see the answer, draft or decision in place. Keep direct controls available throughout. |
| Main measure | What share of everyone who became ready, including those never introduced, had a mutually positive first date within 28 days? |
| Long-term advantage | Trusted local recruitment and evidence that feedback improves decisions beyond what skilled human reviewers achieve alone. |
| Boundaries | No swipe feed, paid visibility, attractiveness ranking, inferred diagnoses, automatic messages on someone's behalf or promises to predict chemistry. |

**What changed on 19 December.** In Şirin’s Overtone test, the voice interview took roughly 23 minutes by her estimate. The report took 17 more minutes from its waiting screen, and approval led to a waitlist about 57 minutes after the first screen. She valued its personal details, visibility labels and spoken editing. She also encountered repeated missed speech, an unavailable keyboard path and ambiguity in the summary. These are observations from one journey. No evidence about date outcomes was collected.

**Why these priorities.** [Known](https://apps.apple.com/us/app/known-dating-irl-matchmaking/id6748926392) already describes pre-date questions, reservations and feedback. Its [release notes](https://known.com/updates) cover advice and profile edits. [Overtone](https://overto.ne/terms) describes editable Insights and introductions that members may not pre-approve individually. Its [privacy policy](https://overto.ne/privacy) describes automated selection. Treat voice, personal stories and one-at-a-time introductions as expectations. Test whether people value approving exact wording, seeing which corrections mattered and getting help with a second meeting. Neither walkthrough measured dating outcomes.

[Evidence and choices](Shero_Critique_and_Revised_Execution_Plan.md) · [Product description](Shero_Product_Description.md) · [Engineering handoff](Shero_Coding_Agent_Handoff.md)

### What the experience should feel like

Emma runs in Rock Creek on Saturdays. She approves “I enjoy weekend runs” for sharing and keeps her route private. Ryan likes to plan further ahead than she does.

> **Why Ryan?** You both want a long-term relationship and enjoy getting outside on weekends. Ryan likes to plan a week ahead. You prefer more flexibility. Would you be comfortable choosing a day in advance?

They both accept and pick a time. Later Emma says, “I liked that we'd made a plan. The bar was too loud.” Shero asks whether it should suggest quieter places. Emma approves. Shero changes the **venue suggestion**, leaves her partner preferences alone, and never shares her comment with Ryan.

If they keep seeing each other, Shero offers to pause. When Emma returns, she can review what still applies.

## 2. The roadmap at a glance

**Planning assumptions.** Keep the brief’s $1,200 ceiling through 28 February 2027 and 20 founder hours per week in January, with more time from February. Reconfirm both before spending. Dates, prices and thresholds are hypotheses. These priorities authorize no purchases, external contact, participant intake, deployment or training.

### Delivery priorities

Use the IDs below to follow each decision through the [technical blueprint](Shero_Technical_Blueprint.md#7-priority-contracts), [member experience](Shero_Experience_Spec.md), [conversation rules](Shero_Conversation_and_Report_Spec.md) and [acceptance tests](Shero_Acceptance_Tests.md#roadmap-acceptance-scenarios). P0–P3 set the order of investment. The suffix identifies a feature within that group. M numbers identify builds and evidence. A prototype can demonstrate part of an item at any priority.

**The first differentiation test spans three features.** Can someone see why an introduction fits (P0-05), change one preference after a date and verify its effect next time (P1-02), then get help meeting again when both ask (P1-04)? Test these choices independently. Someone who wants another date should never have to give feedback or change their search.

#### P0. Earn the first live introduction

Work on membership and staffed operations in parallel with the product. Retain the basic chat, planning, reporting and feedback paths already exercised locally. The first pilot requires §5 sign-off on its actual release build.

| ID | Deliverable | Evidence for the pilot decision |
|---|---|---|
| P0-01 | **Live AI conversation with a complete text path.** Ask one relevant follow-up, preserve corrections and recover from missed speech, a locked phone or an interrupted connection. | Measure the eight-minute voice target, optional five-minute extension and recovery with authorized testers. Verify typing alone reaches the same review. |
| P0-02 | **Private relationship report.** Offer a richer, editable story across ten sections. Mark gaps **Still open**. Keep immediate review independent. | Meet §5 timing and comprehension targets. A member can locate evidence, correct a detail and identify a useful insight or an open question. |
| P0-03 | **Identity, support and safety.** Replace test sessions and simulated checks, provide appeals, staff primary and backup roles, and verify removal of data. | Demonstrate access isolation, recovery, escalation, service stop and deletion with the intended providers. Record named coverage and independent review. |
| P0-04 | **A viable local pool.** Recruit through a repeatable DC source. Check both people's requirements, current intent, time and travel before each offer. | Show actual eligible pairs, people with no options, simultaneous coverage and staffing capacity under §4. Hold releases when no suitable pair exists. |
| P0-05 | **Compatibility report for each introduction and memory controls.** Let members expand a short explanation to see shared goals, everyday fit, differences worth exploring and practical constraints. Show which personal changes were checked. | Each person can trace their own information, limit or revoke a use, set an expiry and preview the other person's view. A reviewer approves both current cards. No unsupported claim or compatibility percentage. |

#### P1. Learn from the date and help both people take the next step

Start with the existing private check-in and a staff-assisted plan. Prioritize **P1-02** for the first learning experiment. A real venue catalog, external sharing and image input each need separate readiness checks. None is required to test the original pilot.

| ID | Deliverable | What to measure or verify |
|---|---|---|
| P1-01 | **Ask Shero.** Answer questions about a current introduction, personal changes or a wait. Offer date ideas and editable conversation starters. Later test advice on a member's own redacted photo or screenshot. | Check answer accuracy against the approved view, helpfulness and refusals. Never disclose a partner's interview or read private chats. |
| P1-02 | **Learning the member controls.** Ask about the experience first. With permission, compare distinct dates and invite the member to keep or review a preference. Separate attraction, fit, logistics and safety. | Check for leading questions, missed explicit requests, unintended changes and successful undo. Explain the next actual use. Acceptance of a suggestion is no measure of accuracy. |
| P1-03 | **Real date planning.** Suggest reachable public places or activities that suit both people. Handle reconfirmation, reminders, changes and a revocable plan link for a trusted person. | Measure time to an agreed plan and jointly confirmed dates among accepted pairs with 14 days to meet. Check revoked links and canceled reminders. |
| P1-04 | **Second-date assistance.** Let each person independently request help planning again. Open a fresh planning draft only when both opt in. | Count requests, mutual opt-ins, plans and independently confirmed second meetings separately. No disclosure of a private answer or one-sided request. |
| P1-05 | **Weekly search progress and human help.** Show real review activity, stale information and the next check when scheduled. Let members ask for a second opinion. | Audit missed reviews, 14-day waits, response times and effort per case. A lack of candidates never triggers invented activity or pressure to change a requirement. |

#### P2. Test improvements once the service is repeatable

| ID | Deliverable | When to invest |
|---|---|---|
| P2-01 | **Private “What if?” search.** Explore broad changes to travel, age range, availability or preference emphasis without altering a live search. | Bring a fictional demonstration forward. Enable real estimates only with enough members to prevent identification through repeated comparisons. |
| P2-02 | **Calendar and reservations.** Offer limited calendar access, booking and assisted changes after both people agree. | Establish that manual coordination costs meetings. Test conflicts, duplicate requests, cancellation, cost disclosures and provider failure first. |
| P2-03 | **Optional discovery.** Explore readiness, values, priorities, communication, hypothetical situations and life changes during a wait or on return. | Check that members gain clarity and can decline or delete the exercise without affecting search or priority. |
| P2-04 | **Native iOS and Android experiences.** Test device notifications and separately gated voice notes and photo messages between connected members. | Use measured mobile web friction or excluded demand to choose a platform. Require accessible alternatives, moderation, reporting and deletion before media rollout. |

#### P3. Evaluate outcome-trained matching

**P3-01** is a research decision. Compare predictions of mutual acceptance, a real meeting and mutual interest after meeting against the human-reviewed baseline. Test whether allocating introductions differently improves §6 member reach and subsequent second dates. Require sufficient consented outcomes, independent evaluation and a rollback plan under §7. No model may bypass a requirement or release a proposal.

### Member communication

**Revision 3 addendum · 20 December 2026.** Once both people accept an introduction, they can already exchange private text messages in the local build, use a basic opener, plan a date, close the chat, block or report. The [delivery worker](../../packages/db/contact.ts) records local delivery. The [chat screen](../../apps/web/app/chat.tsx) shows a pending send and then the time sent. Members have no read receipts today.

These 12 proposals extend that connection. Each COM identifier names one decision. The M17 [feature inventory](Shero_Capabilities.xlsx) ranks them alongside the original 15 items. The numbers follow the feature list. They carry no priority, launch date or pilot requirement.

| ID | Proposed capability | Member benefit and decision to test |
|---|---|---|
| COM-01 | **In-app voice calls** | Talk before meeting without disclosing a phone number. Test whether both people can accept or decline, mute, end and report a call easily. |
| COM-02 | **In-app video calls** | Meet face to face remotely. Preview the camera privately, consent to video and switch to audio or text at any time. Test recovery from weak connections. |
| COM-03 | **Typing indicators** | Show a short-lived indicator when both people choose it. Check whether it helps conversation without creating pressure to reply. |
| COM-04 | **Delivery and read receipts** | Distinguish a pending send, delivery and an opened message. Enable read receipts only by mutual choice. Test whether members understand what each state proves. |
| COM-05 | **Message reactions** | Acknowledge a specific message with an accessible reaction. Let members change or remove their reactions. |
| COM-06 | **Replies to individual messages** | Reply in context and jump to the original. Test whether a date discussion stays understandable when an earlier message changes or disappears. |
| COM-07 | **Edit or delete a sent message** | Correct your own words with a visible edit label or remove them from the chat. Explain the limits of deletion and how submitted safety evidence is handled. |
| COM-08 | **GIFs and stickers** | Choose from an approved collection with text descriptions, a preview and reduced motion. Test unwanted-content reporting and removal. |
| COM-09 | **Message translation** | Translate a selected message on the device. Keep the original visible and warn about possible errors, especially around time and place. |
| COM-10 | **Chat search** | Find details such as a meeting place within the current conversation. Test whether search respects edits, deletion, expiry and access changes. |
| COM-11 | **Optional disappearing messages** | Agree on a timer for future messages. Show each expiry and explain that recipients can save copies and that previously submitted evidence may be retained. |
| COM-12 | **Mutual phone number exchange** | Preview your verified number and share only after two fresh approvals. Explain that access outside Shero cannot be reversed. Test cancellation before disclosure. |

**Decision criteria.** Evaluate each proposal against a member need, development cost, technical dependencies, accessibility and risks of unwanted contact or exposure. Compare voluntary reports of comfort and easier planning with declines, blocks, complaints and confirmed meetings. Keep message content out of analytics. More messages or longer calls alone cannot establish better dates.

**Release conditions.** Preserve private text and safety controls when an option is unavailable or declined. Limit communication to active connections. Protect reporting after closure. Keep chat, calls, translations and contact details out of matching, training and general Ask Shero requests. Only [8.2 and 8.3](#six-owner-decisions) allow Nosy to use a limited amount of chat text for the specific help both people enabled. Calls are separate from P2-04 voice notes and photo messages. See the [communication contracts](Shero_Technical_Blueprint.md#member-communication-contracts) and [acceptance cases](Shero_Acceptance_Tests.md#communication-extensions).

### Feature groups

**Revision 3 addendum · 20 December 2026.** The M17 baseline covers 15 original items and 12 communication proposals. The following 20 groups add 75 capabilities for evaluation. Each FG number identifies the additional work in its row. Use **Development order** in the [feature inventory](Shero_Capabilities.xlsx) for the engineering assessment of these 47 entries alongside the [extensions](#roadmap-extensions). On **Shero features**, filter **Feature group** to compare existing and proposed capabilities, or choose **Group update** under **Added in** for just the 75 additions.

For each group, assess the smallest useful addition alongside the existing development order. Record dependencies, the risk to members, how to test value, effort and reasons for deferral. Use the [technical contracts](Shero_Technical_Blueprint.md#feature-group-contracts) and [acceptance cases](Shero_Acceptance_Tests.md#feature-group-acceptance-cases) for the same ID. The original pilot scope, budget, eligibility rules and launch checks remain in effect. A proposal authorizes no live integration, payment, enrollment or participant contact.

#### Access, visibility and introductions

| ID | Feature group | What to add | Existing work to reuse |
|---|---|---|---|
| FG-01 | **Account management** | Recover a lost account, change a verified email or phone, inspect login history and sign out other devices. | P0-03 covers identity checks. The prototype can end the current session. |
| FG-02 | **Profile and media management** | Add optional voice and video introductions, member-written captions, profile completion guidance and per-introduction media choices. | Profile photos are simulated. P0-05 governs disclosure. P2-04 covers private chat media. |
| FG-03 | **Privacy controls** | Add incognito visibility, a history of disclosures, an export of the member’s own data and privacy request tracking. | P0-05 controls individual facts. P0-03 includes deletion and access checks. |
| FG-04 | **Notification management** | Give members an inbox with history, category and channel controls, quiet hours and device settings. | Local alerts and reminders exist. P1-05 covers progress updates and P2-04 covers native push. |
| FG-05 | **Match lifecycle management** | Offer private choices after silence, a reviewed extension request and a new introduction after two voluntary requests to reconnect. | P0-04 maintains one open slot. Members can already pass, close a connection or pause. |

#### Meeting and spending time together

| ID | Feature group | What to add | Existing work to reuse |
|---|---|---|---|
| FG-06 | **Date-day assistance** | Add voluntary arrival and running-late updates, directions, a venue fallback and private help after a missed date. | P1-03 covers agreed plans, reminders, rescheduling and public venues. |
| FG-07 | **Personal safety during dates** | Add a private safety timer, an “I’m home” check-in, missed-check-in preferences and discreet help. | P1-03 proposes sharing the agreed time and public place. Blocking and safety reporting exist locally. |
| FG-08 | **Relationship development** | Extend planning beyond date two. Offer private milestones, reflections and a voluntary continued dating mode. | P1-04 addresses a second date. Pausing search and optional later check-ins already have entries. |
| FG-09 | **Communities and events** | Offer hosted singles events, AI-assisted dinner groups with host review, interest-based activities, private RSVPs and mutual follow-up. | P0-04 supports local eligibility. Community membership and invitations have separate permissions. |
| FG-10 | **Friends and trusted circles** | Test optional endorsements, private feedback on a chosen profile preview, friend-assisted introductions and double dates. | Private invitations and P1-03 plan sharing do not grant friends access to a member’s profile. |

#### Personal guidance, access and trust

| ID | Feature group | What to add | Existing work to reuse |
|---|---|---|---|
| FG-11 | **AI dating coach** | Offer personalized rehearsal for conversations, mock dates, confidence, conflict and boundaries, plus feedback on a member-written draft. | P1-01 covers advice and openers. P1-02 covers learning from feedback. P2-03 covers discovery exercises. |
| FG-12 | **Preference and compatibility management** | Let members weight soft preferences, try temporary exceptions, compare situations and review how priorities changed. | P0-05 covers permission expiry. P1-02 covers approved changes. P2-01 and P2-03 cover previews and discovery. |
| FG-13 | **Member support** | Add private ticket conversations, assignment, deadlines, escalation, resolution and reopening. | The prototype accepts a support topic and shows a receipt. P0-03 covers restricted safety cases. |
| FG-14 | **Trust and fraud prevention** | Add scam warnings, impersonation review, proportionate interventions, reversals and reinstatement. | P0-03 covers sign-in, verification, reports and appeals. Fraud and media checks use simulations. |
| FG-15 | **Localization and accessibility** | Localize intake and reports, support preferred dating languages and collect practical access needs for venues. | P0-01 covers accessible interview modes. COM-09 translates individual messages. P1-03 covers venue options. |

#### Service delivery and measurement

| ID | Feature group | What to add | Existing work to reuse |
|---|---|---|---|
| FG-16 | **Subscriptions and payments** | After separate approval, support plans, payments, invoices, credits, refunds, cancellation and disputes. | The pilot is free. The roadmap separately proposes a paid introduction experiment. |
| FG-17 | **Invitations and growth** | Issue and revoke invitations, admit or defer waitlisted members and track referrals, ambassadors and campaigns privately. | Invitation redemption, waitlist opt-in and aggregate source measurement already exist. P0-04 covers supply. |
| FG-18 | **Administration and operations** | Manage staff access, shifts, batch capacity, reviewer assignments, case handoffs and service settings. | P0-03 covers role separation and incident stops. P0-04 covers reviewed releases. P1-05 covers second opinions. |
| FG-19 | **Product analytics and experimentation** | Measure conversion funnels, cohort retention, feature adoption and satisfaction. Add controlled product experiments. | Existing metrics track reach, wait and dates. P3-01 separately covers outcome prediction research. |
| FG-20 | **Integrations** | Connect maps, transport, venue discovery, calendar, reservation and notification providers through revocable permissions and tested recovery. | P1-03 owns planning. P2-02 owns calendars and bookings. P2-04 owns push. FG-04 and FG-06 define member choices. |

#### How to decide what belongs together

- **Account, profile and privacy.** Recovery restores access to an account. It never restores a withdrawn permission. Profile completeness distinguishes essentials from optional media. A member can withhold optional content without losing queue priority. Incognito mode requires a separate preview before any new disclosure.
- **A second chance without pressure.** Keep the 48-hour decision deadline. When both privately ask for more time, any later offer starts with a new eligibility check and human review. A neutral closure can support two independent requests to reconnect. Never reverse a pass, block or safety exclusion. A one-sided choice stays private.
- **Date logistics and safety.** Let people send an arrival notice, find a replacement venue or ask for help after a no-show. Keep a personal timer, a trusted-contact share and private reports of attendance independent. A missed check-in never proves an emergency. Offer an explicit “I’m home” action and disclose the limits of any help.
- **Continued dating.** Suggest activities using both members’ approved interests and the existing budget, food, access and weather constraints. Offer private communication exercises. If both people want to pause introductions together, each confirms their own pause. Each can return independently after a readiness check.
- **Events and friends.** Trial voluntary walks, dinners and other meetups with private RSVPs. Afterward, only mutual interest can initiate normal review. Endorsements, introductions suggested by a friend, feedback on a temporary preview and a double date all require specific permission. No directory, contact import, pre-match chat or referral advantage.
- **Coaching and preferences.** Practice a first conversation, a disagreement or saying no using fictional situations and a draft the member wrote. Keep earlier date patterns in P1-02. Use temporary weights only for flexible preferences. Show a dated account of what changed. Existing approval and undo controls still apply.
- **Integrations and measurement.** FG-20 supplies external services to the member journeys that already own permission and confirmation. For example, FG-06 requests directions to a public venue, P2-02 approves a booking and FG-20 handles provider failure. FG-19 measures service use and voluntary satisfaction separately from P3-01 model research. Track successful departures separately from abandonment.

### Roadmap extensions

Revision 4 added EXT-01 through EXT-17 to the 47 earlier decisions. Revision 5 added EXT-18 to the subsequent [M19 baseline](BUILD_STATUS.md#m19-development-order). [Revision 6](#owner-core-requirements) adds EXT-19 through EXT-33 and refines seven existing decisions. [Revision 7](#six-owner-decisions) adds EXT-34 through EXT-37 and extends P0-03, P1-02, EXT-27 and FG-12. Each extension covers only the additional behavior. The existing service retains its data, permissions and actions. See **Development order** in the [feature inventory](Shero_Capabilities.xlsx) for engineering rank.

[Technical contracts](Shero_Technical_Blueprint.md#roadmap-extension-contracts) · [Member experience](Shero_Experience_Spec.md#roadmap-extensions) · [Conversation rules](Shero_Conversation_and_Report_Spec.md#roadmap-extensions) · [Acceptance cases](Shero_Acceptance_Tests.md#roadmap-extension-acceptance-cases)

#### P0 · Before real image uploads

| ID | Extend | What members gain | How to evaluate it |
|---|---|---|---|
| EXT-07 | P0-03, FG-14, P2-04 | **Image safety before display.** Check every uploaded image for known child sexual abuse material before display. Hold unscreened images. Block matches and route evidence and reporting to authorized staff. | Before real uploads, prove safe handling of matches and outages with harmless test responses. |

#### P1 · Understand decisions and help people meet

| ID | Extend | What members gain | How to evaluate it |
|---|---|---|---|
| EXT-01 | P1-03, P1-01 | **Conversational date scheduling.** After mutual acceptance, turn a phrase like “next Thursday after six” into a private plan draft. Clarify dates and time zones before either person confirms. | Compare time to agreement and corrections with the existing picker. |
| EXT-02 | P0-05, P1-02 | **Private first impressions.** Before deciding, optionally record what feels promising and what gives you pause by voice or text. Keep both answers private and independent of the decision. | Do people find the prompts useful without feeling pressured to respond? |
| EXT-03 | P1-02, FG-05 | **Conversational feedback after a pass.** Close the offer immediately. Invite an optional explanation and one relevant follow-up. Let the member skip, revise or forget it. A pass alone changes no preference. | Check whether a follow-up clarifies a choice and whether skipping keeps the pass final. |
| EXT-04 | P0-04, P1-03 | **Availability at acceptance.** Offer specific times alongside a private yes, with an option to decide times later. After two yeses, recheck availability and show only the overlap. | Test whether the prompt reduces stalled plans without reducing voluntary acceptance. |
| EXT-05 | P0-05, P1-05, FG-03 | **Review a corrected match decision.** Ask which of your facts informed a decision, correct an error and request a fresh review. Show the outcome privately. Keep passes, blocks and safety exclusions final. | Test an eligible correction and a refused request without disclosing another member’s choice. |
| EXT-08 | P1-03, FG-12 | **Rank favorite venues and activities.** Save and reorder favorite public venues and date activities. Use both people’s rankings only among suitable options. Keep each list private. | Do rankings improve agreement while respecting cost, travel and access needs? |
| EXT-09 | FG-05, FG-08, P1-03, P2-02 | **Upcoming dates on pause or deletion.** When pausing, explicitly keep or cancel upcoming plans. On deletion, close plans and resolve bookings, reminders, calendar entries and shares. Keep the reason private. | Test a pending reservation and a provider outage without delaying account deletion. |
| EXT-17 | P0-05, P1-02, EXT-02, EXT-03 | **Complete dating feedback cycle.** Hear the experience before recalling expectations. Compare only by permission. Preview a reversible change the member wants and show its effect at the next relevant introduction or plan. Keep passes separate from date outcomes. | Can members trace a change, undo it and still decline feedback or request another date? |
| EXT-18 | P0-01, P0-05, FG-03, P1-01 | **AI-managed minimal-click UX.** Ask once by text or explicitly activated voice. Shero brings the right answer or decision into the same view. | Compare taps, extra questions, completion, mistaken sharing predictions and unintended changes with direct controls. |

#### P2 · Test optional services after the pilot

| ID | Extend | What members gain | How to evaluate it |
|---|---|---|---|
| EXT-06 | P2-02, FG-20 | **Calendar updates and cancellations.** With separate permission, update or remove the calendar entry Shero created when a confirmed plan changes or is canceled. Warn if the calendar is out of sync. | Test revocation, duplicate updates and a delayed response to an earlier plan. |
| EXT-10 | FG-10, FG-12 | **Private friend compatibility.** Let two friends opt in to compare selected answers and see shared interests or differences. Either can withdraw. No public score, dating inference or contact import. | Can both people control what is shown and revoke it independently? |
| EXT-11 | P0-01, FG-04, FG-20 | **Scheduled interview callbacks.** Book, move or cancel a one-time AI interview callback. Confirm local time and destination, identify the AI and ask before listening. Keep manual start and text available. | Check whether callbacks help completion. Test cancellation and wrong-recipient handling. |
| EXT-12 | FG-09, FG-17 | **Partner event onboarding.** Show the partner event code, guest rules, required setup steps and deadline. Check completion privately before confirming the RSVP. Keep matching priority unchanged. | Test missed deadlines, revoked codes, guest eligibility and what the host can see. |
| EXT-13 | FG-17, FG-19 | **Public city launch progress.** Publish a dated city demand ranking and launch progress using sufficiently large groups. Suppress small cohorts. Show no individual queue position or promised launch date. | Will reliable aggregate signals help recruitment without exposing small communities? |
| EXT-14 | P1-03, FG-17, FG-20 | **Public local dating guides.** Publish local date ideas and venue guides without requiring an account. Show when each entry was checked and remove stale details. Distinguish a guide from live service coverage. | Test a DC guide for usefulness, accuracy and maintenance effort before expanding. |
| EXT-15 | P1-01, FG-08, FG-11 | **Conversation card games.** Choose a topic and tone for a turn-taking question game. Let either person skip or stop. Keep answers out of profiles, chat analysis and matching. | Test comfort and the ability to skip, switch topics and stop without saving answers. |
| EXT-16 | FG-16, P2-02, §8 | **Pay per planned date.** After the free pilot, compare a fee for a confirmed date reservation with the accepted-introduction fee. Use one fee model per pair, disclose terms and handle cancellations and refunds. | Compare completed dates, disputes and net contribution. Never charge both fees or sell priority. |

#### Complete dating feedback cycle

**EXT-17** gives the member one private view across an introduction and its outcome. The test is whether someone can explain what changed, what stayed the same and where their decision mattered. Use the existing introduction, meeting, preference and permission records. Keep private notes out of the other person’s view, chat, public guides, training and analytics.

1. **What I wanted.** Start from confirmed requirements and preferences. Show why the reviewer proposed this introduction and which approved changes were checked (P0-05).
2. **What I expected.** Offer separate private prompts for interest and hesitation (EXT-02). A member can answer either, both or neither. A later edit must remain distinguishable from an impression recorded before the decision.
3. **What I decided.** Let the member privately record why they accepted or passed. On a pass, close immediately and offer EXT-03 once. The path ends there. An expiry, withdrawal, pass or unanswered question supplies no date outcome. No feedback is required for acceptance, planning or another introduction.
4. **What happened.** With two yeses, carry valid mutual times into planning (EXT-04, EXT-01). Ask each member independently if the date happened. A reservation or chat proves nothing about attendance. Only someone reporting a meeting can compare a first impression with their own account of attraction, fit, logistics and surprises. Keep safety and second-date requests separate.
5. **What I noticed.** Ask about the experience before showing an expectation. Request permission for a comparison. Two distinct relevant dates allow a question about recurrence. Show dated examples, exceptions and shared circumstances. A direct correction or request for a quieter venue needs no second example.
6. **What I choose.** Offer to keep both preferences, review one, correct the account or skip. If a member wants a change, preview its exact effect, including any other weights that would move. Allow edit, approval, expiry, undo and forgetting. Keep matching and sharing permissions separate.
7. **What changed next time.** At the next relevant search, introduction or plan, show whether the approved revision was checked, affected the result, had no effect or expired. Explain a difference only when the decision record supports it. With no later opportunity, show that it has yet to be tested. Stop using revoked sources and discard dependent drafts.

> Emma values shared hobbies. Twice she enjoyed being asked thoughtful questions. Shero asks, “What, if anything, would you like to change?” Emma keeps both. Later she asks for quieter cafés for a month. She approves the venue change, sees it used in her next plan and can undo it. Her search and her dates’ view stay the same.

**Measure the cycle.** Among members who approved a change and had another relevant decision, measure how many can find and explain its effect. Report members with no later decision separately. Check undo and revocation, skipped questions and errors involving private data. Compare mutually positive dates, second meetings and waits under §6. More feedback alone does not establish better introductions.

**Research basis.** [Known’s scheduling](https://known.com/updates/1.0.56), [calendar changes](https://known.com/updates/1.0.49) and [feedback after a pass](https://known.com/updates/1.0.55) informed planning and feedback. [Overtone’s app preview](https://apps.apple.com/us/app/overtone-modern-matchmaking/id6760728627), [safety guide](https://overto.ne/safety), [privacy policy](https://overto.ne/privacy) and [partner event](https://summit.co/meetup/NYCOvertone) document separate parts of the experience. **Rival comparison** records sources and limitations for individual capabilities. The complete cycle is a Shero proposal. Neither rival’s public material establishes the entire sequence.

#### EXT-18 · AI-managed minimal-click UX

**Partial locally · CAP-214 · Mobile experience.** Offer one optional [Ask Shero entry point](mobile-design/README.md#one-place-to-ask-shero) across the [15 journeys](Shero_Customer_Journeys.md#ask-shero-across-journeys). A person can describe an outcome without knowing which screen owns it. Use context they have permitted, ask only about missing details that affect the outcome and bring the result, draft or confirmation into the current view. Preserve their place and direct access to edit, cancel, withdraw, get help or recover.

**First test, J04 from Home.** “What would someone see about my running?” With one clear detail, answer once with no menu taps, follow-up questions or writes. Show the exact wording approved for sharing, who could see it and when it expires, or say nothing is shared. Show matching permission separately. Only the member can approve a specific change. Check the result against the actual preview and compare with the direct route in the [acceptance cases](Shero_Acceptance_Tests.md#ext-18--ask-shero-in-place).

**Development order on 22 December.** Caglar requested this option and GPT-Astra approved the planning scope. Developer ranked it **14th of 69**, after P1-05 and before EXT-05. Image safety, fraud response, support and human review come first. The first read-only route can reuse P0-01 input, P0-05 permissions and FG-03 privacy controls. P1-01 retains advice, openers and image coaching. Its broader advice service can follow independently. Add further routes only as their underlying journeys become available.

**Local implementation.** The [LLM Engine and draft checks](validation/ask-engine/README.md) extend the [first fifteen journeys](validation/ask-shero/README.md). Eligible questions can use local intent classification. A member can transfer an edited starter or a proposed time and area for review without sending or saving. The [second review checks](validation/ask-landing/README.md) cover exact date and area prefill, unsent messages, stale transfers, readable decisions, delivery history and recovery during a model outage. Explicit decisions stay with the member. Keep the current rank and all release conditions. General advice, arbitrary language and production access remain open.

### Owner core requirements

**Revision 6 · 23 December 2026.** The review of Şirin Uzuner’s *Shero fonksiyon listesi* (21 December) found eight missing and 38 partially covered core requests. The numbers in parentheses below are the original PDF IDs. The engineering baseline remains the last verified build. “Core” describes the owners’ priority. It does not enable enrollment, payments, model deployment or a new use of member data.

**Inventory.** Revision 6 brought the [workbook](Shero_Capabilities.xlsx) to 84 roadmap items and 253 capabilities across 15 journeys. Seven existing capabilities received more precise requirements. Of the 39 additions, eight filled gaps and 31 completed the planned scope of wider workflows. [Revision 7](#six-owner-decisions) resolves the six remaining questions and brings the totals to **88 roadmap items and 262 capabilities**.

**How to use this section.** Follow a CAP ID to its [technical requirements](Shero_Technical_Blueprint.md#owner-core-contracts), [member journeys](Shero_Customer_Journeys.md#owner-core-workflows) and [acceptance cases](Shero_Acceptance_Tests.md#owner-core-acceptance). The [Revision 6 assessment](Shero_Revision_6_Development_Order.md) preserves the prior 84 ranks and 46 first tests. Use **Development order** for the latest engineering assessment. Pilot scope, release approval and engineering sequence are separate decisions.

#### Eight previously missing requirements

| Owner ID | New capability | Roadmap | Primary journey |
| --- | --- | --- | --- |
| 1.2 | CAP-215 · Stay signed in on a trusted device | EXT-19 | J02 |
| 1.4 | CAP-217 · One-time device location | EXT-20 | J05 |
| 2.1 | CAP-220 · Skippable welcome video | EXT-22 | J01 |
| 2.4 | CAP-223 · Gender and optional pronouns | EXT-22 | J03 |
| 3.15 | CAP-228 · Vertical report sharing card | EXT-24 | J04 |
| 8.6 | CAP-235 · Daily Nosy allowance | EXT-28 | J07 |
| 12.2 | CAP-239 · Crisis help and helpline referral | EXT-29 | J13 |
| 14.8 | CAP-248 · Starting weights for new members | EXT-31 | J05 |

#### Seven refinements to existing decisions

| Roadmap | Capability (owner ID) | Primary journey | Additional requirement |
| --- | --- | --- | --- |
| FG-15 | CAP-173 (1.6) | J03 | Support English and Turkish in setup, interview, captions, help and reports. Preserve meaning when switching language and keep an accessible text path. |
| FG-17 | CAP-181 (5.2) | J01 | Add a city-opening notice to the existing waitlist. An opening, a place offer and admission are separate events. |
| EXT-03 | CAP-199 (6.4) | J06 | Offer an optional private reason after a pass. Let the member authorize a separate preference revision for a later introduction. |
| FG-05 | CAP-138 (7.4) | J07 | Offer a single private reminder after 48 hours of silence. Keep the offer clock independent. |
| P2-04 | CAP-067 (9.1) | J05 | Support neutral alerts for a new offer, mutual acceptance, a message and a date reminder on authorized devices. |
| FG-12 | CAP-163 (14.4) | J05 | Show personal priorities on a private radar chart and an equivalent table. Keep flexible weights subordinate to firm requirements. |
| FG-14 | CAP-172 (16.3) | J13 | Prioritize reports and require a reasoned human decision for a warning, restriction, suspension or closure. Preserve appeal rights. |

#### Additional roadmap decisions

The services named in the second column retain their existing authority. Only the extra behavior listed here contributes new capabilities. An offline experiment has no effect on current introductions.

| Roadmap item | Builds on | Capabilities (owner IDs) | Member or staff outcome |
| --- | --- | --- | --- |
| EXT-19 · **Terms and returning access** | FG-01, P0-03 | CAP-215 (1.2) · Stay signed in on a trusted device<br>CAP-216 (1.3) · First-open agreements | Return on a trusted device without typing a password. Require the current agreements and recheck identity for sensitive actions. |
| EXT-20 · **Location choice and distance limits** | P0-04, FG-03 | CAP-217 (1.4) · One-time device location<br>CAP-243 (14.2) · Two-way distance limits | Use a one-time location choice or a manual area to check city and both travel radii. Keep travel time separate. |
| EXT-21 · **Age checks and live selfie review** | P0-03, EXT-07 | CAP-218 (1.5) · Apple age-range check<br>CAP-229 (4.4) · Live selfie and check-specific badge<br>CAP-252 (16.2) · Manual selfie review queue | Use an Apple age-range signal where available. Compare a live capture with current photos, then require a staff decision on the correct revision. |
| EXT-22 · **Welcome and inclusive setup** | P0-01, P0-04, FG-15 | CAP-220 (2.1) · Skippable welcome video<br>CAP-221 (2.2) · Optional height and partner age range<br>CAP-222 (2.3) · Orientation and partner choices<br>CAP-223 (2.4) · Gender and optional pronouns<br>CAP-224 (3.4) · Quick completion of missing essentials | Explain the journey before registration. Collect preferences and identity by choice. Finish with quick answers for missing essentials. |
| EXT-23 · **Private facts and visibility** | P0-05, FG-03 | CAP-219 (1.7) · Exclude acquaintances privately<br>CAP-225 (3.8) · Private summary and introduction portrait<br>CAP-226 (3.11) · Separate data uses and evidence<br>CAP-227 (3.12) · Plain-language data-use commitment | Exclude selected acquaintances privately. Show separate personal and introduction views, with a plain explanation of each permitted use. |
| EXT-24 · **Share a selected reflection** | P0-02, P0-05 | CAP-228 (3.15) · Vertical report sharing card | Offer a vertical social card from a reviewed excerpt of the member’s own report. The member controls export. |
| EXT-25 · **Offer expiry and quiet conversations** | FG-05, P0-04, EXT-01 | CAP-230 (6.5) · Next review after an expired offer<br>CAP-236 (10.1) · Invitation to plan after a few days<br>CAP-237 (11.1) · One-tap courteous closure<br>CAP-238 (11.2) · Seven-day inactive chat closure | Queue a fresh review after offer expiry. Suggest a date, let either person say goodbye and close an idle conversation on a disclosed schedule. |
| EXT-26 · **Chat safety and immediate reporting** | BASE-01, EXT-07, FG-14 | CAP-231 (7.2) · Safety screening for text and images<br>CAP-232 (7.3) · Direct block and report actions | Screen for explicit content and harassment through a dedicated safety path. Offer immediate block and a private report directly in every chat. |
| EXT-27 · **Private Nosy assistance** | EXT-18, P1-01, FG-11 | CAP-233 (8.1) · Private Nosy button<br>CAP-234 (8.5) · Nosy context restrictions | Open private help without reading chat. Default to the member’s own draft. Check two independent mutual permissions for the additional [8.2 and 8.3 actions](#six-owner-decisions). |
| EXT-28 · **Usage allowances and spending** | FG-18, FG-19 | CAP-235 (8.6) · Daily Nosy allowance<br>CAP-253 (16.5) · Daily capacity and spending controls | Show a daily assistant allowance and operational interview, AI and cost limits. Share one accounting record across entry points. |
| EXT-29 · **Crisis support and referral** | P0-03, FG-13 | CAP-239 (12.2) · Crisis help and helpline referral | Offer immediate, localized support options when a member asks for help or expresses possible self-harm in a supported Shero interaction. |
| EXT-30 · **Voice controls and listening sessions** | EXT-18, P0-01, P1-02 | CAP-240 (13.1) · Persistent voice control<br>CAP-241 (13.2) · Open listening with a monthly allowance<br>CAP-242 (13.3) · Invitations to talk with Shero | Offer deliberate start and stop, optional listening time and timely invitations to talk. Save learning only after review. |
| EXT-31 · **Personal matching priorities** | FG-12, P0-01, P0-05 | CAP-244 (14.3) · Seven compatibility dimensions<br>CAP-245 (14.5) · Interview-based weight suggestions<br>CAP-246 (14.6) · Confirm the top three priorities<br>CAP-248 (14.8) · Starting weights for new members | Use seven optional discussion topics. Label the common starting weights as a comparison. Allow ties, blanks and up to three confirmed priorities. Keep attraction private. |
| EXT-32 · **Two-way fit and reviewer evidence** | P0-04, P1-02, EXT-17, P3-01 | CAP-247 (14.7) · Independent fit in both directions<br>CAP-249 (14.10) · Review disappointing match outcomes<br>CAP-251 (16.1) · Restricted pair comparison | Test separate fit in each direction, a restricted reviewer comparison and a feedback review for disappointing dates. Start offline. |
| EXT-33 · **App Store purchase and recovery** | FG-16, P2-04 | CAP-250 (15.1) · App Store purchase and restoration | Plan an iOS purchase, restoration and refund path after the free pilot, with no card collection by Shero. |

#### Six owner decisions

**Revision 7 · 23 December 2026.** Caglar settled the six remaining core questions from Şirin Uzuner’s list. The choices below govern the plan wherever an earlier rule differs. They add nine capabilities. Each later Option C has its own evidence and release decision. All new uses of data start off. No change here establishes live access or local implementation.

| Owner request | Pilot scope and primary journey | Longer-term direction |
| --- | --- | --- |
| **1.8 · Account deletion** | **CAP-254 / P0-03 / J14.** Put Delete account in the app with one explicit confirmation. End visibility, matching, contact and access immediately. Show a private cleanup receipt. | Keep the same rule. Permanently erase personal data, conversations, media, recordings, derived memories and processor copies. Explain backup expiry, exceptional holds and completion. Reuse CAP-040, CAP-057, CAP-070 and CAP-205. |
| **3.14 · Independent AI observations** | **B · CAP-255 / P1-02 / J04.** Show permitted interview or personal feedback evidence, uncertainty and a proposed change. Let the member correct, dismiss or approve before matching can change. Keep the personal report private. | **C · CAP-256 / EXT-35 / J10.** After validation, members may delegate specific flexible weights within chosen limits. Explain each change, provide undo and revocation, and exclude firm requirements, sensitive fields and safety decisions. |
| **8.2 · Help me write replies** | **C · CAP-257 / EXT-27 / J07.** Both people opt in for this connection. On request use recent visible text and the writer’s intent to offer two or three tones with a reason for each. The member edits, discards or sends personally. | Keep mutual consent. Test ten messages as the pilot maximum. Any later adaptive window stays bounded. Using personal style requires separate permission. |
| **8.3 · Help me understand messages** | **B · CAP-258 / EXT-27 / J07.** Require a separate mutual choice. For a selected incoming message distinguish literal meaning, plausible readings and uncertainty. Suggest a neutral question when useful. | Keep these limits. Respect explicit refusals, avoid diagnoses and interest predictions, and check 8.2 independently before drafting a reply. |
| **14.1 · Reciprocal requirements** | **B · CAP-259 / FG-12 / J05.** Keep existing two-way checks for age, travel, partner choices and children. Ask optionally about values and confirm practical needs. Collect no political or religious identity. Explain unsupported requirements and let the member pause or explicitly continue. | **C · CAP-260 / EXT-36 / J05.** Offer independent, private political and religious choices with separate matching consent. Allow ignore, prefer, require or withhold. Check both directions. Missing answers cannot satisfy a firm requirement. Never infer beliefs or relax a requirement silently. |
| **16.6 · Staff observations** | **B · CAP-261 / EXT-34 / J13.** Record observed conduct with evidence and history. Keep operational help, member-approved preference proposals and restricted safety cases separate. A human decides interventions and provides reasons and appeal. | **C · CAP-262 / EXT-37 / J13.** Let AI flag recurring behavior from purpose-authorized observations, consented feedback and verified incidents for qualified human review. A flag or complaint count cannot change rank, eligibility or penalties. |

**Permission boundaries.** Either person can revoke each Nosy permission at any time. The other person sees no signal when help is used. With no joint permission for the requested action, keep personal draft help and direct writing available. No background coaching, imported conversations, partner profiles, matching, AI memory or training from chat. Keep safety screening and reports separate. Staff cannot open the private reflection or create a hidden member score.

| New roadmap item | Depends on | Capability | Decision to verify |
| --- | --- | --- | --- |
| EXT-34 · **Structured staff observations** | FG-18, FG-14, EXT-23 | CAP-261 (16.6) | Pilot B. Give each assigned role a separate record. Log evidence and amendments. Require member approval for preferences and a human decision for restrictions. |
| EXT-35 · **Delegated preference adjustments** | P1-02, FG-12, EXT-17 | CAP-256 (3.14) | Long term C. Validate reversible adjustments to named soft weights with explicit bounds and expiry. Show every change and its next use. |
| EXT-36 · **Optional political and religious preferences** | P0-04, FG-12, EXT-23 | CAP-260 (14.1) | Long term C. Require separate opt-ins and reciprocal checks. Review privacy, fairness, waiting times and access before activation. |
| EXT-37 · **Human review of recurring behavior** | EXT-34, FG-14, P1-02 | CAP-262 (16.6) | Long term C. Show a qualified reviewer where a possible pattern came from. Test false alerts, withdrawn evidence and appeal reversals before use. |

**Development order.** The [88-item assessment](Shero_Revision_7_Development_Order.md) places verified erasure at 3, practical needs at 21, observations with approval at 27 and audited staff records at 28. At 47 build clarification before reply help. Delegation, recurring patterns and sensitive preferences remain separate later decisions at 58, 61 and 83. See [contracts](Shero_Technical_Blueprint.md#decision-safeguards) and [tests](Shero_Acceptance_Tests.md#six-decision-checks).

#### Release conditions and open decisions

- **Consent and visibility.** A match-enabled fact is separate from an approved sentence. Explain each purpose and prohibit advertising use and sale of personal data. The vertical card exports only a member-selected excerpt. No public profile directory, address-book upload or persistent location history.
- **Contact.** Offers expire 48 hours after release. A second clock can remind the person due to reply after 48 hours of chat silence. A third can close an idle chat after seven days, with warning and protection for agreed plans. Search readiness has its own seven-day clock. Preserve reporting and immediate blocking throughout.
- **Matching.** Compare confirmed priorities against the human-reviewed baseline using synthetic cases first. Track eligibility, abstention, member reach, waiting time and differences for people with few options. Require independent review before using scores to change live allocations. Never show a compatibility percentage or use the relationship report as a ranking input.
- **Release timing.** Keep the invited DC mobile-web pilot free. English and Turkish are planned selections. Require verified localized copy before enabling a language. Device-specific features need an accessible fallback. Review the iOS purchase path only in a separately authorized post-pilot trial.
- **Owner decisions.** All six questions are resolved for planning. Require the [decision checks](Shero_Acceptance_Tests.md#six-decision-checks) before enabling the corresponding use. The original list’s other Later and Decision items remain unchanged.

### Relationship Science review

**23 December 2026 · Revision 7 refinements.** The Relationship Science review changes what we ask, test and measure in 52 existing capabilities across 25 of the 88 decisions. The five references below identify review topics. The [engineering assessment](Shero_Revision_7_Development_Order.md#relationship-science-priorities) retains all 88 ranks and orders 25 new checks across the five topics. Verify exit and restored data first, then urgent incident handling, reciprocal access, interview evidence and mutual message permissions. No new capability, completed build or permission follows from this review.

| Review | Decision and member benefit | What would stop the change |
|---|---|---|
| **RS-01 · Interviews and learning** | Let people correct their story immediately, see only supported claims and keep two compatible preferences. Ask about the experience before offering a comparison. | A leading trade-off, an invented trait, a missed correction or an effect outside the approved purpose. |
| **RS-02 · Matching and access** | Keep reciprocal requirements and human review. Test optional priorities offline. Check who gets an opportunity later, including people with one opening. | Hidden answers improving a rank, one person’s poor fit concealed by an average, a new delay or a lost first offer. |
| **RS-03 · Nosy** | Clarify one selected message first. Test writing help separately. Preserve refusals, uncertainty and the writer’s own words. | A read without both grants for that purpose, a softened refusal, a false promise, a lost draft or a signal to the other person. |
| **RS-04 · Outcomes and exit** | Preserve the existing reach and second-date measures. Rehearse equal follow-up and optional private check-ins on fictional cases. Verify erasure before collecting anything new. | A higher rate from selective replies, a partner’s answer exposed, contact after withdrawal or an erased record restored. |
| **RS-05 · Staff review** | Route one urgent concern directly to a person. Keep logistics, suggested corrections and safety cases separate. Later, distinguish multiple accounts from multiple incidents. | Duplicate reports treated as recurrence, an automatic restriction, lost appeal rights or a block lifted on reversal. |

**Why the matching baseline stays.** In [M1](matching-research/optional.md), hiding mismatches could reverse a ranking. In [M1b](matching-research/returning.md), even complete answers and an unchanged set of people served today left five first offers delayed or missed against wait order in two simulated pools. The small number of affected pools limits what we can infer. [M1c](matching-research/last.md) and [M1d](matching-research/permitted.md) produced no returning swaps. In 512 fresh fictional pools, searching further added no beneficiaries over M1c. Recovery is undefined when nobody loses access. These simulations supply regression cases. They establish no member benefit or production weights.

See the [technical contracts and capability IDs](Shero_Technical_Blueprint.md#relationship-science-contracts), [member paths](Shero_Customer_Journeys.md#relationship-science-in-the-journeys) and [acceptance cases](Shero_Acceptance_Tests.md#relationship-science-checks). Filter **What it means** or **Remaining work** in the [workbook](Shero_Capabilities.xlsx) for the RS reference. Keep the six owner decisions, including the later gates for delegation, sensitive preferences and recurring behavior.

### Investment horizons

| Horizon | What members gain | What earns the next investment |
|---|---|---|
| **Weeks 1–2 · Discovery** | A preview of the interview, review and no-match states. | Four of five testers can distinguish private, matching and shareable content. Seek an organizer who will invite twice. |
| **Weeks 3–7 · Rehearsal** | Text first, working voice recovery, private report, verification, paired walkthroughs and a staffed safety process. | Pass §5 on the intended release build, confirm support and find suitable pairs. |
| **Weeks 8–10 · Private pilot** | Carefully reviewed DC introductions and help making plans. | Observe acceptance, meetings and private feedback. Wait for complete follow-up before expanding. |
| **Months 3–6 · Repeatability** | Test P1 with willing members, including visible changes, human follow-up and second-date help. Measure the value of a shared interest separately. | Two cohorts meet §6 criteria and recruitment repeats. Test paid demand without selling priority. |
| **Months 7–12 · DC growth** | More local communities and native iOS if it solves measured friction. | Positive contribution in three paid cohorts, dependable support and stable reach and waits. |
| **Year 2 · Replication** | Consider a second city. Extend proven P2 capabilities to a new local context. | Reproduce DC outcomes locally and re-evaluate privacy and supply in the new market. |
| **Year 3 · Long-term value** | A matchmaker people can leave and return to as life changes. | Learn whether early promise leads to second dates and satisfying relationships. Publish aggregate results with response rates and uncertainty. |

**The dates are review points.** Expand only on evidence. Cut extra voices, decorative animation, advanced community logic and automated venue ideas first. Use human assistance for planning with permission. Keep functioning text, privacy, accessibility and safety controls in the first release.

## 3. The member journey

The [15 customer journeys](Shero_Customer_Journeys.md) define the workflows the roadmap serves. J01–J11 trace joining, meeting and deciding what to do next. J12 covers introductions through events and friends. J13 and J14 keep help, privacy and exit available throughout. J15 covers charges in possible post-pilot trials. The DC pilot stays free.

Start each milestone with a member goal, the step that currently fails and the outcome to demonstrate. In [Shero Capabilities](Shero_Capabilities.xlsx), filter **Journey coverage** by journey ID for the primary and supporting capabilities. Follow their roadmap IDs to **Development order** for dependencies and to **Roadmap-Capability Mapping** for local implementation progress. Verify the handoff with the [journey checks](Shero_Acceptance_Tests.md#customer-journey-checks), including the recovery path.

The [M19 assessment](BUILD_STATUS.md#m19-development-order) added BASE-01 through BASE-04 to the 64 Revision 4 decisions. Revision 5 added EXT-18 for 69 decisions and 214 capabilities. [Revision 7](#six-owner-decisions) brings the inventory to **88 decisions and 262 capabilities**, with 262 primary assignments and 153 supporting links across 15 journeys. Count CAP-214 once under J04. Its 14 supporting uses show where the same interaction helps another journey.

Keep the warm illustrations. Tap the orange orb to start or resume a conversation. Activate the microphone only on request and show when it is listening. Offer the same controls by text. Leave public share cards, venue booking and automated ranking out of the pilot.

```mermaid
flowchart TD
    A["Confirm profile, permissions and readiness"] --> B{"Suitable pair available?"}
    B -->|No| C["Give next review date or pause"]
    C -->|Ready again| A
    B -->|Yes| D["Show each person a reviewed introduction"]
    D --> E{"Both accept?"}
    E -->|Pass or expiry| F["Close privately and release the pair"]
    E -->|Yes| G["Open private chat and offer a plan"]
    G --> H{"Did they meet?"}
    H -->|No| I["Offer rescheduling or close"]
    H -->|Yes| J["Ask each person privately"]
    J --> K["Continue together, pause or revise preferences"]
    K -->|Return| A
    F -->|Opt in again| A
```

### Before an introduction

1. **Set expectations.** Explain the AI, human review, processing choices and how to leave. Offer a minimal waitlist where supply is thin. Outside DC, ask only for notification details.
2. **Listen.** Start in voice or text. Keep one topic visible. Allow natural turns, interruption and correction. At about eight active minutes default to review for voice. Let text users finish at their own pace. Offer up to five more minutes only by explicit choice. Before optional history explain that it can be skipped. No probing for sex life, ethnicity or body rankings. A US values-alignment question, if offered, is optional and private.
3. **Confirm.** Finish immediately opens editable facts, requirements, uncertainties, allowed uses and a portrait preview. A spoken or typed change shows a before-and-after preview for approval. Offer a separate private reflection with an evidence-backed example, tentative interpretation and question. Exclude it from matching. Never wait for it to confirm the profile.
4. **Set up in parallel.** Allow photos, optional quick taps and verification while a report is pending. Account, adult eligibility and photo consistency checks are separate. Offer appeal. Defer a notification request until its value is clear. The in-app experience works without it.
5. **Ask now.** Reconfirm intent and ability to meet within 14 days before each proposal. Collect broad time windows and travel areas. Recheck eligibility after a change.

### From an introduction to a date

- **Offer one choice.** Show approved photos, up to two supported reasons and a difference if relevant. Let each member expand the explanation, see their own corrections and check what the other person sees. A private pass needs no explanation. Allow 48 hours. Announce only a mutual connection or a neutral closure.
- **Make a plan.** After two yeses, offer an icebreaker and up to two public places at mutually convenient times. Hide individual schedules and home locations. Either person can reschedule, close or block. The matchmaker has no access to private chat.
- **Make waiting honest.** Give the next scheduled review or explain that timing is unknown. Offer a pause option and an edit button. Personally review waits when they reach 14 days. Never pressure anyone to relax a boundary.

### After the introduction

Ask privately whether they met. Distinguish rescheduling, no meeting, refusal and silence. After a date, ask **“Would you like to see them again?”** Offer yes, no and unsure. Invite an open account before recalling expectations. Ask what, if anything, they want to change. Voice stays optional.

Offer one suggested update with **Keep as is**, **Edit**, **Apply**, **Use until…** and **Forget** controls. **Keep as is** dismisses the suggestion. Allow an approved change to be undone. Separate logistics, preferences and one-off impressions. Never disclose private answers to the other person. Make safety reporting a separate action throughout.

**P1 example.** “I like knowing the day but I like to improvise.” Ask which part the member wants settled first. Agreeing on Saturday and choosing the activity later can both suit them. A request to plan a date does not change a preference.

## 4. First ten weeks

**Proposed review period · 21 December 2026 – 28 February 2027**

The **founder** owns recruitment, curation and budget. The **engineering lead** owns delivery, measurement and quality. A **safety lead and backup** cover published DC hours. Roles may overlap. Pause new introductions during coverage gaps. Use the existing local build for the following reviews. The dates are provisional and move if prerequisites remain open.

| Week | Priority | Evidence at the weekly review |
|---|---|---|
| 1 · Dec 21 | P0-03 and P0-04. Review the local baseline, costs, provider boundaries, staffing gaps and recruitment plan. | Reproduce M0 isolation and recovery. Identify independent reviewers and an opt-in source. Define what may be tested in staging. |
| 2 · Dec 28 | P0-01 and P0-05. Test the typed path, corrections and audience preview with authorized adults using fictional scenarios. | Record unassisted completion and misunderstandings under §10. Keep the interview usable without a microphone. |
| 3 · Jan 4 | P0-02. Compare the existing reflection with evidence-backed sections. Review local recruitment feasibility in parallel. | Check sparse reports, editing, delays, retry and deletion. Confirm the prospect of repeat invitations or change source. |
| 4 · Jan 11 | P0-01 and P0-03. Rehearse voice, account control, checks, retries and appeals with permitted adapters. | Measure speech recovery, accessibility and identity failures. Record which tests still rely on simulations. |
| 5 · Jan 18 | P0-04 and P0-05. Check pool coverage, reciprocal fit, explanation quality and reviewer release. | Rehearse contested slots, late blocks, a temporary fact expiring and a correction after one yes. Preserve the 48-hour deadline. |
| 6 · Jan 25 | Rehearse existing chat, plan, feedback and safety flows. Prototype P1-02 and P1-04 with fictional pairs if capacity allows. | Verify a venue edit leaves partner preferences unchanged and private interest never opens a plan. Exercise no-show, incident and pause. |
| 7 · Feb 1 | Audit P0, the existing M0–M5 journeys and §5. Record gaps in speech, safety, staffing, deletion, latency or local access. | Review approved staging evidence separately. If anything essential is unresolved, use weeks 8–10 for rehearsal and review. |
| 8 · Feb 8 | Only after independent review and explicit owner approval, admit invited participants, check the pool and offer at most five disjoint reviewed pairs per staffed batch. | Track first value, time to a proposal, response delay, operational cost and unresolved cases. |
| 9 · Feb 15 | Review the first wave and repeat recruitment. | Compare newly ready members and plans by source. Check support capacity before another batch. |
| 10 · Feb 22 | Interview people who waited, passed, met or left. Review cash. | Continue, change community or pause. Mark incomplete data for the March review. |

### Build local supply deliberately

Choose a singles or newcomer community in the District. The organizer distributes invitations without seeing participants or outcomes. Review Maryland and Virginia separately before widening eligibility.

**Product rule.** Track an invitation source separately from community membership. Joining is optional and self-declared. With permission from both people, a shared community can provide a soft signal. Displaying it requires separate consent from both and a disclosure check. Never infer beliefs or reward a referral with priority. Withdrawal invalidates dependent output. Measure additional eligible choices and completed dates alongside access for nonmembers.

- **Organizer test · $60 cap.** Approach 12 relevant organizers. Seek one repeat invitation. Change source if two waves yield fewer than five newly ready members after everyone has had a fair intake opportunity.
- **Referral test · $90 cap.** Invite ten willing participants to share a private link. Pay only for optional research time. Keep referral counts out of matching priority.
- **Targeted outreach · $100 cap.** Test one permitted placement only after intake works. Pause if $100 yields fewer than five newly ready members or adds no reciprocal options. Deduplicate across sources.

**Count actual choices.** Ready members have passed checks, have no open introduction, reconfirmed within seven days and can meet within 14 days. Ask whom each wants to meet without inferring identity. Require mutual agreement on age ranges, travel, availability and explicit must-haves such as plans for children. Missing required answers, prior passes and blocks exclude that pair.

Review the full ready pool weekly. Aim for a median of **three reciprocal candidates**, **at most 20% with none** and **80% simultaneous coverage**. Coverage equals twice the maximum number of disjoint suitable pairs divided by all ready members. If ten people are each eligible only for the same eleventh person, only one pair can be introduced in that batch. Recruit into gaps. Introduce suitable pairs as soon as the service is safe, even below these targets.

**A scheduled review is a service commitment.** Show the actual next check date when known, or explain capacity and offer an optional update when unknown. Distinguish admission, verification, search and report status. Review any 14-day wait personally. Never guarantee a match by a specific day.

## 5. What must work before real introductions

Review all five P0 items and the existing end-to-end safeguards against the [acceptance cases](Shero_Acceptance_Tests.md#roadmap-acceptance-scenarios). Record the build, environment, owner, unresolved risks and fallback for every enabled feature. Before intake, verify P0-04 on fictional pools and confirm a recruitment source. After authorized intake, evaluate the real pool and staff capacity before releasing any pair. Keep P1–P3 extensions off until individually reviewed. Declining optional features leaves the core journey available.

| Release check | Evidence required |
|---|---|
| Permission and accuracy | Trace every disclosed fact to confirmed, approved evidence. Test merged numbers, negation, Saturdays becoming Sundays, and genuinely incompatible claims. Keep commitment, marriage, exclusivity and children separate. Invalidate stale cards and notices. |
| Confidentiality | Separate private reflections, matching facts, published content, messages and safety records. Test cross-account access denial. Require staff multi-factor authentication, limited permissions and access logs. |
| Identity and abuse | Test suspected minors, impersonation, scams, harassment, appeals and failed capture. Provide immediate blocking and reporting before, during and after a connection. Recheck access at send time. |
| Images before display · EXT-07 | Before accepting real uploads, demonstrate moderation, known abuse screening, restricted preservation and reporting for every upload path. Test a service outage and delayed result with harmless fixtures. An unresolved image stays hidden. |
| Response capacity | Publish service hours and emergency guidance. Rehearse a serious report, absence of the primary responder and a breach. Include a way to halt new proposals immediately. Track each case through resolution and appeal. |
| Data control | Before sensitive intake, review geography, recording, AI processors, verification and retention with qualified advisers. Obtain explicit permission before recording or sharing with AI providers. Prove deletion with seeded records across storage, derived data and processors. Document backup expiry and narrow evidence exceptions. |
| Reliability and inclusion | Test speech differences, screen readers, keyboard use, interrupted audio, provider failure, duplicate events and restoration from backup. Require zero known critical privacy, eligibility or blocking defects. |

### First-session release evidence

| Moment | Proposed standard | If it fails |
|---|---|---|
| Conversation | Eight-minute core target, optional five-minute extension. Measure active and wall time, completion, early exits and skips by input mode. | Shorten repeated prompts and move optional depth to later. Never auto-extend. |
| Recovery | First missed turn offers typing. Second consecutive miss foregrounds it. Full completion without a mic. | Block voice rollout if progress can disappear, captions are unusable or switching duplicates a turn. |
| Finish | Interactive basic review p90 ≤2 seconds from tap, including with the worker down. | Return saved facts and flag unknowns. Remove remote generation from the blocking path. |
| Private report | For opted-in members, validated publication p90 ≤60 seconds from accepted Finish. Require ≥90% of eligible first attempts on time, including failures as misses. | At 90 seconds show delay. At 180 seconds time out. Offer safe retry. Preserve setup and matching. Avoid fabricated estimates. |
| Control and value | Members can tell what a partner sees, revise one item and name a useful reflection. No unapproved disclosure or unsupported published fact. | Fix permission labels and evidence checks before adding more questions or richer prose. |

These are engineering targets. Run the [acceptance benchmark](Shero_Acceptance_Tests.md) separately on fake adapters and an approved staging path. Report timings, sample size, eligible attempts, failures and retries. A fixture run cannot substantiate a public speed claim.

**Budget fallback.** Start synthetic. Price voice, generation, retries and human review per completed and abandoned session. If capacity runs out, preserve the free text path and saved review, explain any unavailable service accurately and hold new admissions before overspending.

**Service boundaries.** Keep reporting open after a pause or closure. Disclose content screening and restrict case access. Exclude chat, safety cases, health disclosures and verification media from matching. Default to no raw audio retention. Keep interviews out of logs and development datasets. Request separate permission for research or training.

If review or staffing is unaffordable, stay with discovery and synthetic rehearsals. Freeze new proposals during critical incidents. Keep support open.

## 6. How we will know whether Shero works

The unit of an introduction is a **pair**. The unit of access is a **person**. Count both.

| Measure | Definition and decision |
|---|---|
| **28-day member reach** | Distinct members with a mutually positive, jointly confirmed first date on DC days 1–28 from their first readiness day ÷ all mature first-ready entrants, including paused and unserved members. For each entrant, count both replies only if available by that entrant’s first readiness instant plus 35 elapsed days. Show entrants still awaiting that cutoff separately. |
| **Date quality** | Pairs who independently both want another date ÷ jointly confirmed first dates with two explicit answers. Include “unsure” in the denominator. Show counts alongside rates. |
| **Feedback coverage** | Jointly confirmed dates with two answers ÷ all jointly confirmed dates. Report one-sided, disputed and unknown meetings separately. Silence stays unknown. |
| **Second-date follow-through** | At a stated cutoff, count pairs independently reporting the same later meeting day ÷ pairs with a jointly confirmed first date on that connection. Also show paired response coverage, pending, disputed, one-sided and missing reports. Compare cohorts with equal follow-up time. |
| **Access and conversion** | Track ready → offered → mutually accepted → plan → met → mutually interested → actual second date. Include expiries, waiting times, no-candidate share and distinct people reached. |
| **Trust and fairness** | Compare corrections, exposure, waits, verification retries and appeals across input modes and sufficiently large voluntary groups. Check response time and ease of reporting alongside incident counts. |
| **Long-term value** | Separate having agreed to a relationship, being together on a given date, uninterrupted continuity, individual satisfaction and optional wellbeing. Count a relationship that formed and ended. Show coverage, disagreements, withdrawals and missing replies. A pause, return or silence proves none of these outcomes. |

**Proposed comparisons for FG-19 and longer-term check-ins.** Keep cumulative follow-through. Compare second meetings on days 1–28 after the first date with replies closed at day 35. At three and six months, ask about formation and current status separately. At six months ask about uninterrupted continuity only for those together at three months. Keep satisfaction, agency and optional wellbeing personal. Report who was eligible, who replied and who was lost. Run [fictional checks](Shero_Acceptance_Tests.md#rs-04--denominators-consent-and-deletion) before any decision on new collection, contact or linkage.

**Feasibility test.** Start with roughly 30–40 active members. Across several batches per intake cohort, aim for 24 resolved proposals including expiries, 10 mutual acceptances with 14 days to meet, six jointly confirmed dates, five paired answers and three mutual yeses. Repeat in a second cohort before expanding. This tests whether the service works operationally. It cannot establish model superiority.

**Decision rule.** Keep 28-day reach as the primary measure. Read second-date follow-through alongside it, including people who arrange their own dates. A request for help, an accepted recommendation, an agreed plan and a reported meeting are separate events. Investigate falling feedback coverage or longer waits before attributing any improvement to a feature.

**Example.** Of 40 newly ready members, six pairs meet, five pairs answer and three pairs want another date. With six distinct successful members inside the window, date quality is **3/5 (60%)**, feedback coverage **5/6 (83%)** and observed reach **6/40 (15%)**.

## 7. How the intelligence should evolve

Start with one modular application, a relational database, private media storage and reliable background jobs. Keep voice, language and verification providers replaceable. Models ask, extract and draft. The server enforces consent, eligibility, reservations and delivery. Only a reviewer can release a pilot proposal.

| Stage | Capability | Evidence needed to progress |
|---|---|---|
| **Understand** | Store each relevant fact with its source, date, confirmation, allowed audience and expiry. Ask about contradictory requirements. Leave unresolved facts unknown. | Run versioned fictional interviews through extraction, correction, rejection and deletion. No unsupported shared fact may pass. |
| **Select** | Apply reciprocal requirements, then a review of shared intent, lifestyle and feasibility. Choose non-overlapping pairs from the approved set, favoring longer waits on ties. Allow abstention. | Review reasons for passes, unmet constraints and concentration of attention. A reviewer may veto and record why. No reviewer can waive a boundary. |
| **Adapt** | A member can tap the Shero orb to revise intent by voice or text. Apply approved changes immediately, show what changed and allow reversal. | Test whether explaining an update at the next recommendation improves trust and outcomes. Honor approved updates in both groups. |
| **Predict · P3-01** | Estimate mutual acceptance, meeting after acceptance and mutual interest after meeting as separate outcomes. Test joint behavior before assuming two decisions are independent. | Compare with the human-reviewed baseline on later time periods and unseen members. Check calibration, missing feedback, wait times and group coverage. |
| **Allocate · P3-01** | Simulate allocation across the local pool for 28-day reach while protecting members with fewer options. | Keep predictions out of live decisions. Any subsequent trial requires separate approval. Account for carryover across batches and require a predeclared benefit without worse safety, access or waits. |

Retain decision records for a defined period, including eligible alternatives, policy and profile versions, reasons, overrides and outcomes. Log selection probabilities during randomized trials. Predefine rollback criteria for safety, waiting time and unequal access. Unseen pairs carry no rejection label. Audit the first 100–200 decisions. Train only when outcome coverage and statistical power support the test.

**Research boundary.** In two speed-dating studies, pre-meeting self-reports did poorly at predicting desire unique to a particular pair. A separate longitudinal study found that impressions formed during actual interactions predicted later interest. These results motivate follow-up. They do not establish what will work for Shero's members. [Joel et al., 2017](https://pubmed.ncbi.nlm.nih.gov/28853645/) · [Baxter et al., 2022](https://pubmed.ncbi.nlm.nih.gov/36322750/)

## 8. Revenue, capital and expansion

**Cash cap through 28 February.** Allocate **$1,200** across scoped legal/privacy and technical review ($400), recruitment ($250), infrastructure, communications and verification ($200), voice, models and tools ($180), and contingency ($170). Obtain quotes, count renewals and cost labor separately. Native distribution, incorporation and paid staffing need separate funding.

**First price experiment.** After the free pilot, show 20 members one of two nonbinding offers, **$15 or $25 per person** for a future, mutually accepted, reviewed introduction. Keep all other terms identical. Five follow-up requests and three reconfirmations justify testing a purchase, without settling the price.

**Paid introduction test.** Publish one price. Charge only after both agree and receive the introduction. Release holds or refund failed delivery. Keep decisions private. Track paid pairs per offer, displaced dates, disputes and cohort contribution after acquisition, fees, refunds, AI, verification, support and labor for everyone served or waiting. Consider subscriptions only after reliable delivery.

**Alternative planning fee · EXT-16.** Test willingness to pay for planning without collecting money first. For any later authorized comparison, assign a pair to one disclosed model before either pays. In the planning option, the introduction is free and the fee becomes due only after both approve the terms and the provider confirms the agreed reservation. Reconcile uncertain results before charging. Publish cancellation, no-show and refund rules. Compare against the introduction test on the same follow-up window and include unsuccessful plans in the cost. The free pilot and the spending ceiling stay unchanged.

### Investment priorities

1. **DC operations.** Fund local recruitment and safety coverage. Show investors mature cohort outcomes, full costs and the specific bottleneck their capital would remove.
2. **Native experience.** Test iOS when mobile web friction costs interviews, responses or plans. Review moderation, account deletion and AI permissions before submission. Move Android earlier if excluded demand limits local supply.
3. **Second city.** Require a local operator, two repeatable recruitment sources, reviewed regional requirements and a viable pool. Repeat the DC test independently.
4. **Long-term outcomes.** Test whether consented follow-ups improve future choices. Validate every new language and dating context independently.

## 9. When to change direction

| Observation | Next action |
|---|---|
| Members love the report but routinely decline introductions. | Interview decliners and test whether the service attracts people ready to meet. Keep reflection separate from matchmaking success. |
| Many join but few have reciprocal options. | Stop broad acquisition. Recruit through a more relevant community. If two credible sources fail, reconsider DC before building more features. |
| People accept but rarely meet. | Test shared availability and a simpler invitation to plan. Check for safety concerns privately before changing ranking. |
| Dates occur but few want another. | Audit expectations, inaccurate reasons and overlooked incompatibilities. Review failed pairs before changing model weights. |
| Quality rises while reach falls. | Check whether the policy favors easy-to-serve members. Restore the previous policy if access deteriorates. |
| Members regularly choose to pause together. | Make a graceful exit easy. Ask permission for a later check-in and stop sending introductions. |

**The three-year ambition.** A returning member asks, “What do you remember about me, what changed, and why this person?” Shero answers in plain language, lets the member correct it, and can show whether its decisions help more people find a relationship worth leaving the app for.

## 10. Follow-up after M5

**19 December 2026 · Baseline tests and decisions retained for comparison**

The [build record](BUILD_STATUS.md) tracks which exercises subsequently ran locally. Reuse these scenarios when validating P0. Independent participant results and actual operating costs require separate evidence.

The earlier handoff and execution plan were dated 14 December. Their useful additions concern independent completion, who waits for service and how costs are reserved. The current DC mobile-web scope, eight-minute core, optional five-minute extension, five-pair staffed batch limit and separate private reflection still apply. The [source notes](reference/README.md) distinguish those older proposals from the current specifications.

A second competitor walkthrough, this time of Known, supplies one observation about onboarding. Registration to profile took about 30 minutes, including a roughly 21½-minute call. A near-finish message lasted about six minutes. A polished profile appeared shortly after the call, while access to matchmaking still awaited review. No call transcript or outcome evidence was available. Shero should test whether a member understands what remains, trusts the review and knows what can happen next.

### First priority · Make the next action clear

| Test and owner | What to try with invented profiles | Decision rule |
|---|---|---|
| Progress and recovery · Product and engineering | Compare the current topic and prompt with a view showing completed core topics and active time. Interrupt, switch modes, skip, revisit, pause and resume. Ask what remains before Finish. | No fictitious countdown. Paused time stays excluded, skips stay distinct from answers, and optional depth requires a deliberate choice. A lost or duplicated answer blocks that path. |
| Conversation and trust · Product | Compare one relevant follow-up grounded in a prior answer with the current prompt sequence. Try collecting basics in a short form before the interview as a separate comparison. | Record useful confirmed facts, correction time, abandonment, repeats and how often the participant needs help. Keep text available. A shorter three-to-four-minute path is an experiment, with no change to the core default. |
| Review and audience · Design and privacy | Ask for a correction, keep one detail private and preview the introduction. Compare a brief, warm, evidence-linked summary with the current fact list. Try an original illustrated photo example with a plain-language rule. | Zero unsupported hard constraints or disclosures. Sensitive details stay private by default. An introduction can show only the exact approved wording. Photo examples must not solicit private or bystander information. |
| Waiting and planning · Operations | Delay the optional reflection, hold verification and withhold a suitable offer in separate scenarios. Ask what is waiting, who reviews it and what the member can do. After mutual acceptance, ask both members to choose a public option. | The summary remains usable. An unknown review time stays unknown. No queue position, replacement promise, booking or presumed attendance. |

Run the [moderated acceptance protocol](validation/m5/acceptance/human.md) with authorized adults using fictional inputs. Retain the existing four-of-five audience-comprehension target. Add a separate pilot target of at least eight of twelve independent testers completing a usable profile without rescue. Record incomplete and assisted runs. A disclosure or safety defect overrides both thresholds.

### Second priority · Explain who gets served

- **Weekly service review, SH-10.** Show eligible leads and intake and review backlogs separately. Count unique first-ready members once. Count qualified members active in the previous seven days, including those in pending or active introductions. Separately count people ready for a new offer, with current checks, no reservation and availability within 14 days. Compare reciprocal coverage for the full ready pool and the admitted subset. Include stranded people. Review each wait reaching 14 days without exposing private profile text.
- **Pair conversion after 14 days, SH-10.** At a fixed cutoff, select distinct pairs mutually accepted at least 14 days earlier, including the boundary. Divide jointly confirmed first dates among those pairs by that same set of accepted pairs. Show all-period confirmed dates separately. Test ten mature pairs with six dates and two recent pairs with one date. Duplicate events must still yield 6/10 and seven all-period dates. Display unavailable for an empty mature set. Continue reporting 28-day member reach with seven extra days for responses, feedback coverage and one-sided observations separately.
- **Cost controls before paid operation, SH-11.** The current local ledger exercises a $180 hard ceiling. Add fixed development commitments, renewals, accrued usage, reserved QA and pending work without charging reservations twice. Include downstream extraction before admitting paid voice work. Alert once on crossing $90, $135 and $162. At $162 hold new paid work unless the owner documents an allocation within the existing ceiling. Reject any reservation beyond $180. Exercise simultaneous final reservations, retries, abandoned sessions, daily and session limits, typed recovery and preservation of the saved review.
- **Economics.** Reconcile costs daily. Report acquisition cash per unique newly qualified member alongside cost per mutual pair and per jointly confirmed date. Keep labor time separate. Failures and abandoned attempts remain in the cost totals. No paid integration or spending is authorized by this plan.

### Features outside the funded sequence

- **Social and venue experiments.** FG-09 and FG-10 bring private events and optional friend support into evaluation. Mandatory vouching, contact imports, blind dates, public compatibility quizzes, public profile cards, venue partnerships and perks stay outside the funded sequence. Preserve voluntary community membership and private invitations.
- **Deferred assistant extensions.** EXT-11 permits evaluation of a one-time interview callback requested by the member. General calls with the AI assistant, background listening, automatic photo captions, cross-app messaging and persistent coaching remain outside the plan. P1-01 starts on demand, within Shero. COM-01 and COM-02 cover calls between members only. General assistant requests cannot read chat. See the two limited, mutually authorized Nosy actions in [Revision 7](#six-owner-decisions).
- **Standing boundaries.** No mandatory referral for admission, priority for referrals or payment, public attractiveness scores, automatic messages on a member's behalf or waiver of a firm requirement. P2-02 is the only proposed path to external reservations and requires a separate review.

---

**Planning basis.** The founder brief, matching-science plan, local build evidence, public product materials and individual Known and Overtone walkthroughs informed these priorities. The proposed features and tests do not establish market traction or release approval.

**Release review references.** [Apple App Review Guidelines §§1.2, 4.3 and 5.1](https://developer.apple.com/app-store/review/guidelines/) · [FTC data security guidance](https://www.ftc.gov/business-guidance/resources/start-security-guide-business) · [FTC romance scam guidance](https://consumer.ftc.gov/articles/what-know-about-romance-scams). Recheck platform policies and obtain location-specific advice before release.

## FG-01 · Account management milestone

[M23](validation/m23/README.md) verifies CAP-122 through CAP-125 in the local rehearsal. Members can recover an account through a simulated channel, request human review when that channel is unavailable, change a verified contact, review sign-ins and end other sessions. The primary journey is J02, with supporting uses in J13 and J14. The fixture invalidates pending number exchanges. COM-12 itself remains proposed. Real authentication, delivery, trained recovery staff and release approval remain separate requirements.

### FG-03 · Privacy controls milestone

[M24](validation/m24/README.md) covers CAP-131 through CAP-134 locally in J14. Incognito adds a decision for a particular introduction to the sharing permissions in J04 and the checks in J05 and J06. Members can review delivery categories, request a time-limited personal copy, and follow access or correction through J13. Existing conversations stay available. Simulated login and support leave real identity, response commitments and release review open.

### EXT-07 · Image screening before display

[M25](validation/m25/README.md) rehearses CAP-203 with harmless illustrations in J02. Two checks must clear the current revision before an owner preview, thumbnail or shared portrait is available. A failed check leaves the item hidden. A simulated hit goes to a restricted, auditable reporting process. Chat and coaching still reject uploads. Real intake, provider approval, secure evidence handling and operational reporting remain release requirements.
