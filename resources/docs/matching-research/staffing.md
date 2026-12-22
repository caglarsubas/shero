# Experiment 10 · First openings with limited staff

[Research index](README.md) · [Saved results](staffing-results.json) · [Benchmark](../../../scripts/matching-research/benchmark-staffing.ts) · [Staffing calendar](../../../scripts/matching-research/review-roster.ts) · [Timing](../../../scripts/matching-research/review-timing.ts) · [Safeguards](../../../scripts/matching-research/review-safeguards.ts)

**Keep the protected first-opening rule as the next offline baseline.** In 400 pools, 2,479 of 16,000 fictional entrants met someone within 28 days, up from 2,407 at fixed staffing. The gain was 72 people, or 0.45 percentage points. In an independent 200 pools the gain was 48 of 8,000. Staff absences, availability, all outcomes and all members are simulated. The staffing assumptions have yet to be checked against actual rosters.

The rule has a cost. Taking the first staffed opening without the new checks reached 2,493 people, 14 more than protected timing. The checks prevented 11 of the 27 individual meeting losses observed under that approach. The remaining 16 losses all involved later arrivals. **Preserving everyone's current shortlist place does not guarantee the same outcome four weeks later.**

[Experiment 11](downstream.md) revisits the 16 individual losses and tests safeguards for people who join after a shifted review.

## Which people gained or lost a meeting?

Each comparison uses the same ordinary staff absences and the same fixed rule, `selectedGuard` from [Experiment 9](adaptive.md). A gain means a person met by day 28 only under the tested rule. A loss means they met by day 28 only under fixed staffing. The two groups can move independently when a review shifts. Offers and meetings by day 28 count people. Full-replay meetings count pairs. Extra reviews count slots used above that week's ordinary staffing level.

| First-opening variant | Extra reviews | Offered by day 28 | Met by day 28 | Gained | Lost | Meetings in 11 weeks |
|---|---:|---:|---:|---:|---:|---:|
| Fixed staffing | 0 | 9,160 | 2,407 | 0 | 0 | 1,998 |
| First staffed opening | 287 | 9,456 | 2,493 | 113 | 27 | 2,043 |
| Also retain ordinary pairs and total capacity | 284 | 9,452 | 2,494 | 113 | 26 | 2,044 |
| Also preserve remaining individual and joint options | 218 | 9,387 | 2,479 | 88 | 16 | 2,037 |
| **Protected, including recovery priority** | **218** | **9,387** | **2,479** | **88** | **16** | **2,037** |
| Also require backups after two withdrawals | 173 | 9,345 | 2,469 | 75 | 13 | 2,029 |
| Forbid any loss of a current option | 168 | 9,339 | 2,468 | 73 | 12 | 2,030 |
| Protected with two weeks of notice | 184 | 9,349 | 2,462 | 69 | 14 | 2,026 |

Of the 113 people who gained under the first staffed opening, 86 still gained under protected timing and 27 lost that gain. Another two gained only under protected timing. Of the original 27 people who lost, 16 still lost and no one else joined them in the main run. This last property did not hold on every calendar. With fully available staff, protection avoided four losses but introduced one new loss.

The protected rule improved day-28 reach in 36 pools, tied in 361 and fell behind in three. The paired mean improvement was 0.180 people per pool with standard error 0.0353. Against the first staffed opening it was −0.035 with standard error 0.0196. All errors in the [results](staffing-results.json) use paired differences across pools. They do not include uncertainty about staffing rates, models, wording or the simulated response mechanism.

### Groups under protected timing

| Entrants | People | Fixed met | Protected met | Gained | Lost | Lost first offer by day 28 |
|---|---:|---:|---:|---:|---:|---:|
| All | 16,000 | 2,407 | 2,479 | 88 | 16 | 27 |
| Arrived after week one | 11,200 | 1,514 | 1,580 | 82 | 16 | 27 |
| One available window | 8,000 | 789 | 812 | 26 | 3 | 13 |
| Both | 5,589 | 486 | 507 | 24 | 3 | 13 |
| Arrived in weeks six through eight | 4,800 | 603 | 624 | 28 | 7 | 19 |

Groups overlap. All entrants stay in the denominator, including people who withdrew or had no legal partner. Seven of the 27 people who lost a first offer by day 28 received one later. Two of the 16 people who lost a meeting by day 28 met later. Follow-up stops at week 11, giving late entrants less time for recovery after day 28.

The [weekly impact audit](../../../scripts/matching-research/shift-impact.ts) found 150 missing person-weeks of offers across 146 people. It counts weeks with an offer under fixed staffing and none in the trial, excluding people who already met in the trial. A change in partner in the same week still counts as an offer. Of these 146 people, 65 received a later offer after their first missed week. The audit compares completed histories. The matcher never sees the other policy's choices or outcomes.

## How a review can move

Each pool starts with 12 members. Four arrive in each of the next seven weeks. Three follow-up weeks give everyone four decisions from arrival. Readiness renewals, shared availability changes, withdrawals and potential outcomes are drawn before replay. Each algorithm sees its own current eligible queue. A declined, cancelled or missed offer consumes one review and excludes that pair. Only a meeting closes both queues.

1. **Earn a review.** Ordinary staffing is three reviews per week. An absence removes one. One transferable slot can be saved only when even a maximum matching cannot fill all three. At least two slots remain. No borrowing from future weeks or from follow-up is allowed.
2. **Wait for the first usable opening.** A pool may save at most two reviews over intake. A credit becomes usable after one week, or two in the longer-notice trial. It expires after its third subsequent week or after week eight, whichever comes first. Spend the oldest eligible credit first. Never move more than one review in or out in a week.
3. **Check staff and demand together.** The calendar must have an approved on-call reviewer who is present that day. Another disjoint pair must fit. An extra review can take a two-slot week to three or a three-slot week to four. If staffing, demand or the safeguard fails, try again within the original deadline.
4. **Close the books.** Of 13,200 ordinary review slots, 662 were lost to absences. The protected policy saved 592 idle reviews, used 218 and let 374 expire. That left 12,164 deployed slots and 10,019 offers. Of 4,225 mutually accepted offers, 1,612 were cancelled, 576 were missed and 2,037 became meetings. The expiry of an unusable credit does not represent an additional offer lost that week.

| Illustrative parameter | Standard | Tight | Open |
|---|---:|---:|---:|
| Weekly probability of losing one ordinary reviewer | 15% | 15% | 0% |
| Can transfer one idle review when three are staffed | 70% | 40% | 100% |
| Pool has a two-week block on incoming standby | 35% | 60% | 0% |
| Standby approved outside a block | 75% | 50% | 100% |
| Present given approval | 85% | 65% | 100% |

Blackouts start uniformly in weeks one through seven. The standard and tight calendars use the same absence and staffing draws. In the standard run 168 opportunities with a usable credit lacked standby approval, and a further 66 lacked a confirmed reviewer on the day. These are weekly decisions, so a credit can encounter several barriers. Notice measures the lead time from saving a credit to activating a previously announced on-call slot. The simulation assumes the on-call roster already exists. It does not estimate pay, individual shift lengths, travel, bookings that require a firm commitment before demand is known, or a reviewer shared across pools.

## How members retain opportunities

The selected models, historical risk floor, wait protections, two-withdrawal test for displaced members and individual protections for later and one-window entrants carry forward from [Experiment 9](adaptive.md#what-the-safeguards-cover). The [ordinary reference audit](../../../scripts/matching-research/benchmark-adaptive.ts) uses the actual base staffing on each policy's own queue. The protected run kept all 11,123 later-arrival and 7,314 one-window reference places. For the 15 protected member-weeks with a changed partner, neither cancellation estimate rose and predicted meeting probability never fell.

The new checks run only when staff and demand allow another review.

- Preview both allocations with the same prior history. Preserve every ordinary pair, the remaining maximum pair count after accounting for the extra offer, and prior deferrals. Verify that the actual allocation matches the approved snapshot and pair set. Record only the committed decision.
- Remove the ordinary offers from the current graph. Find other people whose possible partners include an endpoint of the extra pair. Refuse a shift that removes anyone's last option. Two people may each have a backup yet need the same partner. The [joint coverage test](../../../scripts/matching-research/shift-protection.ts) preserves simultaneous coverage of affected people in one wait-prioritized maximum before the extra review. The stricter variants either require simultaneous backups after up to two withdrawals or reject every loss of a neighbor.
- On a protected release, carry a priority claim for each affected member and for both participants if the extra offer fails. Preserve claims across readiness gaps. Only currently eligible people enter the matcher. Existing deferrals come first, and another shift cannot take a further option from someone with a pending claim. A subsequent offer clears the claim even if it fails. Withdrawals are counted separately at the end.

Of 77 vetoes, three prevented a change to ordinary pairs, 71 prevented someone from losing their last partner and three prevented a loss of simultaneous coverage. Across approved releases no one lost their last partner or the tested joint coverage. The less restrictive first staffed opening recorded 76 cases of a lost last option among releases with a uniquely identifiable extra pair. Three expansions also rewrote ordinary pairs and are excluded from that count.

The protected run tracked 427 claims from 71 losses of an option and 178 unsuccessful extra offers involving two people each. There were 254 subsequent offers to claimants, 68 withdrawals before another offer and 105 unresolved claims at the end. **The recovery priority itself produced no additional returns in this run.** The joint checks without recovery had the same day-28 reach. The evidence supports preventing losses before release more strongly than relying on priority afterward.

Looking just at the 71 times a waiting member lost a possible partner, the member received a later offer in 41 cases, withdrew in nine and had no further offer in 21. The [release trace](../../../scripts/matching-research/benchmark-staffing.ts) groups each lost meeting by the person's earliest recorded role within 28 days. Of the 16 meeting losses, three were people offered an extra review and 13 were neither recipients nor directly affected neighbors. None had a lost option as their first recorded role. These are descriptive associations. Even refusing every immediate loss of a neighbor left 12 lost meetings. A local graph check cannot anticipate who will join or be available later.

## How sensitive is the result to staffing?

The first two rows reuse the same members, potential outcomes and ordinary absences. Tightening transfer and standby availability cut the gain from **72 to 16 people**. Combining tight staffing with two weeks of notice left a gain of just six. A credible operational estimate needs real measurements of how often an idle slot can be moved and how often the receiving reviewer is present.

| Calendar and demand | Pool indices | Pools | Fixed met | First staffed opening | Protected met | Protected gain / loss | Protected extra reviews |
|---|---|---:|---:|---:|---:|---:|---:|
| Standard | 20000–20399 | 400 | 2,407 | 2,493 | 2,479 | 88 / 16 | 218 |
| Tight | 20000–20399 | 400 | 2,407 | 2,428 | 2,423 | 20 / 4 | 84 |
| Fully staffed | 20000–20199 | 200 | 1,280 | 1,354 | 1,342 | 80 / 18 | 181 |
| Standard with heavier member disruptions | 21000–21199 | 200 | 781 | 800 | 793 | 15 / 3 | 60 |
| Standard independent confirmation | 22000–22199 | 200 | 1,173 | 1,237 | 1,221 | 51 / 3 | 117 |

The five comparisons cover 752,400 weekly allocation decisions. The open calendar retains credit expiry in the new variants, even with guaranteed cover. The prior unrestricted rule reached 1,385 there, using 328 extra reviews. In the independent confirmation, the protected gain was 0.240 people per pool with paired standard error 0.0564. In the disruption test it was 0.060 with standard error 0.0242. Tight staffing yielded 0.040 with standard error 0.0153.

## Earlier algorithms on the same pools

The main comparison contains 80 earlier fixed policies and variants, five earlier transfer policies and seven new settings. The earlier transfer controls below respect ordinary absences and the two-slot minimum but assume unrestricted transfers and force repayment by week eight. They show what that flexibility buys. They cannot be scheduled on the standard calendar. The open calendar separately runs all 95 previous settings, including ten schedules that pre-spend later reviews or add funding.

| Rule | People met by day 28 | Lost vs fixed | Later places omitted | One-window places omitted |
|---|---:|---:|---:|---:|
| Batch wait | 2,384 | 181 | 491 | 227 |
| Coverage-preserving wait | 2,394 | 15 | 0 | 0 |
| Product of reciprocal scores | 2,989 | 664 | 2,224 | 1,874 |
| Harmonic fit | 2,978 | 681 | 2,232 | 1,895 |
| Personalized | 2,490 | 277 | 634 | 340 |
| Hybrid | 2,429 | 84 | 92 | 42 |
| Dynamic | 2,410 | 45 | 43 | 18 |
| Uncertainty-aware | 2,409 | 11 | 2 | 0 |
| Proactive | 2,408 | 7 | 2 | 0 |
| Combined forecast with one-window floor | 2,411 | 5 | 2 | 0 |
| Fixed with both safeguards | 2,407 | 0 | 0 | 0 |
| Earlier first opening, unrestricted | 2,604 | 49 | 0 | 0 |
| Earlier access rule, unrestricted | 2,573 | 31 | 0 | 0 |
| Earlier late reserve, unrestricted | 2,568 | 27 | 0 | 0 |
| **Protected first staffed opening** | **2,479** | **16** | **0** | **0** |

Product scoring had the highest total reach and gave up thousands of current reference places. Even with no new safety checks, ordinary staffing restrictions reduced the earlier first-opening gain from 197 to 86 people. Assuming unrestricted transfers would substantially overstate the feasible gain.

## Reproduce and verify

The benchmark reuses [the frozen fit, calibration and model-selection splits](adaptive.md#data-separation) and cached scores on the same held-out note families. It adds fresh simulation pools without requesting model inference, accessing member data or modifying production behavior. The independent confirmation varies the pools while retaining the same simulation assumptions and text families.

From the repository root run the following commands.

```sh
pnpm exec tsx scripts/matching-research/benchmark-staffing.ts | cmp - resources/docs/matching-research/staffing-results.json
pnpm test tests/matching-review-*.test.ts tests/matching-shift-*.test.ts tests/matching-opening-comparator.test.ts tests/matching-staffing-benchmark.test.ts
pnpm typecheck
```

The [timing tests](../../../tests/matching-review-timing.test.ts) check all 13,122 eight-week demand and notice combinations. The [coverage oracle](../../../tests/matching-shift-protection.test.ts) enumerates every possible extra edge in all 1,024 five-vertex graphs. The [safeguard tests](../../../tests/matching-review-safeguards.test.ts) check identity changes, competing claims, readiness gaps and failed offers. The [regression test](../../../tests/matching-staffing-benchmark.test.ts) repeats the entire study, checks the saved output and reconciles staffing, individual and group totals.
