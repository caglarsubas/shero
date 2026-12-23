# How many DC signups become ready for an introduction?

**December 23, 2026 · Growth & Operations · Public research and synthetic scenarios**

**Drop 75% same-week readiness from the forecast.** No comparable study tracked every signup through Shero’s checks and availability requirements. A middle scenario yields **48% by day seven and 58% by day 14**. Under those assumptions even filling every invitation slot produces only 25.5 active members in week eight. The two prospective partners have yet to demonstrate enough demand to fill those slots.

## What the evidence supports

| Published result | Denominator and limitation |
|---|---|
| [Skip’s designer](https://jinnylee.framer.website/Skip) reported about half of users left onboarding unfinished in its 2023 beta. | A chat-free dating product. The 60% completion figure was a goal. The case gives no comparable seven-day cohort. |
| [Inner Circle’s designer](https://www.billiegray.com/projects/onboarding) reported 62.5% → 70.5% registration completion after changes to photo upload and verification. | Registration already included some verification. Multiplying this figure by a separate selfie rate could count the same loss twice. |
| [Coffee Meets Bagel](https://ww.coffeemeetsbagel.com/newsroom/catfish-free-dating-with-coffee-meets-bagel-s-selfie-verification-feature) reported 70% of active users completed video selfie verification within the first month of rollout in 2026. [Feeld and Veriff](https://www.veriff.com/podcasts/veriff-feeld) reported 38% of profiles verified in 2025. | Active users and existing profiles are different populations. [Feeld’s check is optional](https://support.feeld.co/hc/en-gb/articles/17015023391260-Verify-a-profile-photo-so-members-know-you-re-real?page=1). Neither result tells us how many new signups passed all checks. |
| [Breeze and Prelude](https://prelude.so/blog/case-study-breeze) reported 92% → 93% verification completion. | This measures submitted phone numbers through successful one-time codes. It excludes people who never started and says nothing about age or photo checks. |

## Count the same people at two deadlines

Start with every unique [eligible invitation redemption](../../../packages/db/metrics.ts#L182-L195), including capacity holds. Track the original cohort even if people later stop. Count one [first readiness](../../../packages/db/migrations/020_metrics.sql#L1-L21) after the member confirms through [`POST me/readiness`](../../../packages/db/account.ts). Keep open introductions and [weekly activity](README.md#weekly-scorecard-after-approval) separate from eligibility for another offer.

| Synthetic middle case per 100 signups | By day 7 | By day 14, cumulative |
|---|---:|---:|
| Admitted and required intake finished | 70% → 70.0 | 75% → 75.0 |
| Also started verification | 85% → 59.5 | 90% → 67.5 |
| Cleared account, age, photo and sharing requirements | 90% → 53.6 | 95% → 64.1 |
| Confirmed settings, matching permission and availability within 14 days | 90% → **48.2** | 90% → **57.7** |

Each percentage is conditional on the preceding row at the same cutoff. Steps can overlap. Only the additional **9.5 people** enter in week two. Use actual signup timestamps after approval. The model aligns signups at the start of each week and gives no credit for first readiness after day 14. Track later completions separately in the real scorecard.

All transition rates are assumptions. [Local verification is simulated](../../../packages/db/setup.ts#L84-L123). Record starts, pending reviews, failed captures, retries, appeals, clearances and voluntary exits separately. Hold [every candidate requirement](../../../packages/db/candidates.ts#L332-L353) constant.

## Two partners and $250

Retain [10% invitation requests](uptake.md#what-two-partners-can-deliver-under-different-assumptions), two signups per three issued codes, eight codes per week for two weeks and at most 22 weekly thereafter. Use the [previous residence and overlap deductions](overlap.md#from-visits-to-active-dc-members) and [55% / 30% activity curve](retention.md#what-the-evidence-measures). These are full-run comparisons. A failed source test would stop earlier.

| Distribution over eight weeks | Signups | First ready by W8 | Active W7 | Active W8 |
|---|---:|---:|---:|---:|
| Four events each, 60 / 100 visits | 10.5 | 6.0 | 2.3 | 2.3 |
| A twice, then both weekly, 60 / 100 | 17.8 | 10.1 | 4.1 | 4.3 |
| Same 14 events, 200 / 150 | 44.8 | 25.3 | 10.2 | **10.8** |
| Large events plus six private requests and ten paid requests | 55.5 | 31.1 | 12.9 | **14.8** |
| Two full tests, then 246 new DC viewers weekly | 95.4 | 53.7 | 22.7 | 24.6 |
| Every code issued, irrespective of reach | 98.7 | 55.5 | 23.6 | **25.5** |

**Demand limits growth first.** The large events yield 9.1 active in W8 without late finishes and 10.8 including them. The lower and improved readiness cases yield 6.5 and 12.9. Even if every issued code immediately produced a ready member, these events would yield only 28.3 active at 10% uptake.

**Capacity limits the response.** To average at least 30 in both W7 and W8 with every slot filled, signup would have to reach **84.9%** of issued codes, or cumulative readiness **74.8%** with day seven held at 48.2%. At unchanged conversion, 29 weekly codes from W3 would deliver 30.6 and 33.2 but require **21h 18m**. Keep the 22-code limit and [19h 54m founder estimate](schedule.md#founder-hours-and-cash), including two hours for distribution. Reduce intake if retries exceed reserved rework time.

## A conditional route to 30–40

**Update.** The [calendar review](frequency.md) supersedes this schedule. Keep the calculation below only to show which assumptions drove the earlier result.

Use one larger DC singles series as A and a different host as B. [Singles on Socials and Pitch-A-Friend](overlap.md#what-the-public-numbers-mean) are examples to screen. The following requires **18 large events in ten weeks** at 200 / 150 visits, two A-only weeks then eight joint weeks. No partner has confirmed this schedule or price.

| Change one assumption at a time | Active W9 | Active W10 |
|---|---:|---:|
| Continue large events at 10% requests | 11.3 | 11.7 |
| Raise requests to 21% | 22.4 | 23.4 |
| Also raise code-to-signup to 75% | 25.2 | 26.3 |
| Also reach 58.3% ready by day 7 and 69.0% by day 14 | **30.2** | **31.5** |

The final row needs 161.6 issued codes, 121.2 signups and 82.2 first ready by W10. The modeled chance of 30–40 in both weeks is only **40.3%**. Without new codes W11 falls to 24.7. Holding W3 for the second test to mature moves the last two cutoffs to W10 and W11 at **29.9 and 31.3**. With weaker 40% / 20% activity, the uninterrupted plan reaches 23.6 and 24.4.

Time alone helps only with sustained supply. At 10% requests the large rooms reach just 12.6 active in W13. Filling all 22 weekly places after two full tests reaches 30.1 and 30.8 in W12–13 under the middle assumptions. This requires 258 codes and continued participation beyond the four-week activity benchmark. Both extensions need separate approval and staffing.

## Founder decision after approval

1. **Test A for $15 total.** Two 200-person events yield an illustrative 8.8 signups, 4.2 ready by each wave’s day seven and 5.1 by day 14. The chance of reaching five rises from 42.6% to 60.1%. Check both ages, allow fair intake time for capacity or review delays and [change source below five](../Shero_Product_Roadmap.md#build-local-supply-deliberately). Keep to two hosts.
2. **Find the actual loss.** Rehearse with fictional profiles. Test save and resume, clearer photo rejection reasons, a private correction and a visible next step for a pending check. Preserve text, appeals and explicit consent. The [eight-of-twelve usability target](../Shero_Product_Roadmap.md#first-priority--make-the-next-action-clear) tests unaided profile completion. It cannot establish actual readiness.
3. **Hold the placement.** Keep $60 for both hosts including the test, $90 for optional research and $100 for one permitted placement. At $60 the large-event example costs $2.37 per first-ready member by W8 and $5.56 per W8 active. At $160 with referrals and a placement these rise to $5.15 and $10.80. The paid part adds only 3.84 ready members after both tranches mature, below the five-member floor. Also stop if it adds no reciprocal options. No referral rewards.
4. **Scale only on observed evidence.** Require fresh audiences, confirmed costs and safety coverage. Maintain two staffed batches at most in this model, five pairs per batch, 14-day wait reviews and [28-day outcomes including never-served members](README.md#weekly-scorecard-after-approval). The recruitment cap excludes staffing. [Enrollment remains closed](../BUILD_STATUS.md).

**Reproduce** with `node resources/docs/growth-operations/readiness.mjs`. The [model](readiness.mjs) uses [independent decisions and weekly invitation limits](audience.mjs). Lower conditional percentages in table order are 55/75/80/80 at seven days and 60/80/85/85 at 14 days. Improved percentages are 80/90/90/90 and 85/95/95/90. No live verification, personal data collection, outreach, enrollment or spending.
