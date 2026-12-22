# What a member can see and control

**Shero mobile research · 21 December 2026 · US focus, DC pilot**

[Interactive study](index.html) · [Implementation brief](README.md) · [Current experience spec](../Shero_Experience_Spec.md)

## The most useful competitive difference

A member says “I run on Saturdays.” She wants Shero to consider it, but she wants a prospective date to see only “I enjoy weekend runs.” Can she predict the exact words, see how a reason might be phrased, and change her mind without taking herself out of matching by accident?

**Make that a one-screen question.** [Overtone’s terms, §3.2](https://overto.ne/terms) separate reviewing its generated insights from preapproving each introduction. [Meta](https://about.fb.com/news/2026/12/build-your-facebook-dating-profile-with-instagram/) puts editable memory in Dating Settings. [Known’s release notes](https://known.com/updates) bring answers and corrections closer to the profile. Shero can bring the original statement, private use, approved line and possible joint statement into the same sequence. Existing [wording rules](../../../packages/domain/reasons.ts), [review](../../../apps/web/app/review.tsx) and [portrait preview](../../../apps/web/app/review-summary.tsx) already supply most of it.

This is a testable design advantage. No evidence here establishes that Shero is first, that another product lacks an undocumented control, or that this will improve dates.

### How to read the evidence

We compared 13 products by the decisions a member makes. Four offer guided matching, four are larger platforms, three manage cadence or dates, and two represent human service expectations in DC. We inspected 36 US iPhone promotional panels across six listings, product and help pages, selected user reviews and two research sources. Panel numbers count from the start of each publisher’s iPhone gallery at review time. Artwork, enlarged callouts and store layouts may differ from the installed UI. Links lead to the publishers, with no competitor imagery bundled.

There were no competitor accounts, purchases, live interviews or internal funnels. Availability varies by market and cohort. Descriptions and terms show intended behavior. Store reviews supply questions for testing. The landing pages for DC providers establish their offers, without establishing active pool size or quality. This extends the [market guide](../Shero_Market_Research_and_Engineering_Guide.md) with interface decisions.

## 1 · Guided matching

| Rival and evidence | Observable pattern | Decision for Shero |
|---|---|---|
| **Overtone** · [NYC launch and voice approach](https://overto.ne/) · [review and disclosure](https://overto.ne/terms) | One interview builds editable insights, then a single explained introduction. Its terms distinguish insights from individual generated introductions. | Let members review one exact line before it leaves their private notes. Display the conditional shared reason separately. At proposal time show the actual card the other person receives. Keep typing equal to simulated speech. |
| **Known** · [process](https://known.com/readme) · [specific app updates](https://known.com/updates) | Mutual interest leads to a planned date. Its notes describe inline answers, retaining position after backing out, time conflicts, waiting for venue confirmation and avoiding repeated questions. | Preserve the member’s place when correcting. If there is no shared window, show what can change privately. Keep a date suggestion visually distinct from an agreement. Never imply a reservation. |
| **Amata** · [flow](https://www.amata.ai/how-it-works/) · [FAQ](https://www.amata.ai/faq/) | Its service explains when both people agree, when a venue gets booked, and when to check details. A separate NYC service offers a named human matchmaker. | Use specific verbs for who did what. “A reviewer checked both profiles” only after that fact exists. Give “Agree to this plan” its own step after mutual interest. |
| **Keeper** · [methodology and interactive stages](https://www.keeper.ai/methodology) | Questionnaire and photo preferences feed a staged search with expert review and one match. Its explainer lets readers inspect stages. | Let people inspect one applied preference from a proposal. Avoid displaying inferred attractiveness, candidate counts or a probability of romantic success. Keep the person ahead of the methodology. |

## 2 · Larger platforms

| Rival and evidence | Observable pattern | Decision for Shero |
|---|---|---|
| **Facebook Dating** · [December announcement](https://about.fb.com/news/2026/12/build-your-facebook-dating-profile-with-instagram/) · [quiz illustration](https://about.fb.com/wp-content/uploads/2026/12/02_Quizzes.jpg) | Suggested interests, separate profile controls, an explicit quiz submit and an acknowledgement of saved memory. It describes voice as forthcoming in that announcement. | After saving a correction say what changed, who can see it and where to revisit it. Do not infer permission from an answer, a quiz or viewing a reflection. |
| **Hinge** · [conversation cues](https://help.hinge.co/hc/en-us/articles/46735258688659-What-are-Convo-Starters) · [We Met](https://help.hinge.co/hc/en-us/articles/360010692913-What-is-We-Met) · [past-match reporting test](https://help.hinge.co/hc/en-us/articles/47066375568787-How-do-I-Report-Someone-After-We-ve-Unmatched) | Public details can prompt a conversation. A private check-in separates meeting from interest in another date. A limited regional test supports reports from past matches. | Keep one current shared detail by the empty composer. Leave authorship to the member. Ask attendance first, separate intent and actual return, and surface reporting outside the questionnaire even after closure. |
| **Bumble** · [first messages](https://support.bumble.com/hc/en-us/articles/36679912947229-How-conversations-start-on-Bumble) · [Dates pilot](https://support.bumble.com/hc/en-us/articles/34865026348701-Using-Dates-powered-by-Bee) · [plan sharing](https://support.bumble.com/hc/en-us/articles/32668227103645-Sharing-your-date-plans) | One opening message each before full chat in its described experience. Bee’s indexed help article describes invited NYC testing. The plan-sharing article describes updating an existing link and also marks the feature temporarily unavailable. | Give either person an obvious first move once connected. Avoid an extra reply gate or another countdown. Keep external sharing absent locally. If built later, invalidate old shares on changes per Shero’s contract. |
| **Tinder** · [photo-based suggestions](https://www.help.tinder.com/hc/en-us/articles/33703773897357-Photo-Based-Suggestions) | Suggestions can seed profile details. The person can skip the scan and decide which content to include. | A verified photo may still be private. Label “Checked” and “Visible in introductions” separately, offer the exact lead preview, and keep simulated verification clear. No camera-roll inference. |

## 3 · Cadence and real-world logistics

| Rival and evidence | Observable pattern | Decision for Shero |
|---|---|---|
| **Coffee Meets Bagel** · [Suggested](https://coffeemeetsbagel.zendesk.com/hc/en-us/articles/31212045572371-How-does-Suggested-work) | Noon provides a predictable time for the next curated batch. | Use the next confirmed DC review as the return cue. A date for a check does not guarantee an introduction. Show a pending or unscheduled state when appropriate. |
| **The League** · [FAQ](https://www.theleague.com/faqs-en/) | A local 5 pm batch and a named destination give a daily routine. Daily volume can vary with plan. | Borrow local-time clarity. Preserve one active introduction. Avoid streaks, paid priority, scarcity counts and pressure to check every day. |
| **Breeze** · [planning and cancellation FAQ](https://breeze.social/faq) | A match commits the pair to date planning. Availability, reconfirmation, replanning and cancellation have explicit conditions, including possible penalties. | Make the consequence of each yes unambiguous. Shero’s first yes is private, two yeses open chat, and a later agreement sets a plan. Show consequences before rescheduling, keep a safe exit and never count an agreement as attendance. |

## 4 · Alternatives competing for the same evening in Washington

| Service and evidence | What the member is buying | Implication for the UI |
|---|---|---|
| **Tawkify** · [Washington DC](https://tawkify.com/matchmaker-near-me/washington-dc) · [FAQ](https://tawkify.com/faq) | A person handles matching, screening, planning and feedback, with an emphasis on discretion. | Show exactly which check happened and what remains unknown. Give members a path to correct a bad introduction. Avoid a general badge implying someone is safe. |
| **It’s Just Lunch DC** · [local offer](https://ijldc.com/) | A matchmaker arranges a low-pressure meeting, including the reservation, and gathers feedback. | Put the shape of the evening first. A public café, an agreed window and a sentence about seating do more work than another assistant message. Clearly distinguish a fictional venue from a real reservation. |

## Six visual references worth opening

These are design readings of the promotional panels. The right column proposes original compositions. Compare against Shero using **Show earlier screen** in the study.

| Gallery | What to look at | Specific transfer |
|---|---|---|
| [Overtone](https://apps.apple.com/us/app/overtone-modern-matchmaking/id6760728627) · 4–6 | Short question above optional cues and waveform, selective emphasis in continuous prose, then portrait and an invitation to read. | Let one serif question occupy the page. Retain a short cue above an open keyboard. On an offer, reveal a person before asking for a decision. |
| [Known](https://apps.apple.com/us/app/known-dating-irl-matchmaking/id6748926392) · 2, 3, 5 | Venue and time dominate one panel. Paired snapshots lead into an explanation in another. A compact plan reappears in chat. | Give the plan a recognizable date and venue row wherever it appears. Read both from the same current revision. |
| [Hinge](https://apps.apple.com/us/app/hinge-dating-app-match-date/id595287172) · 3, 5 | A discrete intent row. A large prompt answer carries over into smaller conversation text. [Voice Notes](https://help.hinge.co/hc/en-us/articles/4412997923475-What-are-Voice-Notes) also shows reversible capture. | Keep an approved line in view when it is useful. Distinguish what someone said, what the two share and a private suggestion. Keep audio recovery on the same question. |
| [Bumble](https://apps.apple.com/us/app/bumble-dating-app-meet-date/id930441707) · 3, 4 | Image and prompt belong to one composition. A check mark reinforces a selected row’s tint. | Place approved words alongside a single generous portrait. For permission rows, add a literal status and shape to color. |
| [Breeze](https://apps.apple.com/us/app/breeze-no-chat-dating-app/id1478108023) · 2, 6 | An invitation foregrounds the event. Time rows map two people to availability marks. | Show only shared possibilities. A missing common time must never identify who ruled out a slot. |
| [Coffee Meets Bagel](https://apps.apple.com/us/app/coffee-meets-bagel-dating-app/id6502307144) · 4, 5 | Grouped values and behavioral stats, then the liked detail attached to a chat bubble. | Carry a current, explicitly shared detail into an empty chat. Leave reply rates, rankings and badges out. |

## Friction to test

These purposively selected anecdotes can reflect older versions and conflicting expectations. They establish neither frequency nor current product rules.

- [Known reviewers](https://apps.apple.com/us/app/known-dating-irl-matchmaking/id6748926392?see-all=reviews) describe enjoying the interview, uncertainty after investing effort, friction inviting others, and wanting a say in the plan. Ask a new member what they received immediately, what happens next and whether they can choose a different meeting.
- [Breeze reviewers and a developer response](https://apps.apple.com/us/app/breeze-no-chat-dating-app/id1478108023?see-all=reviews) show that enthusiasm about getting offline can coexist with disagreement about late rescheduling. Give two people an agreed plan and change it. Ask each what is still valid.
- [Coffee Meets Bagel reviews](https://apps.apple.com/us/app/coffee-meets-bagel-dating-app/id6502307144?see-all=reviews) express different impressions of profile effort and relevance. Test whether someone can name one concrete, approved reason without relying on a percentage.
- [Overtone’s early reviews](https://apps.apple.com/us/app/overtone-modern-matchmaking/id6760728627?platform=iphone&see-all=reviews) include optimism before an introduction. Separate “I liked the interview” from “I met someone” when judging the design.

### What independent evidence supports

[Pronk and Denissen’s three studies](https://journals.sagepub.com/doi/full/10.1177/1948550619866189) found declining acceptance as people reviewed more options. They do not establish an optimal batch size or a benefit to long waits. Keep the single introduction, then measure whether people understand a wait and can leave freely.

[Pew’s US survey, published in 2023](https://www.pewresearch.org/short-reads/2023/02/02/key-findings-about-online-dating-in-the-u-s/) found that 30% of people who had used online dating reported continued unwanted contact. This historical US figure cannot estimate risk in the DC pilot. It is a reason to give reporting after closure a real usability task.

**The decision to validate** is whether members can explain their own permissions, the status of their introduction and the commitment they are making. A higher yes rate alone would be ambiguous.
