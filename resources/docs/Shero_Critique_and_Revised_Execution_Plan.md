# Shero | Competitive findings and revised execution plan

**Founder decision record · Revision 2 · 19 December 2026**

**Decision.** Give people a useful, editable account of what Shero understood the moment they finish. Let them leave while a separate, optional relationship report is prepared. Earn the second visit with a credible update about the search or a relevant introduction.

This revision replaces the 14 December execution advice. The starting point is a blank repository and a small DC service. The [roadmap](Shero_Product_Roadmap.md) owns dates and funding assumptions. The [product description](Shero_Product_Description.md) owns member behavior. Use the [Codex brief](Shero_Coding_Agent_Handoff.md) for delivery.

## 1. What the test establishes

**Primary evidence** — Şirin Uzuner, *Overtone deneyimi — Şirin’in testi*, 19 December 2026. The 12-page account includes screenshots and observations from a single participant who was actively evaluating a competitor. References below are to its printed pages. Personal details, images and verbatim interview answers are deliberately omitted.

| Observed point | Reading | Limit |
|---|---|---|
| First screen 10:40, basic details around 10:47 | About seven minutes elapse before the brief registration sequence. | Elapsed wall time includes gaps. It is unsafe to attribute every minute to required work. |
| Interview from about 10:49 to 11:14 | The author estimates roughly 23 minutes of voice interaction. The clock labels span about 25 minutes. | Use the estimate and clock labels separately. Neither is a population average. |
| Report wait 11:17–11:34 | Seventeen minutes after photos and optional fields. The message indicated five minutes or more. | The problem is uncertainty and idle time. Five minutes was a lower bound, with no firm deadline. |
| Approval and waitlist 11:37 | About 57 minutes from the first screen and about 45 minutes from the start of the interview to the report. | This is one path to a waitlist, with no observation of a match, chat, payment or date. |

The participant felt recognized by the specific details in the report. She also thought she might have quit during the interview without the research motive. Both observations matter. Test the quality of the result and the burden of getting there independently.

## 2. What changes in Shero

The last two pages of the test contain team recommendations. The following is our decision on each. Test IDs refer to [build acceptance](Shero_Acceptance_Tests.md) and [conversation fixtures](Shero_Conversation_and_Report_Spec.md).

| Pages | Evidence or recommendation | Shero decision and verification |
|---|---|---|
| 1–5, 11 | Extended sequence of voice questions with several prompts per screen | Start with about eight active minutes. One visible topic and one question. Offer five more minutes only by choice. Review remains reachable throughout. M2-02, CR-01–02. |
| 3–4, 11 | Repeated recognition misses. Keyboard control was unavailable during this session. | Deliver the entire text journey first. Support typing from the start, captions, interruption, resume and optional manual end-of-turn. After two missed turns foreground text. M1-02, M2-01, CR-03–05. |
| 3–7, 12 | Optional personal topics and reassurance before relationship history | Explain the value and permission boundary before asking. Offer skip. Avoid probing about sex, diagnoses or body categories. Permit at most one optional private US values-alignment question. M2-06, CR-10. |
| 4, 10–12 | Photo sequence, optional facts and opaque waiting | After Finish, let members review facts, add photos or return later. Height stays off by default. Display persisted report stages with honest delay and retry states. M1-03–06, M2-04. |
| 7–9, 11 | A specific, recognizable narrative with visible sections and spoken edits | Show separate confirmed requirements, shareable material, private preferences and a personal reflection. Voice and text edits preview the same change. Approval is explicit. M1-07, M2-03, CR-11. |
| 7–9, 11 | Two numbers were conflated. Some relationship statements seemed inconsistent. | Bind numbers to subject, unit and time. Clarify same-field conflicts. Commitment, exclusivity, children and marriage are independent. Do not force false consistency. M1-08, CR-06–09. |
| 9, 12 | Sensitive demographic exclusions were reproduced in prose. The memo suggests structured storage. | Exclude ethnic preferences and proxies entirely in the pilot. Structured storage alone leaves the underlying risk. Prohibited input cannot become a note, filter, summary or model trace. M2-06, CR-10. |
| 8–10, 12 | The participant reached an open-ended waitlist. | Show local capacity before intimate intake. Give admitted members immediate review and a real next review date when available. Separate report progress from matchmaking. M1-09. |
| 9–10, 12 | Local communities could be selected in-product. | Treat the invite as attribution. Offer self-declared membership, matching permission and disclosure separately. No directory, inferred membership or paid queue priority. M2-05, M3-01. |
| 1–3, 9–10, 12 | Notification rationale, account controls, safety and bug reporting | Ask for alerts at the point of benefit, with a skip. Put help, bug reporting, pause and deletion within reach. Keep safety access after closure. M2-04, M4-02, M5-02. |

**What remains uncertain.** The test offers no evidence about Overtone's hidden ranking, commercial performance, typical latency or conversion. The presence of communities does not tell us their algorithmic weight. Never describe the keyboard finding as permanent. Avoid claims of unique features or market leadership based on this session.

## 3. Which strategic bets survive

| Bet | What to keep | What would change our mind |
|---|---|---|
| People want a matchmaker who can make a meeting happen. | Lead with one locally feasible introduction. Check reciprocal availability and intent. | If accepted pairs repeatedly fail to plan, study timing, comfort and trust before tuning the selection model. |
| People value being understood. | Make one reflection genuinely useful, grounded and easy to correct. | If members can recognize themselves but cannot name a new useful insight, shorten the report or improve its question. |
| The service improves between introductions. | Show where an approved correction mattered. Preserve unrelated preferences. | If members cannot explain the change, fix the edit and explanation flow. Do not claim learning based on edits alone. |
| Community trust improves access. | Start with one opt-in singles or newcomer group. Measure new reciprocal options and dates outside that group too. | Stop investing in a channel that adds signups but no viable options. Avoid narrowing the pool around a common affiliation. |

The best first positioning is a local matchmaker for adults seeking a committed relationship who can meet soon. A newcomer community is a recruitment hypothesis. International experience or relocation may be relevant if volunteered. Nationality is never an inferred proxy for fit.

## 4. The first five risks and the owner of each decision

1. **Supply without reciprocal choice — founder.** Count the whole ready group, including stranded members. Inspect the actual disjoint pairs available and recruit where another person would create a viable introduction.
2. **Trust lost in the first conversation — product lead.** Inspect abandonment by topic, mode, recognition misses and unanswered questions. Use a fixed set of fictional scenarios so a shorter interview cannot win by dropping important information.
3. **Fluent but inaccurate output — engineering lead.** Trace every shared claim to permissioned evidence. Test revisions that change the source after a card or a report has been drafted. A single unsupported public claim blocks the affected release.
4. **Safety coverage from another time zone — safety lead.** Assign a DC-hours responder and backup. Rehearse impersonation, suspected underage access, harassment, scams, urgent help and loss of coverage. Suspend new offers during serious unresolved incidents. Preserve existing support.
5. **Paid services consume scarce cash before demand is known — founder.** Start with deterministic adapters, meter attempts and retries, and cap each provider. Review spend before adding a channel. No live purchase is authorized by these documents.

## 5. Test the proposition before scaling it

### A. Comprehension and usefulness

Give five adults fictional scenarios. Have each use one mode, switch modes, inspect a deliberately mistaken fact, restrict a disclosure and return while a report is delayed. Ask them to describe what a future partner can see without coaching. Ask which sentence felt grounded, which overreached and what they would do next.

The initial usability target is four of five correctly distinguishing the private report, matching profile and introduction portrait. A genuine disclosure defect halts release regardless of this count. A small moderated study finds design defects. It cannot estimate market conversion.

### B. Minimal intervention test

Use comparable synthetic inputs for a short core and a core plus voluntary depth. Blind the output review to the path where practical. Count confirmed useful facts, unsupported statements, correction time, abandoned sessions and whether the report supplies a useful question. Optional-depth participants self-select. Do not attribute their outcomes to the extra questions without a controlled comparison.

Record time from start to Finish, active interview time, time to first editable review, report processing time and time to first offer separately. Test processing delay, permission denial and keyboard completion before adding a second voice. The detailed targets and benchmark are in [acceptance tests](Shero_Acceptance_Tests.md).

### C. DC distribution and economics

Reserve at most $60 for organizer distribution, $90 for optional research honoraria and $100 for a permitted targeted placement. First approach 12 organizers and seek one repeat distribution commitment. Then invite ten willing participants to share a link voluntarily. Pause a paid source if two genuine organizer waves or the $100 test fail to produce five newly ready participants after intake is available. Separate operator backlog from weak demand.

The $250 is included in the $1,200 scenario. At an illustrative $10 per completed interview, it buys 25 completions. Eligibility, verification, withdrawal and incompatible preferences reduce the number who can actually meet. Use the [roadmap budget](Shero_Product_Roadmap.md) as the only allocation. Reconfirm the remaining balance and any fixed commitments before spending.

Track cost per newly ready person, accepted pair and completed date, including staff time, failed interviews, reviews and unserved people. A hypothetical $21 monthly payment over three months with a 15% fee yields $53.55 before service costs. It cannot justify a higher assumed lifetime contribution. A future $15 or $25 per-person expression of interest is separate from real payment evidence. A paid introduction requires two decisions and a remedy for failed delivery.

### D. Decision after the first cohorts

| Evidence | Response |
|---|---|
| Users wait despite a good intake experience. | Focus on local access. Reconsider the community first, then the city, if two credible channels fail. |
| Members join for a private report but decline suitable proposals. | Test the matchmaking promise with people ready to meet. Do not count report consumption as a date. |
| Mutual acceptance is strong and completed dates are weak. | Examine availability mismatch, planning friction, discomfort and safety privately. |
| Date quality appears high with few respondents. | Report raw pair counts, coverage and member reach. Treat missing answers as unknown. |
| Repeated cohorts have useful outcomes and manageable costs. | Test one paid service on transparent terms. Size a financing request against the bottleneck and runway. |
| Legal review, processor behavior, response coverage or costs remain unresolved. | Keep the pilot closed. Continue limited discovery and synthetic testing within the available scope. |

**Investor evidence.** Bring three numbers with denominators to the first review. Show ready members and reciprocal coverage, resolved proposals that reached actual dates, and mutually positive first dates with paired-answer coverage. Separate immature cohorts from closed ones. A fundraising date or a promised round size must never determine release readiness.

## 6. Research that still matters

Use relationship research to choose questions and outcomes. Observations about established couples do not supply causal ranking weights. A person's tendency to like others, popularity and a particular pair's attraction are different signals. Preserve explicit boundaries, test first encounters and obtain separate permission for any longer-term follow-up.

The source index below retains the reading list from the 14 December analysis. It is a historical reference, with no vendor, pricing, legal or accelerator assumptions incorporated into the build. Recheck time-sensitive sources before relying on them. Before live intake, obtain a scoped review of consent, location, age, recordings, vendors, identity checks, international access, deletion and incident handling.

### Competitors and alternatives

- Overtone · [official product, launch and policy material](https://overto.ne/)
- Bumble · [Using Dates, powered by Bee](https://support.bumble.com/hc/en-us/articles/34865026348701-Using-Dates-powered-by-Bee)
- Ditto · [Washington page](https://tryditto.com/social/cities/washington)
- Amata · [About Amata](https://www.amata.ai/about/)
- Tinder · [Relationship Goals announcement](https://au.tinderpressroom.com/relationshipgoals)

### Matching research

- Horwitz et al. · [author-hosted Nature Human Behaviour paper](https://matthewckeller.com/publications/Horwitz_NHB_2023.pdf)
- Joel, Eastwick and Finkel · [Is Romantic Desire Predictable?](https://pubmed.ncbi.nlm.nih.gov/28853645/)
- Eastwick et al. · [A Worldwide Test of the Predictive Validity of Ideal Partner Preference Matching](https://static1.squarespace.com/static/504114b1e4b0b97fe5a520af/t/68068aa53eb8787d9a0ecebc/1745259179025/Eastwick2025JPSP.pdf)

### Distribution and app experience

- Apple · [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Apple · [Developer enrollment](https://developer.apple.com/help/account/membership/program-enrollment/)
- Apple · [Updating account information](https://developer.apple.com/help/account/membership/updating-your-account-information)
- Apple · [Account deletion](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion)
- Apple · [Age assurance Q&A](https://developer.apple.com/support/age-assurance/)
- Apple · [Small Business Program](https://developer.apple.com/app-store/small-business-program/)

### Formation, safety and privacy

- Stripe · [Atlas pricing and inclusions](https://stripe.com/atlas)
- Delaware · [Annual report and franchise-tax instructions](https://corp.delaware.gov/paytaxes/)
- AWS · [Face Liveness FAQ](https://aws.amazon.com/rekognition/face-liveness/) · [technical FAQ](https://docs.aws.amazon.com/rekognition/latest/dg/face-liveness-faq.html)
- Washington State AG · [My Health My Data guidance](https://www.atg.wa.gov/protecting-washingtonians-personal-health-data-and-privacy)
- Colorado AG · [Online Dating Safety](https://coag.gov/dating-safety/)
- California Assembly · [June 16, 2026 committee analysis, existing-law discussion](https://abp.assembly.ca.gov/system/files/2026-06/_6-16-26-b-p-hearing-agenda-w-consent-analyses.pdf)
- California Governor · [September 10, 2026 signing announcement](https://www.gov.ca.gov/2026/09/10/governor-newsom-signs-the-strongest-child-safety-chatbot-and-social-media-laws-in-the-nation/)
- US Government Publishing Office · [Public Law 119-129, Romance Scam Prevention Act](https://www.govinfo.gov/content/pkg/PLAW-119publ129/html/PLAW-119publ129.htm)
- KVKK · [Personal Data Protection Law](https://www.kvkk.gov.tr/Icerik/6649/Personal-Data-Protection-Law)

### Earlier vendor examples

- Vercel · [Terms of Service](https://vercel.com/legal/terms)
- Vercel · [Pricing](https://vercel.com/pricing)
- Supabase · [Pricing](https://supabase.com/pricing)
- ElevenLabs · [Agent billing explanation](https://elevenlabs.io/docs/help-center/product/eleven-agents/how-much-does-eleven-agents-cost)
- Twilio · [Verify pricing](https://www.twilio.com/en-us/verify/pricing)

### Funding, mobility and market context

- YC · [2027 application and Demo Day dates](https://www.ycombinator.com/blog/2027-app-and-demoday-dates/)
- YC · [Frequently asked questions](https://www.ycombinator.com/faq)
- YC · [Standard deal](https://www.ycombinator.com/deal/)
- e2vc · [firm's own profile](https://www.linkedin.com/company/e2-vc/)
- Techstars · [Investment terms](https://www.techstars.com/investment-terms)
- US Department of State · [Visitor visa guidance](https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visitor.html)
- Supabase · [Row-level security documentation](https://supabase.com/docs/guides/database/postgres/row-level-security)
- Bumble · [Q3 2026 Form 10-Q](https://www.sec.gov/Archives/edgar/data/1830043/000183004326000123/bmbl-20260930.htm)
- Match Group · [Q3 2026 Form 10-Q](https://www.sec.gov/Archives/edgar/data/891103/000089110326000163/mtch-20260930.htm)
- Meta · [official advertising-standards guidance](https://en-gb.facebook.com/business/learn/lessons/advertising-standards-best-practices?locale=en_GB) · [specific dating policy](https://transparency.meta.com/policies/ad-standards/restricted-goods-services/dating-ads/)
