# DC pilot schedule · One or two staffed batches?

**Synthetic planning only · February 2027 · Washington, DC time · $0 spent**

**Rehearse one Wednesday batch per week for three weeks.** The founder’s busiest week uses 16.5 of 20 hours. Allow $780 against the $1,200 ceiling before staffing. Expect a smaller second wave and fewer than 24 resolutions. **Neither schedule has verified human coverage.** Keep live intake and releases closed.

## Three-week comparison

Assume one assigned reviewer, [at most five disjoint pairs per staffed batch](../Shero_Product_Roadmap.md#4-first-ten-weeks), one open slot per member and releases by 6 pm. For planning, assume four delivered pairs per batch, all resolved within 48 hours. [Expiries count, operational cancellations do not](../../../packages/domain/metrics.ts#L57-L85).

| Feb 8–28 | One per week · recommended | Two per week |
|---|---:|---:|
| Release days | Wed 10, 17, 24 | Tue 9, 16, 23 and Fri 12, 19, 26 |
| Last decision deadline | Fri Feb 26, 6 pm | Sun Feb 28, 6 pm |
| Batches × five places | 3 × 5 = 15 | 6 × 5 = 30 |
| Resolutions at four per batch | 12 of 24 | 24 of 24 |
| Same assumption, one batch lost | 8 | 20 |
| Founder hours per full wave week | 16.5 of 20 | 18.5 of 20 |
| Founder hours in week 3 without intake | 11.5 | 13.5 |
| Founder hours over three weeks, two full waves | 44.5 | 50.5 |
| Modeled cash at maximum volume | $780 | $810 |
| Two responders covering decisions alone, hours/week | 96 | 192 |
| Two responders including review and daily access, hours/week | 168 | 294 |

Two batches per week require **80% of places to resolve** to reach 24. After one lost batch, that rises to 24/25. The first Tuesday release also needs enough ready pairs on Monday evening, the first day of intake. At one batch weekly, even perfect delivery of 15 pairs reaches at most 30 people. At least four of the [full-wave scenario’s 34 first-ready entrants](README.md#one-repeat-source) would receive no offer by February 28.

## Recommended calendar

| Date | Synthetic exercise |
|---|---|
| By Feb 7 | Rehearse a lost responder, delayed intent and a fresh batch after five spent places. Check [release evidence](../Shero_Product_Roadmap.md#5-what-must-work-before-real-introductions) and a cost ledger including renewals. Assume organizer screening took four hours in an earlier week. |
| Feb 8–12 | Model up to 25 codes. On Tuesday 6:30–8 pm, review up to six candidate pairs. Wednesday 5:30–6 pm, check current cards, permissions, both intents, capacity and staffing. Release zero to five. Protect each decision through its own deadline on Friday. Repeat this cycle weekly. |
| Feb 15–19 | If 17 become ready and eight distinct people receive offers, nine remain unserved. Two batches × four pairs × two people leave 16 possible first deliveries. Model **at most seven additional codes** assuming all seven might qualify. Reduce that number for repeat recipients, unfinished intake or eligibility gaps. |
| Feb 22–28 | No new intake planned. Check waits daily and review each eligible wait personally at [336 hours](../../../packages/db/waits.ts#L20-L37). Renewal preserves wait age. Compare simulated deliveries, expiries, cancellations, unserved entrants and costs. Mark outcomes pending. |

The smaller wave defers the 30–40 active goal. With 25 then seven intake checks, the three founder weeks cost **16.5 + 12.9 + 11.5 = 40.9 hours**. Record capacity holds separately from weak demand. Never promise an offer or loosen eligibility. If no later service is feasible, stop adding entrants.

**Conditional follow-up.** At four resolutions per batch, six Wednesdays through March 17 would reach 24. March service, renewals and follow-up require a new decision within the same total ceiling. Keep the original [outcome clocks](../../../packages/domain/metrics.ts#L353-L375). A Feb 8 entrant’s meeting window ends Mar 7. A last entrant on Feb 21 matures Mar 28 after 28 days plus seven for responses. For the February-only schedule, all Feb 26 acceptances have 14 days by Mar 12 at the corresponding time. Extending through Mar 19 decisions pushes that pair review to Apr 2.

## Founder hours and cash

**Workload assumptions.** Charge all curation to the founder. Per wave week, reserve five hours for 25 intakes × 12 minutes, one for six wait reviews, one for ten follow-ups and two for source and ledger work. Add two hours per batch, 30 minutes daily for operational coordination and two hours for rework. Keep safety duty and ordinary support staffing separate. If intake takes 18 minutes each, totals become **19 vs 21 hours**. Reduce intake or drop the second batch before exceeding 20. Preserve wait reviews and incident response.

**Fictional cash stress test, no quotes.** Under the [February 28 ceiling](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion), assume $400 independent review, $60 organizer distribution, $150 tools and $140 infrastructure and verification, plus $2 per attempted pair for delivery and retries. At 15 or 30 places the total is $750 + $30 or $60. Keep $190 of recruitment, $170 contingency and $30 tools unallocated. That leaves **$30 or $0** in the $200 infrastructure category. At $3 per attempt, two weekly batches need $230 there. Hold excess work. Paid staffing requires separate funding.

## Coverage gaps for Trust & Safety

**Availability model.** Budget 24 hours before each release for [review and intent](../../../packages/db/pairing.ts#L539-L545), then [48 hours for decisions](../../../packages/db/pairing.ts#L689-L727). Reviews can expire earlier when readiness lapses. Add daily 4–7 pm access for intake, renewals and support. Count overlapping hours once. These illustrative windows measure availability separately from active casework.

| Missing proof | One weekly | Two weekly |
|---|---|---|
| Continuous cover for both roles | Tue 4 pm–Fri 7 pm plus Mon, Sat, Sun 4–7 pm. 84 hours per role. | Mon 4 pm–Sun 7 pm. 147 hours per role, including weekend decisions. |
| Time outside proposed service | Four 21-hour gaps, 84 hours total | One 21-hour gap from Sunday evening |

1. **Founder and Trust & Safety** need a trained lead, backup, relief and ordinary support owner. Cover after-hours reports, paused chats, appeals and the March response period. A receipt can arrive with nobody on duty. Test a Sunday 7:01 pm report, expiring reviewer access and an unreachable primary. The [simulated urgent clock](../../../packages/db/operations.ts#L306-L313) can leave an hour or less after escalation.
2. **Developer and Trust & Safety** should prove handoffs across [24-hour shift limits](../../../packages/db/administration.ts#L90-L105), [daily service settings](../../../packages/db/migrations/042_administration.sql#L54-L70) and [new batch creation](../../../packages/db/migrations/011_pairing.sql#L1-L12). [M22](../validation/m22/README.md#customer-journey-checks) tested isolated controls. Continuous multi-day operation remains unverified.
3. **Stop on either responder’s absence or unresolved critical work.** Pause admissions, new interviews, offers and outbound delivery. Keep reporting, blocking and account controls available. Follow the [Trust & Safety restart checks](../trust-safety/coverage-runbook.md#safe-restart--f4-proposed). Never restore stale deliveries.

**Decision for the founder and Roadmap.** Keep one batch until the second window has a funded or otherwise confirmed roster, a successful handoff rehearsal, enough eligible pairs and a forecast within both caps. If either schedule needs paid coverage without separate funding, stay synthetic.

**[Wednesday stress test through March 17](stress-test.md)** · The follow-up counts the additional operator and after-hours coverage proposed by Trust & Safety. It compares the missed February 17 batch with uninterrupted service under the same slower intake assumptions.
