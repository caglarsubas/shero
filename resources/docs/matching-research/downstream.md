# Experiment 11 · Protecting later arrivals when reviews move

[Research index](README.md) · [Decision rule](../../../scripts/matching-research/downstream.ts) · [Benchmark](../../../scripts/matching-research/benchmark-downstream.ts) · [All prior controls](downstream-controls.json) · [Paired results](downstream-results.json) · [Model and cutoffs](downstream-fit.json)

**Use predicted losses alone as the next offline comparison for later arrivals.** The rule permits at most one previously protected shift in an eight-week intake. It defers the shift if the estimated chance that any later arrival would lose a meeting exceeds 5.02% or the chance of losing a first offer exceeds 10.04%. The cutoffs are experimental, and the meeting-loss estimates are too uncertain to promise these rates in practice.

The trade-off is measurable. On 2,000 new pools the rule cut individual meeting losses among later arrivals from **69 to 26** and first-offer losses from **92 to 47**. Total later arrivals who met fell from 7,810 to 7,702. Fixed staffing reached 7,478. This is an offline research result. The simulator uses fictional members, illustrative staff rosters and simulated meetings. No operational eligibility, staffing, consent or release path changed.

[Experiment 12](budget.md) tests whether shared risk limits and a second staffed review can recover the meetings this safeguard gave up.

## Does targeting help at similar review volume?

The original model combined predicted loss and benefit. It did not clearly beat random deferral in the 1,600-pool confirmation below. We then [tested five single-release rules](../../../scripts/matching-research/benchmark-release.ts) in 2,000 separate pools, indices 37000–38999. They contained 80,000 entrants, including 56,000 who joined after week one. This follow-up checks how much of the reduction comes from taking fewer openings.

| Rule | Extra reviews | All met by day 28 | Later met | Later gained meeting | Later lost meeting | Later lost first offer |
|---|---:|---:|---:|---:|---:|---:|
| Fixed staffing | 0 | 11,999 | 7,478 | 0 | 0 | 0 |
| Previous protected opening | 1,045 | 12,354 | 7,810 | 401 | 69 | 92 |
| Predicted gain only | 642 | 12,241 | 7,707 | 278 | 49 | 59 |
| **Predicted loss only** | **637** | **12,231** | **7,702** | **250** | **26** | **47** |
| Predicted loss and benefit | 627 | 12,227 | 7,701 | 257 | 34 | 47 |
| Weeks six to eight only | 462 | 12,140 | 7,619 | 160 | 19 | 31 |
| Cautious thresholds | 416 | 12,152 | 7,631 | 170 | 17 | 22 |

Gains and losses compare each person with their own fixed-staffing outcome. **The loss-only rule prevented 46 of the previous 69 meeting losses.** It left 23 unresolved and introduced three new losses. It preserved 229 of 401 previous meeting gains, gave up 172 and added 21. It prevented 48 of 92 first-offer losses, with 44 persisting and three new ones.

Among the **10,564 people who entered after the previous policy's first shifted review**, meeting losses fell from 48 to 15. The rule prevented 35 and introduced two. First-offer losses fell from 74 to 33, with 44 prevented and three new. Meeting gains in this group fell from 100 to 55, so the net increase over fixed staffing fell from 52 to 40 people.

The time rule retained the most final-intake meetings of the five new rules, at 3,025 versus 3,024 under the loss-only rule. The cautious thresholds produced the fewest losses, but reached 71 fewer later arrivals than loss-only. No single policy maximized both protection and reach.

### Random approvals at comparable volume

Each policy has a separate random comparator. On the 800 earlier cutoff-selection pools we chose an independent approval probability per eligible opening so the expected number of reviews matched the policy's use. We froze that probability before applying it to the new pools. Volumes on new pools can differ. The loss-only comparator, for example, approved each eligible opening with probability 0.6186 until the first success.

| Rule | Actual / expected random reviews | Actual / expected random later meeting losses | Actual / expected random later offer losses |
|---|---:|---:|---:|
| Predicted loss only | 637 / 625.3 | 26 / 44.2 | 47 / 57.4 |
| Predicted loss and benefit | 627 / 635.8 | 34 / 45.0 | 47 / 58.4 |
| Weeks six to eight | 462 / 460.5 | 19 / 31.6 | 31 / 41.5 |
| Cautious thresholds | 416 / 405.9 | 17 / 27.7 | 22 / 36.4 |
| Predicted gain only | 642 / 651.6 | 49 / 46.3 | 59 / 60.0 |

The [random comparator](../../../scripts/matching-research/release-lottery.ts) averages over every possible first release. With approval probability *p*, the probability of accepting the *j*th opening is `p × (1 − p)^(j − 1)`. The probability of no release in *k* openings is `(1 − p)^k`. Until the first approval, all these paths see exactly the same queue. Each branch then replays one release, normal service and recovery. The policy never sees how many opportunities will occur.

Compared with its random control, loss-only had 0.0091 fewer later meeting losses per pool with paired standard error 0.0031. The difference in later meeting reach was +0.0131 per pool with standard error 0.0076. Relative to previous protected timing it lost 0.0540 in reach with standard error 0.0100. Standard errors describe variation across simulated pools under fixed assumptions. The five comparisons are exploratory and the preferred rule was selected after examining the results. [Full follow-up and paired differences](downstream-release.json)

## Original comparison and independent confirmation

In the independent confirmation, 64,000 fictional members entered 1,600 pools. Of those, 44,800 arrived after the first week. The last two columns count individual later arrivals who would have received an offer or had a meeting within 28 days at fixed staffing but missed that outcome under the listed rule. A lost offer here means **no first offer by the deadline**, even if the member receives one afterward.

| Rule | Extra reviews | All met by day 28 | Later met | Later gained meeting | Later lost meeting | Later lost first offer |
|---|---:|---:|---:|---:|---:|---:|
| Fixed staffing | 0 | 9,526 | 5,933 | 0 | 0 | 0 |
| First staffed opening | 1,058 | 9,866 | 6,239 | 388 | 82 | 106 |
| Previous protected opening | 828 | 9,810 | 6,194 | 321 | 60 | 84 |
| Previous with two-withdrawal backups | 663 | 9,762 | 6,154 | 268 | 47 | 69 |
| Preserve all current neighbors | 658 | 9,760 | 6,152 | 266 | 47 | 69 |
| First protected opening, at most one | 715 | 9,777 | 6,161 | 284 | 56 | 82 |
| Random approval at 65% | 509 | 9,705 | 6,099 | 202 | 36 | 55 |
| Predicted gain only | 506 | 9,722 | 6,121 | 234 | 46 | 61 |
| Predicted loss only | 508 | 9,677 | 6,080 | 178 | 31 | 47 |
| **Predicted loss and benefit** | **519** | **9,690** | **6,095** | **200** | **38** | **53** |
| Cautious thresholds | 337 | 9,633 | 6,040 | 130 | 23 | 27 |
| Allow a second model-approved review | 562 | 9,713 | 6,118 | 224 | 39 | 52 |
| **First protected opening in weeks six to eight** | **362** | **9,657** | **6,064** | **143** | **12** | **18** |

The combined rule prevented 22 previous meeting losses among later arrivals and introduced none in this sample. It retained 190 of the previous 321 gains, gave up 131 and added ten. Overall 99 fewer later arrivals met within 28 days than under the previous rule. Compared with random approval, there were two more later-arrival meeting losses and two fewer first-offer losses. The small differences did not establish a targeting advantage. The paired differences per pool were +0.0013 meeting losses with standard error 0.0051, and −0.0013 offer losses with standard error 0.0050.

The time rule allows at most one shift. It declines every opportunity before week six while keeping the original three-week expiry. It prevented 49 previous meeting losses and introduced one, leaving 12. It prevented 69 first-offer losses and introduced three. It also gave up 195 of the previous meeting gains and added 17. **Later arrivals gained a net 131 meetings by day 28 relative to fixed staffing, compared with 261 under the prior protected policy.** These counts measure people, so one meeting can contribute to two members' outcomes.

### People who had yet to join

At the first extra review under the previous rule, **8,468 people** had yet to enter their pools. The same people stay in this comparison under every rule, including a rule that never moved a review.

| Rule | Gained a meeting | Lost a meeting | Gained a first offer | Lost a first offer |
|---|---:|---:|---:|---:|
| Previous protected opening | 83 | 37 | 234 | 77 |
| Random approval | 50 | 23 | 122 | 47 |
| Predicted loss and benefit | 39 | 21 | 110 | 48 |
| Predicted loss only | 40 | 16 | 119 | 43 |
| Weeks six to eight | 34 | 6 | 102 | 15 |

All 84 later arrivals who lost their first offer under the previous rule first diverged from fixed staffing **after** the first extra review. Of the 60 later arrivals who lost a meeting, 43 first diverged afterward and 17 in the release week. This explains why protecting only the extra pair and their current neighbors left losses unaddressed.

For later arrivals with just one available window, previous timing reached 1,988 people and lost 24 meetings relative to fixed staffing. The combined rule reached 1,964 and lost 16. The time rule reached 1,944 and lost five. Among the final intake group, the time rule reached 2,399 versus 2,405 under the previous rule and 2,324 at fixed staffing. Gains and losses can affect different people.

### Replication and sensitivity

The [broad benchmark](downstream-controls.json) reran all 92 applicable prior settings on 400 fresh pools and all 102 on 200 fully staffed pools. These include the schedules that pre-spend reviews or assume additional funding. The [policy comparison](downstream-results.json) adds eight timing variants and repeats five baselines on identical tapes. The 400 standard and tight pools share staff absences. The fully staffed run reuses their first 200 pools. Stress and confirmation use separate members. Do not pool repeated scenarios as independent observations.

| Scenario | Pool indices | Fixed met | Previous met | Combined met | Time rule met | Later meeting losses, previous / combined / time | Later offer losses, previous / combined / time |
|---|---|---:|---:|---:|---:|---:|---:|
| Standard | 32000–32399 | 2,334 | 2,398 | 2,365 | 2,355 | 10 / 4 / 8 | 18 / 5 / 3 |
| Tight | 32000–32399 | 2,334 | 2,354 | 2,343 | 2,342 | 3 / 3 / 1 | 10 / 6 / 3 |
| Fully staffed | 32000–32199 | 1,180 | 1,251 | 1,214 | 1,201 | 11 / 5 / 2 | 18 / 7 / 4 |
| Heavier member disruptions | 33000–33399 | 1,460 | 1,490 | 1,485 | 1,473 | 3 / 1 / 1 | 7 / 6 / 2 |
| Independent confirmation | 34000–35599 | 9,526 | 9,810 | 9,690 | 9,657 | 60 / 38 / 12 | 84 / 53 / 18 |
| Experiment 10 retrospective | 20000–20399 | 2,407 | 2,479 | 2,441 | 2,426 | 16 / 8 / 2 | 27 / 8 / 0 |

Loss-only reached 2,369 people on the fresh standard pools, with four later meeting losses and seven later first-offer losses. In the 1,600-pool confirmation, it prevented 29 of 60 later meeting losses and introduced none. It prevented 42 first-offer losses and introduced five.

In the fresh standard sample the combined rule kept all 11,358 ordinary later-arrival and 7,696 one-window member-week places. It approved 134 of 228 otherwise eligible openings. The loss ceiling declined 45, the ratio declined 29 and the one-release cap declined 20. Of 572 saved slots, 438 expired unused. The previous rule used 208 extra slots. Comparing loss totals alone would favor using no extra slots at all.

Earlier approaches show why the access constraints matter. Under standard staffing, product scoring reached 2,893 people but omitted 2,317 later-arrival reference places and lost 455 later-arrival meetings versus fixed staffing. The hybrid reached 2,356, dynamic matching 2,352 and proactive allocation 2,349. The earlier unrestricted first-opening rule reached 2,552 with 628 extra reviews. That transfer volume ignores the current limits on standby, mobility and expiry.

### Replaying the 16 original losses

The loss-only rule avoided 11 of the 16 original losses and introduced one, leaving six. The combined rule avoided eight and added none. The time rule avoided 14 and added none. In all three cases fewer people met overall than with the previous protected schedule. This is a retrospective diagnosis, separate from new test data.

In fictional pool 20149, the previous policy offered members 7 and 10 a shifted slot in week three. Member 20 arrived in week four. Under fixed staffing they met member 1 that week. Under the earlier shifted schedule they received an unsuccessful offer with member 7 and first met someone in week eight, outside their four rounds. The combined rule deferred the week-three shift, kept the week-four meeting and allowed a different extra review in week seven. In pool 20085 the combined rule still allowed an early shift. Member 30 entered in week six and met the same partner in week ten instead of week nine, missing the deadline. The policy cannot know either entrant's identity at the time of the earlier decision.

## What counts as a downstream loss?

[Experiment 10](staffing.md) found 16 people who met by day 28 at fixed staffing and missed that outcome under the protected first-opening rule. All arrived after week one. Thirteen were neither recipients of an extra offer nor directly affected neighbors within their first four weeks. Preserving today's options still allows a different set of people to return tomorrow.

The [audit](../../../scripts/matching-research/downstream-impact.ts) compares three complete histories on the same simulated pool.

- **Fixed** uses the selected outcome models, individual access safeguards and actual staff absences with no transfers.
- **Previous** moves an unused slot to the first staffed opening that preserves ordinary pairs and the tested remaining opportunities.
- **Trial** applies an additional check before releasing a saved slot. The staffing calendar, members and potential events stay the same.

A person **loses** an outcome if they reached it under fixed staffing but missed it under the rule being studied. An **avoided** loss is a previous loss restored by the trial. A **new** loss affects someone who reached the outcome under both fixed and previous policies. The audit counts gains separately, including those the trial gives up. Both outcomes use each person's four weekly rounds from arrival. People who withdraw or never have an eligible partner remain in the denominator. A failed offer counts as an offer. A meeting requires mutual acceptance, no cancellation and both people attending in the simulation.

A **later arrival** enters after week one. A narrower group enters strictly after the previous policy's first extra offer. This date stays fixed across the comparison, even if the trial shifts a different review or none. Pools without a previous release contribute nobody to that narrower group. The audit separately identifies when someone's offers first diverged from fixed staffing, including a change of partner. A person who already joined can still experience a change several weeks later. These splits overlap and cannot be added together.

## How the safeguard works

The [existing checks](../../../scripts/matching-research/review-safeguards.ts) run first. A review must have been saved from an unfillable week, satisfy notice and expiry rules and have approved standby cover on the day. The new rule can decline a shift only. It cannot rewrite an ordinary offer, expand eligibility, increase the budget or override a prior veto. A rejected credit can be tried again before its original expiry. The existing recovery claims and protections for later arrivals and one-window members stay active.

The [current evidence](../../../scripts/matching-research/downstream-features.ts) includes 18 inputs. These capture the proposed pair's bounded meeting probability, predicted readiness, prior offers, scheduling flexibility, time remaining in intake, unserved later arrivals near their deadline, and options left after the proposed review. A member's age in the queue comes from the entry week. Only people currently present supply features. Future entrants, withdrawals, staffing shocks, outcome labels and the other policies' histories are unavailable at decision time.

Three forecasts estimate the chance that **at least one later arrival** loses a meeting, loses a first offer or gains a meeting by day 28 if a single extra review is used now. Different events can occur together. These probabilities do not estimate a number of people.

The [controller](../../../scripts/matching-research/downstream.ts) tests several rules. Loss-only accepts the lowest 65% of loss scores from the cutoff-selection distribution, with ties included. The cutoff is 0.050218. Both loss-only and the combined rule use the same loss score. The original combined rule applies two tests.

1. Compute a loss score as the larger of the meeting-loss probability and half the first-offer-loss probability. Reject scores above 0.06489.
2. Divide the score by the meeting-gain probability plus 0.02. Reject ratios above 0.28507. The offset limits sensitivity when a predicted gain is near zero.

Both loss-only and the combined rule allow one release per pool, matching the intervention used to train the models. The two-release variant tests applying the same thresholds again after a prior shift. The weights, offset and target acceptance fractions are experimental policy choices. They have no observed business cost interpretation. An independent set of 476 qualifying openings supplied the cutoffs using scores alone. The combined rule first excluded the highest fifth of loss scores, then targeted 65% of all openings by the ratio. The cautious rule used the 60th percentile loss ceiling and a 40% overall target. Ties pass at the boundary. Actual release totals vary with repeated opportunities, staff availability and credit expiry.

## Estimation and separation

The [training replay](../../../scripts/matching-research/downstream-sample.ts) first declines every optional release and checks that this produces the same history as fixed staffing. For each otherwise legal opportunity, it replays the pool from the start with that single shift and no other release. The prefix must match fixed staffing up to that decision. It follows all entrants, including those who arrive later, through the end of the replay. Only then does it assign the three change labels. Several candidate weeks can come from one pool. Each pool and all its alternative paths stay together.

| Stage | Pool indices | Pools | Pools with an opening | Candidate openings |
|---|---|---:|---:|---:|
| Fit risk and benefit | 24000–27999 | 4,000 | 1,811 | 2,414 |
| Calibrate | 28000–29499 | 1,500 | 688 | 909 |
| Set decision cutoffs | 30000–30799 | 800 | 350 | 476 |
| Check predictions | 36000–36999 | 1,000 | 460 | 605 |

The [estimator](../../../scripts/matching-research/downstream-model.ts) fits separate ridge logistic regressions, then fits a monotone Platt correction on the calibration pools. All three targets had enough positive and negative observations to fit both stages. The original readiness, acceptance, cancellation and meeting forecasts remain frozen as in [Experiment 9](adaptive.md). The new samples use the same fictional note families and cached language scores. Their independence is at the pool level.

| Event on 605 held-out openings | Positive | Observed | Calibrated mean | Constant Brier | Raw Brier | Calibrated Brier |
|---|---:|---:|---:|---:|---:|---:|
| Lost meeting | 30 | 4.96% | 4.49% | .047154 | .046993 | .047296 |
| Lost first offer | 50 | 8.26% | 8.40% | .075818 | .074544 | .074555 |
| Gained meeting | 120 | 19.83% | 22.00% | .159006 | .152559 | .150702 |

Lower Brier scores are better. The constant comparator uses each training prevalence. **The calibrated meeting-loss model was slightly worse than the constant predictor.** Its calibration step also increased error relative to the raw model. Only 30 held-out shifts produced this loss. Treat individual risk estimates cautiously. The outcome comparisons use the frozen rule without revising it after that check.

## Reproduce and verify

Run these commands from the repository root. The fit, comparison with earlier algorithms, final policy replay and volume check have separate artifacts. The policy consumes only the frozen model file. The comparison file is used in regression checks. All inputs are synthetic and reproduction needs no network or operational data.

```sh
pnpm exec tsx scripts/matching-research/fit-downstream.ts | cmp - resources/docs/matching-research/downstream-fit.json
pnpm exec tsx scripts/matching-research/benchmark-downstream-controls.ts | cmp - resources/docs/matching-research/downstream-controls.json
pnpm exec tsx scripts/matching-research/benchmark-downstream.ts | cmp - resources/docs/matching-research/downstream-results.json
pnpm exec tsx scripts/matching-research/benchmark-release.ts | cmp - resources/docs/matching-research/downstream-release.json
pnpm test tests/matching-downstream-*.test.ts tests/matching-release-*.test.ts
pnpm typecheck
```
