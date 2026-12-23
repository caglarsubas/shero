# From a DC event to a Shero signup

**December 23, 2026 · Public research and synthetic decisions · Enrollment closed**

**Updated readiness evidence.** Use the [onboarding and verification review](readiness.md) for planning. The 75% same-week assumption below is retained only for comparison.

**Retire 25% as the default.** I found no comparable DC study tracking unique people who saw an optional invitation through completed dating-app registration. At a **10% request rate** used for sensitivity, the earlier eight events yield about **three active members in week eight**. Even 14 much larger events yield 14. Test the first partner for up to $15 after approval. The evidence does not support promising 30–40 active members for $250.

## What was actually measured

| Evidence | Relevance to Shero |
|---|---|
| [Fotify’s Wharton singles mixer](https://fotify.app/blog/how-to-host-a-singles-mixer/) · Philadelphia, November 2026 | 129 browser profiles from over 600 guests, **under 21.5% of attendees**. Roughly 30% of profiles were created after the night. The host shared the link again. Guests could connect with people in the room without downloading an app. One vendor-reported event cannot establish the effect of the reminder or adoption of a separate service. |
| [Peared’s DC events](https://peared.io/faq) and [Hinge’s DC launch](https://www.lennysnewsletter.com/p/consumer-business-find-first-users?s=r) | Peared lets guests attend without the app but requires it to connect afterward. Its 65+ events and 3,000+ members give no signup denominator. Hinge required a download for entry. Both differ from an optional invitation to a future introduction. |
| [Yes Dating App booth](https://www.windandseacoconuts.com/conferences) | 394 downloads alongside 450 demos, with a gift for installation. Neither all attendees nor completed registrations were counted in that ratio. |
| [Inner Circle registration redesign](https://www.billiegray.com/projects/onboarding) | The product designer reports registration completion improving from 62.5% to 70.5%. This is a later step among people already registering. It gives no rate for event attendees. |

The old 25% was **requests per new DC viewer**, a different denominator from profiles per attendee. For example, if 75% of attendees see an offer, 25% of viewers request a code and two thirds of those register, the result is **12.5 signups per 100 attendees** before geography, repeats or limits. The Wharton result neither validates nor rules out that sequence.

## What two partners can deliver under different assumptions

Count a **request** before limiting invitations. Issue at most eight codes in each of the first two weeks, then 22 weekly. Count a **pilot signup** once on [valid redemption](../../../packages/db/account.ts#L404-L436) with [adult, District and account checks](../../../packages/db/metrics.ts#L182-L195). Keep waitlisted, first-ready and recently active members separate. The signup proxy does not measure installs or raw account creation.

Assume two thirds of issued codes become signups and 75% of those become ready that week, preserving the earlier 50% code-to-ready yield. Use 5%, 10% and 15% as sensitivity tests, with 25% for comparison. None is a measured DC rate. Hold [residence, visibility and overlap](overlap.md#from-visits-to-active-dc-members) and [weekly activity](retention.md#what-the-evidence-measures) constant. No organic or paid contribution.

In the eight-event plan each host distributes four times. In both 14-event plans, A distributes alone in weeks 1–2, then both distribute weekly through week 8. The room sizes below are visits per event at A and B. Active means qualified and active in the past seven days, including people already in introductions.

| Requests per new DC viewer | Signups per viewer before caps | W8 active, four events each at 60 / 100 | W8 active, both weekly from W3 at 60 / 100 | W8 active, both weekly from W3 at 200 / 150 | New DC viewers needed weekly after two full tests |
|---:|---:|---:|---:|---:|---:|
| 5% | 3.3% | 1.5 | 2.8 | 7.2 | 495 |
| **10%** | **6.7%** | **3.0** | **5.7** | **14.2** | **246** |
| 15% | 10.0% | 4.6 | 8.5 | 20.8 | 163 |
| 25% | 16.7% | 7.6 | 14.2 | 31.0 | 97 |

Four events each at 10% turn **640 visits → 158.1 fresh DC viewers → 15.8 issued codes → 10.5 signups → 7.9 first ready → 3.0 active in W8**. The two larger hosts together yield 44.8 signups and 33.6 first ready across eight weeks. Only 14.2 are active at the last cutoff. These comparisons assume the plan runs to completion even if the first test would have stopped.

## What would clear 30 in both weeks 7 and 8?

**More reach.** After two full eight-code tests, 97 fresh viewers weekly at 10% uptake yield 14.7 and 15.6 active. The table’s final column solves for the minimum constant weekly reach to average 30 or more at both cutoffs. At 10%, **246 weekly** means 1,476 additional people over six weeks. Expected activity reaches **30.0 and 32.3**, then 23.5 without new arrivals. The modeled chance of 30–40 at both cutoffs is **43.2%**. Even filling every code falls short if only half register and 75% become ready, yielding 23.3 and 25.1 active.

**Better conversion.** In the 200 / 150 rooms, the minimum modeled request rate is 27.7% at 50% readiness per code. It falls to 20.3% if readiness reaches 60% from W3. For example, **21% requests**, 75% registration and 80% readiness among signups from W3 yield **30.9 and 33.2 active**, with a 44.7% chance of staying within 30–40 at both cutoffs. This assumes 14 large events and stronger conversion, all unconfirmed.

**Host email.** [MailerLite](https://www.mailerlite.com/blog/compare-your-email-performance-metrics-industry-benchmarks) reports a 1.28% median click rate for entertainment and events. Give Shero every click and assume 20% of clickers request a code. Alongside the large rooms at 10% uptake, even 1,000 extra deliveries each week from W3 bring W8 to 17.9. Both cutoffs need about **6,643 fresh, permissioned DC recipients each week** across the same two hosts. This excludes event viewers and repeats. Neither list is verified.

**Referrals and one placement instead of email.** Give the large rooms six additional private requests in W5–8 and ten from one $100 placement through the same hosts in W7–8. Activity reaches only **17.4 and 19.6**. Weekly limits leave 4.99 additional first-ready members from the paid requests on average. Keep the placement on hold.

## The first decision after approval

1. **Qualify the first host by turnout.** At 10% requests, two 60-person rooms have only an 8.1% chance of five newly ready. Two 200-person rooms reach 83.6% under the same assumptions. The latter model 153 distinct DC viewers, 15.3 requests, 13.2 codes, 8.8 signups and 6.6 first ready. Screen for that scale before choosing A. A larger DC series such as [Singles on Socials](https://washingtonian.com/2025/05/08/the-ultimate-guide-on-how-to-date-in-dc/) could replace Spark Vibe. Keep Pitch-A-Friend as the second prospect. No dates, permissions or prices are confirmed.
2. **Test the reason to join.** Offer a private, reviewed introduction around a time the person can meet, without a public pitch. Test one host-controlled follow-up the next day. Separate same-night and seven-day totals. Count first requests before caps, capacity holds, valid signups and first readiness. A reminder adds no new viewer if the person already saw the offer. If exposure cannot be measured, report signups per check-in separately. Use aggregates only. No attendee lists or access to participants’ outcomes.
3. **Protect the budget and service.** Allow $15 combined for both waves inside the $60 host cap. [Change source below five newly ready](../Shero_Product_Roadmap.md#build-local-supply-deliberately) after both fair intake windows. Hold $90 for optional research and $100 for one permitted placement after intake works. Pause below five newly ready from it or with no added reciprocal choices. At $60, the eight-event 10% case costs $7.59 per newly ready and $19.73 per W8 active. The $160 placement scenario costs $3.85 and $8.16 respectively. Labor and coverage are separate.

**How to act on the test.** Five ready members justify considering another wave. They do not establish the pace needed for 30. If reach is strong and requests are scarce, test the value of an introduction after the event. If codes fill but only half register, investigate redemption and consent drop-off before buying more reach. If signups are strong but readiness lags, separate review delays from unavailable schedules and voluntary exits.

**Founder and Roadmap.** Keep the [entry path closed](../BUILD_STATUS.md) pending approval. The conditional routes assume all host distribution fits the $60 cap. The remainder of the $250 cannot fund routine placements. Reconsider an eight-week extension only with actual conversion, staffing and [reciprocal choices and wait reviews](README.md#weekly-scorecard-after-approval). Two staffed batches allow at most five pairs each. At 22 codes, [modeled founder work](schedule.md#founder-hours-and-cash) including two hours for distribution peaks at 19h 54m. Reduce intake when capacity tightens.

**Verification.** Run `node resources/docs/growth-operations/uptake.mjs`. The [signup model](uptake.mjs) uses the [shared audience calculation](audience.mjs), independent decisions and no return after a lapse. Probabilities describe fictional scenarios. No outreach, enrollment, personal data collection or spending occurred.
