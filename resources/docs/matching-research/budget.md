# Experiment 12 · Sharing risk across shifted reviews

[Research index](README.md) · [Budget rule](../../../scripts/matching-research/review-budget.ts) · [Benchmark](../../../scripts/matching-research/benchmark-budget.ts) · [Member audit](../../../scripts/matching-research/recovery-impact.ts) · [6,000-pool results](budget-confirmation.json)

[Experiment 13](guarantee.md) adds individual recovery obligations to these budgets and audits each missed deadline.

## What changed for later arrivals?

The question is whether a pool can recover some of the meetings forgone under [Experiment 11](downstream.md) while protecting the people who join later. The previous loss-only rule moved at most one unused review. The new rule can defer an opening, use a later one, then consider a second review if staffing and both risk budgets allow it.

**Across two fresh samples, 83 more later arrivals met within 28 days and the allocator used 188 fewer shifted reviews.** The [combined results](#combined-results-on-the-two-fresh-samples) cover 10,000 pools. The [follow-up](budget-followUp.json) recorded six more first-offer losses than the previous safeguard, even though losses declined across both samples together.

In the main holdout, **21 more later arrivals met within 28 days using 118 fewer shifted reviews** than under loss-only timing. Individual meeting losses fell by 15 and first-offer losses by 42. The difference in meeting reach was small relative to uncertainty. The adaptive rule changed which people met, including some who lost a meeting they would have had under loss-only timing.

This is offline R&D. All entrants, schedules, cancellations, meetings and staffing constraints are simulated. No eligibility rule, operational staffing plan or live introduction changed.

### Main holdout

The [paired comparison](budget-confirmation.json) used 6,000 fresh pools of 40 people. Of 240,000 fictional entrants, 168,000 arrived after week one. Each policy faced the same entrants, staff absences and potential outcomes in each pool. The deadline is four weekly rounds starting with each person's arrival. A meeting requires mutual acceptance, no cancellation and both members attending. A first offer counts even if the introduction fails.

| Timing and safeguard | Shifted reviews | All met | Later met | Later gained a meeting | Later lost a meeting | Later lost a first offer |
|---|---:|---:|---:|---:|---:|---:|
| Fixed staffing | 0 | 35,891 | 22,332 | 0 | 0 | 0 |
| Protected first opening | 3,206 | 36,911 | 23,263 | 1,162 | 231 | 364 |
| **Previous loss-only rule** | **2,005** | **36,426** | **22,860** | **654** | **126** | **189** |
| Wait until weeks six to eight | 1,531 | 36,322 | 22,763 | 507 | 76 | 125 |
| Previous combined rule, up to two | 2,117 | 36,546 | 22,972 | 787 | 147 | 201 |
| Repeat loss-only independently | 2,158 | 36,456 | 22,890 | 692 | 134 | 194 |
| Loss-only plus cumulative limits | 2,124 | 36,448 | 22,882 | 683 | 133 | 193 |
| Adaptive, at most one | 1,818 | 36,435 | 22,871 | 645 | 106 | 144 |
| **Adaptive, up to two** | **1,887** | **36,445** | **22,881** | **660** | **111** | **147** |
| Lower allowance | 1,662 | 36,370 | 22,810 | 576 | 98 | 121 |
| Higher allowance | 2,056 | 36,486 | 22,916 | 718 | 134 | 180 |

Each gain or loss compares one person's outcome with their own fixed-staffing outcome. Counts refer to people. One meeting may reach two people. Shifts use saved slots without adding staff hours. Across all eleven weeks the adaptive rule completed 29,850 meetings, compared with 29,880 under loss-only timing. Earlier reach and total meetings can move in different directions.

Compared with loss-only, the change in later-arrival meeting reach was +0.0035 people per pool with paired standard error 0.0039. The change in individual meeting losses was −0.0025 with standard error 0.0016. First-offer losses changed by −0.0070 with standard error 0.0020. Sampling variation can account for the modest meeting differences. These estimates describe variation between simulated pools under the chosen assumptions.

### Whose opportunity returned?

The [four-history audit](../../../scripts/matching-research/recovery-impact.ts) follows a stable member ID through fixed staffing, protected timing, the loss-only rule and the trial. A recovered gain means this person missed the deadline at fixed staffing, met under protected timing, missed under loss-only and met under the trial. The same definition applies separately to first offers. Ordinary priority or another offer alone cannot establish a recovered meeting.

| Change for a later entrant versus loss-only | Meetings | First offers |
|---|---:|---:|
| Previous gains forgone by loss-only | 546 | 1,326 |
| Of those, recovered by adaptive timing | 143 | 402 |
| New gains missed by all three controls | 16 | 66 |
| Restored outcomes available at fixed staffing | 39 | 74 |
| Gains under loss-only given up | 153 | 371 |
| Losses under protected timing reintroduced | 20 | 26 |
| New losses for people reached by all controls | 4 | 6 |
| **Total people newly reached / no longer reached** | **198 / 177** | **542 / 403** |
| **Net change** | **+21** | **+139** |

Of the 32,136 people who had yet to join at the previous protected rule's first shift, **67 lost meetings and 104 lost first offers**, versus 75 and 126 under loss-only. Meeting reach in this group slipped from 3,993 to 3,991. This group is held constant using the previous protected schedule even when a trial waits or never shifts. No member in a pool without a previous shift enters this subgroup.

Later arrivals with one available window saw 37 meeting losses and 71 offer losses versus 41 and 85. Their meeting reach fell from 7,570 to 7,562. The adaptive rule preserved all 169,307 ordinary later-arrival and 113,647 one-window shortlist places measured on its own weekly queues. Those overlapping totals cannot guarantee the same future partners or meetings.

### What the second review contributed

The adaptive rule used 1,818 first and 69 second credits. Of those second reviews, 65 reached someone without a prior offer, 60 included a later arrival with one scheduling window and seven included a returning member. These groups overlap. Across both decisions, 299 approvals followed at least one deferral since the last approval. A deferred opportunity may later go to someone different.

Replaying the same first decision and stopping after it isolates the second review. **15 later arrivals gained and five lost a meeting** after the second review. Another comparison of first offers found 72 gains and three losses. Among later arrivals with one window, 11 gained a meeting and two lost one. These incremental changes compare with the adaptive first-only path. All other pools had identical histories in these two runs.

## How decisions work

1. **Preserve ordinary service.** [Existing staffing](../../../scripts/matching-research/review-timing.ts) allows only unused movable credits, with standby approval and attendance, notice, three-week expiry and a maximum of two credits per pool. Intake lasts eight weeks. Weeks nine to eleven are ordinary follow-up service. [Current protections](../../../scripts/matching-research/review-safeguards.ts) preserve ordinary pairs, remaining matching capacity and jointly feasible options. Existing recovery claims keep their priority.
2. **Check the proposed pair.** At least one recipient must have joined after week one and still be within their first four rounds. The [gate](../../../scripts/matching-research/budget-gate.ts) sees current evidence, stable IDs and earlier offers. It uses the frozen Experiment 11 forecasts for whether any later entrant would lose a meeting, lose a first offer or gain a meeting.
3. **Adapt the allowance.** Start with 0.075, multiplied by the smaller of 1.2 and `0.6 + 2 × predicted gain`. Multiply by 0.6 for each applicable condition — the first four weeks, a waiting neighbor losing an edge, or a recipient past their four rounds. Multiply once by 1.15 when an eligible recipient has a single window or returns after an earlier deferral or exposure. The meeting-loss score must fit this allowance and the offer-loss score must fit twice the allowance. The lower and higher variants start at 0.065 and 0.085.
4. **Charge two separate budgets.** Across both reviews, cumulative meeting-loss scores cannot exceed 0.085 and cumulative offer-loss scores cannot exceed 0.15. These are experimental policy limits on scores. They do not guarantee realized loss rates. A declined shift costs nothing. An approved review keeps its charge even if the introduction fails. No budget is borrowed between people’s pools or renewed by waiting.
5. **Reserve follow-up capacity.** A second opening must leave every waiting neighbor's current edges intact. It must include a later arrival still within four rounds who has had no offer, has one window or was previously deferred or exposed. Exposure includes both the previous extra pair and neighbors who lost an option. A return can follow a failed intervening offer. Individuals are reconsidered only if currently eligible. The existing allocator proposes the pair and the budget can only veto it.

The two simpler controls repeat the previous loss threshold of approximately 0.050218 for meetings and twice that for offers. One repeats it independently. The other also enforces the two cumulative budgets. Both retain the existing local safeguards.

### How much can the model tell us about a second review?

The [risk diagnostic](../../../scripts/matching-research/second-risk.ts) used 2,000 separate pools. For each possible first release it rebuilt the changed queue, then replayed each legal second opening against the same first release alone. This compares 1,288 first branches in 924 pools and 227 possible second branches in just 154 pools. Branches within a pool share members. [Diagnostic results](budget-risk.json)

| Event affecting at least one later arrival on a second branch | Positive branches | Observed | Mean forecast | Brier score / constant |
|---|---:|---:|---:|---:|
| Lost a meeting | 7 | 3.08% | 3.29% | .028559 / .030455 |
| Lost a first offer | 17 | 7.49% | 6.81% | .067893 / .069374 |
| Gained a meeting | 50 | 22.03% | 22.21% | .173326 / .172207 |

Only six distinct pools supplied the seven meeting-loss events. First-branch meeting forecasts also scored slightly worse than the training prevalence (.044566 versus .044479, lower is better). The model was trained on first releases. Evidence for its calibration on subsequent decisions remains limited.

## Independent follow-up and decision

The [follow-up](budget-followUp.json) used 4,000 fresh pools containing 112,000 later arrivals. Two additional variants kept the previous loss-only first decision. Both considered a second review only if it passed that same individual cutoff, the adaptive allowance and the follow-up access checks. One shared the adaptive rule's cumulative limits. The stricter variant shared the **original single-review** allowance across both decisions.

| Timing | Second reviews | Later met | Meeting losses | First-offer losses | Previous gains recovered | People gaining / losing a meeting versus loss-only |
|---|---:|---:|---:|---:|---:|---:|
| Previous loss-only | 0 | 15,435 | 77 | 90 | 0 | 0 / 0 |
| Adaptive, at most one | 0 | 15,482 | 68 | 94 | 84 | 133 / 86 |
| **Adaptive, up to two** | **51** | **15,497** | **70** | **96** | **101** | **150 / 88** |
| Lower allowance | 43 | 15,449 | 62 | 84 | 85 | 129 / 115 |
| Preserve first decision | 55 | 15,449 | 79 | 91 | 16 | 16 / 2 |
| Preserve first and share original allowance | 1 | 15,435 | 77 | 90 | 0 | 0 / 0 |

Adaptive timing reached 62 more later arrivals than loss-only, with seven fewer fixed-staffing meeting losses but **six more first-offer losses**. Among members joining after the previous protected shift, meeting losses fell from 49 to 44 and first-offer losses rose from 73 to 78. The second review itself added 17 meetings and cost two relative to stopping after the adaptive first shift. Keeping the loss-only first decision changed only 18 later arrivals' meeting outcomes. Two previously prevented meeting losses returned. Sharing the original allowance across both decisions left almost no room for a second review.

### Combined results on the two fresh samples

The following descriptive totals add only the 6,000-pool holdout and 4,000-pool follow-up. Both used the same frozen primary rule. Each pool appears once. The 280,000 later entrants are a subset of 400,000 fictional members.

| Policy | Shifted reviews | Later met by day 28 | Meeting losses | First-offer losses |
|---|---:|---:|---:|---:|
| Fixed staffing | 0 | 37,391 | 0 | 0 |
| Protected first opening | 5,385 | 38,932 | 413 | 612 |
| Previous loss-only safeguard | 3,356 | 38,295 | 203 | 279 |
| Repeat loss-only independently | 3,627 | 38,345 | 218 | 292 |
| Adaptive first only | 3,048 | 38,353 | 174 | 238 |
| **Adaptive budget** | **3,168** | **38,378** | **181** | **243** |
| Lower allowance | 2,784 | 38,259 | 160 | 205 |
| Higher allowance | 3,453 | 38,449 | 209 | 287 |

Compared with loss-only, **348 later arrivals gained a meeting and 265 lost one**, a net increase of 83 people. Among the gains, 244 restored one of the 928 opportunities that loss-only had given up under protected timing. Of the net increase, 58 came from changing the first decision and 25 from the 120 subsequent reviews. The subsequent reviews alone helped 32 and cost seven people a meeting compared with the adaptive first-only path.

People who entered after the previous protected shift experienced 111 meeting losses and 182 first-offer losses, down from 124 and 199. Later arrivals with one window saw losses fall from 60 to 54 meetings and from 128 to 117 first offers. Meeting reach for this group was effectively flat at 12,627 versus 12,626. Total completed meetings across all members and weeks fell by 15, from 49,867 to 49,852.

**Keep adaptive timing as an offline candidate alongside loss-only.** The primary rule reached more later arrivals and reduced both kinds of individual loss in the combined samples. The follow-up increase in first-offer losses, differences across staffing scenarios, and small scale of the gains argue against replacing the base rule in live matching. Where minimizing changes to individual outcomes matters most, preserving the first decision is a useful comparison for future studies.

## Earlier algorithms and staffing sensitivity

The [broad benchmark](budget-controls.json) ran the 92 applicable earlier staffing and matching settings plus all eight downstream safeguards in 400 standard pools. The fully staffed comparison used 102 earlier settings plus the same eight safeguards. The overlapping controls in the [budget comparison](budget-comparison.json) reproduce those results on identical pools.

| Standard staffing, 400 pools | Shifted reviews | All met | Later met | Later lost a meeting | Later lost a first offer | Ordinary later places omitted |
|---|---:|---:|---:|---:|---:|---:|
| Product scoring | 0 | 2,914 | 2,050 | 467 | 754 | 2,322 |
| Hybrid | 0 | 2,360 | 1,498 | 58 | 150 | 83 |
| Dynamic | 0 | 2,334 | 1,483 | 33 | 86 | 38 |
| Proactive | 0 | 2,326 | 1,479 | 9 | 28 | 0 |
| Fixed staffing | 0 | 2,324 | 1,475 | 0 | 0 | 0 |
| First opening without current staffing limits | 618 | 2,529 | 1,653 | 40 | 62 | 0 |
| First staffed opening | 287 | 2,422 | 1,558 | 18 | 35 | 0 |
| Protected opening | 232 | 2,397 | 1,536 | 14 | 26 | 0 |
| Loss-only | 152 | 2,362 | 1,509 | 5 | 9 | 0 |
| Previous combined rule, up to two | 160 | 2,370 | 1,518 | 7 | 10 | 0 |
| Adaptive budget | 147 | 2,370 | 1,520 | 6 | 6 | 0 |

The earlier unrestricted timing controls do not share today's standby, mobility and expiry constraints. Product scoring omits ordinary shortlist places for later entrants. The closest comparisons for this decision are the rules with identical staffing and local access protections.

| Scenario | Pools | Later met, loss-only / adaptive | Later meeting losses, loss-only / adaptive | Later first-offer losses, loss-only / adaptive | Second reviews under adaptive timing |
|---|---:|---:|---:|---:|---:|
| Standard | 400 | 1,509 / 1,520 | 5 / 6 | 9 / 6 | 9 |
| Fully staffed | 200 | 810 / 822 | 8 / 7 | 6 / 5 | 10 |
| Tight staffing | 400 | 1,481 / 1,483 | 2 / 2 | 2 / 1 | 0 |
| Heavier member disruptions | 400 | 957 / 961 | 0 / 1 | 2 / 2 | 2 |
| Experiment 11 retrospective | 2,000 | 7,702 / 7,696 | 26 / 30 | 47 / 41 | 19 |
| Main holdout | 6,000 | 22,860 / 22,881 | 126 / 111 | 189 / 147 | 69 |

The retrospective result is a warning against judging the policy by gross recoveries. It recovered 41 of 172 previous missed meeting gains. Overall 55 people gained a meeting relative to loss-only and 61 lost one. Tight staffing sometimes left no second opportunity at all.

## Evaluation design and reproduction

- The [development sample](budget-development.json) used pools 50000–52999. We explored timing, exposure, scheduling constraints, gain forecasts and allowance levels there. The selected adaptive allowance reached 11,539 later arrivals versus 11,485 with loss-only. Development performance is optimistic. The thresholds are research choices without a measured business cost.
- The diagnostic used 39000–40999, the standard and tight runs 42000–42399, the fully staffed run 42000–42199 and the disruption run 43000–43399. Do not add overlapping runs as independent samples. Pools 37000–38999 repeat the earlier study specifically to track the same people.
- The main holdout used 44000–49999. A separate follow-up used 53000–56999 to compare two additional rules after reviewing the retrospective trade-off. All model coefficients and original risk scores stayed frozen. The shared fictional language patterns and simulator assumptions limit generalization.
- The simulator enforces ordinary access, staffing conservation, stable IDs, sequencing, no new contacts after withdrawal, and score limits on every accepted budgeted review. Replays verify that variants with identical first decisions agree through the second decision. The risk forecasts cannot see future entrants, scheduled events, hidden outcomes or other policies' histories.

From the repository root, with the existing local synthetic inputs and cached scores, run

```sh
pnpm exec tsx scripts/matching-research/second-risk.ts | cmp - resources/docs/matching-research/budget-risk.json
pnpm exec tsx scripts/matching-research/benchmark-budget-controls.ts | cmp - resources/docs/matching-research/budget-controls.json
for mode in development comparison confirmation followUp; do
  pnpm exec tsx scripts/matching-research/benchmark-budget.ts "$mode" | cmp - "resources/docs/matching-research/budget-$mode.json" || exit 1
done
pnpm test tests/matching-budget-*.test.ts tests/matching-review-budget.test.ts tests/matching-recovery-impact.test.ts tests/matching-second-risk.test.ts
pnpm typecheck
```
