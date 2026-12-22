# Experiment 17 · Shared reviewers and repeated recovery

[Research index](README.md) · [Asynchronous renewal](async.md) · [Continuous matching](continuous.md) · [Scheduling code](../../../scripts/matching-research/shared-desk.ts) · [Benchmark](../../../scripts/matching-research/benchmark-shared.ts) · [Main sample](shared-confirmation.json) · [Replication](shared-replication.json) · [Busy sample](shared-scarce.json)

## Decision

**Let a reviewer share time across four pools and carry a case across shifts. Wait for both replies before starting a joint check.** Keep this as an offline candidate. In 3,000 busy synthetic pools, the existing per-pool limits prevented every two-person coordination. Sharing the same total time allowance enabled **197 coordinated offers and 31 meetings on those offers**. Overall, 35 more previously blocked people and 37 more later arrivals met by day 28. The groups overlap.

The improvement required **7,460 more minutes of actual reviewer work** and 2,435 more prompts. Among later arrivals, 49 gained a meeting and 12 lost one compared with the previous balanced rule. Splitting verification across shifts cost an additional 786 minutes without increasing completed meetings. Advancing one coordination request to the front of the queue produced one fewer completed pair.

With ordinary staffing, the advantage was smaller. Across 6,000 pools the same change produced 13 more completed pairs and used 1,739 more minutes. Recalibrating risk for repeated offers produced mixed results. Keep the previous risk estimates as a comparator and require further evidence before changing the limits. No real member data, outreach, booking or production matching was involved.

## When review time is scarce

The [busy sample](shared-scarce.json) used the usual matching roster and a smaller allowance for outreach work. It contained 120,000 people, including 84,000 later arrivals. Of these later arrivals, 41,946 had only one scheduling window. The same 46,833 people who encountered a recovery block under immediate recovery without outreach form the blocked group for every row.

| Policy | Minutes | Joint offers / met on offer | Blocked met | Overdue offers | Later met | Later with one window met | Completed pairs |
|---|---:|---:|---:|---:|---:|---:|---:|
| Immediate recovery without outreach | 0 | 0 / 0 | 1,773 | 0 | 11,300 | 3,673 | 14,662 |
| Independent reviewers, reserve only | 17,231 | 0 / 0 | 1,884 | 427 | 11,396 | 3,712 | 14,754 |
| Independent reviewers, balanced | 13,082 | 0 / 0 | 1,850 | 394 | 11,381 | 3,707 | 14,743 |
| Local limits on the new schedule | 13,043 | 0 / 0 | 1,850 | 394 | 11,381 | 3,707 | 14,743 |
| Shared, Monday only | 16,986 | 71 / 10 | 1,834 | 350 | 11,365 | 3,708 | 14,736 |
| **Shared, check together** | **20,542** | **197 / 31** | **1,885** | **629** | **11,418** | **3,730** | **14,788** |
| Shared, split check allowed | 21,328 | 196 / 31 | 1,885 | 625 | 11,418 | 3,730 | 14,788 |
| Split with coordination priority | 21,350 | 198 / 31 | 1,884 | 625 | 11,417 | 3,729 | 14,787 |
| Priority with previous risk scores | 21,464 | 199 / 31 | 1,886 | 631 | 11,418 | 3,729 | 14,789 |
| Priority without extra risk limits | 29,023 | 299 / 47 | 1,958 | 691 | 11,451 | 3,743 | 14,824 |
| Priority with conservative limits | 15,926 | 148 / 24 | 1,837 | 568 | 11,370 | 3,706 | 14,750 |

The balanced independent rule is [Experiment 16](async.md). A busy pool can reserve at most seven minutes in a week. A joint case needs nine. Only reviewer minutes can move between pools. The shared reviewer used 532 minutes above individual weekly allocations while staying within every team limit. The team's highest recorded weekly and four-week totals were 21 and 40 minutes, respectively. Joint checks still left two timely, valid cases without a completed review.

**The change in staffing and the change in verification can be separated.** Compare local limits with priority for identical shift and priority rules. Sharing enabled 198 joint offers and 44 more completed pairs. Compare Monday alone with the joint check across all shifts for the value of later review windows. This reduced valid confirmations left unchecked from 208 to two. A separate comparison with split checks shows why starting early can waste time. Of the split cases, 89 finished across shifts and 397 stopped after the first check. Fewer requests entered because each possible handoff also required reserving an extra minute.

## Ordinary staffing

The [main sample](shared-confirmation.json) and [replication](shared-replication.json) contained 240,000 people combined, including 168,000 later arrivals and 84,108 later arrivals with one window. Each person receives four weekly rounds of follow-up from arrival. Day-28 columns count distinct people. Completed pairs and outreach costs cover all eleven rounds.

| Policy | Blocked met | Overdue offers / met on offer | Later met | Later offered | Later with one window met | Completed pairs |
|---|---:|---:|---:|---:|---:|---:|
| Fixed staffing | — | — | 22,544 | 90,488 | 7,312 | 29,649 |
| Adaptive budgets | 3,565 | 33 / 6 | 23,182 | 92,631 | 7,592 | 29,946 |
| Individual guarantee | 3,557 | 11 / 3 | 23,183 | 92,579 | 7,590 | 29,948 |
| Immediate recovery without outreach | 3,550 | 0 / 0 | 23,193 | 92,612 | 7,595 | 29,958 |
| Synchronous, protect transferable reviews | 4,126 | 1,997 / 406 | 23,650 | 94,193 | 7,777 | 30,445 |
| Independent reviewers, reserve only | 3,987 | 1,362 / 304 | 23,542 | 93,701 | 7,732 | 30,315 |
| Independent reviewers, balanced | 3,766 | 1,235 / 277 | 23,461 | 93,453 | 7,706 | 30,222 |
| Local limits on the new schedule | 3,761 | 1,191 / 264 | 23,453 | 93,434 | 7,702 | 30,211 |
| Shared, Monday only | 3,690 | 805 / 171 | 23,362 | 93,174 | 7,668 | 30,117 |
| **Shared, check together** | **3,771** | **1,287 / 287** | **23,470** | **93,476** | **7,708** | **30,235** |
| Shared, split check allowed | 3,771 | 1,287 / 287 | 23,470 | 93,476 | 7,708 | 30,235 |
| Split with coordination priority | 3,771 | 1,287 / 287 | 23,470 | 93,476 | 7,708 | 30,235 |
| Priority with previous risk scores | 3,771 | 1,291 / 289 | 23,470 | 93,476 | 7,708 | 30,236 |
| Priority without extra risk limits | 3,996 | 1,427 / 317 | 23,552 | 93,749 | 7,737 | 30,330 |
| Priority with conservative limits | 3,697 | 1,152 / 261 | 23,376 | 93,210 | 7,671 | 30,171 |

The [recovery audit](renewal.md#who-was-blocked) follows the 92,637 people whose claim encountered absent readiness or no eligible partner under immediate recovery. This retrospective group includes people who first encountered a block after day 28. For the 36,192 claims still overdue at the end of that reference run, a recovery offer must match the same person, opening week and cause. The fixed rule has no claims ledger. Synchronous outreach assumes immediate replies and no reviewer cost.

## Who gains and who loses

A later arrival loses a meeting if they met by day 28 in the reference run and missed that deadline under the tested policy. First-offer losses use the same definition for receiving any offer. A protected loss counts a pool once if a later arrival **or** someone with only one scheduling window loses either outcome. This table uses **immediate recovery without outreach** as the reference in the ordinary samples.

| Policy | Prompts | Minutes | Joint offers / met on offer | Later meeting gains / losses | Later first-offer gains / losses | Pools with a protected loss |
|---|---:|---:|---:|---:|---:|---:|
| Independent reviewers, reserve only | 15,865 | 53,621 | 564 / 127 | 467 / 118 | 1,258 / 169 | 148 |
| Independent reviewers, balanced | 11,820 | 39,762 | 397 / 95 | 294 / 26 | 884 / 43 | 46 |
| Local limits on the new schedule | 11,528 | 40,023 | 377 / 89 | 286 / 26 | 865 / 43 | 46 |
| Shared, Monday only | 11,722 | 37,287 | 221 / 55 | 193 / 24 | 598 / 36 | 37 |
| **Shared, check together** | **12,461** | **41,501** | **444 / 112** | **305 / 28** | **909 / 45** | **49** |
| Shared, split check allowed | 12,461 | 43,245 | 444 / 112 | 305 / 28 | 909 / 45 | 49 |
| Split with coordination priority | 12,461 | 43,245 | 444 / 112 | 305 / 28 | 909 / 45 | 49 |
| Priority without extra risk limits | 16,894 | 58,998 | 644 / 149 | 483 / 124 | 1,311 / 174 | 153 |
| Priority with conservative limits | 9,466 | 32,760 | 347 / 84 | 189 / 6 | 607 / 9 | 10 |

Counting the same people **directly against the independent balanced rule** gives a different answer. With joint checks, 12 later arrivals gained a meeting and three lost one under ordinary staffing. In the busy sample 49 gained and 12 lost. For first offers these counts were 29 and six under ordinary staffing, and 162 and 19 when busy. Each comparison preserves the ordinary introductions in the current review. A new offer can still change who is eligible in a future round.

Among all one-window members, joint checks produced 123 meeting gains and ten losses against no outreach under ordinary staffing. When busy these numbers were 58 and one. In the busy sample 25 pools had a protected loss under joint checks, compared with 16 under independent balanced limits, seven under conservative priority and 66 under priority without extra loss limits. The conservative policy also reached 48 fewer later arrivals than joint checks.

We estimate uncertainty by pairing the same four pools in each policy and taking the standard error across independent teams. Each sample has 750 teams. Results below are the change per 1,000 pools and its standard error, comparing joint checks with the independent balanced rule. These are descriptive comparisons across several policies.

| Outcome | Main | Replication | Busy |
|---|---:|---:|---:|
| Blocked people met by day 28 | 0.7 ± 0.7 | 1.0 ± 0.6 | 11.7 ± 2.6 |
| Later arrivals met by day 28 | 2.3 ± 1.1 | 0.7 ± 0.5 | 12.3 ± 3.0 |
| Coordinated offers | 7.3 ± 1.6 | 8.3 ± 1.6 | 65.7 ± 4.6 |
| Overdue claims offered | 11.0 ± 2.9 | 6.3 ± 2.0 | 78.3 ± 6.7 |
| Completed pairs | 2.7 ± 1.3 | 1.7 ± 0.7 | 15.0 ± 3.0 |

## How the shared reviewer works

1. **Collect current cases.** The [replay](../../../scripts/matching-research/shared-replay.ts) pauses all four independent matching pools after arrivals, renewals and withdrawals. Each can propose one case from a live recovery obligation. The reviewer freezes the week's decisions before any matching outcomes are revealed. Only the proposed pair can use an extra confirmed window. Existing pairs, eligibility, transferable reviews and the original recovery deadline remain protected.
2. **Keep contact permission local.** The [planner](../../../scripts/matching-research/renewal.ts) checks opt-in, limits each person to two prompts over the replay and skips at least one week between prompts. A decline ends future contact once received. A readiness renewal needs a confirmation against an existing partner window. Coordination needs two confirmations of one time. Only a flexible member can be asked to move. Viewing options or failing to reply grants no permission.
3. **Check risk and order work.** Each pool has separate cumulative limits. Among admissible requests, favor pools previously denied staff time since their last admission, then the claimant's last day-28 chance, earlier deadlines, single-window claimants and rotating pool order. The priority variant moves the first coordination case that passes the risk test to the front, before checking available minutes. Priority follows staffing denials at pool level. It gives no individual service guarantee.
4. **Reserve work before dispatch.** Add the four existing [outreach allocations](async.md#how-the-loss-limits-work). Each ordinary pool contributes ten minutes in a full week or seven in a short week. Busy pools contribute seven or five. The four-week cap is 64 minutes per team, or 44 when busy. Monday gets 55% of the weekly allowance rounded up, Tuesday gets 30% rounded down and Wednesday the rest. A case costs one minute plus two per prompt starting Monday at 09:00. Admission requires setup time on Monday and room for the worst-case total cost that week. Actual work counts toward the rolling limit. The local comparison also enforces each pool's original weekly and rolling limit.
5. **Review visible replies.** A single reviewer visits each case once per enabled sweep, starting Monday and Tuesday at 16:30 and Wednesday at 08:45. No tasks overlap. Only responses received by the start of a check count. A complete file needs four consecutive minutes. A split joint check can use two minutes on the first confirmation, then three in a later shift including the handoff. Pending handoffs are checked first. The reviewer cannot wait for an unseen confirmation. Reserving total time does not reserve a continuous interval in a future shift.
6. **Recheck before offering.** The [delay and lapse model](../../../scripts/matching-research/async-timing.ts) is unchanged. Reviews must finish strictly before Wednesday at 09:00. A lapse by that cutoff invalidates the extra window even after verification. Late replies cannot authorize the next round. A prompt or an incomplete check cannot satisfy the recovery claim. The [audit](../../../scripts/matching-research/shared-audit.ts) independently reconciles time, non-overlap, event visibility, contact history, reservations, handoffs, approvals and risk debits.

For example, in [pool 130059](shared-standard.json), member 6 replied after 52 minutes and member 1 after 1,829. The reviewer checked the first response on Monday, then finished on Tuesday. The introduction did not lead to a meeting. In pool 130001 only one person responded. Two minutes were spent on the first check and no offer was made.

The benchmark labels the joint check `together`, the optional handoff `split` and its priority variant `priority`. The `local`, `priorRisk`, `unrestricted` and `conservative` variants each change one aspect of `priority`. The `singleShift` comparison limits both reservation and verification to Monday's share. No new matching places or members move across pools.

## Recalibrating repeated interventions

The [risk replay](../../../scripts/matching-research/benchmark-shared-risk.ts) trained on 12,000 pools with 7,276 first and 3,808 subsequent approvals. “Repeated” means any later outreach approval **in the same pool**. An unanswered prompt never counts. For each new approval, replay two histories with the same prior approvals and ordinary matching. In one, include that approval. In the other, stop just before it. In both, stop later outreach and continue ordinary matching to the end. This isolates the incremental day-28 loss label for that step. A separate comparison of the full path with no outreach captures reversals and interactions.

The [estimator](../../../scripts/matching-research/shared-risk.ts) separates first and subsequent approvals within the previous week groups, indexed from zero. Each estimate adds the equivalent of 64 observations at the old week-specific rate. This stabilizes sparse groups. For example, in weeks indexed 4–6 the previous protected-loss estimate was 8.29%. The new estimates are 10.93% for a first approval and 9.15% for a repeat.

Before dispatch, a pool must have room for all three scores. The balanced cumulative limits are 0.12 for any first-offer loss, 0.08 for any meeting loss and 0.15 for either loss affecting a later arrival or a one-window member. The conservative limits are 0.05, 0.04 and 0.06. Only an approved offer incurs the charges. Cancellations and failed meetings do not refund them. The final round costs zero risk because no later round exists and the ordinary pairs are preserved. That assumption would fail in a continuing queue.

### Validation

The [held-out comparison](shared-risk.json) uses 4,000 separate pools twice. The first run forces a positive response only for feasible windows after opt-in and proposal selection. The second uses ordinary synthetic response rates on the same pools. Both use synchronous replies here to isolate the effect of repeated approvals. A Brier score is mean squared probability error, so smaller is better. The last two rows score the total charges, capped at one, against realized losses over the entire replay.

| Validation group | Count | Protected loss observed | Previous / new estimate | First-offer Brier, previous / new | Meeting Brier, previous / new | Protected Brier, previous / new |
|---|---:|---:|---:|---:|---:|---:|
| Forced feasible, repeat approvals | 1,226 | 2.85% | 3.24% / 3.61% | 0.01925 / 0.01908 | 0.01350 / 0.01351 | 0.02473 / 0.02459 |
| Ordinary replies, repeat approvals | 348 | 1.72% | 2.80% / 3.11% | 0.00912 / 0.00920 | 0.00880 / 0.00871 | 0.01712 / 0.01740 |
| Forced feasible, pools with multiple approvals | 943 | 14.00% | 15.72% / 17.01% | 0.09907 / 0.09919 | 0.06571 / 0.06598 | 0.10897 / 0.10953 |
| Ordinary replies, pools with multiple approvals | 301 | 11.63% | 14.23% / 15.41% | 0.08946 / 0.09003 | 0.05389 / 0.05397 | 0.09630 / 0.09737 |

Recalibration slightly improved the first-offer and protected scores for forced repeat approvals. Across whole histories with repeated approvals, it worsened all three Brier scores in both validation runs. The summed charge depends on which offers occur. Treat it as a decision limit. It cannot guarantee any person's outcome or estimate a pool's risk at intake.

### Delayed replies on the actual review schedule

In a [follow-up replay](../../../scripts/matching-research/benchmark-shared-transfer.ts), each model controlled the same joint-check workflow in turn. Within each run, both models scored the exact same sequence of approved offers. The table uses the paths selected by the recalibrated model. The files also report those selected by the previous model. These reuse the decision samples and provide a sensitivity check.

| Pools with multiple approvals | Protected losses / pools | Observed | Previous / new estimate | Protected Brier, previous / new |
|---|---:|---:|---:|---:|
| [Main](shared-transfer-confirmation.json) | 6 / 63 | 9.52% | 6.41% / 7.37% | 0.08351 / 0.08108 |
| [Replication](shared-transfer-replication.json) | 5 / 62 | 8.06% | 6.98% / 8.08% | 0.07104 / 0.07083 |
| [Busy](shared-transfer-scarce.json) | 4 / 62 | 6.45% | 5.88% / 6.64% | 0.06067 / 0.06197 |

The new scores helped on the two ordinary samples and worsened the busy score. Four to six events per sample provide little evidence of sustained improvement. Switching the decision rule from previous to new scores saved 219 minutes across the ordinary samples, reached the same number of blocked and later members by day 28 and produced one fewer completed pair. In the busy sample it saved 116 minutes and produced two fewer completed pairs, with one fewer later arrival losing a meeting and one fewer losing a first offer against no outreach.

## Earlier algorithms and staffing sensitivities

The [earlier algorithms](shared-controls.json) and [renewal comparisons](shared-prior-standard.json) cover 132 distinct prior configurations on the 400 standard pools. The [fully staffed comparison](shared-prior-open.json) has 142. Overlapping adaptive and fixed controls agree. The six prior policies run in each new sample agree with the separate earlier benchmark on all five shared panels.

This table alone compares losses against **fixed staffing**. Shortlist omissions count places across reviews. A member can appear more than once and can be in both groups. The reciprocal product rule reaches many more people at the cost of substantially more individual losses and omissions.

| Standard roster, 400 pools | Later met | Later meeting losses | Later first-offer losses | Later / single-window places omitted |
|---|---:|---:|---:|---:|
| Reciprocal product | 2,020 | 472 | 758 | 2,360 / 2,104 |
| Hybrid | 1,473 | 87 | 154 | 104 / 58 |
| Dynamic | 1,474 | 53 | 88 | 55 / 32 |
| Uncertainty-aware | 1,496 | 19 | 11 | 1 / 1 |
| Proactive | 1,490 | 13 | 7 | 0 / 0 |
| Combined outcome models | 1,491 | 9 | 8 | 0 / 0 |
| Fixed staffing | 1,492 | 0 | 0 | 0 / 0 |
| First protected opening | 1,556 | 20 | 34 | 0 / 0 |
| Loss-only timing | 1,531 | 10 | 16 | 0 / 0 |
| Adaptive budgets | 1,539 | 5 | 10 | 0 / 0 |
| Immediate recovery without outreach | 1,539 | 5 | 10 | 0 / 0 |
| Synchronous, protect transferable reviews | 1,544 | 20 | 21 | 0 / 0 |
| Independent reviewers, reserve only | 1,543 | 19 | 18 | 0 / 0 |
| Independent reviewers, balanced | 1,550 | 8 | 10 | 0 / 0 |
| Shared, check together | 1,550 | 8 | 10 | 0 / 0 |

Each cell below shows **independent balanced / shared joint check**. The first four panels reuse the same pool IDs. Combined pressure uses a new sample with slower responses, stressed availability, tighter scheduling and fewer outreach minutes. In that sample shared review used 3,304 more minutes for four more later arrivals meeting and six more blocked members meeting. Of the 41 joint offers, eight led to meetings.

| Panel | Pools | Minutes | Joint offers | Blocked met | Later met |
|---|---:|---:|---:|---:|---:|
| [Standard](shared-standard.json) | 400 | 2,595 / 2,751 | 16 / 22 | 243 / 243 | 1,550 / 1,550 |
| [Full staffing](shared-open.json) | 200 | 1,530 / 1,585 | 13 / 14 | 115 / 115 | 857 / 857 |
| [Tight roster](shared-tight.json) | 400 | 2,609 / 2,753 | 14 / 20 | 237 / 237 | 1,525 / 1,525 |
| [Busy reviewer](shared-busy.json) | 400 | 1,757 / 2,687 | 0 / 22 | 243 / 243 | 1,548 / 1,550 |
| [Combined pressure](shared-pressure.json) | 1,000 | 6,518 / 9,822 | 0 / 41 | 283 / 289 | 2,496 / 2,500 |

## Next experiment

Compare fixed shift allocations with reserving a continuous verification slot after an explicit reply. Match the policies on actual minutes spent as well as time available. Test a continuing queue beyond week eleven, with new arrivals and unfinished claims carried forward. Estimate the probability of a loss over that full path using only information available at each review. Validate separately by staffing pressure, arrival week and schedule flexibility before considering any live use.

## Reproduce and verify

Fitting uses pool IDs 110000–121999. Forced and ordinary validation share 122000–125999. Standard, tight and busy comparisons use 130000–130399, with the first 200 also fully staffed. Combined pressure uses 131000–131999. The main, replication and busy samples use 132000–134999, 135000–137999 and 138000–140999 respectively. All policies use the same keyed draws within a sample. Four consecutive pools share a reviewer. The assumed shifts, costs, demand, response rates and withdrawal behavior are synthetic.

Run from the repository root. The [fitting script](../../../scripts/matching-research/benchmark-shared-risk.ts) reproduces the bundled table. The remaining commands read that table and compare outputs byte for byte. The [independent controls](../../../scripts/matching-research/benchmark-shared-controls.ts) include [tight](shared-prior-tight.json), [busy](shared-prior-busy.json) and [combined pressure](shared-prior-pressure.json) replays.

```sh
set -e
pnpm exec tsx scripts/matching-research/benchmark-shared-risk.ts |
  cmp - resources/docs/matching-research/shared-risk.json
pnpm exec tsx scripts/matching-research/benchmark-shared-controls.ts |
  cmp - resources/docs/matching-research/shared-controls.json
for panel in standard open tight busy pressure
do
  pnpm exec tsx scripts/matching-research/benchmark-shared-controls.ts "$panel" |
    cmp - "resources/docs/matching-research/shared-prior-$panel.json"
done
for panel in standard open tight busy pressure confirmation replication scarce
do
  pnpm exec tsx scripts/matching-research/benchmark-shared.ts "$panel" |
    cmp - "resources/docs/matching-research/shared-$panel.json"
done
for panel in confirmation replication scarce
do
  pnpm exec tsx scripts/matching-research/benchmark-shared-transfer.ts "$panel" |
    cmp - "resources/docs/matching-research/shared-transfer-$panel.json"
done
pnpm test tests/matching-shared*.test.ts
pnpm typecheck
```
