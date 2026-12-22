# Experiment 13 · Individual opportunity guarantees

[Research index](README.md) · [Adaptive budgets](budget.md) · [Decision rule](../../../scripts/matching-research/guarantee.ts) · [Main sample](guarantee-confirmation.json) · [Replication](guarantee-replication.json) · [Deadline audit](guarantee-deadlines.json)

[Experiment 14](clock.md) follows up by comparing calendar and eligible rounds and testing when to reserve a saved review.

## Decision

**Keep adaptive budgets as the comparison policy and use the new ledger for offline audits.** Across 7,000 fresh synthetic pools, the new rule protected the required current options on all 2,119 shifted reviews. Under the previous budgets, 76 of 2,160 shifts would have failed that check. Yet 37 fewer later arrivals met and 66 fewer received a first offer by day 28. Both samples showed a decline in reach.

The guarantee is conditional. A member with an open obligation keeps a place once they reach the current wait-order shortlist. An optional shift cannot remove any of their remaining eligible partners while leaving them unserved. Neither condition makes a partner available next week. **Do not promise an offer within two weeks or a meeting.** The two-round target is an experimental assumption. All members, outcomes and staffing schedules are fictional.

## What the allocator owes a member

1. **Open one obligation per member.** The [ledger](../../../scripts/matching-research/recovery-obligations.ts) uses stable IDs across changes in queue order. It records a first eligible miss before any offer, even outside the shortlist. It also records displacement from the wait-order shortlist, loss of an option to a committed shift, cancellation, a no-show or an unsuccessful shifted introduction. An ordinary decline alone creates no obligation. Overlapping causes keep the first reason and deadline.
2. **Count the next two weekly rounds.** Weeks without renewed readiness or a compatible partner still count. The last review inside the member's first four rounds can accelerate priority. Repeated misses cannot restart the clock. At the end of the due round, an unpaid obligation becomes overdue and retains its escalation history even if the person later withdraws or receives an offer. Escalation is recorded in the simulation. It adds no staff.
3. **Honor existing access rules.** [Ordinary selection](../../../scripts/matching-research/review-safeguards.ts) keeps existing deferrals first and adds live obligations in deadline order, breaking ties by single-window status and then wait order. All claimants on the wait-order shortlist must be covered. Outside that shortlist the allocator protects a jointly feasible continuation. A reservation for one member cannot be transferred to another.
4. **Check every proposed shift before charging risk.** Keep the ordinary pairs and previous access safeguards. The [additional check](../../../scripts/matching-research/recovery-witness.ts) rejects a shift if any unserved claimant loses an eligible partner remaining after ordinary service. It also requires one simultaneous matching that still covers the same priority-selected claimants and affected neighbors who could be covered together before the shift. This check uses the current eligibility graph only.
5. **Use the remaining allowance for a named urgent case.** A staffed extra pair must already pass those checks, affect no waiting neighbor and include a due or last-chance later arrival in their first four rounds. That opening can use the remaining [adaptive budget](../../../scripts/matching-research/review-budget.ts) even if the discretionary threshold or second-review targeting rule would reject it. Cumulative meeting-loss and first-offer-loss scores stay capped at 0.085 and 0.15 per pool. Those scores are experimental limits with [limited calibration evidence](budget.md#how-much-can-the-model-tell-us-about-a-second-review). No shift can create a staff slot, remove the notice period or extend a credit's expiry.
6. **Close on an actual subsequent offer to that person.** A preview, a compatible partner or priority alone earns no credit. A failed offer can open a new obligation. Withdrawals close separately. The replay keeps unresolved cases, including those whose deadline has yet to arrive. Meeting outcomes are counted independently.

In [pool 60313](guarantee-comparison.json), member 15 joined and missed an eligible opportunity in week two. They had no eligible partner in week three. In week four a shifted review used the remaining allowance to reach them on time. That introduction failed, opening another obligation. They had no partner in week five and received an ordinary offer in week six. Both offers met their respective deadlines, but only the first fell within 28 days of entry. The JSON counts weeks from zero.

## Paired benchmark

The [4,000-pool sample](guarantee-confirmation.json) and [3,000-pool replication](guarantee-replication.json) contain 280,000 entrants, including 196,000 who joined after week one. Each row uses the same simulated arrivals, availability changes, withdrawals, pair outcomes and rosters. Day 28 means a person's first four rounds. Losses count people who achieved that outcome under fixed staffing and missed it under the named policy.

| Policy | Shifted reviews | All met | Later met | Later offered | Later meeting losses | Later first-offer losses |
|---|---:|---:|---:|---:|---:|---:|
| Fixed staffing | 0 | 41,146 | 25,756 | 105,021 | 0 | 0 |
| First protected opening | 3,696 | 42,488 | 26,967 | 108,445 | 222 | 404 |
| Loss-only timing | 2,266 | 41,825 | 26,423 | 107,206 | 107 | 170 |
| Adaptive budgets | 2,160 | 41,936 | 26,539 | 107,376 | 104 | 166 |
| Protect options without a budget exception | 2,093 | 41,901 | 26,504 | 107,291 | 102 | 163 |
| **Individual guarantee** | **2,119** | **41,899** | **26,502** | **107,310** | **106** | **166** |
| Reserve for the first urgent claimant | 1,947 | 41,854 | 26,457 | 107,172 | 93 | 145 |
| Require resilience to two withdrawals | 1,959 | 41,835 | 26,438 | 107,141 | 100 | 149 |
| Allow no neighbor to lose an option | 1,957 | 41,837 | 26,440 | 107,137 | 98 | 149 |

The reservation variant withholds an unrelated shift when the highest-priority urgent claimant still has a partner after ordinary service. Relative to adaptive budgets, 11 fewer later arrivals lost a meeting and 21 fewer lost a first offer against fixed staffing, at a cost of 82 fewer later arrivals meeting overall. The withdrawal variant additionally requires joint coverage after up to two withdrawals when a shift affects neighbors. All five new policies use the ledger. The earlier adaptive policy records obligations passively.

| Fresh sample | Later met under budgets | Later met under guarantee | Difference per pool ± paired standard error | Pools higher / tied / lower |
|---|---:|---:|---:|---:|
| 4,000 pools | 15,272 | 15,255 | −0.0043 ± 0.0020 | 3 / 3,986 / 11 |
| 3,000 pools | 11,267 | 11,247 | −0.0067 ± 0.0024 | 0 / 2,991 / 9 |

The difference was small, about 0.019 percentage points of later arrivals. Most pools tied on reach. The two runs describe simulation variability only. Across the full eleven weeks, the individual rule produced 34,426 completed pairs versus 34,445 under adaptive budgets. Mean reciprocal fit per completed pair was 36.925 versus 36.932.

### Which people changed outcomes?

The [member comparison](../../../scripts/matching-research/guarantee-impact.ts) follows the same person under fixed staffing, adaptive budgets and the individual guarantee. A gain for one person cannot offset someone else's loss in the audit.

| Later arrivals changing outcome from adaptive budgets to the individual guarantee | Met by day 28 | First offer by day 28 |
|---|---:|---:|
| Restored an outcome lost under adaptive budgets relative to fixed staffing | 2 | 3 |
| Reached someone missed by both comparison policies | 4 | 34 |
| Lost an outcome achieved under both comparison policies | 4 | 3 |
| Gave up a gain over fixed staffing | 39 | 100 |
| **Newly reached / no longer reached** | **6 / 43** | **37 / 103** |

Among 97,996 later arrivals with one scheduling window, 8,742 met versus 8,750 under adaptive budgets. Meeting and first-offer losses against fixed staffing were unchanged at 33 and 71. Among 18,508 who joined strictly after the first adaptive-budget shift, 2,303 met versus 2,305. Their meeting losses against fixed staffing fell from 47 to 46 and their first-offer losses fell from 128 to 127. The earlier policy defines this subgroup for both paths, including when the new rule never shifts.

For 162 later arrivals, the new rule skipped at least one week in which the budget rule had offered them an introduction within 28 days. This count excludes weeks after the person had already met under the new rule. Six received a later replacement within that window. A replacement must be a trial-only offer to the same person and can cover only one missed week. This retrospective comparison never enters selection.

## Recovery obligations

Of 4,029 proposed shifts reaching the new check, 255 would remove an unserved claimant's option and another 12 failed joint coverage. The rule used 2,028 first and 91 second credits. Of 331 proposed isolated shifts reaching an urgent later arrival, 305 went ahead, including 30 requiring the discretionary exception. The cumulative limits blocked the remaining 26. These counts track decisions. A single decision can reach two people, and a person with a second obligation can appear again.

All 196,782 ordinary later-arrival places and 132,670 single-window places on the new policy's own weekly queues were preserved. Those overlapping totals can include the same member several times. The guarantee tracked 174,827 obligations for 147,031 people. A deadline and the member's day-28 cutoff are separate clocks.

| Status at end of replay | Adaptive budgets | Individual guarantee |
|---|---:|---:|
| Subsequent offer on time | 55,725 | 55,714 |
| Subsequent offer late | 38,761 | 38,768 |
| Withdrew before or on the due round | 14,488 | 14,493 |
| Withdrew after escalation | 10,085 | 10,085 |
| Open and overdue | 42,721 | 42,738 |
| Open with deadline beyond observation | 13,027 | 13,029 |
| **All obligations** | **174,807** | **174,827** |

For 174,608 obligations shared by both paths with the same person, opening week and original cause, **40 became timely and 48 lost timely service**. Within that group, 27 gained a subsequent offer at any time in the replay and 39 lost one. The timing exception helped relative to protecting options alone, which gained 11 timely cases and lost 44 against its own shared cases with adaptive budgets.

The new rule recorded 95,659 first eligible misses, 55,594 ordinary cancellations, 19,952 ordinary no-shows, 3,404 failed shifted offers, 215 newly exposed neighbors and three displacements. These are opening reasons, so additional events while an obligation is open do not inflate the totals.

### Why did obligations miss their deadlines?

The [deadline replay](../../../scripts/matching-research/benchmark-guarantee-deadlines.ts) checks both subsequent weeks for every escalated case, including late offers and later withdrawals. It looks at the actual queue after readiness, previous meetings and failed-pair exclusions. Each row below counts an obligation once, using the best opportunity seen during the two weeks. The last two columns are overlapping subsets of the individual rule.

| Best opportunity before the deadline | Adaptive budgets | Individual guarantee | Later arrivals | Later with one window |
|---|---:|---:|---:|---:|
| Member absent from both active queues | 25,076 | 25,073 | 18,082 | 11,372 |
| Present at least once, never had an eligible partner | 38,924 | 38,914 | 26,181 | 14,577 |
| Every eligible partner received another offer | 6,460 | 6,471 | 5,608 | 2,589 |
| Had an unserved partner while all scheduled places were full | 21,107 | 21,133 | 19,670 | 7,230 |
| **Escalations** | **91,567** | **91,591** | **69,541** | **35,768** |

For **63,987 of 91,591 missed targets (69.9%)**, there was no eligible pair in either recovery week. That share reached 72.5% among later arrivals with one window. Reordering the same queues cannot deliver those offers. The other cases may require displacing a protected pair or obtaining staff time. A free partner does not establish that an extra review was feasible under the roster and risk limits.

The next useful test is to compare a deadline measured in eligible rounds with the same calendar deadline and report both clocks. Preserve the calendar escalation for anyone who remains unable to form a pair. Separately test reserving capacity when both people are available. Otherwise, changing the clock alone can hide long waits.

## Earlier algorithms and staffing sensitivity

The [broad replay](guarantee-controls.json) covers 108 existing settings on 400 standard pools and 118 on 200 fully staffed pools. This includes all eight previous budget variants. The [matching five new variants](guarantee-comparison.json) use the same schedules and pool IDs. Earlier policies vary in which constraints they enforce. A high reach count can conceal large individual losses or omitted shortlist places.

| Standard staffing, 400 pools | Later met | Later meeting losses | Later first-offer losses | Later / one-window places omitted |
|---|---:|---:|---:|---:|
| Reciprocal product | 2,002 | 444 | 713 | 2,288 / 2,118 |
| Hybrid | 1,496 | 44 | 107 | 93 / 54 |
| Dynamic | 1,494 | 31 | 70 | 52 / 25 |
| Uncertainty-aware | 1,486 | 15 | 20 | 6 / 0 |
| Proactive | 1,481 | 12 | 16 | 6 / 0 |
| Combined outcome models | 1,476 | 15 | 17 | 4 / 0 |
| Fixed staffing | 1,481 | 0 | 0 | 0 / 0 |
| First protected opening | 1,535 | 22 | 24 | 0 / 0 |
| Loss-only timing | 1,511 | 6 | 8 | 0 / 0 |
| Adaptive budgets | 1,522 | 11 | 10 | 0 / 0 |
| Individual guarantee | 1,519 | 13 | 10 | 0 / 0 |

With full staffing, both budget and individual policies reached 838 later arrivals. With tight staffing, the individual policy reached 1,488 versus 1,491. Under greater availability stress it reached 967 versus 969. In the [historical replay](guarantee-retrospective.json) it reached 15,489 versus 15,497. None of these comparisons enter the two fresh samples above.

## Reproduce and verify

The [benchmark](../../../scripts/matching-research/benchmark-guarantee.ts) reuses the outcome models and frozen downstream estimates from earlier experiments. Each pool has 40 members, eight intake weeks and three follow-up weeks. Staffing includes absences, standby, notice, a three-week expiry and at most two saved slots. The policy sees the current queue, current roster conditions and past events. The comparisons across policies run after the replay.

| Sample | Pool IDs | Use |
|---|---|---|
| Earlier follow-up | 53000–56999 | Reconcile previous results |
| Standard and tight | 60000–60399 | Broad comparison and staffing sensitivity |
| Fully staffed | 60000–60199 | Same first 200 pools with full staffing |
| Higher stress | 61000–61399 | Availability sensitivity |
| Main | 62000–65999 | First fresh sample |
| Replication | 66000–68999 | Second fresh sample |

From the repository root, compare deterministic output against the saved evidence.

```sh
pnpm exec tsx scripts/matching-research/benchmark-guarantee-controls.ts |
  cmp - resources/docs/matching-research/guarantee-controls.json
for mode in comparison confirmation replication retrospective
do
  pnpm exec tsx scripts/matching-research/benchmark-guarantee.ts "$mode" |
    cmp - "resources/docs/matching-research/guarantee-$mode.json" || exit 1
done
pnpm exec tsx scripts/matching-research/benchmark-guarantee-deadlines.ts |
  cmp - resources/docs/matching-research/guarantee-deadlines.json
pnpm test tests/matching-guarantee-*.test.ts tests/matching-individual-guard.test.ts \
  tests/matching-recovery-obligations.test.ts tests/matching-recovery-witness.test.ts
pnpm typecheck
```

The replay checks every redemption against the actual selected pair and every obligation against the first subsequent offer or exit. It also checks staffing conservation, cumulative spending, preserved ordinary reviews and withdrawal protection. Tests reconcile historical controls and all recorded outcomes, including overdue cases that later close.
