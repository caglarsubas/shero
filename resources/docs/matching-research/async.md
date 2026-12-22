# Experiment 16 · Asynchronous readiness renewal

[Research index](README.md) · [Previous outreach study](renewal.md) · [Event service](../../../scripts/matching-research/async-renewal.ts) · [Benchmark](../../../scripts/matching-research/benchmark-async.ts) · [Main sample](async-confirmation.json) · [Replication](async-replication.json) · [Shared reviewer study](shared.md)

## Decision

**Reserve reviewer time before contacting a member. Continue offline testing with the balanced loss limits and retain the conservative version as a lower-risk comparison.** The balanced rule kept every ordinary pair in the current review. In 6,000 synthetic pools it reached 235 more previously blocked members and 263 more later arrivals with a meeting by day 28 than immediate recovery without outreach. These groups overlap.

The reason to limit outreach is visible in the individual outcomes. With time reserved but no extra loss limits, 96 later arrivals lost a meeting and 161 lost a first offer they would otherwise have received. The balanced limits reduced those losses to **32 and 48** while using 25.5% fewer reviewer minutes. The cost was 86 fewer later arrivals meeting overall and 197 fewer blocked members meeting compared with time reservation alone.

The loss limits constrain predicted risk. They cannot promise each person an unchanged future. These results come from synthetic histories, assumed response and staffing patterns, and simulated meetings. No member was contacted and no live matching behavior changed.

## Results across two independent samples

Each [sample](async-confirmation.json) and [replication](async-replication.json) contained 3,000 pools with 40 members each. The combined population included 168,000 later arrivals, of whom 83,915 had one window. Each member had four weeks from arrival for day-28 outcomes. Completed pairs cover all eleven weekly rounds.

Under immediate recovery without outreach, 92,909 people experienced at least one subsequent week of absent readiness or no eligible partner while owed another opportunity. We keep this same retrospective cohort across policies, including members who were never contacted or first became blocked after day 28. A further breakdown follows the 35,897 blocked claims that were overdue and still open at baseline end. Each recovery must match the same person, opening week and cause. [Experiment 15](renewal.md#who-was-blocked) defines the comparisons.

| Policy | Blocked members met | Overdue cases offered / met on that offer | Later met | Later offered | Later with one window met | Completed pairs |
|---|---:|---:|---:|---:|---:|---:|
| Fixed staffing | — | — | 22,456 | 90,282 | 7,305 | 29,466 |
| Adaptive budgets | 3,577 | 32 / 5 | 23,064 | 92,477 | 7,610 | 29,747 |
| Individual guarantee | 3,575 | 8 / 3 | 23,071 | 92,452 | 7,607 | 29,752 |
| Immediate recovery, no outreach | 3,572 | 0 / 0 | 23,084 | 92,489 | 7,613 | 29,759 |
| Synchronous outreach, any spare place | 4,287 | 2,095 / 414 | 23,616 | 94,198 | 7,812 | 30,275 |
| Synchronous outreach, protect transferable reviews | 4,188 | 1,994 / 395 | 23,571 | 94,062 | 7,803 | 30,228 |
| Delayed replies, no minute caps | 4,025 | 1,434 / 288 | 23,453 | 93,618 | 7,759 | 30,099 |
| Limit minutes, fund dispatch first | 4,000 | 1,335 / 260 | 23,428 | 93,545 | 7,747 | 30,072 |
| Reserve review time | 4,004 | 1,341 / 264 | 23,433 | 93,551 | 7,749 | 30,077 |
| Reserve time and apply broad limits | 4,001 | 1,337 / 263 | 23,428 | 93,539 | 7,746 | 30,074 |
| **Balanced limits** | **3,807** | **1,228 / 253** | **23,347** | **93,298** | **7,711** | **30,002** |
| Conservative limits | 3,710 | 1,122 / 222 | 23,236 | 93,033 | 7,675 | 29,945 |
| Final review only | 3,615 | 537 / 116 | 23,130 | 92,658 | 7,631 | 29,845 |

The fixed control has no recovery ledger. The synchronous comparisons assume immediate replies and no outreach time cost. Adding delays, shift hours and availability lapses to the protected synchronous rule reduced completed pairs by 129 before any minute caps. With the balanced rule, 35,810 of the overdue cases had comparable openings. We credited 1,228 recovery offers, including 253 meetings on those specific offers. The 87 unmatched openings receive no credit.

## Individual gains, losses and workload

All losses in this section compare the same people against immediate recovery without outreach. A lost meeting means a person who met by day 28 in the reference replay did not meet by that deadline under the tested rule. The final column counts distinct pools with at least one first-offer or meeting loss among later arrivals or members with one scheduling window.

| Policy | Prompts | Reviewer minutes | Outreach offers | Later meeting gains / losses | Later first-offer gains / losses | Pools with a protected-member loss |
|---|---:|---:|---:|---:|---:|---:|
| Synchronous, protect transferable reviews | 16,723 | — | 2,838 | 645 / 158 | 1,823 / 250 | 224 |
| Delayed replies, no minute caps | 16,746 | 56,258 | 2,026 | 469 / 100 | 1,298 / 169 | 159 |
| Fund dispatch first | 16,621 | 55,309 | 1,885 | 440 / 96 | 1,217 / 161 | 152 |
| Reserve review time | 15,664 | 52,845 | 1,895 | 445 / 96 | 1,223 / 161 | 152 |
| Broad limits | 15,567 | 52,509 | 1,879 | 440 / 96 | 1,210 / 160 | 151 |
| **Balanced limits** | **11,688** | **39,369** | **1,383** | **295 / 32** | **857 / 48** | **54** |
| Conservative limits | 8,710 | 29,427 | 1,045 | 160 / 8 | 555 / 11 | 17 |
| Final review only | 3,487 | 11,699 | 403 | 46 / 0 | 169 / 0 | 0 |

Among later arrivals with one window, the balanced rule gained 107 meetings and lost nine. It gained 404 first offers and lost 21. Among blocked members it gained 241 meetings and lost six. The broad limits barely changed the outcome. The final-review rule preserved all prior weeks and every ordinary pair, at the cost of leaving most earlier gaps untouched.

**Comparing the two asynchronous rules directly also matters.** Against reservation alone, the balanced rule reached 88 different later arrivals with meetings and lost 174 others. The lower loss count against immediate recovery cannot be interpreted as retaining every individual advantage of more frequent outreach.

| Balanced rule versus immediate recovery | Main sample | Replication |
|---|---:|---:|
| Blocked members met, change per pool ± paired standard error | +0.0443 ± 0.0048 | +0.0340 ± 0.0043 |
| Later arrivals met, change per pool ± paired standard error | +0.0503 ± 0.0057 | +0.0373 ± 0.0050 |
| Later meeting losses | 14 | 18 |
| Later first-offer losses | 29 | 19 |

These errors measure variation across synthetic pools. They do not capture uncertainty in the delay model or staff costs.

## Where requests stopped

Of 14,321 eligible proposals under the balanced rule, the score limits blocked 3,743 and available staff minutes blocked 485 before dispatch. The remaining 10,093 requests used 11,688 prompts. Of those prompts, 7,195 received no reply, 3,691 received a timely reply and 802 received a late reply. Late replies included 618 confirmations and 184 declines. Of all replies, 199 arrived at or after the next weekly opening.

A total of 8,617 requests lacked the required confirmations at cutoff. One complete request missed the staffed check. Of the 1,475 reviewed, 92 lost availability and **1,383 became offers**, including 1,015 renewals and 368 coordinated changes. Among those offers, 809 were declined, 228 cancelled, 78 ended in a no-show and 268 led to a meeting. Total completed pairs rose by 243 after accounting for the changed trajectory of other members.

Reserving time avoided all cases in which timely confirmations could not be reviewed for lack of remaining minutes. Funding dispatch first left 134 such cases. The balanced rule used at most nine minutes in a week and sixteen in a four-week period. All three cumulative score limits held. Of 1,276 pools that activated an outreach offer, 40 experienced a first-offer loss, 27 a meeting loss and 54 a protected-member loss. The corresponding sums of model scores were 35.8, 20.2 and 44.3. These are different measures, since exposures can recur within a pool.

## Sensitivity to timing and workload

All rows use the balanced limits. Changes in meeting reach count people by day 28 against immediate recovery on that same calendar. The smaller panels reuse pools and must not be added together.

| Scenario | Pools | Reviewer minutes | Prompts | Late replies | Approved offers | Change in blocked members met | Change in later members met | Later meeting / first-offer losses |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [Standard](async-standard.json) | 400 | 2,518 | 747 | 49 | 86 | +15 | +16 | 4 / 3 |
| [Full staffing](async-open.json) | 200 | 1,484 | 445 | 33 | 50 | +13 | +14 | 2 / 2 |
| [Tight staffing](async-tight.json) | 400 | 2,532 | 756 | 53 | 82 | +16 | +16 | 3 / 4 |
| [Busy reviewers](async-busy.json) | 400 | 1,680 | 476 | 20 | 56 | +9 | +10 | 1 / 2 |
| [Slower replies](async-slow.json) | 400 | 2,440 | 750 | 96 | 68 | +14 | +13 | 4 / 3 |
| [24-hour cutoff](async-short.json) | 400 | 2,434 | 752 | 86 | 65 | +14 | +13 | 4 / 3 |
| [All replies expire](async-expired.json) | 400 | 2,188 | 765 | 298 | 0 | 0 | 0 | 0 / 0 |
| [Availability stress](async-stress.json) | 1,000 | 10,201 | 3,033 | 151 | 324 | +29 | +41 | 3 / 11 |
| [Combined pressure](async-pressure.json) | 1,500 | 10,000 | 2,996 | 264 | 230 | +29 | +38 | 0 / 2 |

With every reply delayed beyond the cutoff, each asynchronous policy exactly reproduced the offers, meetings and recovery ledger without outreach. The messages still consumed staff time.

The separate combined-pressure run used slower replies, tighter review staffing, greater availability stress and the busy workload allowance together. **No coordinated proposal could fit in the seven-minute maximum.** Renewal alone accounted for all 230 approved offers. Without the minute limits, the same pools supported 721 coordination requests. This is a staffing barrier even if the observed outcome totals improve.

## How a request reaches review

The [planner](../../../scripts/matching-research/renewal.ts) uses the [previous recovery policy](renewal.md#how-the-planner-works) with protection for transferable reviews. Only a live claimant without an ordinary eligible partner can trigger a request. The counterpart must also be isolated and ready. The planner preserves existing introductions, never asks a single-window member to move, and cannot see future replies. Each pool has at most one proposal per week. Reminder consent, the two-prompt lifetime limit for this replay, a skipped week between prompts and the stop after a decline all remain in force.

The [asynchronous service](../../../scripts/matching-research/async-renewal.ts) uses event times in minutes. Each round starts Monday at 09:00. Separate replies can arrive hours or days apart, cross a staff shift or arrive after another round has started.

1. **Check before sending.** Apply all three loss limits. Then check the pool's current allocation of reviewer minutes and the rolling four-week total. Ordinary matching capacity and the two shifted-review budgets stay separate. A denied proposal uses no contact or time.
2. **Reserve enough time to finish.** Preparing a case costs one minute plus two per prompt. Checking a completed case costs four more. A renewal therefore needs seven available minutes and a coordinated change needs nine. Charge the preparation time on dispatch and the check only when it occurs. Unused minutes stay available. The send-only comparison allows a request without enough remaining minutes to check it.
3. **Process replies at their event times.** Renewal needs an affirmative reply for one overlapping time. Coordination needs two confirmations of the same time. A missing or late answer looks silent at the cutoff. A late decline still suppresses subsequent prompts from its arrival time. A late yes never renews a future week or closes the obligation.
4. **Finish a staffed check.** Reviewers work Monday and Tuesday 09:00–17:00, with a final Wednesday 08:00–09:00 check. The check must fit in one shift and finish strictly before the cutoff. The main outreach window is 48 hours, with a 24-hour sensitivity run. These are experimental scheduling choices. Shero's [separate proposal expiry](../Shero_Technical_Blueprint.md#5-pairing-under-concurrency) begins only after an introduction.
5. **Recheck both members at allocation.** An extra window can lapse even after successful review. Any lapse by the cutoff blocks this offer. A surviving approval adds only that pair for that round, charges the loss scores once, and never consumes an existing introduction. No refund follows a failed introduction. The recovery clock and original wait age continue across unsuccessful requests.

A normal allocation is ten minutes for a three-review week, seven for a two-review week and sixteen across four weeks. The busy scenario uses seven, five and eleven. These are **additional minutes per pool**, with no transfers across pools. The busy allowance cannot support a nine-minute coordination, which is an access concern for people who cannot change their time. The comparison without minute limits still respects working hours and reply deadlines.

For example, in [pool 100054](async-standard.json), member 13 confirmed at minute 9 and review ended at minute 13. The opportunity lapsed at minute 123, so no introduction was made. In pool 100006, member 24 confirmed at minute 311. Review finished at 315, both windows remained valid, and the pair met in the simulation.

## Why model delays this way

Notification engagement and dating replies span very different timescales. A [mobile experience-sampling study](https://link.springer.com/article/10.3758/s13428-020-01527-9) reported a median of about 84 minutes to open an in-app survey link, with a much longer mean. [Fiore and colleagues](https://people.ischool.berkeley.edu/~coye/Pubs/ConferenceProceedings/fiore_etal_hicss_2010.pdf#page=9) reported median initial reply times of roughly 16–19 hours among reciprocated online dating contacts. Neither study measured a Shero readiness request. They motivate testing a broad range of delays. No demographic response assumptions enter the model.

The [synthetic delay fixture](../../../scripts/matching-research/async-timing.ts) combines a persistent personal speed, active hours, a mixture of short and long delays and a shared slowdown in 15% of pool-weeks. The slow scenario multiplies active response time by 2.5. The simulator caps the long tail at 300 hours, beyond either cutoff. Extra availability lapses with probability 2.5% per endpoint, rising to 12% during a shared slowdown. Original eligibility stays fixed within a weekly batch. No ordinary edge is removed by this extra disturbance.

In a [diagnostic sweep](../../../tests/matching-async-timing.test.ts) of 88,000 potential reply times from a 09:00 dispatch, the standard median was 281 minutes and the slower median was 1,419. About 82% and 66%, respectively, arrived within 48 hours. Actual requests also account for preparation time. Silence is modeled separately using [Experiment 15's assumptions](renewal.md#response-assumptions-and-workload). These distributions, the review costs and the event rates are illustrative.

## How the loss limits work

The [fitting replay](../../../scripts/matching-research/benchmark-async-risk.ts) takes a single feasible outreach offer at a time and replays all subsequent weeks against immediate recovery without outreach. Each week is probed independently. The planner picks its first candidate before learning whether their latent windows support the offer. The simulator then forces a feasible positive reply for this isolated comparison. Every prior round, every ordinary introduction at activation and its outcome must match. No outcome from the evaluation pools enters this step.

Three binary labels ask whether anyone lost a first offer by day 28, whether anyone lost a meeting by day 28, and whether a later arrival **or** a one-window member lost either outcome. These overlap. The [score table](async-risk.json) groups activations by week. The estimator adds half an event and one trial per bin. The final review has zero incremental loss risk within this finite simulation because the ordinary pairs are unchanged and there is no subsequent review.

| Risk of at least one loss on a single activation | Predicted on validation | Observed on validation | Brier score |
|---|---:|---:|---:|
| First offer | 5.64% | 5.79% | 0.05228 |
| Meeting | 3.61% | 3.12% | 0.02969 |
| Either outcome for a later or single-window member | 6.60% | 6.45% | 0.05741 |

Training used 4,261 feasible activations across 4,500 pools. Validation used 1,348 activations across 1,500 separate pools. **The aggregate averages hide a material miss.** In weeks five through seven, the model estimated first-offer risk at 7.19% against 12.36% observed and protected-member risk at 8.29% against 13.51% observed. The scores condition on the week alone. Repeated interventions can interact. A cumulative score is a decision limit, with no calibrated guarantee about the probability of harm in an individual pool.

| Rule | Cumulative first-offer score | Cumulative meeting score | Cumulative protected-member score |
|---|---:|---:|---:|
| Broad | 0.22 | 0.15 | 0.25 |
| Balanced | 0.12 | 0.08 | 0.15 |
| Conservative | 0.05 | 0.04 | 0.06 |
| Final review only | 0 | 0 | 0 |

The [audit](../../../scripts/matching-research/async-audit.ts) checks every charge and verifies the individual caps, independently of realized losses. The balanced rule can first approve in week five, the conservative rule in week eight. The strict final-review rule is a boundary case for the eleven-week simulation. A continuing service would still have later rounds.

## Earlier algorithms on the same histories

The [independent controls](async-controls.json) include 108 earlier configurations on 400 standard pools and 118 on the first 200 with full staffing. We also ran the individual guarantees, the six recovery timing variants and all six earlier outreach policies. The fixed and adaptive controls agree with the extended replay. Some older algorithms sacrifice shortlist protection for higher meeting reach.

In this table only, losses are relative to **fixed staffing**. The last column counts repeated shortlist places for overlapping groups. It measures omissions in the current review separately from future losses.

| Standard roster, 400 pools | Later met | Later meeting losses | Later first-offer losses | Later / single-window places omitted |
|---|---:|---:|---:|---:|
| Reciprocal product | 2,161 | 506 | 749 | 2,267 / 2,016 |
| Hybrid | 1,584 | 78 | 147 | 111 / 55 |
| Dynamic | 1,578 | 44 | 76 | 52 / 34 |
| Uncertainty-aware | 1,578 | 16 | 15 | 2 / 0 |
| Proactive | 1,582 | 12 | 8 | 2 / 0 |
| Combined outcome models | 1,585 | 9 | 6 | 2 / 0 |
| Fixed staffing | 1,585 | 0 | 0 | 0 / 0 |
| First protected opening | 1,648 | 23 | 35 | 0 / 0 |
| Loss-only timing | 1,630 | 5 | 18 | 0 / 0 |
| Adaptive budgets | 1,640 | 5 | 16 | 0 / 0 |
| Immediate recovery | 1,635 | 6 | 15 | 0 / 0 |
| Synchronous renewal with protected reviews | 1,662 | 14 | 26 | 0 / 0 |
| Delayed replies with time reserved | 1,654 | 12 | 22 | 0 / 0 |
| Balanced limits | 1,651 | 10 | 16 | 0 / 0 |
| Conservative limits | 1,647 | 6 | 13 | 0 / 0 |

## Next experiment

Test shared reviewer schedules across pools. Compare reserving a nine-minute coordination period against splitting a case over two staffed shifts, with a fresh eligibility check at each handoff. Keep a fixed total workload, carry the histories beyond week eleven and measure whether either approach recovers access for one-window members. Refit the risk estimates for repeated activations and check each intake period separately before using those scores for a live decision.

## Reproduce and verify

The fitting pools are 94000–98499 and validation is 98500–99999. Standard staffing and sensitivity checks use 100000–100399, with the first 200 also fully staffed. Availability stress uses 101000–101999. The main sample uses 102000–104999 and replication uses 105000–107999. Combined pressure uses 108000–109499. Test arms use the same keyed draws for the same pool, week, member and opportunity.

Run from the repository root. The decision benchmark reads the saved risk table. The fitting command independently reproduces that table.

```sh
pnpm exec tsx scripts/matching-research/benchmark-async-risk.ts |
  cmp - resources/docs/matching-research/async-risk.json
pnpm exec tsx scripts/matching-research/benchmark-async-controls.ts |
  cmp - resources/docs/matching-research/async-controls.json
for panel in standard open tight busy slow short expired stress confirmation replication pressure
do
  pnpm exec tsx scripts/matching-research/benchmark-async.ts "$panel" |
    cmp - "resources/docs/matching-research/async-$panel.json" || exit 1
done
pnpm test tests/matching-async*.test.ts tests/matching-renewal*.test.ts
pnpm typecheck
```
