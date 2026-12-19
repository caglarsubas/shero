# Shero | Your own AI matchmaker

**Product description · Revision 2 · 19 December 2026**

> **Talk for about eight minutes, or type. See what Shero understood right away. Choose what you share and meet one person at a time.**

Shero is a personal AI matchmaking service for adults seeking a committed relationship. A member talks or types about their life, what they want and what would make meeting someone worthwhile. Shero turns that conversation into a profile the member can correct, searches for someone who is also interested and available, and explains the proposed introduction to each person privately.

If both people say yes, Shero helps them make a plan and steps out of the conversation. Afterward, it asks each person whether they met, how it felt and whether anything should change. A member can act on a suggestion, correct it or leave everything as it was.

**The product is successful when two people who might otherwise have missed each other meet and independently want to meet again.** If they decide to keep seeing each other, Shero makes it easy to leave.

*This is a greenfield product definition. Times are design targets, examples are fictional and behaviors describe the proposed service. The [roadmap](Shero_Product_Roadmap.md) sets the release conditions. The [implementation brief](Shero_Coding_Agent_Handoff.md) is the starting point for Codex.*

**Explore the product**

[1 · Purpose](#1-the-problem-shero-takes-on) · [2 · Emma and Ryan](#2-one-introduction-seen-from-both-sides) · [3 · Member controls](#3-what-members-see-and-control) · [4 · The interview](#4-how-shero-comes-to-understand-someone) · [5 · Memory and consent](#5-what-shero-remembers-and-what-it-may-reveal)

[6 · Matching](#6-how-shero-chooses-an-introduction) · [7 · The introduction](#7-from-a-private-offer-to-a-real-meeting) · [8 · Feedback](#8-what-happens-after-the-date) · [9 · Trust and safety](#9-trust-safety-and-the-people-behind-shero) · [10 · Product vision](#10-the-first-offer-and-the-longer-term-vision)

## 1. The problem Shero takes on

A person can be clear about wanting a relationship and still struggle to choose whom to meet. A polished profile tells them little about whether a stranger has room for a relationship, would reciprocate their interest or could actually meet. A promising conversation can fade while two people try to coordinate. When a date goes badly, the next search often starts with the same assumptions.

Shero takes responsibility for the work it can reasonably do. Members keep the decisions that require personal judgment.

| What a member needs | What Shero does | What stays with the member |
|---|---|---|
| “Help me put this into words.” | Listens, asks for examples and gives a short, editable reflection. | Deciding what feels true and what stays private. |
| “Find someone who wants the same kind of relationship.” | Checks the requirements and current intentions of both people. | Setting boundaries and deciding how much flexibility to allow. |
| “Tell me why I should give this a chance.” | Explains the proposed pairing with specific facts and meaningful uncertainties. | Deciding whether they feel curious, comfortable or attracted. |
| “Help us get from interest to a plan.” | Offers an opening question, a workable time and public meeting options. | Choosing what to say, whether to meet and where to go. |
| “Help me understand what worked.” | Asks privately about the experience and proposes a specific change when warranted. | Deciding whether to see someone again and whether to change the next search. |

### Who it serves first

The proposed first community consists of adults in Washington, DC who want a committed relationship, prefer a smaller number of considered introductions and could meet someone in the next two weeks. Initial outreach concentrates on ages 28–38. Members state their own identities, who they want to meet and their age preferences. Shero never infers these from names, voices or photos.

A member may be newly single, returning after a break or clear about a few boundaries while uncertain about the rest. Shero should work equally well for someone who likes speaking freely and someone who would rather type.

People looking for a large browsable catalog or many simultaneous conversations will find the service deliberately limited. Someone who needs time away can pause without having to explain why.

### The promise that needs to be earned

Şirin's 19 December walkthrough of Overtone showed how much a personal narrative, clearly marked private details and spoken editing can matter. It also showed how a long interview, failed speech capture and an uncertain wait can undermine that value. The study ends at the waitlist. It says little about the quality of eventual introductions. The [decision record](Shero_Critique_and_Revised_Execution_Plan.md) separates the evidence from our product choices.

Shero should earn trust before the first introduction and make the effect of a correction visible at the next one. A member should be able to ask three questions and receive concrete answers.

- “What did you understand about me?”
- “Why did you choose this person for me, and what did you tell them about me?”
- “What changed because of what I told you last time?”

The answer to the last question may be “Nothing yet. You asked me to leave your preferences as they were.”

## 2. One introduction, seen from both sides

Emma has moved to Washington. She wants a long-term relationship, likes to run on Saturday mornings and values time with her friends. She is tired of opening conversations that never turn into plans.

Ryan also wants a long-term relationship. He enjoys being outside, likes to plan a week ahead and prefers a short first meeting to weeks of messaging. He worries that “spontaneous” means someone might cancel at the last minute.

### What a good interview discovers

> **Emma** — “I like spontaneous people. But I hate it when I'm still waiting on Friday to find out if Saturday is happening.”
>
> **Shero** — “Which part would you like to leave open, the time or what you do together?”
>
> **Emma** — “What we do. I want to know we're actually meeting.”
>
> **Shero** — “Would this sound right? ‘I like agreeing on a time in advance and leaving room to choose what we do.'”

Emma approves that sentence. She also allows Shero to say she enjoys weekend runs. She keeps her usual route and the exact time private.

That distinction changes who is worth considering. A system that recorded only “spontaneous” might have treated Ryan's planning habit as a problem. Shero can now explain where their preferences fit and where a real difference remains.

### What Emma sees

> **Ryan · 33 · Washington, DC**
>
> **Why I thought of Ryan**  
> You both want a long-term relationship and enjoy getting outside on weekends. Ryan likes to settle a time early, which fits what you told me about keeping plans.
>
> **One thing to explore**  
> Ryan enjoys choosing the activity in advance. You like to leave that part open. Would you enjoy taking turns deciding?

### What Ryan sees

> **Emma · 31 · Washington, DC**
>
> **Why I thought of Emma**  
> Emma wants a long-term relationship and enjoys running on weekends. She likes a firm time on the calendar, even when the activity is still open.
>
> **One thing to explore**  
> You like having a plan. Emma enjoys deciding some things on the day. How much planning makes a first meeting feel easy for you?

Each person sees a reason that matters to them. Both people have approved the facts that can appear. Ryan never sees Emma's private explanation about past disappointments. Emma never sees Ryan's worry about cancellations.

### What changes afterward

They both accept. Shero offers a question about their ideal Saturday outdoors. They chat privately, agree on Thursday evening and choose a public place. Later, Shero asks Emma whether they met.

> **Emma** — “Yes. I liked him. I just couldn't hear him over the music.”
>
> **Shero** — “Would you like me to favor quieter places when I suggest a first date?”
>
> **Emma** — “Yes, please.”

Emma sees **Date plans → Prefer somewhere quiet enough to talk**. Her partner preferences stay unchanged. Ryan receives no account of her feedback. Emma decides for herself whether to tell him she would like to meet again.

If Emma requests another plan, Shero can say, “I suggested this café because you asked for somewhere quieter.” If she and Ryan continue seeing each other, she can pause instead. Either way, the service has understood the difference between a good connection and a poor choice of venue.

## 3. What members see and control

Home always shows the member's current situation. There is no feed to clear. A person should know within a few seconds whether Shero needs a decision, is still looking, or has stepped aside.

| Area | What appears there |
|---|---|
| **Home** | Immediate review after the interview, independent report status, missing steps, search status, next review date and pause. While a proposal is open, its decision takes priority. |
| **Talk to Shero** | The orange orb opens voice or text for a question, correction, change of intent or private check-in. Members can switch modes and resume later. |
| **About me** | Confirmed facts, current intent, requirements, preferences, unresolved questions, permission controls and a preview of what another person may see. |
| **My report** | An optional, private reflection. Members can return while it is being prepared, edit by voice or text, correct a misreading, retry safely or delete it. |
| **Current introduction** | The proposed person, approved photos, reasons, uncertainties and decisions. After mutual acceptance, the private conversation and optional plan appear here. |
| **Communities** | A private invitation, the groups a person chose to join, separate use and disclosure choices, and a clear Leave action. |
| **Account and help** | Basics, photos, verification, notification settings, privacy, Safety Center, Report a bug, support, sign out, pause and delete. A safety report is separate from technical feedback. |

### A home screen worth returning to

A new member should be able to answer “What happens next?” even when the pool is empty. Home distinguishes **Finish setup**, **Waiting for admission**, **Ready for review**, **Looking**, **Proposal open**, **Connected** and **Paused**. A report can be ready in any applicable state. Finishing the report never signals that someone is available.

Show a real local review date when one is scheduled. Otherwise explain what must happen next and offer a voluntary capacity update. Never invent a queue position or expose a tiny pool. Ask for notifications when there is a clear benefit, such as leaving while a report finishes or receiving a time-limited proposal. Explain the reason before the device prompt. Declining preserves the whole in-app experience.

### Voice, tone and accessibility

The orange orb is an invitation to speak. It rests silently until activated. The interface distinguishes listening, thinking, speaking, paused and disconnected states with words and visible controls. Members can interrupt, mute, inspect captured text, type, correct an answer or finish. A connection failure preserves confirmed progress and offers a clear way to continue.

Warm illustrations, readable typography and restrained movement give the experience a calm rhythm. Essential actions work with screen readers, keyboard navigation and reduced motion. Status never depends on color or animation alone. Notifications use discreet language such as “You have an update from Shero.”

Shero introduces itself as AI. It asks one clear question at a time, accepts uncertainty and avoids diagnosing people. It can acknowledge disappointment without pretending to know what another person felt. It never uses guilt, countdown pressure or emotional dependence to bring someone back.

## 4. How Shero comes to understand someone

### The first conversation

Before collecting intimate information, Shero explains local availability, the purpose of the interview, the human reviewer's role, AI processing, recording choices and how to withdraw. A minimal waitlist is available when the service cannot realistically introduce someone. People outside the active area can request an invitation without completing the interview.

Aim for **eight active minutes** to cover the essentials. First show a credible estimate and offer **Talk**, **Type** or **Come back later**. One short topic heading, such as “Your week”, stays visible. Ask one question, occasionally reflect an answer and follow a detail that matters. The member can finish a thought without tapping Send after every spoken response. A manual end-of-turn control remains available.

When the essentials are covered, offer **Review now** or **Go deeper for up to five more minutes**. Optional depth explores a story or trade-off the member chose. It never buys a better position in the pool. Someone who finishes early gets a review and a list of any missing essentials. A typed interview has the same decisions and outputs and no countdown.

A failed capture inserts no answer. Keep the last accepted turn, allow correction or retry and offer typing immediately. After two consecutive misses, foreground the keyboard and leave voice available by choice. Switching modes cancels any late response from the old mode. Resume at the unanswered question after a break.

| Topic | Example question | What the answer can clarify |
|---|---|---|
| Present intent | “What would you like dating to lead to at this point in your life?” | Relationship direction, pace and current uncertainty. |
| Ordinary life | “Where would I find you on a good Saturday morning?” | Routines and an ordinary activity the person enjoys. |
| Boundaries | “Which of those would rule someone out, even if everything else felt right?” | A requirement versus a preference. |
| Lived experience | “Think of a time when getting to know someone felt easy. What happened?” | Concrete behavior to explore without assigning a personality label. |
| Plans and values | “What would a partner need to understand about the next few years of your life?” | Important plans such as moving or having children, if volunteered. |
| Practical readiness | “If you met someone interesting, when could you realistically meet?” | Near-term capacity, broad time windows and travel tolerance. |

The member can share an age range, who they want to meet, general location, relationship goals, family plans, lifestyle, values and practical constraints. A member can say “I'm unsure.” Missing information stays unknown. When a requirement depends on an unanswered question, Shero asks for clarification or holds that pairing.

### Boundaries around personal questions

Before optional history, pause briefly. “This next part is optional. You decide what, if anything, can be used or shared. Would you like to continue?” A person can decline without losing progress.

Ask about current relationship direction, marriage, exclusivity, plans for children and timing independently. Wanting commitment and declining marriage can be consistent. A genuine contradiction in the same time period calls for clarification. Do not force a story to fit a category.

The pilot does not solicit sex-life details, diagnoses, ethnic exclusions or body-type rankings. In the US pilot, at most one optional, private question may ask how important shared values are. Avoid collecting political affiliation or religious identity. Keep unsupported sensitive answers out of narrative, filters and memory. A general wish for similar values never establishes that two people agree.

### Finish gives immediate value

The moment someone finishes, show their captured answers for review. Give them an editable list of confirmed requirements, preferences, uncertainties and items still missing. The page works even if the report service is unavailable. The member can separately request a private reflection at Finish. Its progress is visible on Home.

While a report is preparing, members can add and arrange photos, choose a lead photo, complete a few quick taps on availability or travel, or leave and return. Photo collection follows the conversation. Height is outside the default pilot. If later tested, it is optional and never inferred. Permission to use a verification image is separate from permission to show a profile photo.

Progress reflects completed work. “Organizing your answers”, “Writing your reflection” and “Checking details” correspond to actual processing stages. With no reliable estimate, give a status and a way to return. A delay never strands the member. A failure offers a retry without repeating the interview. A report may need the member to check a detail, but **report completion and report approval are never conditions for matching**.

### One conversation, three distinct outputs

| Output | Purpose | Example |
|---|---|---|
| **The matching profile** | Confirmed information Shero can act on. Members distinguish firm requirements from softer preferences. | “I can meet within 30 minutes of my area. Weeknights are usually easier.” |
| **The personal relationship report** | An optional private mirror with a specific example, a tentative observation and a useful question. It never supplies ranking features. | “In two stories, you described feeling most relaxed once someone made a clear plan.” |
| **The introduction portrait** | A concise representation another member may see, using approved wording and photos. | “A weekend runner who enjoys a firm plan with room for surprises.” |

The member can revise each output. When someone corrects a fact, affected drafts go back for review. Editing a reflection leaves the matching profile unchanged. A change to matching preferences cannot silently rewrite approved introduction wording.

### Editing should feel like talking to someone who listened

A member can say or type, “Actually, I run on Saturdays. Keep the route private. Please leave the rest alone.” Shero shows the old and proposed new wording, the affected uses and the revised preview. The member can accept individual changes or cancel. A correction never silently broadens sharing. A request to remove a disclosure takes effect as soon as the member confirms it.

Show **What I heard**, **What I'll use to look**, **What another person may see** and **What stays private** together. Label exact quotations, paraphrases and tentative interpretations. Ask for explicit confirmation of requirements and the introduction preview. Scrolling to the bottom or approving a report grants no extra permission.

### The relationship report in practice

A good report gives the member a useful insight before anyone is available to meet. It relates a concrete example to a possible pattern, shows what remains uncertain and offers a question. One anecdote is an example. Describe a repeated pattern only when independent examples support it.

> **Your words**  
> “I want to know we're actually meeting.”
>
> **What I heard**  
> In the examples you gave, having a reliable plan mattered more than knowing exactly what you would do.
>
> **Something to consider**  
> Would you like me to look for someone who plans ahead, or would it be enough for me to help you agree on a time early?

A member can correct a passage by voice or text, keep it privately or remove it. If there is too little evidence for a pattern, say so. The report avoids diagnostic labels, invented quotations, merged numbers and predictions of future relationships. It has no public sharing path in the pilot.

## 5. What Shero remembers and what it may reveal

A person can tell Shero something in confidence without agreeing to let it influence the search. They can also ask for a constraint to be respected without putting it on an introduction card. Members choose what happens to each fact.

| Member choice | How Shero should behave |
|---|---|
| **Keep private** | The detail may appear in the member's own reflection if they choose to retain it. Exclude it from candidate selection, shared text and conversation starters. |
| **Use for matching** | Apply the confirmed fact to the agreed decision. Without separate permission to share, hide both the answer and any explanation that would reveal it indirectly. |
| **May share** | Permit the approved wording or image in a member-facing introduction. Let the member inspect the specific presentation. Sharing an interest does not automatically make it a selection criterion. |
| **Forget** | Stop using the detail, remove it from editable memory and refresh dependent outputs. Explain any narrowly defined records that must be retained and when they expire. |

Matching and disclosure are independent permissions. A fact can have both. Optional research and model training require separate choices. Confirming the accuracy of a statement alone grants neither disclosure nor training permission.

Shero explains which external services process a conversation and obtains permission before sharing it with them. Default to no raw interview audio retention after processing. Explain transcript retention separately. A disclosure about health or mental health stays out of relationship memory. Sensitive values, where permitted, use narrow structured choices with no free-text narrative. Ethnicity-based inclusion or exclusion is outside the pilot, including as a private structured field. No identity is inferred from accent, appearance, community or neighborhood.

### How one sentence travels through the product

```mermaid
flowchart TD
    A["Member says something"] --> B["Shero proposes a meaning"]
    B --> C{"Member confirms?"}
    C -->|Unclear| D["Clarify, correct or discard"]
    D -->|Revised| B
    C -->|Yes| E["Member chooses permitted uses"]
    E -->|Private reflection| F["Personal report"]
    E -->|Matching allowed| G["Eligibility or preference"]
    E -->|Sharing allowed| H["Approved wording"]
    G --> I["Proposed pair"]
    H --> J["Approved facts for the explanation"]
    I --> N["Draft a reason for each person"]
    J --> N
    N --> K{"Human review and permission check"}
    K -->|Pass| L["Private offer to each person"]
    K -->|Hold| M["Revise or wait"]
```

For example, two people may independently require compatible family plans and allow Shero to check that privately. The card cannot hint at either person's family plans unless both allow the relevant disclosure. Shero can explain the pairing using other genuinely relevant, approved information. If there is no honest explanation it can share, it requests permission or holds the proposal.

### Current intent has a date

A member's long-term goal and current capacity can differ. “I want a committed relationship” can coexist with “I'm away for the next month.” Travel should pause new proposals for a time. It should leave the relationship goal intact.

The member can inspect what Shero believes, where a detail came from, when it was last confirmed and what it affects. A readiness confirmation stays fresh for seven days. Reconfirm intent before each new offer. A material change withdraws a pending offer neutrally and sends the pairing back for review. Revocation stops future disclosure. It cannot undo another person’s previous view.

### A community invitation is a choice

A local organizer's invitation can explain how a member found Shero. Opening a link establishes no membership. The person can join a listed community privately, skip it or leave later. Membership is self-declared unless a separate verification process is explicitly described.

A separate opt-in lets reviewers consider a shared interest as a soft signal when both members agree. Naming that community on either person's card requires both to allow disclosure and a check for sensitive inferences. Neither source nor membership gives queue priority. Leaving removes the signal from future decisions and invalidates affected drafts. Organizers never see a directory, conversion details about individuals or dating outcomes.

## 6. How Shero chooses an introduction

Shero searches on behalf of both people. Someone may be a wonderful fit for Emma's stated preferences while Emma falls outside what that person wants. That pairing cannot proceed. The process begins with reciprocal eligibility and ends with two independent decisions.

| Question | Decision |
|---|---|
| **Can each receive a proposal?** | Both have completed the required checks, are available, have recently confirmed readiness and have no other open proposal or active connection. |
| **Do the boundaries work both ways?** | Respect each person's stated partner preferences, age ranges, travel limits, explicit dealbreakers and prior passes or blocks. A firm requirement takes priority over every favorable similarity. A blocked or previously declined pair is excluded. |
| **Could they realistically meet?** | Check whether their travel areas and availability allow a meeting within the next two weeks. Permission to check availability does not expose a private calendar. |
| **Is there a real reason to introduce them?** | Look for alignment in intent, timing, daily routines, values and preferences approved for matching. A shared hobby can start a conversation. It carries little weight without a stronger reason. |
| **Is this the right proposal to make now?** | Consider the other available pairings, time spent waiting and who has repeatedly been overlooked. Avoid offering the same person twice. Leave a slot empty when the alternative is a weak proposal. |
| **Can we explain it honestly?** | A human reviewer checks the rationale, permissions and practical feasibility. The reviewer can decline or request clarification. They cannot relax a member's requirement. |

A member can require a non-smoker, prefer someone who enjoys hosting friends, and be curious about someone with a different profession. Those are three distinct instructions. Education, occupation or social background do not silently become proxies for someone's worth. Shero does not assign beauty scores, publish desirability rankings or put a number on chemistry.

### A second example — when the best decision is to wait

Alex and Sam both want a long-term relationship. Their schedules line up and they like many of the same things. Alex has confirmed that raising children is essential. Sam has left the question unanswered. Shero cannot treat the blank as agreement or tell Sam that a specific person is waiting for a particular answer.

Sam can clarify, remain unsure or skip the question. The pairing stays on hold while a required condition is unresolved. Other suitable pairings can still proceed. If Sam later answers, Shero rechecks the entire proposal.

When no appropriate introduction is available, the product gives the next review date and a choice to edit or pause. In the pilot, a reviewer checks any wait that reaches 14 days. Shero avoids precise counts that could identify members in a small community and makes no guaranteed delivery promise.

> **Example waiting screen**  
> “We haven't found someone who fits your current requirements and can meet soon. We'll review again on Thursday. You can leave everything as it is, update your availability or take a break.”

## 7. From a private offer to a real meeting

The pilot uses three distinct moments. A **proposal** is an invitation to decide. A **connection** opens when both people accept. A **date** is a meeting the people themselves report. The product never infers one from another.

### The proposal

Each person sees a private card with approved photos, a short portrait, the reason for the introduction and one relevant difference or uncertainty when it adds value. Either person can inspect how their own information is presented.

- **I'd like to meet** records interest privately. Neither person sees a one-sided yes.
- **Pass** closes the proposal. A reason is optional and private. One pass does not become a permanent rule about everyone with a similar characteristic.
- **Something is wrong** lets a member flag an inaccurate representation separately from declining the person. Shero holds affected content for correction and review.
- **Block or report** is available before a connection opens. A person never needs to accept an introduction to raise a concern.

The proposed decision window is 48 hours. A person can withdraw before the connection opens. A pass, withdrawal or expiry produces a neutral closure. The service distinguishes these events internally. It gives neither party the other's reasons, reading history or private decision timing.

> “This introduction has closed. Would you like to keep looking, update what matters to you or take a break?”

### The connection

Two yeses open a private conversation. Shero may offer a single, clearly labeled question based on approved details, such as “You both like getting outside on weekends. Where would you take a friend who's new to the city?” Either person can use it or start differently.

Members speak for themselves. Shero never impersonates a member, sends a reply on their behalf or reads private chat to update matchmaking preferences. The 48-hour proposal timer ends when the connection opens.

### Making a plan

Members can separately offer broad times and meeting areas through a planning control. Shero reveals only mutual options. It may suggest up to two public venues or activities, with enough information for members to decide. They can edit, decline, make their own arrangements or reschedule.

An agreed plan can trigger a discreet reminder if requested. Shero never books a venue, shares a home address, tracks attendance or assumes a date happened because the proposed time passed. If no times overlap, it asks whether to try another week or leave planning to the pair.

### When a connection stalls

A private check-in can ask whether to keep the connection open, reschedule, close it or request help. Either member can close at any time without negotiating an explanation. An inactive account is held out of new searches until the member returns. Silence carries no automatic judgment about another person's suitability.

One open connection reserves both members from new proposals in Shero. This is a limit on the service's introductions. It establishes no romantic commitment or expectation of exclusivity between the people.

## 8. What happens after the date

The first question is **“Did you get a chance to meet?”** A member can say yes, still planning, rescheduled, no or prefer not to answer. A missing reply remains unknown. If two reports differ, Shero keeps them separate and never quotes one person to challenge the other.

After a confirmed meeting, the core private question is **“Would you like to see them again?”** The answers are yes, no and unsure. A member may add a sentence by voice or text about what felt easy, surprising or difficult. A separate safety action is always visible.

**A private yes never sends a message.** People who want to express interest can do so directly in the conversation. Shero's questions are voluntary, and leaving them unanswered does not prevent a member from closing or reporting a connection.

### What Shero should learn from different answers

| What the member says | Appropriate response | What changes |
|---|---|---|
| “I liked them, but the room was too loud.” | “Would you prefer quieter places?” | With approval, update venue suggestions only. |
| “We never found a day that worked.” | “Would you like to update when you're free?” | Refresh practical availability. Leave attraction unknown. |
| “They were lovely. I didn't feel a spark.” | Accept the answer and offer a chance to add context. | Record this outcome privately. Make no new general rule. |
| “I thought shared hobbies mattered. I really liked how curious they were.” | Ask whether to give shared hobbies less priority next time. | Show a proposed preference change and wait for confirmation. |
| “What you told me about their plans was wrong.” | Offer a confidential accuracy report. | Route the claim for review. Never silently rewrite someone else's profile. |
| “I felt unsafe.” | Offer immediate blocking, a reporting path and appropriate support information. | Start a separate safety process. Exclude the report from matching features. |
| “We're going to keep seeing each other.” | Offer a quiet pause and an optional later check-in. | Stop new introductions when the member chooses. Never change the other person's account. |

### Two kinds of improvement

**Personal changes can work from the first conversation.** Shero proposes one understandable change at a time. The member sees the evidence, the effect and the controls to keep, edit, dismiss or forget it. An update can be temporary. When it matters later, Shero explains what it changed.

**Improvement across members is a longer-term research question.** With appropriate permission and enough reliable outcomes, Shero could study which choices lead to mutual interest, actual meetings and a desire to meet again. Those outcomes are distinct. A high acceptance rate can coexist with disappointing dates. Any broader change has to improve real outcomes without systematically excluding people with fewer options.

## 9. Trust, safety and the people behind Shero

### What a verification mark means

Account control, eligibility for an adults-only service and consistency between a selfie and profile photos are separate checks. Members must be 18 or older. A mark describes the specific check completed. It cannot certify a person's intentions, background, honesty or future behavior.

A member whose check fails receives a clear next step, an accessible retry or a human review route. Unresolved checks keep that account out of introductions. The product explains what material is processed, by whom and for how long. Verification media is excluded from matching and personal reports.

### What humans can do

| Role | Responsibility and limits |
|---|---|
| **Match reviewer** | Reviews a proposed pair, the eligibility result, relevant approved information and the proposed explanation. Can hold, decline or request clarification. Routine access excludes private reports, interview recordings, safety files and chat. |
| **Safety specialist** | Handles reports, suspected impersonation, harassment, scams and other concerns. Sees relevant submitted evidence under restricted access. Records action and provides an appeal route where appropriate. |
| **Member support** | Helps with access, corrections, privacy requests and technical issues. A member can request a person when the AI misunderstands a problem. |
| **Community organizer** | May invite participants to the local service. Receives no membership list, pairing history, private feedback or individual outcomes. |

The service publishes support hours, explains any content screening and identifies how to seek urgent help. Members can block immediately and report even after closing a conversation. A member can select relevant messages as evidence. That safety process is separate from the matchmaker's access to information.

If a critical incident or loss of coverage prevents responsible operation, Shero can suspend new introductions while preserving help and account controls for existing members.

### Five actions that must feel different

| Action | What the member can expect |
|---|---|
| **Close a connection** | End the conversation for both people. The other person sees a neutral closure. A new search requires readiness confirmation. |
| **Pause** | Withdraw a pending proposal, stop new offers and silence routine prompts. An existing mutual conversation remains available unless closed or blocked. The reason stays private. |
| **Block** | Stop contact and prevent future pairing. No explanation or report is required. Queued contact must respect the block. |
| **Report** | Route a concern to safety support. Members can report an old connection, attach relevant evidence and choose whether to block immediately. |
| **Delete account** | End participation and remove account information through the disclosed deletion process. Explain timing, processor copies, backup expiry and any limited retained evidence. |

Returning after a pause is an explicit choice. Shero shows the member the last confirmed intent, what has gone stale and any remaining active connection. The member can keep, revise or remove earlier information before resuming. A former date's name or private feedback has no place in a new member's introduction.

## 10. The first offer and the longer-term vision

### The proposed first offer

Shero begins as a free, invitation-only mobile web service in one Washington, DC community. Every proposed introduction receives human review. When a team member helps with curation or planning, the service explains their role. A member gets a conversation, an editable understanding of themselves, a private report, a considered search and follow-through when a suitable person is available.

Local availability matters. A thousand signups across distant cities cannot help two people meet if neither can reach the other. The service must provide an honest wait, refrain from weak introductions and protect a member's place regardless of spending or referrals.

A possible later paid service would charge for a defined, mutually accepted introduction delivered to both people, with clear terms and a remedy for failed delivery. Price, subscription and billing mechanics remain open. Paying must never buy priority over a more suitable candidate.

### What a mature Shero could offer

- **Explore a change privately.** “If I were open to a longer trip on weekends, would that meaningfully change my search?” Shero could explain the trade-off without revealing who is nearby, exposing small groups or changing the live search without approval.
- **Return without starting over.** After a move, a changed schedule or a relationship ending, members could review a short history of the choices they kept. They decide what still applies.
- **Learn beyond the first yes.** With permission, ask whether people actually met again and, later, how the relationship is going. A member who has left can decline all future contact. A positive outcome should never trigger an automatic return to dating.
- **Serve another community on its own terms.** Learn how people in each city and language express intent, travel, plan dates and ask for privacy. The experience should make local sense while preserving the same control over information and choices.

### How we would recognize success

**Of everyone who became ready, what share had a first date within 28 days where both people wanted another?** Both members must confirm the date and each answer privately. Allow a further seven days for replies. Count each person once and include everyone who never received an introduction in the denominator.

Read that result alongside the share of dates with two answers, actual second dates, unequal waits, inaccurate recommendations, safety concerns and voluntary exits into relationships. If only a small fraction receive introductions, glowing feedback from those few cannot describe the experience of the whole community.

The ideal farewell would sound like this.

> “It understood what mattered to me. I knew why we were meeting. And when I wanted to keep seeing this person, Shero gave us room.”

---

*Product basis · Founder brief, matching-science vision, narrated demonstration, onboarding walkthrough, 19 December product roadmap and Şirin Uzuner’s Overtone test (pp. 1–12). The latter is one participant’s experience. Service timings and controls are proposals to validate.*
