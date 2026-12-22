# Shero · A private review before a personal introduction

**Mobile design brief · 21 December 2026 · Washington, DC**

[Try the eight screens](index.html) · [Read the 13-rival comparison](RIVALS.md) · [Review the inspection and checks](CHECKS.md)

**Start with the words another person can see.** The member should be able to look at “I run on Saturdays,” approve “I enjoy weekend runs,” and see that the day stayed private. They should also be able to leave both permissions off. Make that distinction visible in the first minute after the interview.

The chosen direction is an editorial refinement of Shero’s paper, ink and orange orb. Private review and exact sharing preview lead the implementation. The specific typography, pine accent, navigation placement, artwork and copy are proposals for testing.

## One place to ask Shero

[Try Ask Shero across all 15 journeys](assistant/index.html) · [Walkthrough and browser checks](assistant/README.md) · [Latest design decision](assistant/review/DECISION.md) · [Compare drafts and decisions](assistant/review/decision.html) · [Earlier LLM Engine review](assistant/review/FOLLOW_UP.md)

**Product direction · 22 December 2026.** Offer a single assistant across the member experience. Let people ask for the outcome in their own words. Shero finds the right task and brings the answer, draft or decision to them. The eight screens below illustrate the content for those tasks. They predate this direction and do not implement AI routing.

Keep the orange orb and a short **Ask Shero** field within reach. Start with text. Voice starts only when invited. Reuse the current, permitted context, name it clearly and keep the person’s place if they switch tasks. Ask a short question only when the answer would change the result. Keep direct actions for people who prefer them, especially **Cancel**, **Edit**, **Stop sharing**, **Block**, **Report** and **Help**.

| What someone asks | What appears in place | What the person still decides |
|---|---|---|
| “What would someone see about my running?” | If private, lead with “Nothing about running is shared.” Show any eligible sentence separately as a suggestion. For an approved line show the exact wording, audience and expiry. Show matching status separately. | They may leave it private or approve the displayed wording. Matching stays unchanged. |
| “Make my travel limit 20 minutes.” | Show the old and proposed limits together. Explain the effect on private matching. | Confirm the correction and separately decide whether to use the new limit for matching. |
| “Why this introduction?” | Explain only reasons visible on the current card. Say when the card cannot answer the question. | The member decides whether to respond. Private messages and the other person’s interview stay outside the assistant. |
| “When will I hear back?” | Show the real search status and the next review date if one exists. If something needs attention, surface that single action. | Keep waiting, renew readiness or pause. A question changes nothing. |

**First acceptance test.** With one unambiguous running detail, ask the first question from Home. Expect the answer in one response with zero menu taps, zero clarifying questions and zero writes. If the person elects to share, present one explicit approval bound to the exact wording and its scope. On success, confirm what changed and what stayed private. On cancellation, timeout or a stale preview, reconcile with the service before offering another decision. Do not replay approval. With the assistant unavailable, the existing review, withdrawal and safety actions must still work.

Use the [Ask Shero contract](../Shero_Technical_Blueprint.md#p1-01-ask-shero) as the starting point. Keep the assistant read-only. The app opens the relevant authorized view and submits confirmed decisions through existing controls. The assistant does not need private source material to answer a visibility question. Track menu taps, extra turns, mistaken disclosure predictions and unintended changes together. Keep raw questions and answers out of analytics.

**S04 design reviews** · [First build](s04-review/index.html) · [Four refinements](s04-review/follow-up.html) · [Physical Fold7 comparison](s04-review/fold7.html) · [All four test targets](../validation/s04-follow-up/index.html)

![Proposed member views for private review, an introduction and a scheduled review](preview.png)

## Try it in three minutes

Open [the local study](index.html). No login, microphone or server is needed. On a phone use the screen selector and scroll past the sample to see the notes. On desktop the notes are beside the phone. **Show earlier screen** opens an archived Shero capture. These are independent, fictional examples. Reload or use **Reset examples** to start over.

1. **[Private review](index.html#review)** → **View portrait**. Nothing is approved. Return, preview the running line and approve just that wording. Look again. Matching remains off. Turn on matching separately and read the possible shared reason. Stop sharing and check the portrait again.
2. **[Private review](index.html#review)** → **Correct travel time**. Replace 30 minutes with 20. The new value needs its own matching confirmation and never appears in the portrait. Also try **Simulate an outdated preview** in the study notes during a wording preview.
3. **[Home](index.html#home)** → switch between scheduled, held and pending reviews in the notes. **[Introduction](index.html#offer)** → open **What Theo sees**, then the private checks. Try a yes and withdraw. **[Date plan](index.html#plan)** starts from a separate connection with two yeses.

## First implementation session · S04 / J04

**Build one complete change inside the existing review.** Keep the current routes, service decisions, accessibility behavior and permission records. The isolated study illustrates transitions with fixed strings. Its local state must never decide what is safe to reveal in the app.

![Running in private matching, exact wording approval, then the permitted portrait](permissions.png)

### What changes on the screen

- **Start with the decision.** The [recorded review](../validation/m21/mobile/android-review.png) presents two recap links and six other destinations before the detailed choices. Keep the short recap as an index for multiple details. Put the next unresolved essential first, with the other details immediately reachable. Move photos, communities and optional report status below the current task. A report outage cannot delay review.
- **Keep the source next to its uses.** For the selected fact show the exact source, clearly labeled paraphrase if needed, correction, and two independently readable rows. Use “Matching · Off” and “In my portrait · Off”. If a line is proposed, distinguish it with “Suggested wording · Not shared”. Private-only facts get a reason in plain English and no share action. Keep requirements, source history, separate end dates, revoke and forget accessible. Never preselect a new permission.
- **Make the safest action the easiest.** The dark button opens a read-only preview. It does not authorize anything. Keep the current portrait one tap away at the top. Approval is a second explicit decision with **Cancel** beside it. Show the reviewer and potential recipient, exact caption, any eligible joint reason or difference, and consequences for an open introduction. Keep the word “may” for conditional outcomes.
- **Return to the same detail.** After the server confirms, announce once what changed and what stayed the same. For example, “Wording approved. Matching is still off.” Restore focus to the initiating control or its replacement. Refresh the audience summary and the portrait. On exit from an unsaved preview, make no change.
- **Keep three views distinct.** “What I heard” includes private evidence. “View portrait” contains the current approved words and photos. “What they see” on a particular introduction uses that introduction’s actual outgoing card, including permitted joint wording. Someone else’s private explanation is outside all three.

### Four combinations to support

The table assumes a current, confirmed running detail eligible for both uses. Availability of an action still comes from the service.

| Matching | Portrait | What the member should understand | May support a joint reason? |
|---|---|---|---|
| Off | Off | I can keep this fact for myself. There is no line in my portrait. | No |
| On | Off | Shero may consider it privately. The other person cannot see it. | No |
| Off | On | My approved sentence can appear. It has no matching weight. | No |
| On | On | Shero can use it and show the approved sentence. | Only if both people independently permit a supported reason and the introduction passes review. |

A travel limit has no shareable wording. A verified photo still needs permission. A community needs its own matching and display choices. Do not manufacture a missing button to make every row look alike.

### Code and acceptance order

| Order | Surfaces | Implementation and proof |
|---|---|---|
| 1. Characterize the existing behavior | [Review](../../../apps/web/app/review.tsx) · [summary](../../../apps/web/app/review-summary.tsx) · [audience](../../../apps/web/app/audience.tsx) | Add a two-member fixture for all four combinations, private-only travel, one verified private photo and an uncertain statement. Snapshot the authorized responses before changing layout. Assert that private data is absent from the other member’s payload, DOM and accessible names. |
| 2. Consolidate the selected detail | [Review](../../../apps/web/app/review.tsx) · [memory](../../../apps/web/app/memory.tsx) · [source projection](../../../packages/domain/interview.ts) | Reuse Detail and Correct. Keep existing fact anchors and revision checks. Preserve independent dates, DC day boundaries, optional versus firm requirement, source correction and deletion. Collapsing a row must not save it. |
| 3. Separate preview from commit | [Reason review](../../../apps/web/app/reason-review.tsx) · [reason vocabulary](../../../packages/domain/reasons.ts) · [commands](../../../packages/db/interview.ts) | Share the presentation of a preview. Keep the general confirmation path for valid portrait-only choices. The specialized reason path requires matching. Never switch matching on to make a reason available. Use the existing permitted wording, revision and separate revoke purpose. Test cancel, back, double tap and a dropped response. |
| 4. Verify the recipient’s view | [Portrait and audience](../../../packages/db/portrait.ts) · [pair composition](../../../packages/domain/candidates.ts) · [proposal](../../../apps/web/app/introduction.tsx) | Use the server’s portrait payload for generic preview and the current own card on an offer. Never turn a private recap into an outgoing view by hiding fields with CSS. On stale or uncertain responses hide the old wording, reload the authorized state, then request a fresh choice. No automatic retry of a disclosure. |
| 5. Prove it at phone sizes | [Touch checks](../../../tests/browser/touch-comfort.spec.ts) · [sharing access](../../../tests/browser/sharing-access.spec.ts) · [journey guide](../Shero_Customer_Journeys.md) | Capture both roles before and after revocation, correction, interruption, expiry and refresh. Verify keyboard focus, reading order and 200% text. Preserve intentional scrolling when the keyboard opens. Demonstrate Finish → usable review with the worker stopped. |

**Definition of done for the first change.** With a fictional member, demonstrate all four combinations and prove that approving the caption never exposes the day, route or travel limit. Correct 30 to 20, reconfirm only matching, and find the correction in a later applicable private check. Remove the wording during an open offer. Neither an old tab nor a stale decision may restore it. Pass the related existing tests and the new two-member cases. Run the [project handoff checks](../Shero_Coding_Agent_Handoff.md) for an implementation change.

Suggested focused regression commands for the existing isolated test environment follow. They are for the app implementation session. This study has separate [verification results](CHECKS.md).

```sh
pnpm test:e2e tests/browser/{audience,reason-review,sharing-access,memory,matching-choices,preference-review,source-dates,expired-requirement,touch-comfort,proposal-resume,proposals}.spec.ts
pnpm test:e2e --browser=webkit tests/browser/{audience,reason-review,sharing-access,memory,matching-choices,preference-review,source-dates,expired-requirement,touch-comfort,proposal-resume,proposals}.spec.ts
```

## Next changes in order

| Priority and scene | Product decision | Evidence and acceptance check |
|---|---|---|
| 2 · [Introduction](index.html#offer) | Lead with an approved portrait, a human detail and one distinct reason. Show any second reason or difference without repetition. Keep deadline, mutuality, **Pass**, **I’d like to meet**, **Block**, **Report** and error flag easy to reach. Confirm the effect of each action. | [Earlier offer](../validation/m21/mobile/iphone-webkit-proposal.png) · [renderer](../../../apps/web/app/introductions.tsx). Secondary images need labeled controls and a full view. Never crop an approved photo in a way the owner has not previewed. A stale check hides details. A yes alone never opens chat. Preserve neutral closure and reporting afterward. |
| 3 · [Home](index.html#home) | Let the real situation own the title. Preserve an active connection or offer and coverage notices first. For idle search, distinguish pause, readiness renewal, sharing hold, pending review, scheduled check and no date. | [Hold](../validation/m21/mobile/android-looking.png) · [wait](../validation/m21/mobile/android-wait.png) · [Home](../../../apps/web/app/account.tsx) · [reason notice](../../../apps/web/app/search-setup.tsx). Never display a speculative date. “Keep my choices” does not grant permission. Preserve readiness expiry, the separate report state and an actual pause action. |
| 4 · [Welcome](index.html#welcome) and [interview](index.html#interview) | Start with time, mode, human review and what the member gets. Keep the current question close to the composer. Retain an explicit unsent draft and offer a text recovery path from every simulated voice failure. | [Keyboard](../validation/m21/mobile/android-keyboard.png) · [conversation](../../../apps/web/app/conversation.tsx) · [focus helper](../../../apps/web/app/shared.tsx). Preserve consent, the 500-character limit, offline reconciliation, optional reflection, pause, skip and finish rules. Keep fictional-only wording and first action visible at 320 × 568. |
| 5 · [Reflection](index.html#report) | Open with evidence, a tentative observation and a question. Longer sections belong to readers who choose them. | [Existing opening](../validation/m20/cover/opening.png) · [report](../../../apps/web/app/reflection.tsx). Keep full source correction, edit, remove, delete and retry. At 90 seconds explain delay, at 180 offer recovery. Changing a report never changes search. |
| 6 · [Plan](index.html#plan) and [check-in](index.html#check) | Put the current plan’s date, time, place and status where both can recognize it. Provide a separate, optional attendance question. | [Plan](../validation/m21/mobile/android-plan.png) · [meetings](../../../apps/web/app/meetings.tsx) · [chat](../../../apps/web/app/chat.tsx). Chat stays member-authored. Changing availability clears the old plan and reminders only after confirmation. Show no private calendars. Never infer attendance, another date or changed preferences. |

## Design context

**Members.** Invited adults in the DC pilot seeking commitment. They may be on transit, interrupted mid-answer, reading alone or deciding whether a first date feels right. Write with warmth, precision and discretion. Make a choice easy to revise without asking someone to reveal more.

**Identity.** Keep the lowercase wordmark, orange orbital letter, existing encounter illustration, warm paper and dark action. Use ink and type for decisions. The prototype adds a small pine-colored source note and one local illustration for waiting. The sunset has no status meaning. A real introduction must only show approved member content. Theo and the landscape are fictional design assets.

| Element | Starting specification |
|---|---|
| Type | Trial [Baskervville and Hanken Grotesk](assets/README.md). Book-like 36/39 px heading, 25/29 section, italic 27/33 source and 18/26 body at default size. Use rem, reflow and legible fallback. First compare the same layout in Shero’s existing fonts to isolate the typography decision. |
| Color | Paper #FAF7F2, ink #191714, secondary #61584F, dark action #22201D, rust #953A24. Orange #ED553B is illustration only. Pine #214E44 on mist #ECEFE7 marks private source material with an explicit text label. Use #8B8074 where a control needs a visible boundary. |
| Geometry | One 560 px maximum working column, 680 for long reading. Start with 20–22 px gutters, 12 px between adjacent decisions, 16–24 px between groups. One open detail at a time, no repeated panel around each sentence. Respect both horizontal safe areas and the bottom inset. |
| Touch and navigation | 44 px general target, 52 px and 12 px clearance for protected controls. Test Home, About me and Help at the bottom with labels. The study uses the header for Safety. Keep the app’s Talk to Shero entry accessible during integration. The orb can open a dialog, never a microphone. |
| Motion and feedback | 140 ms control feedback, up to 210 ms for a 4 px reading transition. Disable transition under reduced motion. No fake listening, loading progress or urgency animation. Saving permissions waits for the response. Announce the result once. |
| Small and wide screens | At 320 px, stack actions as needed. Reserve space for the keyboard and confirmation controls. At 749 px keep the reading order, detail focus and draft through refolding. Validate 200% text and forced colors. Never require swiping or hovering. |

## How to tell if it helped

Run a small moderated comparison of the existing and proposed flow with fictional details and counterbalanced order. Recruit across typing, assisted navigation and interruption needs. Five or six sessions can reveal problems for revision. They cannot establish population effects.

1. “Use running to find someone. Keep it out of your introduction. What will the other person see?”
2. “Let someone see that you like weekend runs without revealing Saturday. Where can you check the exact line? Now take it back.”
3. “Change your travel limit to 20 minutes. What changed immediately? What still needs your approval?”
4. “Can you receive an introduction today? When will someone look again? Does that promise a match?”
5. “You said yes. Is a date set? Change the plan, then show where you could report a concern after closing the connection.”

Record unassisted completion, incorrect disclosure predictions, time to locate the portrait, mistaken assumptions about agreement and recovery after interruption. **Any unintended disclosure or silent grant blocks rollout of the change.** Redesign if people can finish by tapping through but cannot explain the outcome. Keep raw answers, personal details, screenshots of real members and message content out of analytics. Track the existing 90th-percentile two-second review target separately from the product outcome of a mutually wanted second meeting among all ready entrants within 28 days.

## Original S04 handoff

> Read this brief, the [experience spec](../Shero_Experience_Spec.md), J04 in the [journey guide](../Shero_Customer_Journeys.md), the [acceptance tests](../Shero_Acceptance_Tests.md) and current source. Implement the private review and exact sharing preview first. Reuse the current permission model and decision checks. Keep the rehearsal banner and all recovery and safety paths. Show before and after at phone size, demonstrate the four combinations and a stale preview, and record actual results and remaining human checks. Treat the other screens as the design backlog.

The prototype does not implement enrollment, actual speech, backend persistence, the complete report, account management, external sharing, booking or safety intake. The app code, live data, workbook and milestone records were left alone.
