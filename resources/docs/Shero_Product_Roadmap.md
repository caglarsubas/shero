# Shero | Product roadmap

**Revision 2 · 19 December 2026 · Ten-week pilot plan · Three-year direction**

> **Meet someone you can actually make plans with. Know why Shero thought of you. Decide what it remembers next time.**

Shero is a personal AI matchmaker for people seeking a committed relationship. It does the searching, helps two interested people meet, then asks each person what happened. Members decide what Shero learns.

**Success means more people meet someone they want to see again, and the feeling is mutual.** A member who leaves because they found a relationship has achieved the goal.

## 1. Product strategy

| Decision | Direction |
|---|---|
| First members | Adults in Washington, DC ready to meet within two weeks. Recruit through one opt-in community, initially focusing outreach on ages 28–38. |
| First product | Free, invited mobile web. About eight minutes by voice, full text alternative and five optional minutes of depth. One open introduction per member, reviewed by a human. |
| Distinctive experience | Useful review at Finish, an optional private reflection, voice or text corrections with an explicit preview, and a later introduction that shows the effect of approved changes. |
| Main measure | What share of everyone who became ready, including those never introduced, had a mutually positive first date within 28 days? |
| Long-term advantage | Trusted local recruitment and evidence that feedback improves decisions beyond what skilled human reviewers achieve alone. |
| Boundaries | No swipe feed, paid visibility, attractiveness ranking, inferred diagnoses, automatic messages on someone's behalf or promises to predict chemistry. |

**What changed on 19 December.** In Şirin’s Overtone test, the voice interview took roughly 23 minutes by her estimate. The report took 17 more minutes from its waiting screen, and approval led to a waitlist about 57 minutes after the first screen. She valued its personal details, visibility labels and spoken editing. She also encountered repeated missed speech, an unavailable keyboard path and ambiguity in the summary. These are observations from one journey. No evidence about date outcomes was collected.

**Strategic consequence.** A report, voice edits and community membership are already visible in the reference experience. Our working advantage is how little effort it takes to get a trustworthy result and how clearly the next introduction reflects a correction. Validate this against behavior. [Evidence and choices](Shero_Critique_and_Revised_Execution_Plan.md) · [Product description](Shero_Product_Description.md) · [Start the build](Shero_Coding_Agent_Handoff.md)

### What the experience should feel like

Emma runs in Rock Creek on Saturdays. She approves “I enjoy weekend runs” for sharing and keeps her route private. Ryan likes to plan further ahead than she does.

> **Why Ryan?** You both want a long-term relationship and enjoy getting outside on weekends. Ryan likes to plan a week ahead. You prefer more flexibility. Would you be comfortable choosing a day in advance?

They both accept and pick a time. Later Emma says, “I liked that we'd made a plan. The bar was too loud.” Shero asks whether it should suggest quieter places. Emma approves. Shero changes the **venue suggestion**, leaves her partner preferences alone, and never shares her comment with Ryan.

If they keep seeing each other, Shero offers to pause. When Emma returns, she can review what still applies.

## 2. The roadmap at a glance

**Planning assumptions.** Start from zero. Carry forward the brief’s $1,200 ceiling through 28 February 2027 and 20 founder hours per week in January, with more time from February. Reconfirm both before spending. Dates, prices and thresholds are hypotheses.

| Horizon | What members gain | What earns the next investment |
|---|---|---|
| **Weeks 1–2 · Discovery** | A preview of the interview, review and no-match states. | Four of five testers can distinguish private, matching and shareable content. Seek an organizer who will invite twice. |
| **Weeks 3–7 · Rehearsal** | Text first, working voice recovery, private report, verification, paired walkthroughs and a staffed safety process. | Pass §5 on the intended release build, confirm support and find suitable pairs. |
| **Weeks 8–10 · Private pilot** | Carefully reviewed DC introductions and help making plans. | Observe acceptance, meetings and private feedback. Wait for complete follow-up before expanding. |
| **Months 3–6 · Repeatability** | Weekly reviews, visible changes and optional community participation. Test the incremental value of a shared interest. | Two cohorts meet §6 criteria and recruitment repeats. Test paid demand without selling priority. |
| **Months 7–12 · DC growth** | More local communities and native iOS if it solves measured friction. | Positive contribution in three paid cohorts, dependable support and stable reach and waits. |
| **Year 2 · Replication** | A second city and a private way to explore “What if I changed my search?” | Reproduce DC outcomes locally. Test broad suggestions such as changing travel time without exposing small groups or changing a filter silently. |
| **Year 3 · Long-term value** | A matchmaker people can leave and return to as life changes. | Learn whether early promise leads to second dates and satisfying relationships. Publish aggregate results with response rates and uncertainty. |

**The dates are review points.** Expand only on evidence. Cut extra voices, decorative animation, advanced community logic and automated venue ideas first. Use human assistance for planning with permission. Keep functioning text, privacy, accessibility and safety controls in the first release.

## 3. The member journey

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

- **Offer one choice.** Show approved photos, up to two supported reasons and a difference if relevant. A private pass needs no explanation. Allow 48 hours. Announce only a mutual connection or a neutral closure.
- **Make a plan.** After two yeses, offer an icebreaker and up to two public places at mutually convenient times. Hide individual schedules and home locations. Either person can reschedule, close or block. The matchmaker has no access to private chat.
- **Make waiting honest.** Give the next scheduled review or explain that timing is unknown. Offer a pause option and an edit button. Personally review waits over 14 days. Never pressure anyone to relax a boundary.

### After the introduction

Ask privately whether they met. Distinguish rescheduling, no meeting, refusal and silence. After a date, ask **“Would you like to see them again?”** Offer yes, no and unsure. Ask what surprised them and what to change. Voice stays optional.

Offer one suggested update with **Keep, Edit, Dismiss and Forget** controls. Separate logistics, preferences and one-off impressions. Never disclose private answers to the other person. Make safety reporting a separate action throughout.

## 4. First ten weeks | 21 December 2026 – 28 February 2027

The **founder** owns recruitment, curation and budget. The **engineering lead** owns delivery, measurement and quality. A **safety lead and backup** cover published DC hours. Roles may overlap. Pause new introductions during coverage gaps.

| Week | Priority | Evidence at the weekly review |
|---|---|---|
| 1 · Dec 21 | Fix scope, permissions, real data restrictions and costs. Scaffold the local service with fictional adults. | M0 · Clean startup, repeatable migrations, mock providers, worker recovery and no external side effects. Request qualified reviews early. |
| 2 · Dec 28 | Build the complete typed interview and review path. Test with five adults using fictional scenarios. Approach organizers. | M1 · Finish, consent, correction preview and summary work with no microphone or report worker. Record misunderstandings. |
| 3 · Jan 4 | Complete private report recovery, text editing, waitlist and return to Home. | M1 · Survive refresh, timeout, duplicate retry and stale data. Test permissions. Confirm a repeat invitation or switch source. |
| 4 · Jan 11 | Add voice and editing, post-interview setup, verification, community choices and account controls. | M2 · Short or noisy replies, mic denial, switching and interruptions preserve progress. No implicit enrollment. |
| 5 · Jan 18 | Build reciprocal eligibility, review, reservations and expiry. | M3 · Competing approvals, late block, stale edit and 48-hour boundary tests pass. |
| 6 · Jan 25 | Finish private chat, plan, block, report and post-date updates. | M4 · Rehearse acceptance, decline, no-show, unsafe encounter, correction and pause. No private feedback reaches a partner. |
| 7 · Feb 1 | Audit eligibility, privacy, deletion, performance, support and measurement. | M5 · Record §5 evidence. Run approved staging checks. Continue synthetic rehearsals if anything essential is unresolved. |
| 8 · Feb 8 | After independent sign-off, admit invited participants, check the pool and offer at most five disjoint reviewed pairs per staffed batch. | Track first value, time to a proposal, response delay, operational cost and unresolved cases. |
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

| Release check | Evidence required |
|---|---|
| Permission and accuracy | Trace every disclosed fact to confirmed, approved evidence. Test merged numbers, negation, Saturdays becoming Sundays, and genuinely incompatible claims. Keep commitment, marriage, exclusivity and children separate. Invalidate stale cards and notices. |
| Confidentiality | Separate private reflections, matching facts, published content, messages and safety records. Test cross-account access denial. Require staff multi-factor authentication, limited permissions and access logs. |
| Identity and abuse | Test suspected minors, impersonation, scams, harassment, appeals and failed capture. Provide immediate blocking and reporting before, during and after a connection. Recheck access at send time. |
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
| **28-day member reach** | Unique members with a mutually positive first date within 28 days of first readiness ÷ everyone first ready in that cohort. Include those never served. Allow seven more days for responses before reporting. |
| **Date quality** | Pairs who independently both want another date ÷ jointly confirmed first dates with two explicit answers. Include “unsure” in the denominator. Show counts alongside rates. |
| **Feedback coverage** | Jointly confirmed dates with two answers ÷ all jointly confirmed dates. Report one-sided, disputed and unknown meetings separately. Silence stays unknown. |
| **Access and conversion** | Track ready → offered → mutually accepted → plan → met → mutually interested → actual second date. Include expiries, waiting times, no-candidate share and distinct people reached. |
| **Trust and fairness** | Compare corrections, exposure, waits, verification retries and appeals across input modes and sufficiently large voluntary groups. Check response time and ease of reporting alongside incident counts. |
| **Long-term value** | Ask separately about actual second dates, voluntary relationship pauses and optional three- and six-month continuity and satisfaction. Report response rates. Separate successful departures from frustration and silence. |

**Feasibility test.** Start with roughly 30–40 active members. Across several batches per intake cohort, aim for 24 resolved proposals including expiries, 10 mutual acceptances with 14 days to meet, six jointly confirmed dates, five paired answers and three mutual yeses. Repeat in a second cohort before expanding. This tests whether the service works operationally. It cannot establish model superiority.

**Example.** Of 40 newly ready members, six pairs meet, five pairs answer and three pairs want another date. With six distinct successful members inside the window, date quality is **3/5 (60%)**, feedback coverage **5/6 (83%)** and observed reach **6/40 (15%)**.

## 7. How the intelligence should evolve

Start with one modular application, a relational database, private media storage and reliable background jobs. Keep voice, language and verification providers replaceable. Models ask, extract and draft. The server enforces consent, eligibility, reservations and delivery. Only a reviewer can release a pilot proposal.

| Stage | Capability | Evidence needed to progress |
|---|---|---|
| **Understand** | Store each relevant fact with its source, date, confirmation, allowed audience and expiry. Ask about contradictory requirements. Leave unresolved facts unknown. | Run versioned fictional interviews through extraction, correction, rejection and deletion. No unsupported shared fact may pass. |
| **Select** | Apply reciprocal requirements, then a review of shared intent, lifestyle and feasibility. Choose non-overlapping pairs from the approved set, favoring longer waits on ties. Allow abstention. | Review reasons for passes, unmet constraints and concentration of attention. A reviewer may veto and record why. No reviewer can waive a boundary. |
| **Adapt** | A member can tap the Shero orb to revise intent by voice or text. Apply approved changes immediately, show what changed and allow reversal. | Test whether explaining an update at the next recommendation improves trust and outcomes. Honor approved updates in both groups. |
| **Predict** | Estimate mutual acceptance, meeting after acceptance and mutual interest after meeting as separate outcomes. Test joint behavior before assuming two decisions are independent. | Compare with the human-reviewed baseline on later time periods and unseen members. Check calibration, missing feedback, wait times and group coverage. |
| **Allocate** | Optimize across the local pool for 28-day reach while protecting members with fewer options. | Run silently first. Then test separate pools or randomized batches, accounting for carryover. Require a predeclared benefit without worse safety, access or waits. |

Retain decision records for a defined period, including eligible alternatives, policy and profile versions, reasons, overrides and outcomes. Log selection probabilities during randomized trials. Predefine rollback criteria for safety, waiting time and unequal access. Unseen pairs carry no rejection label. Audit the first 100–200 decisions. Train only when outcome coverage and statistical power support the test.

**Research boundary.** In two speed-dating studies, pre-meeting self-reports did poorly at predicting desire unique to a particular pair. A separate longitudinal study found that impressions formed during actual interactions predicted later interest. These results motivate follow-up. They do not establish what will work for Shero's members. [Joel et al., 2017](https://pubmed.ncbi.nlm.nih.gov/28853645/) · [Baxter et al., 2022](https://pubmed.ncbi.nlm.nih.gov/36322750/)

## 8. Revenue, capital and expansion

**Cash cap through 28 February.** Allocate **$1,200** across scoped legal/privacy and technical review ($400), recruitment ($250), infrastructure, communications and verification ($200), voice, models and tools ($180), and contingency ($170). Obtain quotes, count renewals and cost labor separately. Native distribution, incorporation and paid staffing need separate funding.

**First price experiment.** After the free pilot, show 20 members one of two nonbinding offers, **$15 or $25 per person** for a future, mutually accepted, reviewed introduction. Keep all other terms identical. Five follow-up requests and three reconfirmations justify testing a purchase, without settling the price.

**Paid test.** Publish one price. Charge only after both agree and receive the introduction. Release holds or refund failed delivery. Keep decisions private. Track paid pairs per offer, displaced dates, disputes and cohort contribution after acquisition, fees, refunds, AI, verification, support and labor for everyone served or waiting. Consider subscriptions only after reliable delivery.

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

**19 December 2026 · Planned tests and decisions**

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

**Deferred.** Native calling, background voice, persistent AI coaching, generated photo captions, mandatory friend vouching and priority for referrals have no release commitment. Reconsider them only with a specific measured need, owner and privacy review. No external contact, automatic release, expansion or payment follows from a competitor observation.

---

**Planning basis.** The founder brief, matching-science plan, demonstration, public onboarding and Şirin’s Overtone test (19 December 2026, pp. 1–12) informed this greenfield plan. No implementation, market traction or launch clearance is assumed.

**Release review references.** [Apple App Review Guidelines §§1.2, 4.3 and 5.1](https://developer.apple.com/app-store/review/guidelines/) · [FTC data security guidance](https://www.ftc.gov/business-guidance/resources/start-security-guide-business) · [FTC romance scam guidance](https://consumer.ftc.gov/articles/what-know-about-romance-scams). Recheck platform policies and obtain location-specific advice before release.

## FG-01 · Account management milestone

[M23](validation/m23/README.md) verifies CAP-122 through CAP-125 in the local rehearsal. Members can recover an account through a simulated channel, request human review when that channel is unavailable, change a verified contact, review sign-ins and end other sessions. The primary journey is J02, with supporting uses in J13 and J14. The fixture invalidates pending number exchanges. COM-12 itself remains proposed. Real authentication, delivery, trained recovery staff and release approval remain separate requirements.

### FG-03 · Privacy controls milestone

[M24](validation/m24/README.md) covers CAP-131 through CAP-134 locally in J14. Incognito adds a decision for a particular introduction to the sharing permissions in J04 and the checks in J05 and J06. Members can review delivery categories, request a time-limited personal copy, and follow access or correction through J13. Existing conversations stay available. Simulated login and support leave real identity, response commitments and release review open. The next ranked item is EXT-07 for image screening before real display.
