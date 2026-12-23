# Experiment 21 · Reviewer time for later arrivals and overdue recovery

[Research index](README.md) · [Experiment 19](counterfactual.md) · [Experiment 20](proposal.md) · [Scheduler](../../../scripts/matching-research/arrival-reservations.ts) · [Team calibration](arrival-risk.json) · [Benchmark](../../../scripts/matching-research/benchmark-arrival.ts) · [Reproduce](#reproduce-and-verify)

## Decision

**Keep the new scheduler offline.** Reserving a review and releasing it to overdue cases increased the number of specific claims recovered in the two standard samples. Across six samples and 32 staffing assignments per sample, it never reduced repeated losses while preserving timely offers and meetings for later arrivals, completed pairs and exact recoveries against either earlier policy.

In **4,096 synthetic pools**, each rule used exactly **49,193 reviewer minutes** for outreach and verification. The samples included 307,896 people during outreach, including 258,744 later arrivals and 153,966 people with a single scheduling window. These groups overlap. The table sums the first assignment in each standard sample. The policies reached different teams at equal cost. A [second comparison](#holding-team-selection-fixed) holds both staffing and team selection fixed at a smaller budget.

| Policy | Teams using policy / 1,024 | People with repeated loss | Still waiting after repeat | Later offered | Later met | One-window met | Pairs completed | Overdue claims recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadline rule | 897 | 185 | 76 | 139,516 | 34,937 | 14,325 | 63,139 | 181 |
| 20 · Proposal risk | 996 | **104** | **49** | 139,321 | 34,889 | 14,294 | **63,140** | 196 |
| 21 · Dynamic release and team calibration | 988 | 137 | 58 | 139,380 | 34,896 | 14,293 | 63,128 | **202** |

- **Against Experiment 19**, 94 people avoided repeated loss and 46 newly experienced it relative to that policy. There were 21 more recoveries, but 136 fewer later arrivals received a timely offer and 41 fewer met. Of the later arrivals, 245 gained a timely meeting and 286 lost one.
- **Against Experiment 20**, 59 more later arrivals received an offer and seven more met by day 28. That net gain comprises 66 who gained a meeting and 59 who lost one. Repeated losses rose by 33. There were 12 fewer completed pairs overall. Of the original overdue claims, 25 gained recovery and 19 lost it.

All experiments used simulated inputs. These comparisons involve no member contact, booking or change to production eligibility or review.

## How the reservation works

The [shared desk](../../../scripts/matching-research/shared-desk.ts) serves four pools across three staffed shifts. Each pool can propose a single permitted recovery request per week. Ordinary introductions, the existing claimant order, explicit contact permission, contact limits, confirmed partner requirements and the single-window restriction still apply. An introduction needs timely confirmation from everyone asked, verification before the deadline and availability that remains valid at cutoff.

1. **Protect one case.** Before replies, set aside up to nine minutes from the week’s spendable team balance. A renewal costs three minutes of setup and four for verification. Coordinating two people costs five plus four. If only seven or eight minutes remain, a renewal can fit. Below seven there is no hold. The time comes from existing staffing and still counts toward the four-week limit.
2. **Choose who can use it.** Either participant may qualify by joining after the initial intake and still being within their first four weekly decisions. Prefer the last timely week, then the oldest claimant deadline, a claimant with one window, more past staffing refusals and the rotating pool order. The other requests compete for the unreserved balance. This protects a chance to obtain a review. It cannot create a compatible partner or a reply.
3. **Release at opening.** Once all four queues have submitted their requests, the dynamic rule can use unused reserved time, together with remaining general minutes, for one other eligible claimant whose deadline has already passed. The oldest overdue deadline comes first. A claim due this week does not qualify for overflow. Setup and verification must both fit before contact.
4. **Recheck at the last shift.** At Wednesday 08:00, 47 hours after opening, a visible decline or expired window frees four minutes if verification has not occurred. A request awaiting a response keeps its reservation. Setup and completed reviews are never refunded. Unassigned time can fund one more overdue request after checking that its window has not expired. No request is sent twice.
5. **Keep the original cutoff.** A Wednesday request gets less than an hour. The [response clock](../../../scripts/matching-research/async-timing.ts) counts from actual dispatch within the recipient’s response hours. In an initial replay, slow Wednesday replies extended past the two-week contact history. We capped those simulated arrivals at that boundary and reran calibration. Replies arriving at or after Wednesday 09:00 cannot authorize a match. A later decline can still stop future requests.

The [independent audit](../../../scripts/matching-research/arrival-audit.ts) reconstructs the protected case, who could be funded, both releases and all dispatch times. The [shift audit](../../../scripts/matching-research/shared-audit.ts) checks actual contacts, completed reviews, consent limits, overlapping work, expiries and weekly, rolling and cumulative spending.

### What actually reached overdue members

In the standard comparison, the protected slot funded 8,833 requests and 1,002 approved introductions. The desk reclaimed 5,088 minutes of unspent verification time. Unused reserved minutes can expire when no eligible overdue case fits. The release figures include unassigned capacity as well as reclaimed minutes.

| Release point | Requests sent | Minutes reserved from the hold | Actual minutes including general funds | Approved | Original claimant’s overdue claim recovered directly |
| --- | ---: | ---: | ---: | ---: | ---: |
| Opening | 802 | 3,321 | 2,942 | 86 | 7 |
| Final shift | 54 | 276 | 172 | 2 | 0 |

Only seven of these 856 requests directly served a claimant whose corresponding escalated claim remained open under ordinary service. The remainder can include claims also served in ordinary matching, claims that change between paths and changes to subsequent selections. The policy-wide total of 202 counts all qualifying claims through follow-up, including indirect changes. An approval alone earns no recovery credit.

## Team-level risk calibration

[Paired replay](../../../scripts/matching-research/arrival-sample.ts) compares submitting a proposal with omitting that request in the same simulated week. The entire four-pool team is rerun with identical earlier history and external events. The [paired replay engine](../../../scripts/matching-research/proposal-pairs.ts) applies the reservation on both paths, so skipping can change who gets funded. Submissions include workload refusals and requests that receive no timely approval.

**Unit of prediction.** For each submission, predict whether anyone in any of the four pools incurs an added repeat or loses access. A single proposal affecting several pools counts once per event. Access covers timely offers or meetings for later arrivals and people with one scheduling window. Six more forecasts estimate increases and decreases in timely later meetings, completed pairs and the number of exact recoveries. These estimates describe the direction of a change. They do not predict how many people are affected.

**Unit of calibration.** Each team carries one unit of weight. Each distinct claim in a team gets equal weight, divided equally among its submissions. The claim key includes pool, member and opening week. A second claim by the same member has a separate history. A team without submissions remains in the coverage report and contributes no invented outcome. An alternative fit gives each submission equal weight with the same total weight and penalty.

The [fitter](../../../scripts/matching-research/arrival-fit.ts) corrects Experiment 20’s log odds with a regularized logistic model for each of eight outcomes. The previous access and repeat scores are the capped sums of group risks. Predictors include the staffing and duration regime, advance allowance, deadline status, a timely participant, less than 18 available minutes and an earlier intervention in the focal pool. The quadratic penalty is 0.5. The estimator uses no future replies or individual team identifier. This is a pooled correction for team risk.

The [decision rule](../../../scripts/matching-research/arrival-risk.ts) retains Experiment 19’s individual and future-arrival vetoes and Experiment 20’s pair-loss and recovery-loss vetoes. It compares the two recalibrated team risks with the previous numerical ceilings. It uses the updated gain and loss forecasts to rank permitted partners within the existing priority bands. The weights remain the same as [Experiment 20](proposal.md#decision-variants).

### Independent forecast audit

The fit used **480 teams**, 10,196 distinct claims and 11,816 submissions under the prior forecast with dynamic release. Another **480 teams** ran the new rule, producing 10,943 claims, 12,674 submissions and 1,120 approvals. All teams submitted at least one proposal. Each split included 96 teams in each of five conditions, half with the advance allowance. Both fits and the prior forecasts were evaluated on the same held-out submissions using the same team and claim weights.

| Event | Teams with event | Observed | Old forecast | New forecast | Old Brier | By submission | By team and claim |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Access loss anywhere | 199 | 4.256% | 7.709% | 3.766% | 0.044728 | 0.040367 | 0.040408 |
| Added repeat anywhere | 39 | 0.506% | 0.799% | 0.617% | 0.005019 | 0.005027 | 0.005029 |
| Fewer timely later meetings | 57 | 1.384% | 1.782% | 0.494% | 0.013768 | 0.013690 | 0.013699 |
| Fewer completed pairs | 77 | 1.962% | 1.652% | 1.003% | 0.019151 | 0.019202 | 0.019237 |
| Fewer overdue recoveries | 20 | 0.527% | 0.492% | 0.396% | 0.005228 | 0.005237 | 0.005239 |

Lower Brier scores mean smaller squared probability errors. The two rightmost columns report Brier scores for the same correction fitted with different weights. The new model improved on the previous access score. The difference was −0.004320 with a 95% bootstrap interval of −0.006483 to −0.001961. It did **not** establish an advantage over the submission-weighted correction. That difference was +0.000041 with an interval of −0.000061 to +0.000167. The [audit](arrival-risk.json) uses 1,000 paired resamples of whole held-out teams within each regime. It measures uncertainty across simulated teams with the fitted model fixed.

The aggregate masks errors. Standard access risk was estimated at 2.94% against 4.96% observed. Under annual pressure it was 4.20% against 4.64% observed, down from a prior estimate of 15.19%. In all five settings the model underestimated the risk of fewer timely later meetings. Only 20 teams contributed the 58 proposals that reduced recoveries. These estimates remain too uncertain for an individual service promise.

## Equal workload across six settings

The six decision samples cover 10,240 fresh pools, 983,714 entrants during outreach and 179,722 more during follow-up. The first four samples run 26 weeks and the two annual samples run 52. Each includes eight further weeks of ordinary matching. Pressure combines tight staffing, slower replies and more withdrawals, cancellations and shared calendar disruptions. Every algorithm sees the same potential events.

**What counts.** Later arrivals join after the initial intake. Timely offers and meetings occur during a member’s first four weekly decisions. Entrants during outreach stay in the denominator through withdrawal. A repeated loss means missing two distinct weeks in which ordinary service would have offered an introduction before the person met. A substitute in the same week counts as an offer. Still waiting means no subsequent offer after the last missed week. Completed pairs include follow-up. We count a recovery only when ordinary service leaves a claim open and escalated because of an absence or a lack of eligible partners. The tested rule must deliver an offer against that same claim, identified by member, opening week and reason.

**How we matched time.** Each four-pool team starts with 12 outreach minutes and earns two per week, giving 64 or 116 minutes in total. Unused time can carry forward. Actual work varies within this limit. We then [match actual minutes](../../../scripts/matching-research/continuous-workload.ts) within blocks of 32 teams. The calculation takes only realized costs and a seeded order. It finds the largest jointly attainable positive change over ordinary work up to the cheapest full deployment. Each team either uses its assigned policy throughout or retains ordinary service throughout. Setup, reminders and verification count. Idle reservations are free. This comparison is retrospective because spending can depend on replies and outcomes.

**Success requires fewer people with repeated losses** and no decrease in later offers, later meetings, completed pairs or exact recoveries. All four floors must hold separately. We also report single-window meetings. Below, each difference is Experiment 21 minus the named policy for the first assignment. The last column counts assignments meeting all five criteria out of 32 seeded team orders. These orders reuse the same people.

| Sample | Against | Minutes each | Repeats | Later offered | Later met | One-window met | Pairs | Recovered | Pass / 32 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Standard](arrival-standard.json) | 19 | 24,463 | −27 | −65 | −35 | −33 | −28 | +1 | 0 |
| Standard | 20 | 24,463 | +10 | +30 | −2 | −2 | −13 | +5 | 0 |
| [Replication](arrival-replication.json) | 19 | 24,730 | −21 | −71 | −6 | +1 | +17 | +20 | 0 |
| Replication | 20 | 24,730 | +23 | +29 | +9 | +1 | +1 | +1 | 0 |
| [Busy](arrival-busy.json) | 19 | 11,635 | −16 | −47 | −38 | −18 | −22 | +4 | 0 |
| Busy | 20 | 11,635 | +3 | +21 | −4 | −3 | −10 | −5 | 0 |
| [Pressure](arrival-pressure.json) | 19 | 27,023 | −4 | −85 | −15 | −6 | −9 | −3 | 0 |
| Pressure | 20 | 27,023 | +2 | +25 | +5 | +1 | −1 | −3 | 0 |
| [Annual](arrival-annual.json) | 19 | 50,273 | −144 | −260 | −72 | −10 | −25 | −1 | 0 |
| Annual | 20 | 50,273 | +9 | +20 | +22 | +13 | +13 | −6 | 0 |
| [Annual pressure](arrival-annualPressure.json) | 19 | 17,984 | +4 | −13 | +6 | +4 | −1 | +7 | 0 |
| Annual pressure | 20 | 17,984 | +3 | +22 | +6 | +1 | +4 | −7 | 0 |

The annual comparison reduced repeated losses from 313 to 169 versus Experiment 19, while 72 fewer later arrivals met. Against Experiment 20, every assignment showed 17 to 26 more timely later meetings and seven to 14 more repeated losses. Six to eight fewer claims were recovered. Experiment 19 reached more later arrivals, while Experiment 20 recorded fewer repeats.

### Holding team selection fixed

A second [workload calculation](../../../scripts/matching-research/arrival-work.ts) maximizes the number of identical teams across all three policies within each block. It simultaneously balances the two differences in total minutes against Experiment 21 and requires positive work on every selected team under every policy. All other teams receive ordinary service. This test compares the same teams at a smaller budget. It still uses realized work, so the subset can differ from the full population.

Each cell lists Experiments 19, 20 and 21 in that order.

| Sample | Teams kept | Minutes each | Repeated loss | Later met | Pairs | Recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Standard | 153 / 512 | 8,478 | 28 / 18 / 21 | 17,146 / 17,151 / 17,146 | 31,439 / 31,443 / 31,430 | 21 / 19 / 25 |
| Replication | 192 / 512 | 10,861 | 39 / 27 / 28 | 17,574 / 17,575 / 17,587 | 31,604 / 31,606 / 31,607 | 40 / 48 / 52 |
| Busy | 61 / 256 | 3,304 | 10 / 4 / 7 | 8,384 / 8,381 / 8,381 | 15,630 / 15,625 / 15,624 | 15 / 11 / 11 |
| Pressure | 367 / 512 | 21,458 | 5 / 2 / 4 | 13,059 / 13,052 / 13,043 | 17,829 / 17,831 / 17,825 | 18 / 21 / 15 |
| Annual | 195 / 512 | 21,496 | 121 / 50 / 51 | 30,942 / 30,895 / 30,913 | 53,350 / 53,335 / 53,345 | 44 / 54 / 50 |
| Annual pressure | 0 / 256 | Unavailable | — | — | — | — |

The two standard samples retained 345 of 1,024 teams at 19,339 minutes per policy. The new rule produced 13 more timely later meetings than Experiment 19 and seven more than Experiment 20. It still had four more repeats than Experiment 20 and 12 fewer completed pairs. Under annual pressure no positive subset balanced all three policies within the blocks.

### What did release and recalibration contribute?

Comparing all nine active policies lowers the common outreach budget to 47,983 minutes in the standard samples. Comparisons in this table use that same budget. Fixed holds unused capacity until close. Final releases only at Wednesday’s shift. Dynamic can release at both opening and the final shift. All three use the same team forecasts. The simpler access screen retains Experiment 19’s partner order among permitted partners.

| Policy | Repeated loss | Later offered | Later met | One-window met | Pairs | Recovered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 19 · Individual deadline | 182 | 139,459 | 34,928 | 14,321 | 63,141 | 177 |
| 20 · Proposal risk | 96 | 139,278 | 34,880 | 14,288 | 63,131 | 187 |
| 20 · Access screen | 115 | 139,382 | 34,920 | 14,311 | 63,150 | 180 |
| Access screen with dynamic release | 111 | 139,394 | 34,908 | 14,315 | 63,140 | 173 |
| 20 · Proposal risk with dynamic release | 100 | 139,309 | 34,879 | 14,292 | 63,134 | 185 |
| Team forecasts without a hold | 130 | 139,341 | 34,881 | 14,282 | 63,122 | 196 |
| Fixed hold | 138 | 139,406 | 34,898 | 14,294 | 63,119 | 203 |
| Final shift only | 136 | 139,360 | 34,886 | 14,289 | 63,116 | 192 |
| 21 · Dynamic release | 134 | 139,362 | 34,889 | 14,287 | 63,125 | 202 |

The fixed hold recovered one more claim and reached nine more later arrivals with a timely meeting than dynamic release. Dynamic release completed six more pairs and produced four fewer repeats. Compared with the same release schedule using the old proposal scores, the new forecasts increased recovery by 17, raised timely later meetings by ten and increased repeats by 34. These differences include changes in which teams could be funded. The new calibration does not uniformly improve allocation.

### Other ways of counting time

The standard samples also support two exact comparisons. Combined charges an extra 15 illustrative minutes for every offered pair, including failed offers. The unpaced comparison retains weekly, rolling and shift limits without the advance allowance. The last row deploys every policy on every team under the same 65,536-minute allowance. Actual work varies there. The columns again follow Experiments 19, 20 and 21.

| Basis | Minutes | Repeated loss | Later met | Pairs | Recovered |
| --- | ---: | ---: | ---: | ---: | ---: |
| Combined | 4,880,653 each | 144 / 94 / 118 | 34,876 / 34,860 / 34,845 | 63,104 / 63,121 / 63,083 | 160 / 190 / 192 |
| Without pacing | 62,440 each | 207 / 176 / 221 | 35,016 / 34,986 / 35,016 | 63,174 / 63,193 / 63,199 | 239 / 268 / 271 |
| All teams, equal allowance | 55,568 / 49,980 / 50,604 | 208 / 105 / 140 | 34,983 / 34,894 / 34,903 | 63,159 / 63,142 / 63,129 | 195 / 196 / 209 |

With all teams covered, Experiment 21 left 14,932 of 65,536 minutes unused. The reports also show weekly balances and unused holds. Those snapshots can count carried time again at later openings. Only the difference between the advance allowance and actual spending measures unused minutes over the full run.

## Next experiment

Keep both baselines. Test **earlier standby review** for overdue claims on the same teams. Compare release at Tuesday’s staffed opening with Wednesday’s short window. If the first claimant has no eligible partner or no option clears the risk limits, evaluate a second permitted claimant in that pool without resetting anyone’s priority or contacting both. Keep each existing individual veto, restrict contacts to fully funded cases and report exact claim recoveries separately from approvals. Allow no decline in timely access, completed pairs or recoveries and require fewer repeated losses. Include a separate floor for people with a single window.

For risk estimation, compare the two weighting schemes on new teams and check each operating condition separately. Forecast errors for rare losses and interference across pools remain large enough to affect the choice of rule.

[Experiment 22](standby.md) tests the Tuesday release, a second screened claimant, minimum review coverage and preservation of the last known compatible partner. It compares all four policies at equal reviewer time.

## Reproduce and verify

Use the repository’s Node and pnpm versions with the lockfile installed. The [calibration command](../../../scripts/matching-research/benchmark-arrival-risk.ts) generates its own training and audit replays. Each [decision run](../../../scripts/matching-research/arrival-panels.ts) loads the saved calibration. Run the commands sequentially because each launches parallel groups of whole teams.

```sh
pnpm exec tsx scripts/matching-research/benchmark-arrival-risk.ts |
  cmp - resources/docs/matching-research/arrival-risk.json
for panel in standard replication busy pressure annual annualPressure
do
  pnpm exec tsx scripts/matching-research/benchmark-arrival.ts "$panel" |
    cmp - "resources/docs/matching-research/arrival-$panel.json" || exit 1
done
pnpm test tests/matching-arrival*.test.ts
pnpm typecheck
pnpm exec biome lint scripts/matching-research tests/matching-*.test.ts
pnpm exec prettier --check 'scripts/matching-research/*.ts' tests/matching-*.test.ts
```

The [reservation tests](../../../tests/matching-arrival-reservations.test.ts) cover both endpoints, precise timing, pending replies, stale confirmations, reclaimed minutes and altered logs. The [calibration tests](../../../tests/matching-arrival-risk.test.ts) check team and claim weighting, disjoint splits, inherited safeguards, whole-team replay and three-way workload selection against exhaustive enumeration. The [benchmark tests](../../../tests/matching-arrival-benchmark.test.ts) check both original policies directly, replay a fresh 128-pool block and reconcile all six decision reports, including individual gains and losses.
