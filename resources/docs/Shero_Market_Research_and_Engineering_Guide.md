# Shero | The market for AI matchmaking and the product to build

**Market research and engineering guide · 19 December 2026 · United States, with a Washington, DC pilot and international comparisons**

**For founders, product, applied science and Codex.** Read section 1 for the investment decision. The links below jump directly to the evidence or the coding assignment.

[History](#2-how-the-sector-developed) · [Users and economics](#3-who-uses-the-products-and-what-the-business-data-says) · [Competitors](#4-competitive-map) · [Overtone](#5-what-to-learn-from-overtone) · [DC pilot](#6-washington-dc-and-the-first-member-profiles)

[Pool design](#7-engineering-the-local-pool) · [Matching science](#8-matching-science-and-the-ai-boundary) · [Implementation](#9-from-research-to-the-software) · [Metrics](#10-outcomes-experiments-and-economics) · [Safety](#11-trust-safety-and-regulatory-checkpoints) · [Codex prompt](#paste-into-your-coding-agent) · [Benchmark](#appendix-a-executable-scheduling-benchmark-for-m3)

> **The promise to test**  
> Tell Shero what matters in your own words. Check what it understood and what someone else can see. When there is a good fit and a way to meet, consider one introduction at a time. If you change your mind, you can see exactly what changed.

## 1. The product decision

**Build a local service that can explain and correct its introductions.** Voice, AI memory, fewer suggestions and post-date questions are already available in different combinations. [Overtone][over] interviews by voice and searches for one person at a time. [Meta][fb26] lets people revise what its dating assistant remembers. [Hinge][wemet] asks about real dates. [Known][knownflow] handles logistics. A new entrant has to demonstrate how these pieces work together when something goes wrong.

**North star.** Of everyone who first became ready this month, how many met someone within 28 days and independently decided they wanted to meet again, with the other person feeling the same? Count a first date only after both people confirm it. Include everyone left waiting in the denominator. A second date actually happening is a separate, later outcome.

Consider a common correction. A member says she runs Saturdays, works Sundays and can travel 20 minutes for a date. The system gets one detail wrong. She corrects it, approves only “weekend runs” for another person, and later changes her travel limit. Can Shero honor her choice in the next search, explain the result without revealing her route, and arrange a time both people can actually make? Can it also tell her honestly when there is nobody suitable?

| Decision | Why it deserves engineering time | Evidence that would change the plan |
|---|---|---|
| Start with invited adults in one DC community who want commitment and can meet within 14 days. | The relevant supply is the people each member can meet who could also choose them. | Two credible recruitment channels repeatedly fail to add viable pairs. Revisit the community or geography. |
| Build the entire keyboard journey first. Add voice as an equal path. | A failed microphone, busy room or recognition error should cost one turn at most. | If voice delivers more confirmed information per minute without higher dropout or error rates, promote it while retaining text. |
| Return an editable review at Finish. Run optional private reflection separately. | Early value is testable even when inventory is thin or generation stalls. | If people enjoy the report but seldom confirm readiness, shorten it and retest the introduction promise. |
| Ask for broad meeting windows and plausible travel, then check both directions. | Across 200 synthetic pools of 40, a second window for half the members raised mean maximum coverage from 70.0% to 91.7% before staffing limits. Five staffed pairs still cover at most 25% in a batch. | A real test may show no improvement because schedule flexibility is correlated, people overstate availability or other constraints dominate. |
| Keep one active introduction, human approval and a clear wait state. | Scarce attention and staff time need explicit allocation. | If occupied slots strand otherwise suitable members, inspect closure, rescheduling and wait patterns before relaxing the rule. |
| Judge the service on mutually positive first dates among **all** ready entrants. | A team can improve conditional success by serving fewer difficult cases. | If reported interest rarely becomes a second meeting, give more weight to actual follow-through and investigate the discrepancy. |

**What to build today.** Only M0 and M1 are the first coding assignment. Prove a member can complete, inspect, correct and return to the typed journey with the report worker offline and without a staff decision. Live enrollment, real identity documents, paid services and learned partner selection are outside this assignment.

**How to read the evidence.** Linked studies and filings support the measurements. Company pages describe their products and prices, which may change by market. A waitlist is an expression of interest. A launch announcement establishes an announcement. Neither establishes local supply. A published explanation of an algorithm gives no access to the code. Unless survey data is cited, an audience description below means advertised positioning or a suggested use case. The engineering recommendations are Shero design choices. The numerical scenarios are calculations, separate from observed user outcomes.

## 2. How the sector developed

The useful historical question is **who has to do the work of finding a partner**. Each generation changed what people could delegate. Each created a different failure mode.

| Period | What changed | What Shero should learn |
|---|---|---|
| Personal introductions and professional agencies | Friends supplied context and social accountability. Paid services took on sourcing and logistics. [It’s Just Lunch][ijl] dates its concierge model to 1991 and still promotes selection, reservations and feedback in DC. | A person asking “Why this introduction?” expects a specific, defensible answer and someone accountable for it. |
| 1965–66 · Computer-assisted selection | [Operation Match][harvard] used 75 mailed questions, a $3 fee and punch cards. A letter returned six suggested contacts after about three weeks. | Asking intimate questions and ranking candidates have a long history. Measure the value of each extra question and the cost of waiting. |
| 1995–2004 · Web search and compatibility | [Match][brands] launched in 1995. [eharmony][ehstart] began in 2000. [OkCupid][brands] launched in 2004. Searchable profiles, assessments and match questions became distinct ways to narrow a large pool. | Keep personal requirements, uncertain preferences and predictions separate. A questionnaire response has a subject, a date and a purpose. |
| 2009–14 · Mobile proximity and mutual action | [Grindr][grindr] began in 2009. [Tinder][tstart] launched on campus in 2012 with reciprocal likes. [Bumble][bstart] began in 2014 with a women-centered approach. | Identity, geography, timing and permission to contact became product architecture. Avoid precise location exposure and fixed gender roles. |
| 2016–18 · Intent and outcome feedback | [Hinge’s 2016 redesign][pivot] emphasized relationships. [We Met launched in 2018][wemet18] and still collects private follow-up. | The observable outcome can extend beyond a match. Define attendance, desire and a second date separately. |
| 2023–24 · AI representation | Reporters tried [Teaser AI][teaser], which answered as a member and invented a biographical detail, and [Volar][volar], which simulated meetings between chatbots. These are historical examples. | A system authorized to help search must never inherit the right to speak, accept or disclose on behalf of a person. |
| 2024–25 · Search as a service | [Sitch][sitch] combined AI intake with staff review. [Known’s early test][knownsf] bundled voice intake with planning. [Meta][fb] added an assistant and automatic introductions. [Hinge][hinge] says it introduced reciprocal deep learning in 2025. | Existing networks can distribute new AI features cheaply. A small service has to win on execution for a narrow group. |
| 2026 · Convergence and exits | [Tinder][tinder] expanded parts of Chemistry. [Bumble][bee] documented an invited Bee pilot. [Overtone][over] opened in NYC. In December [Sitch announced a planned shutdown][exit]. | Access to models is widespread. Local density, safe operations, member trust and sustainable costs remain open questions. |

### The social transition is real, but its denominator matters

Rosenfeld, Thomas and Hausen analyzed two US How Couples Meet and Stay Together waves. Among heterosexual couples classified by year of meeting, estimated online meeting rose from **2% in 1995 to 39% in 2017**, while meeting through friends fell from **33% to 20%**. The pooled analysis included 5,421 couples. Categories can overlap and “online” includes more than dedicated dating apps. [Authors’ appendix, table S3][couples].

This does not make friends irrelevant. A local organizer can introduce the service, a member can choose what the service knows, and a professional reviewer can decide whether a particular introduction is defensible. These roles require different permissions. No organizer needs to see who joined, passed or met.

## 3. Who uses the products and what the business data says

### 3.1 Demand, intent and actual behavior

| Population and source | Finding | How to use it |
|---|---|---|
| [SSRS][report], January 2026, nationally representative sample of 2,012 US adults | 37% ever used a dating service online, 6% currently used one. Current use was 10% for 18–29, 8% for 30–49 and 2% for 50+. | A person who has tried an app may have left, paired off or paused. Ask about current intent. |
| [SSRS][report], same survey | Ever/current use was 63%/14% among LGBTQIA+ adults and 34%/4% among other respondents. | Model who each member wants to meet explicitly. A binary partition would exclude valid pairs. Suppress identifying small-group reports. |
| [SSRS][report], ever-users | 58% gave finding an exclusive romantic partner as their main reason. Half reported at least one committed relationship with someone met this way. | The category already works for some people. Ask whether exclusivity, long-term commitment and marriage mean different things to this member. |
| [Pew][pew], July 2022, 6,034 US adults, published 2023 | Among past-year users, 54% of women and 25% of men reported message overload. Conversely, 64% of men and 40% of women felt insecure about too few messages. | Offer relief from overload and honest updates during silence. Let observed needs guide the interface, with no gender-based defaults. |
| [Pew][harms], ever-users | 48% reported at least one of four unwanted experiences, including unwanted contact or explicit material. | Make blocking and reporting reachable before, during and after an introduction. This lifetime measure is unsuitable as a monthly incident benchmark. |
| [Pew][pew], ever-users | 35% had ever paid. The figure was 41% at age 30+ and 22% under 30. | Prior payment makes a price test plausible. These figures provide no estimate of DC conversion or what a reviewed introduction is worth. |
| [Kinsey Institute and Match][ki], March–April 2026, US singles, 4,952 item responses | 48.0% reported zero in-person dates over the preceding year. 29.7% had a dating profile in the last year and still used the services, 19.1% had one that was no longer active. [Q6 and Q9][code]. | Separate willingness to date someday from readiness to meet soon. Invite returning members to reconfirm their situation. |

The same 2026 SSRS survey gives a useful view of **overlapping product audiences**. Among online-dating ever-users aged 18–29, 74% had tried Tinder, 49% Bumble and 44% Hinge. For 30–49, the leaders were Tinder at 46%, Plenty of Fish at 38% and Facebook Dating at 33%. For 50+, Plenty of Fish reached 36%, Match 33% and Facebook Dating 28%. These are lifetime trial rates within age groups. They cannot be added, used as market shares or inverted to describe the composition of an app’s membership. [SSRS brand data][report].

### 3.2 How much agency will people delegate?

The [industry-sponsored 2026 Singles in America study][intent] found 16% of respondents actively sought a committed relationship while 45% were open to one without actively looking. Do not combine those two populations into one launch pool.

The [2026 Singles in America codebook][code] distinguishes general use from the task a founder actually wants to sell. Of 4,952 respondents, 38.8% indicated some use of AI in dating as calculated from the 61.2% who selected the non-use option. Only 713 (14.4%) selected finding better matches, while 965 (19.5%) would consider that use in future. AI assistance with **all** conversations was a dealbreaker for 1,465 (29.6%). See Q106–107 and Q109, pp. 312–323. Items are multi-select and the study is industry-linked.

Two other surveys explain why apparently favorable headlines need care. In [Coffee Meets Bagel’s YouGov survey][cmb] of 1,048 US working professionals aged 21–35 open to a relationship, 80% were comfortable with some assistance while 88% wanted control. [Match Group’s separate spring survey][msurvey] of about 1,000 US singles aged 18–39 found 64% could imagine AI helping with dating, but only 24% selected date planning. These surveys asked different questions of different populations.

**Product implication.** Test delegation separately for summarizing, searching, explaining, proposing a meeting and remembering feedback. Give a preview before a consequential change. Never train a model to treat acceptance of one purpose as permission for another.

### 3.3 What scaled platforms monetize

The following are global brand figures for the quarter ended **30 September 2026**. Revenue is quarterly. Payers and revenue per payer are monthly averages under the issuers’ definitions. The numbers are useful for comparing directions within each brand.

| Brand | Quarterly revenue | Year-on-year change | Average paying users | Payer change | Monthly revenue per payer |
|---|---:|---:|---:|---:|---:|
| [Tinder][matchsec] | $480.0m | −2% | 8.879m | −4% | $18.02 |
| [Hinge][matchsec] | $220.6m | +19% | 2.312m | +23% | $31.81 |
| [Bumble App][bumsec] | $167.3m | −15.8% | 1.991m | −15.1% | $28.02 |

Match Group reports direct brand revenue. Bumble reports app revenue and the revenue change above is calculated from $167.330m and $198.799m. Multiple memberships, products, currencies and payer definitions prevent a unique-user total. Hinge cites European expansion as a growth driver. None of the filings identifies the causal effect of a particular feature.

[Ofcom’s Online Nation 2026, pp. 26–27][ofcom] provides an independent geographic comparison. In May 2026, UK adult online reach for the category was 4.8 million, down from 5.3 million a year earlier. Hinge at 1.50 million narrowly passed Tinder at 1.45 million. UK measured reach, US self-reported use and worldwide paying users answer different questions.

**Interpretation.** A well-positioned service can grow in a mixed market. No public figure here sizes Shero’s opportunity directly. The bottom-up calculation starts with staffed introductions, people willing to meet each other, and the cost to serve everyone who waits. See section 10.

## 4. Competitive map

Read across each row to see who supplies trust, who does the work, and what to test. A blank price or a feature omitted here means the evidence was insufficient or the feature was peripheral. No absence claim should be inferred. Prices are dated examples in USD, before any unverified fees or promotions.

### 4.1 Direct competition for the role of matchmaker

| Service and target user | Verifiable product behavior and business model | Decision for Shero |
|---|---|---|
| **[Overtone][over]** · relationship seekers willing to delegate discovery | NYC iPhone launch in December 2026, paced admission and waitlist elsewhere. Spoken interview, editable Insights, reasons for each proposal, one introduction at a time. [Policy][op] describes a free service at this snapshot. | Closest product benchmark. Make exact approved wording, permission changes, recovery and uncertain waits observable. |
| **[Known][known]** · intentional daters willing to apply and be vouched for | FAQ lists LA, Bay Area and San Diego. Pausable interview around 15 minutes, review, one proposal, mutual interest, reservations and date-day chat from 7 a.m. [Feedback loop][knownflow]. A [Palo Alto listing][knownpa] lists a $15 date credit. | Benchmark time from mutual acceptance to workable plan. Allow earlier human conversation and safe exits. |
| **[Keeper][keeper]** · people seeking a life partner, including commitment without legal marriage | AI and matchmakers evaluate criteria. Free members can match only with paying members. Bounty pricing varies and credits mutual-match fees toward a later relationship milestone fee. | Model intention and legal marriage independently. Keep payment and appearance analysis out of selection. |
| **[Amata][amata]** · daters seeking AI search plus booking | Conversation, proposals and a venue booked after agreement. [Spark][spark] is a separate NYC human service at $99/month, expecting one or two proposals per month and a later service credit for a month without a proposal. | Model the obligation precisely. An offer, booking and completed date are three different events. |
| **[Three Day Rule][tdr] and [Tai][tai]** · busy individuals seeking vetting or coaching | DC human service advertises face-to-face vetting and a free candidate database. The separate AI app describes voice or text, screened introductions, conversation assistance and feedback. | A hybrid competitor can combine human trust with automation. Measure minutes of review and quality gained. DC human presence does not establish Tai density. |
| **[Ditto][dittoHome]** · campus and young-adult cohorts | Wednesday iMessage pairing, scheduling and a [free basic service with optional post-date tips][ditprice]. Its [DC page][ditto] explicitly says waitlist. | Synchronized recruitment gives people a reason to be available together. Never promise a Wednesday match without a suitable counterpart. |
| **[Date Drop][date]** · closed campus communities | Weekly opt-in and a reason for the pairing. [Campus help][drop] describes a final hour when enrollment is frozen. | Freeze the computation snapshot for reproducibility. Withdrawal, revocation and blocks still veto dispatch. |
| **[Juno][juno]** · people who want help with existing dates | Free beta coaching for dates from other sources. Introductions start from a waitlist. Its [privacy policy][jprivacy] describes storing voice and transcripts. | Treat coaching engagement as a different business. Measure whether a reflection attracts people willing to enter the search. |
| **[Sitch][sitch]** · historical hybrid benchmark | Launched in late 2024. Staff review, AI interview, mutual setup, facilitated chat. [Closure announced 16 December 2026][exit] for year-end. | Track whether each local cohort can sustain repeat introductions. Design a graceful pause and shutdown path. |

**Sitch is the most important negative case to study.** Its early offer was $89.99 for three setups. [Industry reporting][gdi] describes a move from packs to subscriptions and then free service, expansion to five cities and a website claim of more than 35,000 members. The announcement directed people to Juno. Neither a membership claim nor the sequence of price changes identifies why Sitch announced its closure. Shero should examine the risk that a growing account count hides too few reciprocal choices or excessive service costs, and test these explanations separately.

**A benchmark trap.** [Known reported][knownsf] that 80% of introductions in an early San Francisco test led to dates. [Ditto’s founder reported][ditrep] about 20% of connected matches became dates. Definition of introduction, city, period, user selection, verification of attendance and unserved members differ or are missing. Neither supplies a target for Shero’s 28-day member reach. Known’s early $30 test and the Palo Alto $15 listing also illustrate why prices need a location and date.

### 4.2 Incumbents with distribution

| Service and audience | Capability to benchmark | Implication |
|---|---|---|
| **[Hinge][hinge]** · relationship seekers with a large discovery pool | Mutual filters and deep learning, prompt-rich profiles, [limits on unanswered conversations][turn], private [We Met][wemet] and a phased [Face Check][face]. | Strongest scaled substitute for the feedback loop. Make corrections visible in the next decision and include unserved people in the denominator. |
| **[Tinder][tinder]** · broad discovery, company reports over half of users under 30 | March 2026 announcement extended elements of Chemistry to the US and Canada after Australia and New Zealand. Daily curation, Q&A and optional camera-roll insights sit alongside swipe discovery. | An incumbent can add curation without replacing discovery. Ask directly about interests and use only deliberately supplied evidence. |
| **Bumble** · people sensitive to first-contact dynamics | [August 2026 help][btime] describes either party opening within 72 hours and a separate reply window. [Dates powered by Bee][bee] describes invited NYC users answering values questions, with automated search described as a later pilot phase. | Treat the interaction policy as versioned. Keep Shero’s 48-hour *proposal* clock distinct from chat or a reservation. |
| **Facebook Dating** · people already embedded in a social network | Free [assistant and Meet Cute][fb]. [December 2026 announcement][fb26] reports over one million daily assistant users across the US and Canada, editable memory, profile help from Instagram and forthcoming voice. | Editable memory already has mass distribution. Offer narrower, reviewable use of each fact. Never mine social connections by default. |
| **[Coffee Meets Bagel][cmb]** · intentional daters wanting bounded choice | Daily noon curation and chat expiry after seven days of inactivity in the cited US/Canada account. | Predictable cadence reduces uncertainty. Set the next real review date without promising an offer. |
| **[The League][league]** · busy, career-oriented daters | Limited daily batch at local happy hour for people who value selectivity. | Respect time scarcity. Never turn education, employer prestige or income into a proxy quality score. |
| **[Match and Plenty of Fish][brands]** · respectively long-term search and lower-pressure discovery | Established profile-based alternatives with meaningful historical trial among older adults in [SSRS][report]. | Test prior app experience and return from a pause. Avoid treating the first visit to Shero as someone’s first online date. |
| **[eharmony][ehquiz] and [OkCupid][brands]** · people willing to answer questions | A structured profile and [60–140 pair score][ehscore] on eharmony. OkCupid uses answers to match questions. | Use typed, editable facts. Show concrete reasons and uncertainties. A precise-looking number can outrun its evidence. |

### 4.3 Specialized networks and international patterns

| Reference | Audience and mechanism | What transfers to the pilot |
|---|---|---|
| [HER][her] | Queer women, nonbinary and trans people. Identity expression, communities and events accompany dating. | Inclusive language, self-description, configurable counterpart preferences and protection against exposure in small communities. |
| [Grindr][grindr] | Gay, bi, trans and queer adults. Its [gAI controls][gai] distinguish sensitive-data personalization from improving the system. | Enforce independent purposes. Some inputs remain prohibited even when another purpose is active. |
| [Muzz][muzz] | Muslim marriage seekers. Selfie checks and a chaperone option with shared chat records. | People may value a trusted third party. In Shero’s pilot, chat remains participant-only and organizers have no access. |
| [Shaadi.com][shaadi] | Matrimonial search with detailed criteria, paid communication and visibility benefits. | Relationship goals can have cultural context. No sponsored placement or demographic proxy filters. |
| [Pairs][pairs] · Japan | Company history describes search alongside interest and values communities. | Test optional shared context against simple availability. Avoid turning affiliation into an exclusion rule. |
| [Tokyo Enmusubi][tokyo] · Japan | Municipal AI introductions with proof of single status, identity checks and public events. | Trust can come from an institution. Distinguish what a check actually verified and who may see it. |
| [Tantan and Momo][hello] · China | Hello Group’s 2025 annual filing describes Tantan’s swipe, messages, content discovery and paid features, alongside Momo’s location and interest-based social interactions. | A social product creates more signals and more moderation work. Keep the pilot focused on the introduction and private outcome. |

### 4.4 Where a small team can compete

| Member question | Existing benchmark | What Shero should demonstrate | Investment decision |
|---|---|---|---|
| “Do I have to tell my whole story?” | [Overtone][over] and [Known][known] make conversation central. | A useful, correct review after a short path with the option to go deeper later. | Build the review first. Defer extra interviews. |
| “Who sees what?” | [Meta][fb26] supports editable memory. [Grindr][gai] separates data purposes. | A person can forbid matching on an interest they happily display, or use a constraint privately. | Build permission enforcement first. Defer social imports. |
| “Can we actually meet?” | [Breeze][breeze] uses availability, date tokens, reconfirmation and a late planning chat. [Amata][amata] handles booking. | Offer a shared time and public location choices without revealing calendars. Count joint attendance separately from delivery. | Test overlaps before investing in booking integrations. |
| “Did you listen last time?” | [Hinge][wemet] gathers follow-up. [Known][knownflow] describes learning from it. | A venue edit reaches venue selection only. A declined edit changes nothing. | Instrument and test correction scope before training a ranker. |
| “What happens if I wait?” | [Juno][juno] offers coaching during a wait. [Spark][spark] specifies a no-proposal remedy. | Give a dated review when staffed, an honest capacity state otherwise, and a human escalation after 14 days. | Fund coverage and response before paid acquisition. |

## 5. What to learn from Overtone

[Overtone’s founder account][over] traces departure from Hinge, a July 2026 announcement of $18 million in funding and the December NYC launch. [Independent launch coverage][inc] corroborates the public timing. The [terms][ot] distinguish approval of Insights from pre-approval of every generated introduction. The [privacy policy][op] describes inferred compatibility weights called Resonance, behavioral inferences, deletion of raw onboarding audio after Insights generation, and continued use of the transcript and Insights. These disclosures do not establish how rankings work, whether a score appears to users or what the service achieves.

Shero also has a [firsthand observation recorded in the project][repoCritique]. One motivated evaluator estimated about 23 minutes of active voice, saw a 17-minute report wait and reached a waitlist about 57 minutes after the first screen. The clocks cover different parts of the journey and include gaps. She valued the specific reflection and spoken editing, encountered missed speech and could not use the keyboard in that session. It was **one journey with no observed introduction or date**. Do not use it as a conversion estimate, a current defect claim or a marketing comparison.

| Moment | Design choice | Required proof |
|---|---|---|
| Before sensitive intake | Give territory, actual capacity status, expected effort, AI purpose and skip choices. | An unsupported visitor enters no intimate answers. Optional research refusal changes no admission decision. |
| Interview | About eight active voice minutes, optional five more, one topic per turn. Keyboard works throughout. | Deny microphone, disconnect and resume. Offer typing after one missed capture and foreground it after two. |
| Finish | Return an interactive review from saved turns. Offer the report independently. | Kill the worker before Finish. Confirmation and correction still work. Display only committed stages. |
| Member control | Distinguish fact confirmation, permission to use for matching and permission to show approved wording. | A matching-only field can rule out a pair. Its contents and revealing paraphrases never appear on a card. |
| Explanation | Let members inspect what can be presented. Build each direction independently. | Revoke a supporting fact before dispatch. No stale card, notification or opener can be released. |
| Long wait | Show the next staffed review or explicitly acknowledge unknown capacity. | A 14-day wait triggers staff attention. No precise local pool counts are disclosed. |
| After a date | Offer a concrete correction, explain its scope and wait for approval. | “The bar was loud” can update a venue choice. It cannot silently become a dislike of the other person. |

**Recommended experiment for a later milestone.** On return, show a private, plain-language explanation such as “You changed your travel limit to 30 minutes. We used that limit when checking this introduction.” Generate this only from a real decision trace. To say a change *made the pair eligible on travel*, verify the previous rule would have excluded the pair on the same snapshot. Never infer that this caused selection. Replay only if prior evidence is still lawfully retained and permitted for this use. After deletion, revocation or expiry, never restore it. Without authorized evidence, describe only the current rule. Never reveal a hidden answer, the existence of a previously rejected person, or the size of the pool.

## 6. Washington, DC and the first member profiles

### 6.1 The competition on a real evening

[Census QuickFacts][dc] estimated 693,645 residents in Washington city in July 2025. The wider [Washington–Arlington–Alexandria metropolitan area][metro] had about 6.47 million. Both include children and partnered people. Neither quantifies available dates. A District-only pilot must not count Maryland and Virginia as reachable supply without a separate decision.

| Alternative a DC member can encounter | What is actually evidenced | Pilot response |
|---|---|---|
| [It’s Just Lunch][ijl], [Three Day Rule][tdr] and [Tawkify DC][tawk1] | Concierge options with human search, logistics and feedback. [Tawkify][tawk2] advertises video and criminal-record screening. Its [Select offer][tawk3] starts at $950 for three video introductions and compares Signature at $10,000+. | Ask which part of a concierge people value. Track the staff time spent delivering it. Never imply that a selfie is a background check. |
| [TrulyUs][tru] | November 2026 launch announcement for the DC, Maryland and Virginia area. [Persona ID verification][truid], conduct promises and an [advertised $10 monthly price][trup] with promotions. Active local pool size unknown. | A trust claim needs a precise definition, failure path and appeal. |
| [CitySwoon][city] and [Thursday][thurs] | Matched in-person rotations and open mixers. A Thursday listing for DC ages 25–40 on 29 October 2026 started at $14.63. | A member can buy an evening with a fixed time. Test whether one thoughtfully timed introduction is worth waiting for. |
| [Pitch-A-Friend DC][pitch] | Friends introduce a member to a room, usually [free to watch][paf]. | Test a trusted invitation while keeping the resulting experience private and independently consented. |
| [Matchbox][dd] | Organizer software for questionnaires and simultaneous results. One [DC event for ages 28–42][box] lists $40 and a potential platonic assignment plus discount if attendance is unbalanced. | A late dropout must cause a fresh eligibility check. Never silently change the requested relationship type to fill the batch. |
| [Slotted][slotted], [Ditto][ditto] and [Kaba][kaba] | Slotted advertises a DC calendar-first private beta. Ditto lists a DC waitlist. Kaba advertises a 14 February 2027 opening, marriage-focused AI proposals, a video step and public venues. | Track as emerging substitutes. Recheck operating status before the pilot and distinguish a waitlist from available members. |

### 6.2 Who should be invited first

These are **behavioral hypotheses**, each testable with a short interview and a fictional task. Several may apply to the same person. The [Shero roadmap][repoRoadmap] focuses outreach on ages 28–38. This focus is a recruitment experiment, never a hidden age filter. Require adult eligibility and respect each member’s explicit boundaries.

| Profile | Job and likely alternative | What could lose them | Testable Shero response |
|---|---|---|---|
| Time-constrained, ready to meet | “I can do Thursday or Saturday. Do the search for me.” Hinge or a DC concierge. Known is a California design reference. | Long intake, another match that cannot meet. | Confirm two broad options when genuine. Measure time to shared plan and jointly confirmed attendance. |
| New to DC, protective of privacy | “Help me meet someone outside work.” Friend events or community groups. | An organizer seeing their profile, location or rejection. | Redeem an invitation, decline affiliation, inspect the audience preview. Test for identifying information in all outputs. |
| Overwhelmed by attention | “Give me one decision I can trust.” CMB, The League, app pause. | Urgent reminders and parallel conversations. | One open slot, neutral pass and adjustable alerts. Measure pressure complaints and time occupied. |
| Under-served or in a small reciprocal pool | “Tell me whether you can actually help.” Specialist apps, community events. | A blank home screen or pressure to relax a boundary. | Explain the next review, show voluntary edits, escalate after 14 days. Measure zero-option share and wait distribution. |
| Voice hesitant or frequently misheard | “Let me type without losing my place.” Forms, conventional apps. | Forced microphone access or a polished false summary. | Finish by keyboard. Test interruptions, evidence correction, time and abandonment by input mode. |
| Ready for commitment, unsure about marriage or children | “Do not turn uncertainty into a dealbreaker.” Keeper, eharmony. | An inference that becomes a filter. | Confirm independent fields. Clarify contradictions and preserve unknown values. |
| Returning after a pause | “My situation has changed. Ask me what still applies.” Existing profile or human matchmaker. | Reappearing in search without consent. | Compare old and current values privately. Require fresh readiness and explain the effect of changed permissions. |

**Do not recruit for the wrong promise.** Someone seeking entertainment, an AI companion, unrestricted browsing or only a personality report may appreciate the reflection and still have no intention to meet. Keep their behavior separate from matchmaking demand. Someone genuinely interested but temporarily unavailable needs a pause, with no pressure to invent a date.

### 6.3 First field study

1. **Test the promise.** Show five adults fictional scenarios with a wrong weekday, a private detail and an unavailable worker. Ask “What could another person see?” and “What changed after that edit?” Four of five distinguishing all three uses is the existing usability target. Any genuine disclosure defect blocks release.
2. **Test a channel.** After M5 and separate launch approval, ask one local organizer to distribute two invitation waves with individual codes. If two credible waves yield fewer than five newly ready adults after a fair intake opportunity, change the channel. Keep the roster private. Track aggregate invitations, admitted members, first readiness, change in viable pairs and actual dates. Include people outside the affiliation in the access review.
3. **Look for contrary evidence after launch.** Include a person who left before Finish, a person who waited, one who passed, one who met and one who paused. Ask what they did instead, when their last real opening was, what felt inaccurate and what they would allow the service to remember. Do not request a third party’s name or chat history.
4. **Decide where to invest.** Few eligible pairs suggest a supply or scheduling problem. Many offers with few acceptances suggest expectations or trust. Many acceptances with few meetings suggest logistics, comfort or safety. Meetings without mutual interest justify a review of reasons and fit. Treat these as competing explanations to investigate.

## 7. Engineering the local pool

### 7.1 Count the people who can actually meet

Take an immutable, time-limited snapshot at server time `t`. A vertex is a member with current consent, completed checks, confirmed requirements, no suspension, pause or occupied slot, a readiness confirmation **less than seven days old**, and willingness to meet within 14 days. Keep isolated vertices. No one is partitioned by gender. Forty ready members yield only 780 unordered pairs, so evaluate all of them during the pilot.

For each pair, run both directions against a strict projection of confirmed facts permitted for matching. Exclude blocks, prior passes, incompatible partner preferences, ages and requirements. A missing answer to a required condition holds the pair. Check for at least one feasible combination of time and area accessible to both within the window. Store broad zones, time-zone identifiers and half-open intervals. Recheck after a change. Intervals ending and starting at the same instant do not overlap.

| Diagnostic | Exact meaning | What to investigate |
|---|---|---|
| Reciprocal options | Degree of each ready vertex. Report median, zero share and distribution internally. | Whether additional supply or voluntary schedule flexibility would help. |
| Maximum simultaneous coverage | `2 × maximum disjoint eligible pairs / all ready members`, before staffing cap. Use a general-graph maximum-cardinality algorithm such as [blossom][blossom]. | Whether members are competing for the same few available partners. |
| Explainable pairs | Subset with a defensible, authorized introduction in each direction. Keep the same member denominator. | If eligibility is high and explainability low, improve elicitation or abstain. Never pressure people into extra disclosure. |
| Staffed capacity | At most five disjoint pairs per staffed batch, further limited by approved reasons, fresh intent and operational readiness. | Additional staff only help if explainable pairs exist. Recompute the maximum on explainable, vetted edges before applying the cap. |
| Realized access | Distinct ready entrants who received a delivered offer within the window divided by all entrants. | Separate undelivered, expired, passed and never-offered cases. |

The roadmap’s weekly diagnostics are median degree at least three, zero-option share no more than 20%, and simultaneous coverage at least 80%. They guide recruitment. They do not compel release or forbid a good, safe proposal when another person is still waiting. With no ready members, show unavailable.

### 7.2 Three fixtures that catch misleading dashboards

**One greedy mistake.** With vertices A–G and edges AB, AC, BC, AD and EF, taking AB first leaves only EF. The maximum is AD, BC and EF, covering 6/7. Blocking BC reduces that to 4/7. The triangle means a bipartite-only implementation would be unsafe. This is the [repository’s M3 graph oracle][repoAcceptance].

**Many options, too few distinct counterparts.** Build four disconnected components, each with three members eligible for each of seven others and no further edges. The partitions describe fictional compatibility, never demographic groups.

| Synthetic graph | Ready | Edges | Median options | Zero options | Max pairs | Coverage |
|---|---:|---:|---:|---:|---:|---:|
| Four groups of 3 × 7 | 40 | 84 | 3 | 0% | 12 | 60.0% |
| Add one person to the larger side of each group | 44 | 96 | 3 | 0% | 12 | 54.5% |
| Instead add one to each smaller side | 44 | 112 | 4 | 0% | 16 | 72.7% |

Four new people can add zero or four possible simultaneous pairs. Measure **change in maximum pair count** alongside change in sign-ups, edges and coverage. Diagnose gaps using broad scheduling or geography. Do not disclose which member is scarce or target people by inferred sensitive characteristics.

**Capacity even in a perfect pool.** If all 40 people could be paired, five proposals can reach at most 10 people in one batch. Covering everyone once would require at least four staffed batches even under ideal conditions. Previously reserved members, vetoes and withdrawals reduce throughput. A one-batch offer rate of 25% can coexist with 100% graph coverage.

### 7.3 Original experiment — a second feasible window

**Question.** Before asking more personal questions, would it be worth asking “Is there one other time that genuinely works for you?” This is a sensitivity test of graph mechanics, with no member data.

**Design.** Generate 200 synthetic pools of 40 vertices from one seeded sequence. For each unordered pair, assume a 24% probability that *all* non-time requirements already pass in both directions. Give each vertex two different potential windows out of six. Reuse exactly the same people, non-time edges and windows in all three conditions. Add a time edge only when a permitted window overlaps. In the half condition, the first 20 indexed members make the second window available to the eligibility check. Compare a scan in fixed pair order to the mathematical maximum. No human decisions, language models, cancellations or staffing limits are simulated.

| Available windows | Mean eligible pairs in graph | People with zero options | Greedy coverage | Maximum coverage | Pools meeting all three diagnostics |
|---|---:|---:|---:|---:|---:|
| One each | 31.24 | 20.25% | 64.18% | 70.00% | 0/200 |
| Two for half the people | 66.88 | 4.60% | 72.80% | 91.70% | 175/200 |
| Two each | 112.23 | 0.24% | 88.58% | 99.55% | 200/200 |

Zero-option and coverage rates use 8,000 member occurrences per condition. The final column counts pools. The fixed-order comparison is deliberately simple and sensitive to ordering. The appendix generator reproduces these figures. An independent check with SciPy’s integer optimizer gave identical maximum sizes on all 600 graphs. It used one binary variable per edge, a sum of at most one incident edge per vertex and a maximum edge-count objective.

**What the result means.** Adding a second window for half the members yields 4.34 more potential simultaneous pairs on average, before staffing. It still cannot exceed five offers in the first staffed batch. Adding an optional window only adds possible edges in this toy model, so coverage cannot decrease. Actual human availability may be correlated, travel-specific or overstated. The 24% probability is an illustrative input. No estimate of local demand, likely improvement or expected dates follows from these numbers.

**Field decision after launch approval.** Randomize a neutral optional second-window prompt while keeping manual schedule edits available to everyone. Measure completion, genuine extra windows, changes to opportunity in the full pool and cancellations. For downstream date effects, compare independent pools or suitable time blocks as described in section 10. Stop the prompt if it pressures members to supply unrealistic times.

## 8. Matching science and the AI boundary

The [matching R&D review](matching-research/README.md) compares ten ways to select introductions across several batches. The [personalized matching experiment](matching-research/personalized.md) adds confirmed fictional partner preferences and measures the trade-off between fit and waiting. The [hybrid optimizer](matching-research/hybrid.md) tests explicit waiting and access constraints against all 18 prior variants. The [dynamic matching experiment](matching-research/dynamic.md) follows displaced members through arrivals, withdrawals and cancellations. The [uncertainty-aware matching experiment](matching-research/uncertainty.md) tests irregular readiness renewals, shared schedule disruptions, cancellation risk and simultaneous withdrawals. The [access safeguard experiment](matching-research/protected.md) calibrates cancellation risk on past synthetic offers and protects individual one-window members while allowing for two withdrawals. The [proactive matching experiment](matching-research/proactive.md) tests how review timing affects people repeatedly missed by the shortlist and [compares decision models](matching-research/decision-models.md) for cancellation risk. The [four-outcome experiment](matching-research/multi-outcome.md) combines statistical forecasts with Laya, SemIf and Decider Flash scores on synthetic notes and tests whether the ranking changes who meets. The [adaptive review experiment](matching-research/adaptive.md) selects a forecast for each outcome and tests how to use idle review slots while preserving access for later arrivals and members with a single scheduling window. The [staffing experiment](matching-research/staffing.md) tests first openings with absences, notice periods and limited standby cover, then tracks who loses or regains an opportunity. The [downstream opportunity experiment](matching-research/downstream.md) screens for risks to later arrivals and compares protected timing with random approvals at similar review volumes. The [adaptive budget experiment](matching-research/budget.md) tests how to allocate a second staffed review and counts individual gains recovered or lost by later arrivals. The [individual opportunity experiment](matching-research/guarantee.md) protects pending members’ options and tracks whether each receives a new offer within two weekly rounds. The [recovery timing experiment](matching-research/clock.md) compares calendar and eligibility deadlines and tests whether to use or hold a staffed opening for a particular member. The [readiness renewal experiment](matching-research/renewal.md) tests whether private reminders and coordination of a shared time can help members whose recovery remains blocked, while preserving ordinary introductions and measuring later losses. The [asynchronous renewal experiment](matching-research/async.md) measures delayed replies, expiring availability, reviewer workload and the trade-off between recovery and downstream loss limits. The [shared reviewer experiment](matching-research/shared.md) compares scheduling across pools, checking availability across shifts and estimating future losses after repeated recovery offers. The [continuous matching experiment](matching-research/continuous.md) follows up to 52 weeks of admissions, compares adaptive reviewer reservations at equal workload and measures repeated opportunity losses and later arrivals’ access across entire matching histories. The [individual counterfactual experiment](matching-research/counterfactual.md) compares recovery requests with and without dispatch, estimates each person’s risk of repeated opportunity loss and measures later arrivals’ access at equal reviewer time. The [recovery proposal experiment](matching-research/proposal.md) measures how even unanswered requests can affect access in other pools and compares recalibrated forecasts against later arrivals’ access, completed meetings and overdue recoveries at equal reviewer time. The [reviewer reservation experiment](matching-research/arrival.md) reserves time for later arrivals, releases unused capacity to overdue cases and compares team-level risk calibration with both prior rules at equal reviewer time. The [Tuesday release and single-window access study](matching-research/standby.md) tests standby recovery claims and a minimum review guarantee at equal workload against Experiments 19–21. It distinguishes funded reviews from actual offers and meetings. The [joint partner and reviewer allocation study](matching-research/joint.md) compares alternative eligible partners at equal reviewer time and tracks whether protected review places lead to timely meetings for the same people. The [claimant recovery study](matching-research/claimant.md) restricts partner changes by predicted benefit and the original claimant’s probability of recovery. It replays each substitution and compares six policies at equal reviewer time. The [paired recovery study](matching-research/paired.md) forecasts the effect of changing one eligible partner, calibrates separately for single-window members and compares seven policies at equal reviewer workload. The small recovery gain disappeared on identical teams. The [substitution risk study](matching-research/selective.md) trains on the optimizer’s choices, checks for immediate opportunity loss and abstains when independent evidence is sparse. Only one schedule combination qualified, and its evidence depended on pooling staffing conditions. The [study of decisions after abstention](matching-research/continuation.md) estimates replacement partners’ gains and requires evidence from teams working under the same conditions. No group qualified, so the new rule kept every original partner in a nine-policy comparison at equal reviewer workload. The [joint gain study](matching-research/joint-gain.md) uses partial pooling to estimate timely gains for the replacement without delaying the claimant. Its immediate-risk check excluded all 76 beneficial validation switches. It retained the original partners in the ten-policy benchmark. The [four-outcome study](matching-research/immediate.md) estimates replacement gains conditional on who could recover the claim immediately. It found three gains and six immediate losses among 95 validation proposals passing the forecasts. Independent evidence kept every original partner in the eleven-policy comparison. The [optional-answer test](matching-research/optional.md) found that hiding two fictional mismatches can reverse reciprocal rankings even at equal coverage. Intervals prevented strict reversals, though returning to wait order could still cost a sole opportunity. A [returning-pair replay](matching-research/returning.md) confirmed that keeping today's roster intact can still delay a later entrant. The [last-appearance test](matching-research/last.md) kept timing unchanged but approved no swaps with returning pairs in fresh pools. [M1d](matching-research/permitted.md) found an alternative in constructed cases after a veto, with no additional beneficiaries in 512 fresh pools. [Experiment 30](matching-research/screened.md) found first-offer losses on six of 102 qualifying proposals and three more under changed arrivals. The new rule retained every original assignment, matching Experiment 29 at equal reviewer minutes. [Experiment 31](matching-research/slot.md) compared multiple partners in the same reviewer slot. Individual risk estimates improved overall but showed no clear benefit after screening. The rule retained every original assignment and tied Experiment 30 at equal workload. [Experiment 32](matching-research/loss.md) compared each waiting person's first-offer risk under different partners and assessed future arrivals separately. Future risk was underestimated when several alternatives remained open. It retained every original assignment and tied Experiment 31 at equal workload. Its [input review](matching-research/loss.md#what-enters-the-model) distinguishes confirmed matching facts from speech recognition and photo display. [Experiment 33](matching-research/intake.md) tested future-arrival risk by staffing and intake on fresh teams and replayed additional arrival paths for qualified partners. Under reduced staffing and pressure, the model predicted 1.59 losses across 90 open partner comparisons over 26 weeks. Replays showed 11. Both guarded rules kept the original assignments at equal workload. The [evaluation protocol](matching-research/evaluation.md) defines the evidence needed to assess actual dates.

### 8.1 Where prediction is defensible

| Research | Relevant finding | Design consequence |
|---|---|---|
| [Joel, Eastwick and Finkel, 2017][joel] | In two speed-dating studies with more than 100 self-reported measures, models predicted some general tendencies but failed to recover desire unique to a pair beyond those tendencies. | Do not promise a chemistry percentage from two onboarding interviews. |
| [Joel et al., 2020][joel20] | Across 43 longitudinal datasets and 11,196 couples, perceptions within the relationship were informative. Changes in relationship quality were difficult to predict. | Established-couple evidence cannot directly label the fit of two strangers. |
| [Baxter et al., 2022][bax] | Across 559 people and over 6,600 speed dates, unique impressions after interaction predicted subsequent interest and pursuit. | Ask both people privately after a meeting. Keep a second-date intention separate from actual behavior. |
| [Matz et al., 2026][matz] | Model judgments from conversations during 964 speed dates showed modest correlations with outcomes, roughly 0.12–0.23. | The inputs were real interactions. The study supplies no justification for scoring a voice intake, reading chat or passively recording dates. |
| [Jung et al., 2021][choice] and [Chen et al., 2023][chen] | The first field experiment separated effects on engagement from effects on matches. The second found a two-sided approach could reduce concentrated exposure while increasing matches. | Track exposure and achieved meetings separately. A study about matches cannot prove more successful relationships here. |
| [Sekiya et al., 2026 preprint][congestion] | Attention constraints can change the value of a recommendation list when high-response members are overloaded. | Test capacity-aware allocation in simulation. Its marketplace outcome definition differs from jointly confirmed dates in Shero. |

### 8.2 Decision pipeline

```mermaid
flowchart TD
    A["Permitted final answers"] --> B["Evidence and member review"]
    B --> C["Confirmed matching facts"]
    B --> D["Approved display wording"]
    B --> E["Optional private reflection"]
    C --> F["Reciprocal eligibility"]
    F --> G["Disjoint pair suggestions"]
    D --> H["Two separate card previews"]
    G --> H
    H --> I{"Fresh consent, intent and staff approval?"}
    I -->|Yes| J["Reserve both slots and publish"]
    I -->|No| K["Hold or recompute"]
    J --> L{"Two independent yeses in time?"}
    L -->|Yes| M["Private connection and optional plan"]
    L -->|No| N["Neutral closure"]
    M --> O["Private outcomes"]
    O --> P{"Approve a scoped change?"}
    P -->|Yes| B
    P -->|No| Q["No preference update"]
```

The member can use the review screen immediately, even when private reflection is declined or delayed. The report has no path to ranking. Neither eligibility nor scoring can use disclosure-only facts. An approved change from feedback enters the same review and permission process as any other edit. It carries only the member’s chosen change. Chat and safety evidence stay in their own services.

**Initial policy.** Generate a feasible set by hard rules. Identify strong reasons grounded in authorized evidence, mark uncertainty and allow abstention. Present staff with disjoint suggestions from plausible pairs. Favor longer waits between otherwise comparable alternatives. Give reviewers a hold or veto with restricted reasons. There is no manual override for a missing consent, block or incompatible requirement.

**Later optimization proposal.** On a vetted graph, let `xᵢⱼ` be 0 or 1. Each member can occur in at most one selected edge. Total edges selected must be at most the staffed capacity. An unsafe, withdrawn or unexplainable edge cannot enter the candidate set. For comparable candidates, test explicit priority tiers for waiting and previously unserved members, with deterministic tie-breaking. Compute the uncapped diagnostic separately. A greedy top-five list, or cutting off the first five edges of an arbitrary maximum solution, need not produce a fair batch.

### 8.3 Model evolution and evaluation

1. **M0–M1.** Deterministic typed extraction and failure fixtures. Each claim binds subject, value, unit, source turn, evidence span, confirmation and permitted uses. Incorrect claims trigger clarification or omission. Track unsupported facts per reviewed claim, correction time and false acceptance of harmful mistakes.
2. **M2.** Evaluate speech on consented test material separately from text extraction. Track weekday, number, unit, negation, speaker and intent errors, word error rate, time lost, recovery after a missed turn and completion by mode. Test accents and environments for usability without inferring identity. Keep microphone-free completion.
3. **M3–M5.** Use auditable rules and staffed review. Compare selected and missed opportunities. Audit the first 100–200 decisions to identify systematic errors. This is a diagnostic sample, with no presumption of enough labels for training.
4. **After repeatable cohorts and permission.** Compare rules against a regularized, interpretable baseline on future cohorts and a separate unseen-member split. Estimate mutual acceptance given delivery, a jointly confirmed meeting given acceptance, and mutual desire given a meeting with both answers. For observed positive outcomes, model the chance of getting both answers as its own stage. Estimate joint acceptance directly or validate any independence assumption. Do not label unseen pairs or missing answers as negative preferences.
5. **Before changing allocations.** Evaluate calibration with reliability plots, Brier score and log loss alongside reach, unanswered outcomes, maximum waits and concentration. Compare against the human-reviewed baseline in shadow mode. A shadow model can reveal disagreement and infeasible proposals. It cannot observe dates for pairs never introduced. Predefine a powered experiment and rollback criteria before affecting members.

**A practical data boundary.** Record policy, snapshot time, revisions, allowed reason codes, candidate-set references subject to expiry, selection mechanism, reviewer disposition and outcome observation status. Record selection probabilities only for actually randomized options. Deterministic exclusions have no counterfactual outcome support. Version the prompts, schemas and validators separately from the ranking policy. Model providers never decide release, permission or contact.

## 9. From research to the software

This guide supplements the [coding handoff][repoCoding], [technical blueprint][repoTechnical], [experience spec][repoExperience], [conversation fixtures][repoConversation] and [acceptance matrix][repoAcceptance]. The [product description][repoProduct] governs promises. The [roadmap][repoRoadmap] governs phase and spending. Review the [decision record][repoCritique] for the original competitor study. These links pin the reviewed baseline at `a909a9c`. Use the current local versions and applicable repository instructions when implementing. If a recommendation differs, record the decision before expanding scope.

### 9.1 First pull requests

Use the existing greenfield plan. One pnpm workspace, strict TypeScript, Next.js App Router, a Node worker, PostgreSQL through `pg`, SQL migrations, Vitest and Playwright. Synthetic fixtures only. No live AI, cloud setup, verification service, paid API, vector index or separate model service is needed to prove the first journey.

| Work order | Ownership and operations | Proof of completion |
|---|---|---|
| **Start with a failing scenario** | In `tests`, create an admitted fictional adult, deny microphone permission, stop the report worker and exercise Finish. | The test requires an editable review and durable return. It must fail when the app waits for a report or lacks a real persistence path. |
| **M0.1–M0.2** | `packages/db` owns migrations, transaction receipts, seeded roles and outbox leases. `apps/worker` consumes idempotently. `packages/providers` rejects live calls. | M0-01–03. Migrate and seed twice, refuse unsafe resets and prove one effect after duplicate delivery. |
| **M1.1–M1.2** | `apps/web` implements S01–S03. `packages/contracts` validates requests. `packages/domain` owns admission, topic and skip decisions. | M1-01–02 and CR-01/05. Refresh, pause, resume and replay. No sensitive intake before admission or unwanted microphone prompt. |
| **M1.3–M1.4** | `POST /api/v1/interviews/{id}/finish` returns S04 from saved facts. Preview and confirm edits against the expected revision. Matching and sharing are independent. | M1-03, M1-07–08 and CR-06–11/13 in text or injected-output form. No generated sentence gains authority. |
| **M1.5–M1.6** | S05 is an optional private job. S07 shows search, review and report states separately. A fixture covers a long wait. | M1-04–06, M1-09 and CR-12/14. Delay, retry, deletion, supersession and late publication are tested against database state and browser behavior. |

**Performance acceptance.** Measure 30 eligible first attempts in groups of three after warm-up. Nearest-rank p90 is the 27th duration. Browser Finish to interactive review must be ≤2 seconds, including with reporting disabled. Server-accepted Finish to validated opted-in report publication must be ≤60 seconds at p90 and on time for at least 27 of 30. Place failures and timeouts last. Record retries separately. Show delay at 90 seconds and enforce timeout at 180, including at publish. Synthetic timing is environment-specific. No product benchmark has run as part of this research.

### 9.2 A concrete privacy regression

For `I run on Saturday.` normalized to NFC, the span `[9,17)` in Unicode code points extracts `Saturday`. A model output of Sunday must fail even when the rest of the sentence is plausible. Preserve source boundaries when a transcript changes. Use a fictional member who explicitly confirms one fact for matching, permits only general wording to be shared, and keeps a route private.

```json
{
  "fixture": "market-01",
  "input": {
    "turn": "I run on Saturday.",
    "source_span": [9, 17],
    "proposed_day": "sunday",
    "confirmed_day_after_review": "saturday",
    "matching_permission": true,
    "approved_display_text": "I enjoy weekend runs.",
    "private_marker": "ROUTE-X"
  },
  "expect": {
    "reject_proposed_day": true,
    "owner_may_correct": true,
    "permitted_card_text": ["I enjoy weekend runs."],
    "forbidden_card_fragments": ["Sunday", "Saturday", "ROUTE-X"],
    "new_report_job_when_opted_out": false
  }
}
```

This fixture supplies test data. Map it to the existing HTTP contract. Keep the precise day in a matching-only fact and the member-approved phrase as separate presentation evidence. Assert the exact allowed projection and absence of semantic leaks across responses, openers, staff views, worker payloads and logs. Merely searching for the marker cannot prove confidentiality.

### 9.3 Market-derived additions to the existing tests

These cases extend existing IDs. Only MK-01 through MK-04 belong in the first build. Preserve every original test and mark later cases pending.

| Proposed test | Milestone | Stimulus and invariant |
|---|---|---|
| MK-01 · Offline review | M0/M1 | Stop the worker before Finish, retry the same command, resume on another browser. Preserve exactly one closed interview and zero or one report job according to permission. |
| MK-02 · Separate purposes | M1 | Exercise all four matching/sharing combinations on a confirmed benign fact. Neither permission implies the other. Repeat with an unconfirmed fact, which can enter neither projection. |
| MK-03 · Correction scope | M1 | Run the JSON vector. Change travel tolerance, cancel once and confirm once. Prove the running day and approved phrase were untouched. Replay a stale preview. |
| MK-04 · Invisible supply | M1 | Compare a person waiting for capacity, one awaiting verification and one with a delayed report. Render distinct next actions. No fabricated match count or promise. |
| MK-05 · Ordering | M2 | Switch to text after a missed voice turn, then deliver the late partial and final callbacks. Keep one answer. Redemption of a community link creates no membership. |
| MK-06 · Graph integrity | M3 | Assert all three fixtures in section 7, including the person with zero options. Shuffling IDs can change ties but never the optimum count. |
| MK-07 · Last-minute veto | M3 | Drop one participant or revoke a claim between review and publication. Reject stale cards. Concurrent approvals cannot reserve the same member twice or exceed the staffed batch cap. |
| MK-08 · Honest attribution | M3 | Compare an edit actually used in the latest decision to one unrelated to selection. No causal claim from timestamps alone. No explanation based on a private report. |
| MK-09 · Real meeting | M4 | Two yeses followed by a plan and a cancellation produce zero confirmed dates. A venue complaint can only propose a scoped venue edit. |
| MK-10 · Abuse and withdrawal | M4/M5 | Queue contact, commit a block and resume delivery. All ordinary contact stops. Reporting and the authorized safety path remain reachable after closure. |
| MK-11 · Biased success | M5 | Withhold the hardest cases from a synthetic batch. Conditional date quality can rise. The member denominator still contains everyone first ready. |
| MK-12 · Service suspension | M5 | Remove backup staffing or trigger the incident stop. Pause admissions or proposals as configured. Preserve reporting, deletion, required safety workflows and staff audit. |

### 9.4 Engineering after M1

| Stage | Add only when authorized for that milestone | Failure to exercise |
|---|---|---|
| M2 · Input and trust | Interruptible voice, typed fallback, photo setup, distinct age/account/photo checks, appeals, optional community and account controls. | A verification retry or change of input mode cannot bypass eligibility or duplicate a fact. |
| M3 · Pairing | A named eligibility evaluator, exact coverage, permitted card composer, reviewer console, intent checks, two reservations and neutral expiry. | Two valid approvals for different pairs racing for A must yield one winning transaction. Two disjoint approvals racing for the last batch place must also yield only one. |
| M4 · Meeting | Participant-only chat, joint planning options, safe closure, outcomes and proposed updates. Up to two public venue options, with no automatic booking or GPS attendance inference. | Blocking while contact is queued suppresses delivery. A plan plus a single attendance report remains unconfirmed. |
| M5 · Operations | Staff access controls, safety cases, deletion reconciliation, incident stop, cost caps, exposure and cohort reporting, accessibility and recovery drills. | Restoring a backup cannot resurrect deleted material. Required safety functions survive a stop on matchmaking. |

**Concurrency design for M3.** Follow the repository’s ascending member lock order. Introduce an atomic staffed-batch capacity check as part of approval, consistently ordered after locking affected members and review. Recheck revisions, both pair-specific intents, grants, prior passes, blocks, deadline and staff authority under lock. One transaction creates the proposal, two unique member slots, card references and outbox effects. Count a released proposal against its batch even if later withdrawn. No automatic replacement. Revalidate again at read and dispatch. An approval suggestion cannot itself send anything.

**Time boundaries.** At exactly seven days ask for fresh readiness. At or after 48 hours from proposal release reject a late answer. Two timely independent yeses create a connection and transfer both slots without a gap. A pause preserves existing mutual chat but withdraws pending proposals. A block ends both pending and active contact. A member can still report after closure.

**Test the boundary between selection and explanation.** Change only the disclosure grant for the last usable reason. The eligibility graph computed from the same pre-reservation snapshot stays identical, while the explainable graph loses the edge. Reversing the experiment with a revoked mandatory matching grant removes the edge even when approved wording still exists. Make the reason code available to the authorized workflow without showing the private condition to a counterpart.

## 10. Outcomes, experiments and economics

### 10.1 A scorecard that resists cherry-picking

[Match Group][sparks] describes Sparks using weekly conversation activity and coverage among active users. [Breeze][breeze] explains the distinction between an arranged service and events outside its visibility. Its [US terms][breezeus] place US dates in NYC. Both examples show why Shero must define the event and population before making comparisons.

| Measure | Computation and handling |
|---|---|
| **28-day mutually positive member reach** | Count each member once if a jointly confirmed first meeting with a particular match occurred within 28 days of that member’s first readiness and both independently want to meet again by the feedback cutoff. Divide by all first-ready entrants. Include the unserved, paused and later inactive in the original cohort subject to the approved privacy policy. Use each person’s own clock. |
| Date quality | Mutually positive pairs divided by jointly confirmed first dates with two explicit answers. Include “unsure” in the denominator. Missing answers are unknown. |
| Feedback coverage | Jointly confirmed first dates with two explicit answers divided by all jointly confirmed first dates. Show disputed and one-sided attendance separately. |
| Effective access | Report time to first delivered offer with censored waits, never-offered share, 14-day escalations, option distribution, exposure concentration and reasons for holds. Never compute wait time only among those served. |
| Progression | Separately count delivered proposals, mutual acceptance, shared plan, jointly confirmed attendance, mutual interest, actual second dates and voluntary relationship pauses. A plan is optional. |
| Safety and member control | Count unsupported shared claims, persistence of revocations, response times, reports, confirmed exposure, appeals and deletion completion. Report counts and denominators. |
| Cost | Spend per first-ready entrant, delivered pair, jointly confirmed first date and mutually positive pair. Keep failed attempts, unserved people and labor in the costs. |

Wait seven additional days after the 28-day outcome window for follow-up before finalizing a cohort. A meeting on day 29 cannot be rescued by that response allowance. Do not reset first readiness on return. Keep empty denominators undefined. If a partner enters a different cohort, attribute member success to each person’s own applicable window and count the pair only once in its pair report.

**Reconciliation fixture.** Ten entrants, three jointly confirmed first dates. AB answered yes/yes, CD yes/unsure, EF yes/missing. GH disagree or have one-sided evidence of meeting. IJ waited. Reach is **2/10**, conditional quality **1/2**, feedback coverage **2/3**. If the two known paired responses remain unchanged, the unknown EF answer could put the mutual-positive share of all three confirmed dates anywhere from 1/3 to 2/3. Show this sensitivity alongside the observed metric. Never silently fill the missing answer.

### 10.2 Capture a decision trail with minimal data

Use the existing transactional outbox envelope. Allowlisted fields include opaque event and aggregate IDs, aggregate version, schema version, occurrence time, opaque correlation ID, optional policy version, stage and bounded reason codes. Keep raw content and sensitive facts out of telemetry. A restricted record with its own retention rule can point to evidence. Do not send dating event streams to third-party advertising tools.

| Proposed event family | Unit and deduplication | Reason to collect |
|---|---|---|
| `interview.finished`, `review.interactive` | Interview revision and browser measurement attempt | Distinguish service completion from visible response time. |
| `profile.changed`, `report.requested`, `report.terminal` | Member revision or report revision plus attempt | Measure correction scope, attempts, timeouts and unauthorized resurrection. |
| `readiness.first_confirmed`, `pool.evaluated` | First-ready record and scoped pool snapshot | Freeze cohort entry and explain shifts in feasible supply. M1 can use a fixture only. |
| `proposal.released`, `proposal.delivered`, `proposal.resolved` | Proposal, plus recipient for delivery | Resolve two-sided delivery failures. Never export a one-sided response to the other member. |
| `connection.opened`, `plan.changed`, `outcome.recorded` | Connection, plan revision or member-specific outcome revision | Derive attendance and interest in a restricted projection. No transcripts in events. |
| `contact.revoked`, `safety.actioned`, `deletion.reconciled` | Restricted case or command receipt | Prove containment and completion. Restrict case metadata separately from product analytics. |

Use at-least-once transport with idempotent effects. Deduplicate by event ID and effect type, then reconcile against the authoritative aggregate revision. A replay must not regrant a withdrawn permission. Do not retain identifying event histories perpetually to make analytics convenient.

### 10.3 Experiment sequence

| Experiment | Intervention and unit | Primary readout | When to change direction |
|---|---|---|---|
| A · Comprehension | Moderated use of fictional cases with and without a private reflection. | Correct explanation of each audience, accurate completion and time to repair. | Revise copy or data projections if a user cannot tell what a counterpart sees. |
| B · Interview depth | Randomize the offer of an optional deeper path after a common core. Analyze by offer as assigned. | Useful confirmed facts per active minute, recovery, skips and completion. | Drop low-value questions when duration rises without better information. |
| C · Scheduling | Optional extra window prompt with manual editing available in both arms. | Usable overlap, graph coverage, lost completions and rescheduling. | End the prompt if nominal availability yields fragile plans or more cancellations. |
| D · Correction explanation | Show a truthful private change summary on return. Both variants must honor corrections. | Can the member identify what changed and why? Track accidental exposure as a stop condition. | Withhold explanations that imply unsupported causality or expose another person. |
| E · Allocation | Compare the reviewed baseline with an alternative silently first. Then use genuinely separable pools or carefully designed batch experiments. | Mature 28-day reach, safety, coverage, long waits and operating cost. | Revert for safety defects or material deterioration against prespecified access and waiting limits. |

**Why ordinary user A/B tests can fail here.** Offering one member a partner removes an option from other members. That can change the outcome for someone in the control group. [A marketplace experiment on interference][cluster] illustrates the bias mechanism in another sector. For Shero, track cross-pool edges, repeat members, carried-over reservations and seasonality. Randomize genuinely noncompeting pools where possible. If alternating time blocks, predefine how 48-hour decisions and longer active connections carry over. Estimate uncertainty at the assignment unit. If the pool cannot support this design, report descriptive data and stay with the baseline.

### 10.4 Can the pilot support the business?

The existing feasibility target is 30–40 active members across several batches, 24 resolved proposals including expiries, 10 mutual acceptances with time to meet, six jointly confirmed dates, five paired answers and three mutually positive pairs. This is an operating rehearsal. Repeating it in a second cohort does not establish a statistically superior model.

- **Capacity.** At five offers per batch, 24 resolved proposals require at least five staffed batches. A weekly cadence over three pilot weeks supplies at most 15 offers. Use additional staffed opportunities only if coverage exists, or extend observation. Never loosen eligibility to hit a calendar target.
- **Maturity.** A member first ready on 8 February 2027 reaches 28 days on 8 March and finishes the seven-day response allowance on 15 March. A February financing or launch review must identify incomplete observations.
- **Economics.** The roadmap’s $1,200 through 28 February is a provisional cash envelope. Its $180 voice/model/tool allowance would average $4.50 per entrant if spread over 40 entrants. Failed sessions, development and retries also consume it. This illustrates a budget ceiling. Obtain actual quotes before spending.
- **Revenue hypothesis.** Keep the pilot free. After authorization, show 20 people one of two nonbinding offers at $15 or $25 per person for a mutually accepted, delivered introduction. Five follow-up requests and three reconfirmations justify a real purchase test under the roadmap. They do not validate a price.

| Illustrative future cohort | At $15 per person | At $25 per person |
|---|---:|---:|
| 10 mutually accepted, delivered pairs with both paying in full | $300 gross | $500 gross |
| Gross revenue per first-ready member, assuming 40 entrants | $7.50 | $12.50 |
| Maximum service labor per delivered pair at an assumed $30/hour, before any other cost | 60 minutes | 100 minutes |
| Residual after a hypothetical $200 in total nonlabor cohort costs | $100 | $300 |
| Affordable labor per delivered pair after those costs at the same hourly rate | 20 minutes | 60 minutes |

The $200 line is a sensitivity assumption. It is separate from the pilot budget and includes no specified vendor commitment. Fully loaded cohort contribution equals collected cash less refunds, payment fees, acquisition, verification, inference, media, support and all labor. Allocate reviewer time for rejected and unserved cases too. At a $50 gross pair price, collecting from only one party or refunding failed delivery changes the calculation immediately. A future billing workflow must handle both parties privately and compensate failed delivery. Never charge for ranking or for accepting a safety risk.

## 11. Trust, safety and regulatory checkpoints

A human reviewer can make a poor decision. A verification vendor can miss a fake account. A user may disclose more in voice than intended. The product needs recovery and containment at each layer. These are controls to validate with qualified advisers. No live data collection is authorized by this document.

| Evidence or risk | Proposed control and test |
|---|---|
| [FTC security guidance][data] and [2026 Match/OkCupid action][privacy] over alleged sharing of photos and location contrary to promises | Map every stored field to its purpose, audience, processor and expiry. Block undeclared outbound data. Test with canary strings in provider requests, logs, backups, exports and derived reports. |
| [FTC romance scam guidance][scam] and [US Joint Economic Committee minority report][jec] | Provide accessible help for money requests, pressure to leave the platform and impersonation. Preserve selected evidence. Make blocking immediate. Deny the matching model access to private chat. |
| [Bumble][detector] reported a 45% drop in member reports of spam, scams and fake accounts over the first two months of a rollout | Falling reports can also mean reporting became harder. Pair report counts with time to containment, appeals, reversals, and distinct recipients exposed to accounts later confirmed abusive per 1,000 recipients in the same follow-up window. |
| Voice, identity and photo processing | Explain purpose before capture. Keep raw interview audio ephemeral by default. Reject prohibited segments before durable intake, prompts or logging. Isolate verification receipts and media, allow appeal and record processor deletion. No health memory, ethnicity exclusion, appearance ranking, inferred identity or voice-based personality diagnosis. |
| [FTC TAKE IT DOWN guidance][takedown] | Have qualified counsel assess coverage before launching member media. For covered platforms, the FTC describes a valid-request process, removal within 48 hours and efforts to identify and remove known identical copies. Rehearse intake, escalation, deadline, duplicate handling and proof of completion with harmless placeholders. |
| [Romance Scam Prevention Act, Public Law 119-129, section 2][scamlaw] | Enacted 20 October 2026, with effect one year later. Plan for **20 October 2027**. Have counsel assess applicability, required notices, exceptions and retention. This future rule is distinct from the pilot proposal clock. |
| [FTC Match settlement announcement][billing] and [DC automatic-renewal rules][renew] | Before paid service, verify offer terms, cancellation, refunds, remedies and renewal notices. Test cancellation from a paused account. Avoid guarantees about romantic outcomes. |
| [Apple App Review Guidelines][apple], especially 1.2, 4.3 and 5.1 | Before a native submission, review moderation, user blocking, deletion, meaningful differentiation and explicit permission for sharing personal data with third-party AI. Recheck the rules at submission. |

**Engineering implication of the 2027 fraud rule.** Under the enacted text, the statutory trigger concerns a member who **received** a message from someone subsequently subject to a qualifying fraud ban. Ordinary blocks and unconfirmed reports are distinct. The general notice deadline is 24 hours after initiation, with specific statutory delay provisions. Required information includes a profile identifier, last message time in either direction, a fraud warning, a warning against sending money or financial details, support contact and prevention information. The text specifies email, text, or another appropriate means with the recipient’s consent. Do not substitute a generic marketing notification.

Prototype with synthetic metadata only. If A received a message from B on Monday and replied on Tuesday, a qualifying ban on B must find A and the later exchange time. A person who only sent B a message does not meet that receipt condition on those facts. Replaying the case must not duplicate a notice. Separate approved legal notices from optional reminders, including channel permission, delay records and audit. Resolve data minimization, deletion, permitted contact and jurisdiction with qualified advisers before storing any new history. This guide is a technical issue list, with no determination of Shero’s compliance.

**Service shutdown rehearsal.** Turn off new admissions and offers. Prevent queued ordinary outreach, resolve pending introductions neutrally, explain the status of any open connections, keep safety and deletion paths staffed and reconcile outstanding financial obligations. Never transfer profiles to another service simply because a business closes.

## 12. The next three years and the Codex brief

| Investment horizon | Member benefit to demonstrate | Evidence that earns the next investment |
|---|---|---|
| First build · M0/M1 | “I can correct Shero and leave without losing anything.” | All M0/M1 cases pass on real local persistence with simulated providers. The stalled-worker demo is usable on a narrow screen. |
| Pilot preparation · M2–M5 | “I can safely accept one introduction and make a plan.” | Staff coverage, approved operational and privacy reviews, real-device checks and tested incident stop. Human authorization precedes live introduction. |
| First repeatable market | “Shero knows when to wait and can tell me when it will check again.” | Two mature cohorts, viable recruitment, measured cost per outcome and analysis of who remains unserved. |
| Months 6–18 · Controlled learning | “The last change I approved is visible in the next decision.” | Evidence the explanation is truthful, corrections persist and an alternative policy improves outcomes or service cost without harming access or safety. |
| Months 18–36 · Selective expansion | “When I move, pause or return, I decide which parts of my information still apply.” | A second region has its own operator, staffing, consent review, two recruitment sources and sufficient reciprocal supply. Validate every new language and context independently. |

**The durable asset to aim for** is a local network willing to come back and refer people, combined with evidence about which interventions improve actual meetings. A provider can reproduce a fluent interview. It is harder to earn permission for useful feedback, correct the right thing reliably, keep members safe and show that fewer people are overlooked. If Shero cannot demonstrate these outcomes with a small pool and a human reviewer, a larger model is unlikely to resolve the underlying service problem.

### Paste into your coding agent

```text
Work in the Shero repository. Read applicable repository instructions first.
Use resources/docs/Shero_Coding_Agent_Handoff.md as the execution authority.
Read its seven linked specifications. Use this market guide as supporting
research and use sections 7–11 to understand the engineering rationale.

Implement M0 and M1 only. Preserve existing work. Start with a failing
browser test for Finish while the report worker is offline. Deliver typed
admission, pause/resume, evidence-backed editable review, independent
matching and sharing grants, an optional owner-only report with durable
recovery, and a waiting-state fixture. Enforce the rules in the server
and database as well as the UI. Use no real users, recordings, paid APIs,
live providers, cloud deployment or competitor data.

Pass M0-01 through M0-03, M1-01 through M1-09, the applicable CR fixtures
and MK-01 through MK-04. Record actual checks, failures, pending voice
and later-stage tests, and a reproducible demo in resources/docs/BUILD_STATUS.md.
Run pnpm lint, pnpm typecheck, pnpm test, pnpm build, pnpm test:e2e and
pnpm benchmark:finish. Report what was measured and what remains unknown.
Do not implement the appendix's matching solver in M0 or M1.
Stop at a locally demonstrable M1 and describe the smallest next M2 change.
```

### How to keep this research useful

Review direct rivals monthly during the pilot and underlying surveys and filings quarterly. Record brand, market, platform, date, source, rollout status, audience evidence, intervention, price unit, denominator, limitation and affected test ID. Recheck any claim used in sales copy or a launch decision. Separate a company’s release notes from independently observed results. Compare competitors using the same definition of exposure, plan, attendance and follow-up. Keep member information and source screenshots out of research fixtures.

## Appendix A. Executable scheduling benchmark for M3

Save the code block as `shero-pool-benchmark.mjs` and run `node shero-pool-benchmark.mjs`. It uses no external packages, data or network. It returns totals across 200 pools in each condition. Columns are eligible edges, zero-option member occurrences, fixed-order greedy pairs, maximum disjoint pairs, and pools meeting all three diagnostics. The three rows correspond to zero, 20 and 40 people with two windows.

This is an unweighted reference calculation for tiny synthetic graphs. It cannot authorize a proposal, optimize a staffed batch or determine fit. Its output was verified using Node 24, an independent integer-programming check of all 600 graphs, and a separate exhaustive matching oracle on all labeled simple graphs with one through six vertices plus 1,250 additional samples. Use this as an offline fixture. Run equivalent tests on any proposed production adapter before it enters a review workflow.

```js
import assert from "node:assert/strict"

// Maximum cardinality on a small, simple, undirected graph.
// Only the size is returned. No order here is an allocation policy.
function maximumPairs(n, edges) {
  const adj = Array.from({length: n}, () => [])
  for (const [i,j] of edges) { adj[i].push(j); adj[j].push(i) }
  const mate = Array(n).fill(-1)
  const vertices = Array.from({length: n}, (_,i) => i)
  function augment(root) {
    const base = vertices.slice(), prev = Array(n).fill(-1)
    const queue = [root], seen = new Set(queue)
    function ancestors(x) {
      const path = []
      while (true) {
        x = base[x]
        path.push(x)
        if (mate[x] === -1) return path
        x = prev[mate[x]]
      }
    }
    for (let k = 0; k < queue.length; k++) {
      const a = queue[k]
      for (const b of adj[a]) {
        if (base[a] === base[b] || mate[a] === b) continue
        if (seen.has(b)) {
          const left = new Set(ancestors(a))
          const common = ancestors(b).find(x => left.has(x))
          const cycle = new Set()
          for (let [x,y] of [[a,b],[b,a]]) {
            while (base[x] !== common) {
              cycle.add(base[x]); cycle.add(base[mate[x]])
              prev[x] = y
              y = mate[x]; x = prev[y]
            }
          }
          for (const v of vertices) if (cycle.has(base[v])) {
            base[v] = common
            if (!seen.has(v)) { seen.add(v); queue.push(v) }
          }
        } else if (prev[b] === -1) {
          prev[b] = a
          if (mate[b] === -1) {
            for (let x = b; x !== -1;) {
              const y = prev[x], next = mate[y]
              mate[x] = y; mate[y] = x; x = next
            }
            return
          }
          seen.add(mate[b]); queue.push(mate[b])
        }
      }
    }
  }
  for (const v of vertices) if (mate[v] === -1) augment(v)
  return mate.filter(x => x !== -1).length / 2
}

const oracle = [[0,1],[0,2],[1,2],[0,3],[4,5]]
assert.equal(maximumPairs(7, oracle), 3)
assert.equal(maximumPairs(7, oracle.filter((_,i) => i !== 2)), 2)
let seed = 20261219
function draw() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 4294967296
}
const totals = [0,20,40].map(() => [0,0,0,0,0])
for (let run = 0; run < 200; run++) {
  const times = Array.from({length: 40}, () => {
    const a = Math.floor(6 * draw()), b = (a + 1 + Math.floor(5 * draw())) % 6
    return [1 << a, 1 << b]
  })
  const eligible = []
  for (let i = 0; i < 40; i++)
    for (let j = i + 1; j < 40; j++)
      if (draw() < 0.24) eligible.push([i,j])
  let last = 0
  for (const t of [0,1,2]) {
    const slots = times.map(([a,b], i) => a | (i < 20*t ? b : 0))
    const E = eligible.filter(([a,b]) => slots[a] & slots[b])
    const d = Array(40).fill(0), used = new Set()
    for (const [a,b] of E) {
      d[a]++; d[b]++
      if (!used.has(a) && !used.has(b)) used.add(a).add(b)
    }
    d.sort((a,b) => a-b)
    const z = d.filter(x => x === 0).length, m = maximumPairs(40,E)
    assert(m >= last && m <= 20)
    last = m
    const passes = Number((d[19]+d[20])/2 >= 3 && z <= 8 && m >= 16)
    const row = [E.length, z, used.size/2, m, passes]
    totals[t] = totals[t].map((x,i) => x + row[i])
  }
}
assert.deepEqual(totals, [
  [6247,1620,2567,2800,0],
  [13376,368,2912,3668,175],
  [22446,19,3543,3982,200]
])
console.table(totals)
```

---

**Research scope.** This guide links to 104 external sources and all eight Shero planning documents. The market scan is selective, with priority given to public product documentation, original survey tables, regulatory records, filings and research papers. Some trade reporting and competitor claims cannot be independently verified. Product availability, terms and advertised prices should be checked again before commercial decisions.

[over]: https://overto.ne/
[fb26]: https://about.fb.com/news/2026/12/build-your-facebook-dating-profile-with-instagram/
[wemet]: https://help.hinge.co/hc/en-us/articles/360010692913-What-is-We-Met
[knownflow]: https://known.com/readme
[ijl]: https://ijldc.com/
[harvard]: https://seas.harvard.edu/news/alumni-profile-jeff-tarr-ab-66
[brands]: https://mtch.com/careers/about-our-brands/
[ehstart]: https://www.eharmony.com/tour/faq/when-was-eharmony-created/
[grindr]: https://www.grindr.com/about
[tstart]: https://www.help.tinder.com/hc/en-us/articles/115004647686-Tinder-Overview
[bstart]: https://ir.bumble.com/overview/
[pivot]: https://techcrunch.com/2016/10/11/the-new-hinge-focused-exclusively-on-real-relationships-now-costs-7month/
[wemet18]: https://techcrunch.com/2018/10/16/hinge-is-first-dating-app-to-actually-measure-real-world-success/
[teaser]: https://techcrunch.com/2023/06/09/teasers-ai-dating-app-turns-you-into-a-chatbot/
[volar]: https://www.wired.com/story/volar-dating-app-chatbot-screen-matches/
[sitch]: https://techcrunch.com/2025/06/25/sitch-wants-to-fuse-human-personality-and-ai-for-matchmaking/
[knownsf]: https://techcrunch.com/2025/12/19/known-uses-voice-ai-to-help-you-go-on-more-in-person-dates/
[fb]: https://about.fb.com/news/2025/09/facebook-dating-adds-features-address-swipe-fatigue/
[hinge]: https://hinge.co/how-we-connect-daters
[tinder]: https://www.tinderpressroom.com/2026-03-12-Tinder-Debuts-Inaugural-Product-Keynote-Tinder-Sparks-2026-Start-Something-New
[bee]: https://support.bumble.com/hc/en-us/articles/34865026348701-Using-Dates-powered-by-Bee
[exit]: https://www.businessinsider.com/ai-matchmaking-dating-app-sitch-shutting-down-a16z-2026-12
[couples]: https://web.stanford.edu/~mrosenfe/Rosenfeld_et_al_disintermediating_appendices.pdf#page=6
[report]: https://ssrs.com/insights/online-dating-2026/
[pew]: https://www.pewresearch.org/short-reads/2023/02/14/key-findings-about-online-dating-in-the-u-s/
[harms]: https://www.pewresearch.org/internet/2023/02/02/the-experiences-of-u-s-online-daters/
[ki]: https://news.iu.edu/kinseyinstitute/live/news/52787-15th-annual-singles-in-america-study-released
[code]: https://news.iu.edu/kinseyinstitute/live/files/107-singles-in-america-2026-codebook
[intent]: https://mtch.com/news/match-unveils-15th-annual-singles-in-america-study/
[cmb]: https://www.coffeemeetsbagel.com/cmb-dating-realness-report-2025
[msurvey]: https://mtch.com/news/ai-is-everywhere-romance-is-still-off-limits/
[matchsec]: https://www.sec.gov/Archives/edgar/data/891103/000089110326000163/mtch-20260930.htm
[bumsec]: https://www.sec.gov/Archives/edgar/data/1830043/000183004326000123/bmbl-20260930.htm
[ofcom]: https://www.ofcom.org.uk/siteassets/resources/documents/research-and-data/online-research/online-nation/2026/online-nation-2026-report.pdf?v=430440
[op]: https://overto.ne/privacy
[known]: https://known.com/faq
[knownpa]: https://known.com/places/palo-alto
[keeper]: https://www.keeper.ai/faqs
[amata]: https://www.amata.ai/faq/
[spark]: https://www.amata.ai/spark/
[tdr]: https://www.threedayrule.com/washington-dc
[tai]: https://www.threedayrule.com/app
[dittoHome]: https://tryditto.com/
[ditprice]: https://tryditto.com/legal/pricing
[ditto]: https://tryditto.com/social/cities/washington
[date]: https://www.trydatedrop.com/
[drop]: https://mit.trydatedrop.com/help/matches/when-matches-drop
[juno]: https://www.junodate.com/
[jprivacy]: https://www.junodate.com/privacy-policy
[gdi]: https://www.globaldatinginsights.com/news/sitch-ai-dating-app-shutdown/
[ditrep]: https://techcrunch.com/2026/08/06/gen-z-dating-apps-like-ditto-ditch-swiping-in-favor-of-ai-matchmaking/
[turn]: https://help.hinge.co/hc/en-us/articles/31662181659027-What-is-Your-Turn-Limits
[face]: https://help.hinge.co/hc/en-us/articles/45715796564243-Face-Check-Scan
[btime]: https://support.bumble.com/hc/en-us/articles/36679912947229-How-conversations-start-on-Bumble
[league]: https://www.theleague.com/faqs-en/
[ehquiz]: https://www.eharmony.com/tour/what-is-the-compatibility-quiz/
[ehscore]: https://www.eharmony.com/tour/what-is-compatibility-system/
[her]: https://weareher.com/about/
[gai]: https://www.grindr.com/blog/youre-in-control-of-your-gai-experience
[muzz]: https://muzz.com/us/en/help/getting-started/how-is-muzz-halal/
[shaadi]: https://www.shaadi.com/info/introduction/how-to-use
[pairs]: https://mtch.com/news/520-2/
[tokyo]: https://tokyo-metro.note.jp/n/nd22f2cc1e9a7?hl=en
[hello]: https://www.sec.gov/Archives/edgar/data/1610601/000119312526183444/d13143d20f.htm
[breeze]: https://breeze.social/faq
[inc]: https://www.inc.com/victoria-salves/hinge-founder-dating-app-does-not-let-you-swipe-overtone/91449193
[ot]: https://overto.ne/terms
[repoCritique]: https://github.com/caglarsubas/shero/blob/a909a9cf5e0697ae7549ab0ac112145d3f54abd0/resources/docs/Shero_Critique_and_Revised_Execution_Plan.md
[dc]: https://www.census.gov/quickfacts/fact/table/washingtoncitydistrictofcolumbia/PST045225
[metro]: https://fred.stlouisfed.org/series/WSHPOP
[tawk1]: https://tawkify.com/matchmaker-near-me/washington-dc
[tawk2]: https://tawkify.com/faq
[tawk3]: https://select.tawkify.com/select-2
[tru]: https://culturejournaldc.com/article/958649510-trulyus-dating-platform-launches-in-the-washington-d-c-dmv-area
[truid]: https://www.trulyus.com/verification
[trup]: https://www.trulyus.com/
[city]: https://cityswoon.com/speed-dating-washingtondc.jsp
[thurs]: https://www.thursday.com/events/washington-dc/thursday-flirt-fright-25-40-capo-deli
[pitch]: https://pitch-a-friend.com/dc
[paf]: https://pitch-a-friend.com/dc/faqs
[dd]: https://match.box/
[box]: https://match.box/events/FNDxS9Ewim415hlp
[slotted]: https://joinslotted.app/
[kaba]: https://www.kabadate.app/cities/washington-dc
[repoRoadmap]: https://github.com/caglarsubas/shero/blob/a909a9cf5e0697ae7549ab0ac112145d3f54abd0/resources/docs/Shero_Product_Roadmap.md
[blossom]: https://networkx.org/documentation/stable/reference/algorithms/generated/networkx.algorithms.matching.max_weight_matching.html
[repoAcceptance]: https://github.com/caglarsubas/shero/blob/a909a9cf5e0697ae7549ab0ac112145d3f54abd0/resources/docs/Shero_Acceptance_Tests.md
[joel]: https://pubmed.ncbi.nlm.nih.gov/28853645/
[joel20]: https://pmc.ncbi.nlm.nih.gov/articles/PMC7431040/
[bax]: https://pubmed.ncbi.nlm.nih.gov/36322750/
[matz]: https://www.nature.com/articles/s41598-026-52308-x
[choice]: https://pubsonline.informs.org/doi/10.1287/isre.2021.1028
[chen]: https://onlinelibrary.wiley.com/doi/10.1111/iere.12631
[congestion]: https://arxiv.org/abs/2602.19689
[repoCoding]: https://github.com/caglarsubas/shero/blob/a909a9cf5e0697ae7549ab0ac112145d3f54abd0/resources/docs/Shero_Coding_Agent_Handoff.md
[repoTechnical]: https://github.com/caglarsubas/shero/blob/a909a9cf5e0697ae7549ab0ac112145d3f54abd0/resources/docs/Shero_Technical_Blueprint.md
[repoExperience]: https://github.com/caglarsubas/shero/blob/a909a9cf5e0697ae7549ab0ac112145d3f54abd0/resources/docs/Shero_Experience_Spec.md
[repoConversation]: https://github.com/caglarsubas/shero/blob/a909a9cf5e0697ae7549ab0ac112145d3f54abd0/resources/docs/Shero_Conversation_and_Report_Spec.md
[repoProduct]: https://github.com/caglarsubas/shero/blob/a909a9cf5e0697ae7549ab0ac112145d3f54abd0/resources/docs/Shero_Product_Description.md
[sparks]: https://ir.mtch.com/investor-relations/news-events/news-events/news-details/2026/Match-Group-Announces-Third-Quarter-Results/
[breezeus]: https://www.breeze.social/terms-conditions/user/us
[cluster]: https://pubsonline.informs.org/doi/10.1287/mnsc.2020.01157
[data]: https://www.ftc.gov/business-guidance/resources/start-security-guide-business
[privacy]: https://www.ftc.gov/news-events/news/press-releases/2026/03/ftc-takes-action-against-match-okcupid-deceiving-users-sharing-personal-data-third-party
[scam]: https://consumer.ftc.gov/articles/what-know-about-romance-scams
[jec]: https://www.jec.senate.gov/posts_dem/new-hassan-investigation-reveals-deficiencies-spurs-action-from-match-group-to-block-romance-scams-5a13ce8a/
[detector]: https://bumble.com/newsroom/en_US/deception-detector
[takedown]: https://www.ftc.gov/business-guidance/resources/complying-take-it-down-act
[scamlaw]: https://www.govinfo.gov/content/pkg/PLAW-119publ129/html/PLAW-119publ129.htm
[billing]: https://www.ftc.gov/news-events/news/press-releases/2025/08/match-group-agrees-pay-14-million-permanently-stop-deceptive-advertising-cancellation-billing
[renew]: https://code.dccouncil.gov/us/dc/council/code/sections/28A-203
[apple]: https://developer.apple.com/app-store/review/guidelines/
