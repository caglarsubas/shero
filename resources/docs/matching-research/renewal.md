# Experiment 15 · Readiness renewal and availability coordination

[Research index](README.md) · [Recovery timing](clock.md) · [Planner](../../../scripts/matching-research/renewal.ts) · [Benchmark](../../../scripts/matching-research/benchmark-renewal.ts) · [Main sample](renewal-confirmation.json) · [Replication](renewal-replication.json) · [Follow-up](renewal-followUp.json) · [Asynchronous renewal](async.md)

## Decision

**Advance the version that protects transferable reviews for further offline study.** When a member is owed another opportunity and has no current eligible partner, use spare review capacity to ask about readiness or a specific shared time. Skip the request if filling that place would prevent staff from saving a review for a later week.

Across two independent samples of 3,000 synthetic pools each, this version reached **577 more blocked members with a meeting by day 28** than immediate recovery alone. It also reached 520 more later arrivals. The latter gain includes 644 people who gained a meeting and **124 who lost one**. Members in those two groups can overlap with the blocked cohort. Preserving today's introductions did not ensure that everyone retained their future opportunities.

Using every spare place led to more meetings but also more losses. Allowing outreach during full reviews omitted thousands of existing shortlist places. Keep that version as an experimental control only. These simulations sent no messages and changed no live matching, eligibility, staffing or booking behavior.

## Who was blocked

The reference policy is [Experiment 14's immediate recovery without holds](clock.md#independent-follow-up), called `firstDispatch` in the results. It uses the first available staffed opening for a qualifying recovery and preserves calendar escalation after two rounds. Each pool has 40 members, eight weeks of arrivals and three more weeks of observation.

- A **blocked obligation** encountered at least one subsequent week without confirmed readiness or without an eligible partner on the reference path. An eligible member losing a capacity contest alone does not qualify. Of 149,423 reference obligations, 101,618 met this definition across 93,359 people.
- **Day 28** covers the first four weekly rounds from each person's own arrival. Membership in the blocked group is fixed retrospectively from the full reference history. A blockage may occur after day 28. These counts compare the same people across policies, including those never contacted. They are unsuitable for estimating a member's probability of responding.
- **Recovery of a specific obligation** requires the same member, opening week and cause in both runs. The next offer to that person closes the obligation. A cancellation or no-show can open another. Withdrawals, unresolved cases and unmatched claims remain separate. Members can have several claims but count only once toward meeting reach.
- The **overdue and still open** subset consists of blocked reference claims that passed their calendar deadline and remained open at observation end. It excludes withdrawals and recently opened cases. We count a meeting for that claim only on the offer that closed it.

## Main results and replication

Both samples use the same frozen policies, forecasts and response assumptions. They cover 240,000 members, including 168,000 later arrivals and 84,035 later arrivals with one scheduling window. The last column counts completed pairs over all eleven weeks. All other meeting and first-offer columns count people by day 28.

| Policy | Blocked met | Later met | Later offered | Later with one window met | Calendar-timely recoveries | Completed pairs |
|---|---:|---:|---:|---:|---:|---:|
| Fixed staffing | — | 22,435 | 90,223 | 7,267 | — | 29,266 |
| Adaptive budgets | 3,611 | 23,068 | 92,266 | 7,594 | 47,651 | 29,568 |
| Individual guarantee | 3,603 | 23,063 | 92,208 | 7,588 | 47,650 | 29,562 |
| Immediate recovery | 3,598 | 23,081 | 92,249 | 7,593 | 47,722 | 29,565 |
| Renewal only | 4,108 | 23,485 | 93,499 | 7,737 | 49,446 | 29,994 |
| Coordination only | 3,986 | 23,441 | 93,329 | 7,733 | 49,240 | 29,955 |
| Both, any spare place | 4,300 | 23,649 | 93,910 | 7,801 | 49,894 | 30,151 |
| Wait for a prior blocked week | 3,998 | 23,449 | 93,399 | 7,733 | 48,995 | 29,954 |
| **Both, protect transferable reviews** | **4,175** | **23,601** | **93,793** | **7,791** | **49,531** | **30,086** |
| Allow full reviews too | 4,674 | 23,412 | 93,482 | 7,810 | 51,584 | 30,137 |

Fixed staffing runs without an obligation ledger. Its table entries cover only population outcomes. The eligible clock and the calendar clock still run on every recovery policy. Compared with immediate recovery, protecting transferable reviews reduced calendar escalations from 78,491 to 76,960. It used 1,852 saved reviews versus 1,843, with the same overall staffing allocation. Mean reciprocal fit per completed pair was 37.27 versus 37.26.

In the main and replication samples respectively, protecting transferable reviews increased the number of blocked members meeting per pool by 0.0910 and 0.1013, with paired standard errors of 0.0075 and 0.0081. Using every spare place gave increases of 0.1160 and 0.1180, with standard errors of 0.0086 and 0.0089. The uncertainty estimates describe variation across simulated pools under fixed assumptions.

## Whose opportunity changed

Each entry below compares the same person or claim with immediate recovery. Gains and losses are separate counts, so the reader can see how much turnover a net improvement hides.

| Rule | Prompts | Later meeting gains / losses | Later first-offer gains / losses | Blocked meeting gains / losses | Blocked claims gaining / losing a recovery offer |
|---|---:|---:|---:|---:|---:|
| Renewal only | 14,938 | 541 / 137 | 1,532 / 282 | 536 / 26 | 2,161 / 113 |
| Coordination only | 11,804 | 488 / 128 | 1,293 / 213 | 420 / 32 | 1,770 / 97 |
| Both, any spare place | 18,933 | 766 / 198 | 2,042 / 381 | 745 / 43 | 2,674 / 150 |
| Wait for a prior blocked week | 14,087 | 475 / 107 | 1,350 / 200 | 420 / 20 | 2,117 / 98 |
| **Both, protect transferable reviews** | **16,572** | **644 / 124** | **1,772 / 228** | **612 / 35** | **2,473 / 105** |
| Allow full reviews too | 45,596 | 1,405 / 1,074 | 3,797 / 2,564 | 1,262 / 186 | 4,519 / 876 |

Protecting transferable reviews preserved every ordinary pair in each affected round. Among later arrivals with one window, 240 gained a meeting and 42 lost one, compared with 275 gains and 67 losses when using every spare place. Over all members, 100,741 blocked obligations had matching openings under the protected rule. Of those, 4,060 received an earlier offer and 156 a later one, including newly delivered and lost offers. Another 877 openings were unmatched.

For example, in [pool 83078](renewal-standard.json), member 27 arrived in week five with a single window and missed the shortlist in week six. Under immediate recovery their claim remained unresolved through week eleven. In week eight of the combined replay, member 39 confirmed a change to member 27's existing time. Both confirmed that window, the pair received an offer and met, and the ordinary introduction of members 25 and 38 went ahead. The JSON uses zero-based week indices.

## Cases still overdue at the end of the reference run

Of 36,630 blocked obligations that remained overdue and open, 36,273 had the same opening under the protected rule. The planner contacted the named claimant in 6,520 of these cases. **2,020 received a recovery offer and 389 met on that offer.** A changed path can help someone who was never prompted, so these counts include indirect effects. The 357 unmatched openings receive no credit. This stricter measure describes the small share of the hardest cases we actually reached.

| Rule | Comparable overdue openings | Delivered | Met on that offer |
|---|---:|---:|---:|
| Renewal only | 36,254 | 1,742 | 344 |
| Coordination only | 36,318 | 1,417 | 275 |
| Both, any spare place | 36,098 | 2,133 | 413 |
| Wait for a prior blocked week | 36,363 | 1,816 | 356 |
| Both, protect transferable reviews | 36,273 | 2,020 | 389 |
| Allow full reviews too | 35,162 | 3,547 | 642 |

The full-review control produced 4,436 omissions of existing later-arrival places and 1,892 omissions of existing one-window places on the original shortlist. A check against the newly expanded graph alone would have missed them.

## Independent follow-up

After inspecting the two samples, we favored preserving transferable capacity. We ran the same rules on [3,000 more pools](renewal-followUp.json) containing 46,614 blocked members and 18,188 overdue open cases. These pools are separate from all figures above.

| Rule | Prompts | Blocked met by day 28 | Overdue cases served | Later met by day 28 | Later meeting losses | Later first-offer losses | Later with one window met |
|---|---:|---:|---:|---:|---:|---:|---:|
| Immediate recovery | 0 | 1,804 | 0 | 11,565 | 0 | 0 | 3,789 |
| Both, any spare place | 9,384 | 2,116 | 974 | 11,816 | 87 | 172 | 3,889 |
| Both, protect transferable reviews | 8,203 | 2,064 | 925 | 11,786 | 54 | 104 | 3,880 |

With transferable reviews protected, 52 fewer blocked members and 30 fewer later arrivals met than when every spare place was used. It also required 1,181 fewer prompts, with 33 fewer later-arrival meeting losses and 68 fewer first-offer losses. The corresponding paired differences for those losses were −0.0110 and −0.0227 per pool, with standard errors of 0.0027 and 0.0038. The recommendation gives weight to individual losses and contact burden. A team optimizing solely for aggregate meeting reach would make a different choice.

## Response assumptions and workload

All rates are illustrative. Each member independently opts into reminders with probability 80%. One in ten simulated prompts receives a decline, which stops further prompts to that person. Otherwise a confirmation requires feasible availability. The standard probabilities on the original draw are 60% for a renewal with a shared time, 75% for keeping a time and 50% for moving. The lower-response scenario uses 30%, 40% and 25%. A missing overlap or unresolved response leaves the proposal unconfirmed. No individual receives more than two prompts over eleven weeks, with at least one intervening week. A coordination proposal costs two prompts.

Across the two main samples, protecting transferable capacity produced 14,072 proposals and 16,572 prompts to 15,548 people. There were 1,696 declines and 9,946 silent responses. Of the 2,751 confirmed proposals, 1,829 came from renewal and 922 from coordination. All became offers. Of those, 1,600 introductions were declined, 431 cancelled, 157 ended in a no-show and 563 produced a meeting. The system completed **521 additional pairs** over the reference run. This net change accounts for other introductions lost or created downstream.

| Protected rule | Pools | Prompts | Confirmed offers | Meetings on those offers | Change in blocked members met | Change in later arrivals met |
|---|---:|---:|---:|---:|---:|---:|
| [Standard staffing](renewal-standard.json) | 400 | 1,127 | 198 | 44 | +59 | +55 |
| [Full staffing](renewal-open.json) | 200 | 595 | 108 | 21 | +22 | +25 |
| [Tight staffing](renewal-tight.json) | 400 | 1,171 | 210 | 46 | +59 | +53 |
| [Availability stress](renewal-stress.json) | 1,000 | 4,183 | 629 | 96 | +70 | +71 |
| [Main sample](renewal-confirmation.json) | 3,000 | 8,316 | 1,360 | 272 | +273 | +231 |
| [Lower response, same pools](renewal-low.json) | 3,000 | 8,295 | 537 | 106 | +115 | +91 |
| [No confirmations](renewal-silent.json) | 200 | 534 | 0 | 0 | 0 | 0 |

Both changes count people by day 28 against immediate recovery. Do not add these rows together. Staffing scenarios and response checks reuse pools. When nobody confirmed, every outreach variant reproduced the entire reference offer history and obligation ledger.

**Next experiment.** Model the time and effort of obtaining a reply. Compare asynchronous opt-in renewal with a per-reviewer contact budget and a limit on downstream losses. Measure whether a proposal stays feasible until a reply arrives, keep the existing calendar escalation active and audit people who lose later opportunities. The current simulation assumes replies arrive before the review, gives reminders no separate staff cost, and uses synthetic response, acceptance and meeting outcomes. It cannot establish real engagement, safety, actual dates or willingness to meet again.

## Comparison with earlier algorithms

The [broad control run](renewal-controls.json) replays 108 existing configurations on 400 standard pools and 118 on 200 fully staffed pools. The [standard](renewal-standard.json) and [fully staffed](renewal-open.json) comparisons also include the five individual-guarantee variants and all six recovery timing rules. Fixed staffing and adaptive budgets reproduced the independent control results on both calendars.

Here the loss columns compare against **fixed staffing**, so the numbers have a different reference from the shared-claim analysis. The last column counts omitted wait-order places, including repeated weeks. The categories overlap. For outreach during full reviews, the last row measures omissions against the original shortlist before the new opportunity changed the graph.

| Standard staffing, 400 pools | Later met | Later meeting losses | Later first-offer losses | Later / one-window shortlist omissions |
|---|---:|---:|---:|---:|
| Reciprocal product | 2,057 | 465 | 734 | 2,229 / 2,049 |
| Hybrid | 1,466 | 67 | 104 | 87 / 53 |
| Dynamic | 1,470 | 33 | 53 | 41 / 26 |
| Uncertainty-aware | 1,470 | 14 | 9 | 1 / 0 |
| Proactive | 1,472 | 11 | 7 | 1 / 0 |
| Combined outcome models | 1,474 | 12 | 6 | 1 / 0 |
| Fixed staffing | 1,475 | 0 | 0 | 0 / 0 |
| First protected opening | 1,534 | 20 | 31 | 0 / 0 |
| Loss-only timing | 1,496 | 5 | 4 | 0 / 0 |
| Adaptive budgets | 1,503 | 4 | 4 | 0 / 0 |
| Individual guarantee | 1,499 | 4 | 4 | 0 / 0 |
| Immediate recovery | 1,501 | 4 | 5 | 0 / 0 |
| Both, any spare place | 1,560 | 13 | 29 | 0 / 0 |
| Both, protect transferable reviews | 1,556 | 11 | 26 | 0 / 0 |
| Allow full reviews too | 1,552 | 51 | 142 | 286 / 110 |

Reciprocal product reached more members while giving up many protected places. That trade-off is outside the access constraints used here. The timing policies also differ in how they use available reviewers. The comparisons isolate outreach most directly against immediate recovery on the same roster.

## How the planner works

1. Apply arrivals, completed meetings and withdrawals. Before assigning reviewers, look for an open recovery obligation from a previous round. The claimant and a compatible partner must each have no ordinary eligible edge. At least one must be ready. A previously failed pair cannot try again.
2. Use at most one proposal per pool per week. Prioritize a claimant's last round inside day 28, then the earliest calendar deadline, one-window status and stable ID. Prefer a partner with an open obligation, then use waiting order. A delayed comparison requires a previous completed week of absence or no eligible edge.
3. **Renewal** asks an absent claimant to renew for one compatible window. The other member already has confirmed readiness and an available time. The simulator computes the intersection privately after the request is chosen. The planner cannot read an absent member's current availability to decide whom to ask.
4. **Coordination** considers two ready members with disjoint times. One keeps an existing time and only a member with multiple windows can be asked to move. Both must explicitly confirm the same proposed time. Two incompatible single-window schedules remain unchanged.
5. The [replay](../../../scripts/matching-research/dynamic.ts) adds at most one pair for that week. It never activates other edges for an absent member. No response or a decline leaves the graph unchanged. A confirmation allows review of this opportunity only. Existing offer, acceptance, cancellation and meeting rules remain in force.
6. The [staffing check](../../../scripts/matching-research/benchmark-staffing.ts) recomputes the ordinary optimized pairs before a spare-place addition and asserts every pair survives. The [credit check](../../../scripts/matching-research/review-timing.ts) skips a proposal if the last spare slot could be saved under current mobility, notice and earning limits. This protects the immediate opportunity to save a review. It cannot predict future partners, meetings or staffing.
7. [Existing risk limits](budget.md) continue to apply to shifted reviews, with cumulative meeting and first-offer scores capped at 0.085 and 0.15 per pool. An outreach offer in spare capacity uses no shifted review and receives no separate downstream risk charge. The [outreach audit](../../../scripts/matching-research/renewal-audit.ts) rebuilds the original graph. The [impact audit](../../../scripts/matching-research/renewal-impact.ts) measures subsequent changes, including losses to people who received no reminder.

In a future interface, a member could use text or explicitly activated voice to propose a time. Keep the proposal private and correctable. Consent to reminders, renewed readiness, permission to share information, acceptance of an introduction and a booking are separate decisions. A casual mention of availability grants none of them. The current work only simulates the first two steps.

## Reproduce and verify

The [fixture](../../../scripts/matching-research/renewal-fixtures.ts) regenerates fictional preferences, underlying compatibility and six possible time windows before filtering for overlap and disruption. It asserts exact agreement with ordinary weekly edges. Previously nonoverlapping pairs receive reproducible language and outcomes keyed by pool, week and pair. Identical offers use identical outcomes across policies. The planner sees current eligibility and responses, with future outcomes restricted to the simulator. Forecast selection and thresholds remain frozen.

| Synthetic pool IDs | Purpose |
|---|---|
| 83000–83399 | Standard and tight staffing, first 200 also fully staffed |
| 84000–84999 | Greater availability stress |
| 85000–87999 | Main sample and lower response rates, first 200 also without confirmations |
| 88000–90999 | Independent replication |
| 91000–93999 | Follow-up after reviewing the initial two samples |

Each JSON file can be regenerated independently. From the repository root, run the commands below.

```sh
pnpm exec tsx scripts/matching-research/benchmark-renewal-controls.ts |
  cmp - resources/docs/matching-research/renewal-controls.json
for panel in standard open tight stress confirmation replication low silent followUp
do
  pnpm exec tsx scripts/matching-research/benchmark-renewal.ts "$panel" |
    cmp - "resources/docs/matching-research/renewal-$panel.json" || exit 1
done
pnpm test tests/matching-renewal*.test.ts
pnpm typecheck
```
