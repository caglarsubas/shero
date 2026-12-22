# Experiment 14 · Recovery deadlines and reserved reviews

[Research index](README.md) · [Individual guarantees](guarantee.md) · [Reservation rule](../../../scripts/matching-research/review-reservation.ts) · [Main sample](clock-confirmation.json) · [Replication](clock-replication.json) · [Follow-up](clock-followUp.json) · [Readiness renewal and coordination](renewal.md)

## Decision

**Prioritize recovery at the first staffed opening that can serve the member. Keep the original calendar escalation and record eligible rounds separately.** The combined rule initially proposed in Experiment 13 held back a credit 89 times. In the same pools without those holds, every named claimant received their offer at the same time or remained unserved in both runs. Holding the credit changed 54 current offers without speeding up a single named recovery.

Giving all qualifying claimants priority at their first available opportunity, without withholding an unrelated review, showed more promise. In a separate 4,000-pool follow-up, this rule served **59 shared obligations earlier and nine later** than the previous individual guarantee. It reached eight more later arrivals with a meeting by day 28, but three fewer than the adaptive budget. The meeting differences were small relative to sampling uncertainty.

Keep adaptive budgets as the reach benchmark. Advance immediate recovery for further offline evaluation. The change does not support a guaranteed two-week offer, a staffing change or a production release. All outcomes are synthetic.

## Main comparison and replication

The first two independent samples each contain 3,000 pools. Together they cover 240,000 members, including 168,000 later arrivals. A later arrival joined after week one. People are counted within four rounds of their own arrival. Each loss compares a person's outcome with that same person's outcome under fixed staffing.

| Policy | Shifts | Later met | Later offered | Later meeting losses | Later first-offer losses | Later with one window met |
|---|---:|---:|---:|---:|---:|---:|
| Fixed staffing | 0 | 22,379 | 89,974 | 0 | 0 | 7,215 |
| Adaptive budgets | 1,862 | 22,987 | 92,041 | 109 | 139 | 7,487 |
| Previous individual guarantee | 1,834 | 22,967 | 92,005 | 106 | 136 | 7,479 |
| Previous reservation veto | 1,683 | 22,936 | 91,885 | 98 | 126 | 7,464 |
| Eligible clock alone | 1,823 | 22,964 | 91,991 | 108 | 135 | 7,478 |
| Calendar clock with reservation | 1,818 | 22,968 | 92,005 | 107 | 134 | 7,484 |
| **Eligible clock with reservation** | **1,811** | **22,972** | **91,989** | **109** | **135** | **7,485** |
| Eligible clock with immediate use only | 1,838 | 22,973 | 92,012 | 109 | 137 | 7,485 |
| First available for all claimants with holds | 1,846 | 22,970 | 92,022 | 102 | 132 | 7,480 |
| First available for all claimants without holds | 1,887 | 22,981 | 92,050 | 104 | 136 | 7,487 |

The primary rule uses the second eligible round as the deadline, allows earlier recovery for members with one scheduling window and can hold an unrelated review. Compared with the previous individual guarantee, it brought 14 later arrivals into meeting reach and lost nine. First offers moved in the opposite direction, with 37 gains and 53 losses. Of the 49,453 shared obligations for later arrivals with one window, 24 received an earlier offer and three a later one. Across all 149,323 shared obligations, 41 received an earlier offer and 49 a later one.

The last row was added after inspecting these samples to isolate the effect of holds on the broader first-available policy. We replayed the same pools and checked that the previously measured results were unchanged. The follow-up below is the independent comparison for that variant.

## Independent follow-up

On [4,000 previously unused pools](clock-followUp.json) containing 112,000 later arrivals, the first-available rule without holds improved service timing again. The calendar and eligible columns count subsequent offers to members with obligations. A member can have several successive obligations.

| Policy | Later met | Later offered | Later meeting losses | Later first-offer losses | Calendar on time | Eligible on time |
|---|---:|---:|---:|---:|---:|---:|
| Adaptive budgets | 15,294 | 61,383 | 79 | 86 | 31,847 | 51,418 |
| Previous individual guarantee | 15,283 | 61,353 | 79 | 81 | 31,840 | 51,414 |
| Eligible clock with reservation | 15,282 | 61,348 | 80 | 81 | 31,844 | 51,420 |
| First available with holds | 15,284 | 61,363 | 82 | 83 | 31,889 | 51,464 |
| **First available without holds** | **15,291** | **61,384** | **83** | **85** | **31,887** | **51,463** |

Among 99,490 obligations shared with the individual guarantee, 41 became calendar-timely and four lost timely service. Twenty-four gained an offer during observation and seven lost one. Among 99,370 obligations shared with adaptive budgets, 92 were served earlier and 55 later. Of those, 42 gained an offer during observation and 28 lost one.

The first-available rule without holds reached 16 later arrivals who missed a meeting under the previous individual guarantee and lost eight previously reached. Against adaptive budgets it reached 26 and lost 29. Among later arrivals with one window, 4,951 met versus 4,954 under adaptive budgets. After the first adaptive-budget shift, 1,134 later joiners met versus 1,133. That subgroup is fixed using the adaptive policy's first shift in every comparison.

The paired difference in calendar-timely offers per pool was +0.0118 with standard error 0.0023 versus the individual guarantee and +0.0100 with standard error 0.0034 versus adaptive budgets. Later meeting reach changed by +0.0020 with standard error 0.0014 and −0.0008 with standard error 0.0022, respectively. There is stronger evidence for improved offer timing than for a change in meeting reach.

## What changed for the people owed an offer?

These descriptive totals combine the two initial samples and follow-up, 10,000 disjoint pools in all. They exclude the historical, broad and sensitivity comparisons. The follow-up remains separate above because we chose the no-hold comparison after inspecting the initial samples.

| Shared obligations against the previous individual guarantee | Shared | Earlier | Later | Gained an offer | Lost an offer | Became calendar-timely | Lost calendar timeliness |
|---|---:|---:|---:|---:|---:|---:|---:|
| Eligible clock with reservation | 248,797 | 63 | 70 | 33 | 33 | 39 | 41 |
| First available without holds | 248,855 | 150 | 28 | 63 | 18 | 107 | 15 |
| First available without holds, later arrivals with one window | 82,425 | 33 | 13 | 19 | 11 | 25 | 9 |

A gain or loss of an offer is included within earlier or later service. Some claims exist on only one path, so shared-case changes and total offer differences answer different questions.

**Holding capacity rarely helped the intended person.** With the primary rule, 20 of 89 named claimants received ordinary offers by credit expiry. All 20 would have received the same service without holding. The broader first-available rule held a credit 145 times. It changed 82 current offers. Two named people were served earlier and one later. Just one additional obligation was met by expiry. These counts come from paired runs identical through the week before the hold.

**The eligibility measure alone would hide long waits.** First available without holds opened 249,105 obligations. Of 134,673 later offers, 79,428 met the calendar target and 128,496 met the eligible target. The difference of **49,068** consists of calendar-late offers relabeled by the eligible clock. The calendar audit kept 131,174 escalations, including 61,489 open overdue cases. A further 18,301 open cases had not reached their calendar deadline. Withdrawals accounted for 34,642 closures.

The rule used 3,079 saved reviews and preserved 280,745 ordinary later-arrival places and 189,066 single-window places. These overlapping counts include repeat weeks. It made 944 named approvals, of which 176 led to a simulated meeting on that offer. Only seven approvals required repairing the expanded pairing. The rule kept both cumulative limits in every pool. Across all eleven weeks it produced 49,527 completed pairs, versus 49,535 with adaptive budgets and 49,514 with the previous individual guarantee.

In [pool 70053](clock-standard.json), a cancellation in week two opened a claim for member 15, a later arrival with one window. The individual guarantee left the obligation open until withdrawal in week eight. The primary reservation used an isolated staffed opening in week three and delivered a replacement before the week-four deadline. The example demonstrates service to that member. The meeting outcome is audited separately. JSON week indices start at zero.

## Two ways to measure one obligation

[Experiment 13](guarantee.md) showed why a two-week promise was unreliable. Most missed deadlines involved no eligible pair in either week. The [ledger](../../../scripts/matching-research/recovery-obligations.ts) still opens one obligation per member after an eligible first miss, displacement, loss of a current option, cancellation, no-show or failed shifted offer. A new introduction to that same member closes it. A failed introduction can open another obligation in the same week.

| Measure | What counts after the obligation opens | What happens if there is no offer |
|---|---|---|
| Calendar | Every weekly round, including absence and weeks with no eligible partner | The ledger flags a missed target after week two and preserves that flag through later service or withdrawal. |
| Eligible | Each round with renewed readiness and at least one currently eligible partner, including the offer round | Two unserved eligible rounds exhaust the target. A gap leaves the count unchanged. |

One member with three possible partners has one eligible round. If all three partners receive other offers, the round still counts. Each preview reads only committed history. Withdrawal closes the obligation separately, and the audit keeps unfinished cases even when they never had an eligible round. Earlier deadlines receive priority under the selected clock, with the original calendar deadline breaking ties under the eligible clock. The last round before day 28 can accelerate consideration. Existing deferrals and wait-order protections remain in force.

The [independent audit](../../../scripts/matching-research/clock-audit.ts) reconstructs eligibility and service from each weekly graph and the committed pairs. It checks both clocks on **every policy**, including the prior adaptive budget with passive tracking. It links comparable obligations by pool, stable member ID, opening week and cause. Receiving a later offer after no offer on the other path counts as earlier service. A changed partner set can make the same offer date look timely under an eligible clock, so the audit counts changes in dates separately.

## How a reservation works

The [staffing controller](../../../scripts/matching-research/review-timing.ts) keeps the same roster, notice, attendance and expiry rules. Only unused movable reviews can fund shifts. Up to two credits can be saved per pool. Each expires after three weeks or at the end of intake. The allocator sees the balance and expiry when standby cover actually materializes.

- **Use the opening now.** A [named request](../../../scripts/matching-research/review-reservation.ts) requires a live later arrival in the first four rounds. The primary rule accepts an urgent claimant or a member with a single scheduling window on their first available chance. The broader variant lets any such claimant request the first available chance. The proposed pair must be eligible now. If it takes no waiting person's remaining option, a named request can use the remaining pool allowance even when the ordinary per-review threshold would reject it.
- **Keep the ordinary introductions.** If expanding the batch would change ordinary partners, the [safeguard](../../../scripts/matching-research/review-safeguards.ts) can restore all ordinary pairs and assign the added wait-order pair to a requester. This requires an unchanged wait-order prefix and the exact same people in both optimized rosters as in their corresponding references. The unused graph stays unchanged. The controller rechecks the previews at commit.
- **Test holding the last credit.** Once per pool the allocator can decline an unrelated proposal if a requester and their only remaining partner have only each other after ordinary service. The credit must be the last saved one and remain usable after this week. The hold lasts for this decision only. The next review rechecks readiness, availability, budget and staffing from scratch. No future partner or shift is promised.
- **Keep both risk limits.** The [existing checks](../../../scripts/matching-research/guarantee.ts) protect the remaining options of unserved claimants and joint coverage of affected members. The cumulative meeting-loss and first-offer-loss scores remain capped at 0.085 and 0.15 per pool. These are limits on model scores with [limited second-review calibration evidence](budget.md#how-much-can-the-model-tell-us-about-a-second-review). A failed introduction does not refund risk.

The two timing variants without holds still prioritize the named member on a staffed opening. In the previous `reserveDue` comparison an unrelated offer could be vetoed whenever the first urgent person had a residual partner. It had no new mechanism to preserve ordinary pairs during a reshuffle.

## Comparison with earlier algorithms

The [broad comparison](clock-controls.json) includes 108 existing configurations on 400 standard pools and 118 on 200 fully staffed pools. We also ran all five Experiment 13 variants and the new policies on the same pools. Some older algorithms can change protected places or assume different staff availability. The loss columns below compare each member with fixed staffing.

| Standard staffing, 400 pools | Later met | Meeting losses | First-offer losses | Later / one-window shortlist omissions |
|---|---:|---:|---:|---:|
| Reciprocal product | 2,037 | 468 | 733 | 2,213 / 1,973 |
| Hybrid | 1,482 | 83 | 129 | 100 / 43 |
| Dynamic | 1,501 | 44 | 70 | 48 / 24 |
| Uncertainty-aware | 1,503 | 10 | 16 | 1 / 0 |
| Proactive | 1,503 | 7 | 15 | 1 / 0 |
| Combined outcome models | 1,499 | 7 | 15 | 2 / 0 |
| Fixed staffing | 1,491 | 0 | 0 | 0 / 0 |
| First protected opening | 1,554 | 9 | 23 | 0 / 0 |
| Loss-only timing | 1,529 | 4 | 12 | 0 / 0 |
| Adaptive budgets | 1,537 | 3 | 10 | 0 / 0 |
| Individual guarantee | 1,537 | 3 | 10 | 0 / 0 |
| Eligible clock and reservation | 1,537 | 3 | 10 | 0 / 0 |
| First available without a hold | 1,537 | 3 | 10 | 0 / 0 |

The primary rule reached 835 later arrivals under [full staffing](clock-open.json) versus 833 under the previous individual guarantee. Both reached 1,520 under [tight staffing](clock-tight.json) and 955 under [availability stress](clock-stress.json). The [historical replay](clock-historical.json) reproduced all six shared Experiment 13 policies, including their outcomes, activity and risk accounts.

## Reproduce and verify

The [benchmark](../../../scripts/matching-research/benchmark-clock.ts) uses 40 members per synthetic pool, eight weeks of intake and three weeks of follow-up. Policies share the same random events and frozen outcome models. Each policy makes its own decisions from current evidence and prior events. Day 28 covers the member's first four rounds. We use paired standard errors across pools. Comparisons within a pool share members and events.

| Pool IDs | Purpose |
|---|---|
| 60000–60399 | Reproduce the historical guarantee comparison |
| 70000–70399 | [Standard](clock-standard.json) and tight rosters, with the first 200 also fully staffed |
| 71000–71399 | Greater availability stress |
| 72000–74999 | [Main sample](clock-confirmation.json) |
| 75000–77999 | [Replication](clock-replication.json) |
| 78000–81999 | [Independent follow-up](clock-followUp.json) after comparing the first two samples |

Run these commands from the repository root. Each JSON file is an independently reproducible checkpoint.

```sh
pnpm exec tsx scripts/matching-research/benchmark-clock-controls.ts |
  cmp - resources/docs/matching-research/clock-controls.json
for panel in historical standard open tight stress confirmation replication followUp
do
  pnpm exec tsx scripts/matching-research/benchmark-clock.ts "$panel" |
    cmp - "resources/docs/matching-research/clock-$panel.json" || exit 1
done
pnpm test tests/matching-clock-*.test.ts tests/matching-guarantee-*.test.ts \
  tests/matching-review-*.test.ts tests/matching-individual-guard.test.ts \
  tests/matching-recovery-obligations.test.ts tests/matching-recovery-witness.test.ts
pnpm typecheck
```
