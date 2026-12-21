# Shero | Screens, states and interaction copy

**Mobile web design brief · 19 December 2026 · Proposed English pilot**

The first prototype should answer one question without help from its creator. Can someone finish an interview on a crowded bus, keep a detail private, close the app while the report runs and come back knowing exactly what happens next?

Use the [product description](Shero_Product_Description.md) for meaning, the [technical contract](Shero_Technical_Blueprint.md) for authority and the [acceptance cases](Shero_Acceptance_Tests.md) for proof. These are original interface directions for Shero. Do not import the competitor’s screenshots, names, audio or personal data.

## 1. Visual and interaction principles

- **Identity.** Warm paper background, dark ink, one orange orb and a restrained line illustration where it helps explain a step. Reserve large type for the question or decision. A serif heading and a legible sans serif body suit the conversational tone.
- **Starting tokens.** Paper `#FAF7F2`, ink `#191714`, secondary text `#61584F`, accent `#ED553B`, dark action `#22201D` with white text. Use the accent for illustration. Check contrast and focus states in the rendered build. Errors and private labels need words and symbols as well as color.
- **Layout.** One fluid column, up to 560 px wide for intake, 680 px for reading. Start with 20 px side padding, 18 px body, 1.5 line height and at least 44 px action targets. Respect safe areas and the open keyboard. Avoid full-desktop-width mobile buttons.
- **Motion.** Show a still orb when idle, a mild pulse during capture and a text label for every state. Honor reduced motion. No progress animation driven by a timer masquerading as completed work.
- **Navigation.** Persistent Home, About me and Help after admission. The orb opens a dialog, never the microphone directly. Voice capture requires an explicit action. One prominent next action per state, with an equally discoverable text alternative during an interview.
- **Accessibility.** Use native labels, landmarks and controls. Announce committed state changes once. Keep keyboard focus through transitions. Never make scrolling, voice, a gesture or a precise timeout the only way to approve or correct information.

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
| S10 · `/connection` | Private chat after two yeses, optional opener, plan and close. | Explain neutral closure. Do not expose another member’s reason, read status or private feedback. |
| S11 · `/check-in` | Ask whether they met before asking about another date. Offer a private update preview. | Support rescheduling, skip, unsure, no change and a separate immediate safety action. |
| S12 · `/me` and `/help` | Profile, privacy, Safety Center, blocked accounts, report a bug, support hours, pause, sign out and account deletion. | Explain each consequence before a destructive action. Reports stay available after closure. |

**Build boundary.** M1 delivers S01–S05, the text path, a limited S07 and working core help/privacy actions. Show a clear local rehearsal banner. Place unimplemented actions outside the visible UI. A seeded read-only wait state can demonstrate Home. M2 completes multimodal intake and S06, S08 and account controls. M3–M5 complete the remaining journeys and operator tooling. No one can enroll in a live service during these rehearsals.

## 3. Four moments to prototype carefully

### A. A short conversation that can recover

**Opening** — “I'm Shero, your AI matchmaker. Most of the questions are about what matters to you now. Allow about eight minutes. You can stop, skip or type.”

**Topic** — Your week  
**Prompt** — “What would a good ordinary weekend look like?”  
**Controls** — Talk, Type, Skip, Pause, Finish, Help

Show one light topic cue. Keep the current prompt visible as captions settle. Submit naturally after a completed spoken turn, with a manual alternative. Never submit a partial transcript in the background. After the first miss say “I missed that. Try again or type your answer.” After the second, open text input with the original question. Offer voice again on request.

When core topics finish, lead with **Review now**. An optional secondary action reads **Go deeper · up to 5 minutes**. Keep any history prompt behind a one-sentence reminder that the topic is optional. A skipped answer stays skipped.

### B. The instant review and the private report

Use a returning member’s saved choices to populate the page. New suggestions start unconfirmed with sharing and matching off. Provide four labeled sections.

| Label | Example | Action |
|---|---|---|
| What I heard | “I run on Saturdays.” | Check source, correct or discard. Distinguish a quote from a paraphrase. |
| What I'll use to look | “Up to 30 minutes of travel.” | Confirm the value, strength and permitted use. |
| What another person may see | “I enjoy weekend runs.” | Inspect the exact wording and approve it independently. |
| What stays private | A reflection on planning or a private requirement. | Show whether it is excluded from search or used privately for matching. |

At Finish, offer **Prepare a private reflection** as a separate unchecked option. Unlike the instantly available review, this has its own status. On the review screen, place its progress below the next useful action. Photography and quick taps remain accessible without approval of a report.

| State | Example copy | Action |
|---|---|---|
| Queued or running | “Your answers are saved.” Then name the actual stage. | Keep reviewing, add photos, go Home or request a neutral ready alert. |
| Still running after 90 seconds | “This is taking longer than expected. Your review is ready and you can leave.” | Return Home. No false ETA or duplicate job. |
| Failed or timed out at 180 seconds | “We couldn't finish your reflection. Your saved answers are still here.” | Retry or continue without the report. |
| Ready | “Your private reflection is ready.” | Open, edit or delete. No approval is implied by reading. |
| Source changed | “Your previous reflection used an answer you changed.” | Show only current, permitted content and current processing status. |

### C. An edit without surprises

A member says, “Make that 20 minutes and keep my route private.” Present the proposed changes as separate rows, each selectable, with the previous value and the affected output. Clarify which fact is meant before presenting an ambiguous change.

- **Travel** — 30 minutes → 20 minutes. Used to find introductions. Hidden from other members.
- **Route** — Remove from the visible portrait. Keep the general activity only. Offer Forget separately.
- **Effect** — An existing proposal may need to close for a fresh review. Unrelated answers stay as they were.

Offer **Confirm selected changes**, **Revise** and **Cancel**. A concurrent edit requires a fresh preview. Direct permission withdrawal remains available if AI editing fails. A report-only edit cannot change who qualifies.

### D. Waiting with a reason

If a review is scheduled, show its real local date. “Your profile is ready. We'll check again on Thursday. You can update your availability or take a break.” If no date is scheduled, say so. Do not show a fabricated queue position, the size of a sensitive group or a guaranteed match time.

At a useful moment, explain the value of notifications before requesting permission. “Would you like a discreet alert when an introduction needs your answer?” A refusal leaves an in-app reminder. Never expose a name, date outcome or community on the lock screen.

## 4. Operator surfaces

- **Review queue.** Readiness age, eligible pair, approved reasons, both previews and revalidation status. Hold or approve. Hide raw transcript, private report, personal chat and unrelated identity evidence.
- **Member assistance.** Expose only necessary access and recovery state. Show control consequences, pending deletion tasks and neutral error codes. Never impersonate a member to approve a change.
- **Safety desk.** Assigned cases, relevant submitted evidence, coverage status, response deadlines, appeal and pause-new-offers control. Keep this separate from bug reports.
- **Operations.** Aggregated conversion, delays, missed speech, recovery, unserved members, cost, coverage and unknown outcomes. Suppress identifying small breakdowns. Show simulated data as such.

## 5. Design acceptance

Review at 320, 390 and 768 px and a wide desktop viewport. Repeat at 200% zoom with keyboard-only controls, voice denied, slow worker, reduced motion and screen-reader status announcements. Test a long name, a long topic, a resumed draft and an expiring proposal. Capture only fictional evidence. A prototype passes when another person can explain what was saved, what can be seen, how to change it and what comes next.

## FG-01 · Returning to an account

From **Recover account**, show the same request confirmation for available and unavailable accounts. Offer a human review route if the member cannot use their usual contact. Explain what happens to other devices before redemption. An expired or interrupted check offers a fresh start.

Under **About me → Sign-in and devices**, distinguish this device from the others. Ask for confirmation before ending another session. Keep contacts masked, explain both verification steps and show a receipt. Let the member report unfamiliar activity from history without including previous messages or contact details. [M23 screens](validation/m23/index.html) use simulated inboxes and explicitly state the limits of human review.

### FG-03 · Managing privacy in S12

From **About me → Privacy controls**, explain who can receive a card before changing visibility. Show each held introduction separately with the eligible wording, photos and possible shared context. Offer approval and withdrawal. A card decision never means agreement to meet. Explain open offers, existing chats and the limits of recalling a previous copy.

Use disclosure history for delivered categories and time. Keep viewing and peer activity private. In **Download my data**, show scope, time limit, queue, wrong-account recovery and second verification before download. Under **Privacy requests**, keep the status, due time and private response available on return. Route changes back to the member’s own editor or contact checks.
