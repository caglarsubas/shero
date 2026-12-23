# F1 · Keep a reserve through noon

**Fictional DC rehearsal · February 2027 · 38 people · No sign-off.** Keep the overnight reserve booked, authorized and paid through noon by default. Make 06:15 the earliest time the operator may end that assignment. A failed transfer leaves the existing shift intact. No recall, new hire or Wednesday change is needed.

**Budget $96 per Thursday above [protected Wednesday](f1-coverage.md#synthetic-results-and-costs).** The cost falls to $50 only if the transfer succeeds and the unused time can be canceled without charge. Until these terms and a staffed handover are verified, plan on retaining both reserves.

The [post-release rehearsal](f1-after-release.md) tests a second reserve already present when the replacement disappears at 06:16.

## Synthetic comparison

Minutes below measure **time without a reserve** between 06:15 and noon. The core lead and backup remain. Assume no replacements arrive and give no credit for unverified staff.

| Thursday plan | Added cost | Failed 06:15 handover | Replacement lost at 06:16 after a good check | Both unavailable at 06:15 |
|---|---:|---:|---:|---:|
| [$50 short shift](f1-thursday.md#proposed-roster-and-cost), no extension secured | $50 | 345 min | 344 min | 345 min |
| **Overnight reserve stays unless released** | **$50 or $96** | **0 min** | 344 min | 345 min |
| [$96 full extension](f1-coverage.md#same-incidents-separate-clocks) | $96 | 0 min | **0 min** | 345 min |

**Why noon.** With the incoming responder unavailable, only the noon end time covered every minute among 24 possible quarter-hour cutoffs. Even 11:45 leaves 15 minutes without a reserve. A later loss after early release requires another verified replacement. Immediately stop outreach on any missed check.

## Proposed handover · Feb 18

1. **Before the shift** confirm K1-R from midnight to noon, including authority, pay, access expiry and availability. Brief at 23:45. Without positive confirmation, treat cover as missing and hold opening. Feb 11 and 25 use K2-R. The [roster](f1-reserve.json) names the fictional operators and substitutes.
2. **06:00–06:05** · A-O checks T4’s access, conflicts, outstanding work and acceptance. Act on a known failure immediately. If unanswered by 06:05, K1-R stays to noon. Stop at 06:05, verify with K1-E by 06:07 and escalate by 06:10. A 06:06 acceptance cannot undo the miss.
3. **06:15** · Require a fresh confirmation and a recorded operator decision before releasing K1-R. On loss, stale evidence, conflict or silence, retain K1-R and stop. Verify by 06:17, escalate by 06:20. K1-X covers a missing operator. Confirm the remaining reserve every 15 minutes. If neither reserve is usable, involve the duty delegate and Developer immediately.
4. **11:45–12:00** · B-O checks K3-R. The incoming briefing provides no reserve coverage until noon. A failed check at 11:45 requires verification by 11:47 and escalation by 11:50. Require acceptance by 11:50 for an 11:45 offer. Never count K1-R after the 12-hour shift ends at noon. Recheck T4 and T5 independently before lunch and defer the break if cover fails.

## Same incidents replayed

- **Thursday 12:31.** With backup and regular relief lost, T4 and T5 each take one urgent case after fresh checks. Both triage by 12:33 and act at 12:34, due 12:36. If T4 remains unavailable and the break proceeds in the stress test, only **1/2** meets target under any option. With fewer absences both meet target. Preserve the [12:46 and 13:01 reviews, handback and deadlines](f1-thursday.md#synthetic-replay--feb-18).
- **Wednesday and after hours.** All eight combinations of early release and retention reproduced the [prior incidents](f1-coverage.md#same-incidents-separate-clocks). Zero minutes short at Wednesday lunch and release, including engineering diversion. A missed 17:45 check still cancels 18:00. The late midnight transfer still misses by two minutes. Sunday escalation, March succession, clock change and restart holds are unchanged.

## Cost under fee-free early release

Each retained shift adds 5¾ standby hours × $8 = **$46**. Totals include paid checks and the original $50 weekly Thursday work. Use the [same labor assumptions](f1-rehearsal.md#fictional-labor-costs-in-usd) and no new March batches.

| Thursdays retained to noon | Thursday additions over three weeks | Feb hours | Feb 8–28 labor | Through Mar 28 | Saved against fixed $96 |
|---:|---:|---:|---:|---:|---:|
| 0 | $150 | 3,782.25 | $65,082 | $120,154 | $138 |
| 1 | $196 | 3,788.00 | $65,128 | $120,200 | $92 |
| 2 | $242 | 3,793.75 | $65,174 | $120,246 | $46 |
| 3 | $288 | 3,799.50 | $65,220 | $120,292 | $0 |

Subtract any early-release charge from the $46 saving per release. At $46 or more, keeping both costs no more. No cancellation terms, callouts or funding are confirmed.

## Verification and human decisions

**Completed offline.** Run `python3 -B resources/docs/trust-safety/f1_reserve.py` to reproduce the [results](f1-reserve.json). The [script](f1_reserve.py) reruns the prior model, including 81 breaks, 4,700 quarter-hours and three 48-hour windows. No live system, staff or provider test ran.

**Pending.** Founder and staffing partner must confirm protected shifts, early-release terms and [separate funding](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion). Safety lead and Developer should time a denied takeover, conflicting check-ins, missing operator and post-release loss. The [two local identities](../../../packages/db/migrations/042_administration.sql#L28-L37) and [shift editor](../../../packages/db/administration.ts#L90-L107) do not establish this safeguard. Prove one authorized case owner, former access removal, continued reporting and [zero stale dispatch](../Shero_Acceptance_Tests.md#m22--fg-18-customer-journey-checks). Retest after corrections. Require [manual restart](coverage-runbook.md#safe-restart--f4-proposed), [F1–F4 decisions](founder-decisions.md), qualified independent review and a separate [product-owner release](../Shero_Acceptance_Tests.md#release-decision). Keep real intake, uploads and introductions off.
