# Shero matching R&D

**Research decision · 24 December 2026 UTC · Offline only**

**Keep eligibility and human review unchanged.** The latest study tests whether the risk of losing a first offer depends on reviewer staffing and how many people enter each week. It compares eligible partners for the same claimant and reviewer slot.

[Allocation algorithms](allocation.md) · [Reciprocal scoring](reciprocal.md) · [Dating products and relationship science](industry.md) · [Outcome evaluation](evaluation.md) · [Experiment 1](experiment.md) · [Experiment 2](personalized.md) · [Experiment 3](hybrid.md) · [Experiment 4](dynamic.md) · [Experiment 5](uncertainty.md) · [Experiment 6](protected.md) · [Experiment 7](proactive.md) · [Experiment 8](multi-outcome.md) · [Experiment 9](adaptive.md) · [Experiment 10](staffing.md) · [Experiment 11](downstream.md) · [Experiment 12](budget.md) · [Experiment 13](guarantee.md) · [Experiment 14](clock.md) · [Experiment 15](renewal.md) · [Experiment 16](async.md) · [Experiment 17](shared.md) · [Experiment 18](continuous.md) · [Experiment 19](counterfactual.md) · [Experiment 20](proposal.md) · [Experiment 21](arrival.md) · [Experiment 22](standby.md) · [Experiment 23](joint.md) · [Experiment 24](claimant.md) · [Experiment 25](paired.md) · [Experiment 26](selective.md) · [Experiment 27](continuation.md) · [Experiment 28](joint-gain.md) · [Experiment 29](immediate.md) · [Experiment 30](screened.md) · [Experiment 31](slot.md) · [Experiment 32](loss.md) · [Experiment 33](intake.md) · [M1](optional.md) · [M1b](returning.md) · [M1c](last.md) · [M1d](permitted.md) · [Decision models](decision-models.md)

## Latest result · Can we predict losses for future arrivals?

[Experiment 33](intake.md) recalibrated future-arrival risk across ten combinations of staffing, duration, pressure and intake. Among 542 comparisons between open alternatives, 25 showed a loss. Experiment 32 expected 11.70, pooled calibration expected 20.44 and condition-specific calibration expected 18.52. Neither recalibration reliably resolved the risk near the 1% limit. When comparing a qualified replacement with retaining the original partner, the new model expected 6.74 losses and observed 14.

**Keep the reviewed assignments.** Both guarded rules retained every original partner. Each recorded 309 people with repeat losses and 406 recovered claims at 179,455 outreach minutes across 2,560 fresh teams. A diagnostic using open deadlines alone changed 19 partner choices, with 11 first-offer losses and six gains.

[Untouched teams](intake.md#untouched-validation) · [Additional qualified partners](intake.md#additional-qualified-partners) · [Equal workload](intake.md#equal-workload) · [Reproduction](intake.md#reproduce-and-verify)

## Experiment 32 · Who loses when we choose one partner over another?

[Experiment 32](loss.md) compared two eligible partners directly. Across 112 validation slots with multiple open choices, the new model reduced local individual prediction error by 4.5% against a proxy built from Experiment 31. It underestimated future-arrival losses, with 5.22 predicted and 17 observed across 252 directional comparisons. Just one slot had two forecast-qualified choices.

**Keep the original assignments.** All 82 forecast-qualified alternatives exceeded at least one individual or future limit. At equal workload Experiment 32 tied Experiment 31 across all 2,560 teams. On the 665 teams common to all fourteen policies, Experiment 20 recorded 58 repeat losses and Experiment 32 recorded 72. The difference is uncertain.

[Validation](loss.md#independent-validation) · [Equal workload](loss.md#equal-workload) · [Individual access](loss.md#who-lost-a-timely-opportunity) · [Use of text, speech and images](loss.md#what-enters-the-model) · [Reproduction](loss.md#reproduce-and-verify)

## Experiment 31 · Does a different partner protect more people?

[Experiment 31](slot.md) found 106 validation slots with multiple eligible alternatives still inside their deadlines. Two rankings chose different partners 27 times. Both exposed the same eight slots to a first-offer loss under at least one arrival path. Only one slot still had two choices after the earlier forecast checks.

**Retain the original assignments.** Individual prediction error fell 5.6% overall on the original arrival path. There was no demonstrated improvement after screening. All 83 qualifying alternatives exceeded an individual or future-arrival limit. At 179,958 outreach minutes each across all 2,560 teams, Experiments 30 and 31 tied on 415 people with repeat losses, 455 recovered claims and every timely first offer. Across the smaller set where all 13 policies could fund the same teams at equal spend, Experiment 20 recorded 110 repeat losses and Experiment 31 recorded 128.

[Prediction accuracy](slot.md#how-accurate-were-the-individual-estimates) · [Equal workload](slot.md#equal-workload) · [Individual access](slot.md#access-by-individual) · [Model](slot-fit.json) · [Reproduce](slot.md#reproduce-and-verify)

## Experiment 30 · Who might lose a first offer?

[Experiment 30](screened.md) followed 102 qualifying proposals on 96 new reviewer teams. Six proposals cost at least one person a timely first offer. Three more did so only after future intake changed. Three affected people who arrived after the proposal on the original path, including one with a single scheduling window.

**Keep the original partners.** Calibration favored a single risk estimate across qualifying proposals. It ruled out every substitution, including five that replay later showed could help the replacement without measured harm. All twelve policies spent 154,023 reviewer minutes apiece across 10,240 new pools. Experiment 30 matched Experiment 29 on all first-offer dates, 283 repeat losses and 432 recovered claims. No conditional safety claim is possible for approved changes.

[Validation](screened.md#independent-validation) · [Individual access](screened.md#people-affected-by-one-decision) · [Twelve policies](screened.md#equal-reviewer-workload) · [Model](screened-fit.json) · [Reproduce](screened.md#reproduce-and-verify)

## Experiment 29 · Which partner would recover the claim this week?

[Experiment 29](immediate.md) modeled immediate recovery with both partners, the original only, the replacement only or neither. Across 2,459 nominations on new validation teams, joint prediction improved on assuming the two outcomes were independent. The model gave no clear improvement over Experiment 28 in predicting a timely gain without delaying recovery. Of 72 verified gains, 37 occurred with immediate recovery under both choices and 35 with the replacement only.

**Keep the original partners.** Among 95 proposals that passed the forecasts, three would have produced a verified gain and six would have lost an immediate claimant offer. No operating group passed the separate evidence check. On 10,240 new pools at equal reviewer minutes, the policy matched Experiments 22, 27 and 28.

[Four outcomes](immediate.md#four-immediate-outcomes) · [Validation](immediate.md#independent-validation) · [Safeguards](immediate.md#access-safeguards-and-independent-evidence) · [Eleven policies](immediate.md#equal-reviewer-workload) · [Individual replays](immediate.md#individual-opportunities-behind-the-decision) · [Model](immediate-fit.json) · [Reproduce](immediate.md#reproduce-and-verify)

## Relationship Science tests

[M1 · Missing optional answers](optional.md) found 1,107 reversed comparisons after two mismatches were hidden in fictional profiles under the 50% observed rule. A sensitivity check held weight fixed on both candidate pairs and still found 303 reversals in 2,352 affected comparisons. Strict intervals prevented rank reversals but could still change offers through wait order. Keep ordinary review and individual access protections. [Protocol](optional-protocol.md) · [Paired results](optional-results.json)

[M1b · Returning pairs](returning.md) reproduced a five-person counterexample. A protected partner change preserved the current roster and delayed a later first offer when a previously unoffered pair could return. On 512 fresh pools the ordinary-capacity mismatch replay produced four unmasked first-offer losses versus complete evidence, all in one pool. Preserve the baseline. [Protocol](returning-protocol.md) · [Replay](returning-ordinary-returning.json)

[M1c · Last appearances](last.md) checked all added and removed pairs using prior appearances alone. The rule kept first-offer and later timing unchanged across 512 fresh pools. With returning pairs it rejected every supported change, leaving risk after a switch unknown. The ordinary fixed calendar allowed eight switches and 26 distinct gains in declared fit with complete answers.

[M1d · Alternative pairings](permitted.md) searched for another supported assignment after a veto. It found three gains in each constructed example while preserving later access. Across 512 fresh pools it found no additional beneficiaries over M1c. Neither rule switched when pairs could return.

## Experiment 28 · Can both people benefit?

[Experiment 28](joint-gain.md) estimated joint gains directly, using partial pooling to stabilize forecasts for small groups. In 2,408 validation decisions, 76 switches would have improved the replacement’s timely access without delaying the claimant. Every one exceeded the 5% predicted risk limit for losing the claimant’s immediate offer. Partial pooling improved on independent local rates. A simple rate based on prior abstention was more accurate overall.

**Keep partner changes offline.** Across 40,960 separate evidence pools, only 51 nominations passed the predictions. No group reached 30 independent reviewer teams. At 154,253 actual reviewer minutes per policy on 10,240 further pools, the scheduler retained the original partner on all 1,860 nominations. The outcomes matched Experiments 22 and 27 across all 2,560 teams. The next study should distinguish which partner would secure an immediate offer and whether that would also help the replacement.

[Joint outcome](joint-gain.md#what-counts-as-a-joint-gain) · [Partial pooling](joint-gain.md#joint-model-and-partial-pooling) · [Evidence](joint-gain.md#independent-evidence-by-operating-conditions) · [Validation](joint-gain.md#independent-validation) · [Equal workload](joint-gain.md#equal-reviewer-workload) · [Model](joint-gain-fit.json) · [Reproduce](joint-gain.md#reproduce-and-verify)

## Experiment 27 · Decisions after abstention

[Experiment 27](continuation.md) found 18 cases in 653 decisions after an earlier abstention where switching would have improved a replacement partner’s timely access without delaying the claimant. In 73 cases the switch would have cost the claimant an immediate opportunity. The new forecasts could not reliably distinguish those outcomes. No combination of staffing, operating conditions, history and schedules met the independent evidence requirements.

**Keep partner changes offline.** The scheduler retained the original partner on all 1,851 proposals, matching Experiment 22. Across 10,240 synthetic pools at 153,650 actual reviewer minutes per policy, one more claim recovered than in Experiment 26 and one more person experienced repeated losses. Two fewer later arrivals received timely offers and one fewer met on time. The differences disappeared when both policies served the same 2,559 teams at equal cost.

[Training histories](continuation.md#decisions-after-abstention) · [Evidence](continuation.md#independent-evidence-by-operating-conditions) · [Validation](continuation.md#independent-validation) · [Individual replays](continuation.md#what-the-scheduler-declined) · [Equal workload](continuation.md#equal-reviewer-workload) · [Model](continuation-fit.json) · [Reproduce](continuation.md#reproduce-and-verify)

## Experiment 26 · When to keep the original partner

[Experiment 26](selective.md) trained on substitutions the optimizer selected. It estimated immediate opportunity loss separately and required independent evidence for each combination of claimant and replacement schedules. Only one combination qualified. Across 10,240 synthetic pools the policy accepted four of 1,789 proposals. None changed the claimant’s recovery in a paired replay.

**Keep the policy offline.** At 154,242 reviewer minutes per algorithm, two fewer people experienced repeated losses than in Experiment 25 and one more claim recovered. Eight fewer later arrivals met on time. The first two differences disappeared on identical teams. The direct loss estimate had higher overall prediction error than Experiment 25’s indirect estimate.

[Decision rule](selective.md#what-changed) · [Evidence](selective.md#how-much-support-was-available) · [Validation](selective.md#independent-validation) · [Individual replays](selective.md#decisions-and-individual-replays) · [Equal workload](selective.md#equal-reviewer-workload) · [Model](selective-fit.json) · [Reproduce](selective.md#reproduce-and-verify)

## Experiment 25 · Paired recovery differences

[Experiment 25](paired.md) estimates the chance that a different eligible partner will gain or lose an offer for the original claimant. The scheduler made 81 substitutions, all for single-window claimants. Relative to restoring each original partner, four claimants gained recovery within four decisions and none lost it at that deadline. Three lost an offer in the decision week.

**Keep the model offline.** Across 10,240 fresh synthetic pools at **153,629 reviewer minutes per policy**, Experiment 25 recovered two more claims than Experiment 24 and two fewer people experienced repeated losses. One more single-window member experienced repeated losses. When both policies served the same teams at equal cost, recoveries and repeated losses tied. In separate validation, the screen admitted 24 gains and 36 losses by four decisions.

[Decision rule](paired.md#one-claim-two-eligible-partners) · [Held-out differences](paired.md#held-out-differences) · [Substitutions](paired.md#what-the-scheduler-selected) · [Identical teams](paired.md#identical-teams) · [Model](paired-fit.json) · [Standard sample](paired-standard.json) · [Annual sample](paired-annual.json) · [Reproduce](paired.md#reproduce-and-verify)

## Experiment 24 · Protecting the original claimant

[Experiment 24](claimant.md) retains funded claims and permits another eligible partner only within the same benefit band and 0.05 ranking points. A replacement must preserve the claimant’s forecast chance of recovery at all four horizons. Of 112 substitutions, seven gained and four lost recovery within four decisions when replayed against the original partner.

**Keep the rule offline.** Across 10,240 fresh synthetic pools at **154,411 reviewer minutes per policy**, Experiment 24 recovered 23 more overdue claims and 20 more later arrivals met in time than in Experiment 23. Single-window meetings were unchanged. Seven fewer people experienced repeated losses, but 13 more did so in the comparison restricted to the same funded teams. None of the 113 extra protected review places went to single-window members.

[Comparison rules](claimant.md#how-substitutions-are-screened) · [Calibration](claimant.md#held-out-calibration) · [Substitution replays](claimant.md#did-the-claimant-recover) · [Identical teams](claimant.md#identical-teams) · [Standard sample](claimant-standard.json) · [Annual sample](claimant-annual.json) · [Reproduce](claimant.md#reproduce-and-verify)

## Experiment 23 · Joint partner and reviewer allocation

[Experiment 23](joint.md) checks alternative partners before committing reviewer time across four pools. It preserves each protected person the previous rule would fund at that opening. It covered both groups in 447 additional team-weeks and removed zero protected review places.

**Keep joint allocation offline.** Across 10,240 synthetic pools at **154,518 reviewer minutes per policy**, Experiment 23 had 13 fewer people with repeated losses than Experiment 22. It also recovered 19 fewer overdue claims. Among single-window members, 49 gained a timely meeting and 54 lost one. No staffing order met all outcome requirements against Experiments 19–22 in any sample.

[Decision rule](joint.md#how-a-decision-works) · [Individual gains and losses](joint.md#individual-gains-and-losses) · [Identical teams](joint.md#identical-teams) · [Standard sample](joint-standard.json) · [Annual sample](joint-annual.json) · [Reproduce](joint.md#reproduce-and-verify)

## Experiment 22 · Tuesday release and single-window access

[Experiment 22](standby.md) reassigns unused verification minutes on Tuesday, screens a second claimant when the first has no permitted partner and protects single-window members. It funds at least one screened case with a single-window participant whenever a team can afford one. It also vetoes requests that would remove another waiting single-window member’s last known compatible partner.

**Keep the new scheduler offline.** In 10,240 synthetic pools at **155,606 reviewer minutes per policy**, the rule met the review minimum in all 34,720 qualifying team-weeks. Compared with Experiment 21, 147 single-window members gained a timely meeting and 144 lost one. Across all members, 63 more experienced repeated losses and 11 fewer overdue claims were recovered. The rule missed the joint outcome requirements against Experiments 19, 20 and 21 in every sample.

[Access and staffing rules](standby.md#policy-and-limits) · [Individual gains and losses](standby.md#changes-for-individuals-across-all-samples) · [Standard sample](standby-standard.json) · [Annual sample](standby-annual.json) · [Reproduce](standby.md#reproduce-and-verify)

## Experiment 21 · Reviewer time for later arrivals

[Experiment 21](arrival.md) reserves one complete review for a later arrival within the first four weeks, releases unused time to overdue claimants and recalibrates risk across the four pools sharing a reviewer. Each team receives equal weight in calibration. Repeated submissions for one claim share its weight.

In 4,096 standard synthetic pools at **49,193 outreach minutes per policy**, the new rule recovered **202 overdue claims**, compared with 181 for Experiment 19 and 196 for Experiment 20. It recorded 137 people with repeated losses, between Experiment 19’s 185 and Experiment 20’s 104. **41 fewer later arrivals met by day 28 than under Experiment 19.**

**Keep both earlier rules as offline comparisons.** In each of six samples, none of the 32 staffing assignments reduced repeated losses while preserving later offers, later meetings, completed pairs and exact recoveries against either earlier policy. Releasing time at the final shift left less than an hour for replies and verification.

[Reservation rule](../../../scripts/matching-research/arrival-reservations.ts) · [Team risk audit](arrival-risk.json) · [Standard sample](arrival-standard.json) · [Annual sample](arrival-annual.json) · [Reproduce](arrival.md#reproduce-and-verify)

## Experiment 20 · Recovery requests before approval

[Experiment 20](proposal.md) replayed recovery proposals before staffing and replies, including alternative partners, refusals, expired availability and requests denied for lack of reviewer time. Of 769 simulated proposals that reduced access in another pool, **618 never received approval**.

Across 4,096 standard synthetic pools at **47,513 outreach minutes per policy**, the recalibrated rule reduced repeated losses from **150 to 136** and increased overdue claims recovered from **192 to 208** compared with Experiment 19’s stricter deadline rule. However, 163 fewer later arrivals received an offer and **68 fewer met by day 28**. Overall, six fewer pairs met.

**Retain Experiment 19 as the offline comparison.** In each standard sample, none of the 32 staffing assignments reduced repeated losses while preserving both access measures, completed pairs and overdue recoveries. Recovery risk remained underestimated after calibration.

[Decision rule](../../../scripts/matching-research/proposal-model.ts) · [Validation](proposal-fit.json) · [Selection audit](proposal-selection.json) · [Standard sample](proposal-standard.json) · [Annual sample](proposal-annual.json) · [Reproduce](proposal.md#reproduce-and-verify)

## Experiment 19 · Individual counterfactual risk

[Experiment 19](counterfactual.md) replayed each approved recovery request with and without that request. The new rule checks individual risk before contacting anyone, compares permitted partners for the same claimant and applies a stricter limit when neither participant can still meet by day 28.

In 4,096 fresh standard synthetic pools at **46,385 outreach minutes per policy**, repeated losses fell from **259 to 132** versus the shared scheduler. Another **148 later arrivals received an offer and 26 more met** by day 28. The trajectory model recorded 143 repeated losses and 89 fewer later meetings than the new rule.

**Keep the rule offline.** The joint result held in 26 of 32 assignments versus the shared scheduler. In the first assignment, 375 later arrivals lost a meeting while 401 gained one. Overall, 18 fewer pairs met. The model underestimated future access losses after screening in all seven samples.

[Decision rule](../../../scripts/matching-research/counterfactual-policy.ts) · [Validation](counterfactual-fit.json) · [Selection audit](counterfactual-transfer.json) · [Fresh standard sample](counterfactual-confirmation.json) · [Fresh pressure sample](counterfactual-stressCheck.json) · [Reproduce](counterfactual.md#reproduce-and-verify)

## Experiment 18 · Continuous matching at equal reviewer time

[Experiment 18](continuous.md) compared 26 and 52 weeks of continuous intake with eight additional weeks of follow-up. In 4,096 standard synthetic pools at **47,356 outreach minutes per policy**, adaptive reservations reduced mean time from final reply to completed verification from **443 to 124 minutes**. Combining adaptive review with whole-trajectory forecasts reduced the number of people missing two or more weekly offers from **248 to 152** compared with Experiment 17’s shared scheduler.

The model preserved more existing opportunities but created fewer new ones. **56 fewer later arrivals met by day 28.** The improvement in repeated losses held over a year and failed under combined staffing and availability pressure. A pressure-specific threshold also failed to improve the result on fresh pools. Keep these rules offline and test individual risk changes and prospective staffing before considering a rollout.

[Reservation rule](../../../scripts/matching-research/continuous-reservations.ts) · [Risk validation](continuous-risk.json) · [Main sample](continuous-standard.json) · [Replication](continuous-replication.json) · [Annual sample](continuous-annual.json) · [Pressure follow-up](continuous-stressHoldout.json) · [Reproduce](continuous.md#reproduce-and-verify)

## Experiment 17 · Shared reviewers and repeated recovery

[Experiment 17](shared.md) tested one reviewer across four pools. In 3,000 busy synthetic pools, sharing time and checking both replies together enabled **197 coordinated offers and 31 meetings on those offers**. Independent reviewers had too few minutes per pool for any joint case. Overall, 35 more previously blocked members and 37 more later arrivals met by day 28. These groups overlap.

The shared schedule used 7,460 more minutes within the same total allowance. Among later arrivals, 49 gained a meeting and 12 lost one against the previous balanced rule. Splitting verification across shifts added work without improving meeting totals. **Carry requests across shifts and check both replies together in further offline tests.** Repeat-risk estimates improved some predictions and worsened others.

[Scheduler](../../../scripts/matching-research/shared-desk.ts) · [Risk estimates](shared-risk.json) · [Earlier policies](shared-controls.json) · [Main sample](shared-confirmation.json) · [Replication](shared-replication.json) · [Busy sample](shared-scarce.json) · [Reproduce](shared.md#reproduce-and-verify)

## Experiment 16 · Asynchronous readiness renewal

[Experiment 16](async.md) added delayed replies, expiring availability, limited reviewer time and separate limits on predicted first-offer, meeting and access losses. Across 6,000 synthetic pools, **the balanced rule reached 235 additional blocked members and 263 additional later arrivals with a meeting by day 28** compared with immediate recovery without outreach. The groups overlap.

Reserving time before dispatch avoided 134 cases of timely confirmations without enough reviewer minutes. Adding the balanced limits reduced later-arrival meeting losses from 96 to 32 and first-offer losses from 161 to 48. The trade-off was 86 fewer later arrivals meeting overall compared with reserving time alone. The model underestimated losses during some weeks. The busiest workload allowance prevented all two-person coordination. **Test how to protect coordination time under shared staffing before any live trial.**

[Event service](../../../scripts/matching-research/async-renewal.ts) · [Loss estimates](async-risk.json) · [Earlier policies](async-controls.json) · [Main sample](async-confirmation.json) · [Replication](async-replication.json) · [Combined pressure](async-pressure.json) · [Reproduce](async.md#reproduce-and-verify)

## Experiment 15 · Readiness renewal and availability coordination

[Experiment 15](renewal.md) tested six outreach rules. Across 6,000 synthetic pools, **preserving transferable reviews while coordinating availability** increased meetings by day 28 from 3,598 to 4,175 among 93,359 members who experienced a readiness or availability gap under immediate recovery. Of 36,630 blocked obligations still overdue at the end of the reference run, 2,020 received a recovery offer and 389 led to a meeting on that offer.

The rule preserved all ordinary pairs in the current review. Among later arrivals, 644 gained a meeting and 124 lost one. In a separate 3,000-pool follow-up, protecting transferable capacity reduced those losses from 87 to 54 compared with using every spare place. **Keep this version in offline research.** Test response delays, the staff cost of outreach and the risk of later losses before considering a trial.

[Planner](../../../scripts/matching-research/renewal.ts) · [Impact audit](../../../scripts/matching-research/renewal-impact.ts) · [Earlier policies](renewal-controls.json) · [Main sample](renewal-confirmation.json) · [Replication](renewal-replication.json) · [Follow-up](renewal-followUp.json) · [Reproduce](renewal.md#reproduce-and-verify)

## Experiment 14 · Recovery deadlines and reserved reviews

[Experiment 14](clock.md) tested a two-eligible-round target while keeping the original two-week escalation. Across 10,000 synthetic pools, holding the last credit under the primary rule changed 54 current offers and never accelerated the named claimant's recovery. Counting only eligible rounds would have hidden tens of thousands of calendar-late offers.

**Use the first staffed opening that can safely reach the member and keep both clocks visible.** In the independent 4,000-pool follow-up, immediate recovery without holds served 59 shared obligations earlier and nine later than the previous individual guarantee. By day 28, 15,291 later arrivals met versus 15,283 under individual guarantees and 15,294 with adaptive budgets. Keep adaptive budgets as the comparison for meeting reach. These are offline findings.

[Reservation rule](../../../scripts/matching-research/review-reservation.ts) · [Deadline audit](../../../scripts/matching-research/clock-audit.ts) · [Earlier policies](clock-controls.json) · [Main sample](clock-confirmation.json) · [Replication](clock-replication.json) · [Follow-up](clock-followUp.json) · [Reproduce](clock.md#reproduce-and-verify)

## Experiment 13 · Individual opportunity guarantees

[Experiment 13](guarantee.md) added a two-round recovery target to the adaptive risk budgets. In 7,000 fresh synthetic pools, **all 2,119 shifted reviews preserved the required current options**. The earlier budget rule passed that check on 2,084 of 2,160 shifts. Only a later offer to the same person satisfies their obligation.

The new rule reached **26,502 of 196,000 later arrivals** with a meeting by day 28, versus **26,539** under adaptive budgets. Among comparable obligations, 40 became timely and 48 previously timely ones missed the target. Keep the ledger for offline audits and the previous adaptive budget as the benchmark. In 69.9% of missed deadlines there was no eligible pair in either week. The results do not support a two-week service promise.

[Obligations](../../../scripts/matching-research/recovery-obligations.ts) · [Decision rule](../../../scripts/matching-research/guarantee.ts) · [Earlier policies](guarantee-controls.json) · [Main sample](guarantee-confirmation.json) · [Replication](guarantee-replication.json) · [Missed deadlines](guarantee-deadlines.json) · [Reproduce](guarantee.md#reproduce-and-verify)

## Experiment 12 · Adaptive budgets and second reviews

[Experiment 12](budget.md) shared meeting-loss and first-offer risk budgets across at most two shifts. Compared with the previous loss-only rule, the main 6,000-pool holdout reached **21 more later arrivals by day 28**, with 118 fewer shifted reviews. Individual meeting losses relative to fixed staffing fell from 126 to 111 and first-offer losses from 189 to 147. The rule restored 143 of 546 forgone meeting gains. Other people lost opportunities, including five who lost a meeting after a second review.

The reach difference in the main holdout was small compared with sampling uncertainty. In a fresh 4,000-pool follow-up, 62 more later arrivals met but six more lost a first offer. Across both samples the new rule restored 244 of 928 forgone meeting gains. Keep both rules in offline comparisons.

[Budget rule](../../../scripts/matching-research/review-budget.ts) · [Earlier policies](budget-controls.json) · [Main holdout](budget-confirmation.json) · [Follow-up](budget-followUp.json) · [Reproduce](budget.md#evaluation-design-and-reproduction)

## Experiment 11 · Protecting later arrivals after a shift

[Experiment 11](downstream.md) tracked individual gains and losses after a review shifted. In a fresh 2,000-pool follow-up, screening for predicted loss alone cut later arrivals’ day-28 meeting losses from **69 to 26** and first-offer losses from **92 to 47** versus the previous protected timing rule. At comparable review volume, random approval was expected to cost about 44 later arrivals a meeting.

The protection reduced reach. Of 56,000 later arrivals, **7,702** met by day 28 versus **7,810** under previous timing and **7,478** under fixed staffing. Use the loss-only rule as a research comparison. The model estimated meeting loss poorly on independent forecasts, and the preferred rule was chosen after comparing variants. These are simulated outcomes.

[Decision rule](../../../scripts/matching-research/downstream.ts) · [Reproduce](downstream.md#reproduce-and-verify) · [Earlier policies](downstream-controls.json) · [Paired results](downstream-results.json) · [Volume check](downstream-release.json)

## Experiment 10 · First openings with limited staff

[Experiment 10](staffing.md) compared 92 settings on 400 fresh pools with staff absences, notice periods, expiring review credits and limited standby cover. Protected timing reached **2,479 of 16,000** fictional entrants with a meeting by day 28, compared with **2,407** under the same fixed staffing. In a separate 200 pools it reached 1,221 versus 1,173.

Taking the first staffed opening without additional checks reached 2,493 people but cost 27 people a meeting they had under fixed staffing. Preserving ordinary pairs and remaining options reduced those losses to **16**, all among later arrivals. Keep the checks in offline evaluation. The staffing rates are illustrative, and later priority alone produced no additional returns in the main run.

[Timing](../../../scripts/matching-research/review-timing.ts) · [Safeguards](../../../scripts/matching-research/review-safeguards.ts) · [Reproduce the benchmark](staffing.md#reproduce-and-verify) · [All results](staffing-results.json)

## Experiment 9 · Adaptive timing and separate models

[Experiment 9](adaptive.md) compared 95 settings. With arrivals continuing for eight weeks, moving an unfillable review to the first week that could use it raised 28-day meeting reach from **2,494 to 2,728 of 16,000** fictional entrants versus the previous fixed rule. It kept all ordinary wait-order places for later arrivals and one-window members without adding staff time. Individual outcomes still changed, with 274 people gaining a meeting within 28 days and 40 losing one.

On another 200 pools, changing timing alone reached **1,440 versus 1,312** people with the same model choices and protections. Using statistical forecasts alone with the same adaptive schedule reached 1,441. The selected readiness model performed poorly on new wording. Keep first-opening timing and both access safeguards for further offline tests. All outcomes are simulated.

[Selection](../../../scripts/matching-research/outcome-selection.ts) · [Timing](../../../scripts/matching-research/adaptive.ts) · [Reproduce the benchmark](adaptive.md#reproduce-and-verify) · [All results](adaptive-results.json)

## Experiment 8 · Forecasting four outcomes

[Experiment 8](multi-outcome.md) ran statistical models, Laya, SemIf and Perplexity Decider Flash locally. We compared 86 policies and settings on the same 400 fictional pools. Combining the three language scores with confirmed evidence improved meeting Brier score from **.152273 to .146026**. Laya had the lowest readiness error. Replacing informative notes with unrelated text erased the combined model's meeting advantage.

Better forecasts changed few decisions under the existing protections. **2,141 of 16,000** entrants met within 28 days under combined ranking, compared with **2,139** under proactive allocation. Moving two review slots earlier had a larger effect, with a cost of 920 later shortlist places. Preserve the protected rule and test how schedule changes affect late arrivals before changing staffing. These results use simulated meetings and establish no effect on real dates.

[Probability models and ranking](../../../scripts/matching-research/multi-outcome.ts) · [Local model inputs](../../../scripts/matching-research/multi-pilot/cases.json) · [Reproduce the benchmark](multi-outcome.md#reproduce-and-verify) · [All results](multi-results.json)

## Experiment 7 · Proactive allocation

[Experiment 7](proactive.md) compares 72 policies and settings under scarce capacity. Among 1,457 people who had a possible partner but missed the shortlist twice, the previous rule reached **622** with an uncancelled offer by day 28. Priority alone reached the same number. Moving reviews earlier when they could reach an additional repeat miss raised that to **745**. Scheduling both reviews early in every pool reached **756**. Each schedule funded 24 pair reviews per pool. Flexible scheduling omitted 50 later places relative to an ordinary three-slot shortlist, compared with 106 under the earlier fixed schedule.

Keep flexible scheduling and the earlier fixed schedule for further offline comparison. Preserve the waiting and withdrawal rules. In [local decision-model tests](decision-models.md), the six-group cancellation estimator outperformed recalibrated SemIf and Laya in the main replay. Jev was reviewed from documentation only.

[Allocator](../../../scripts/matching-research/proactive.ts) · [Opportunity history](../../../scripts/matching-research/underserved.ts) · [Reproduce the replay](proactive.md#reproduce-and-verify) · [All results](proactive-results.json)

## Experiment 6 · Protecting people with less flexible schedules

[Experiment 6](protected.md) compares 52 policies and settings. The new rule keeps one-window members on the weekly wait-order reference and rejects partner changes that would lower their predicted chance of an uncancelled offer. It preserved all **6,899** such places across 400 fresh fictional pools. Protecting the group total alone still allowed 10 partner changes that increased estimated cancellation risk. In all 23 batches that displaced someone, the remaining graph could match the surviving displaced people together after any two withdrawals. In 19 of those batches everyone still had a joint option the next week.

The safeguard had little effect on 28-day access. The one-window group reached **9.93 of 20**, compared with **9.90** under two-withdrawal protection alone. The two-window group reached **15.47 of 20**. A model fitted to 79,133 synthetic offers was about as accurate as the hand-set forecast in the main comparison and substantially understated cancellations under stress. Keep individual protections for further offline evaluation. The remaining gap calls for testing how people with fewer compatible options can enter the shortlist in the first place.

[Optimizer](../../../scripts/matching-research/protected.ts) · [Calibrator](../../../scripts/matching-research/calibration.ts) · [Reproduce the benchmark](protected.md#reproduce-and-verify) · [All results](protected-results.json)

## Experiment 5 · Matching under uncertainty

[Experiment 5](uncertainty.md) replays 45 policies and controls under the same disruptions. Across 400 fictional pools with shared disruptions, the uncertainty-aware rule displaced **59 people** compared with **554** under the earlier dynamic rule. In all **38** batches where the new rule displaced someone, the remaining graph could still match the surviving displaced people together after any two withdrawals. Only **26** groups still had a feasible matching the following week. Eight groups lost readiness, one had a withdrawal and three lacked compatible options.

The new rule reached **25.08 of 40** entrants with an uncancelled offer within 28 days, versus **25.14** under dynamic matching. Pool fit fell from **21.50 to 20.46**. The two-withdrawal check alone achieved nearly identical results to the full rule. Keep it as the simpler safeguard for further tests. Cancellation weighting alone shifted opportunities away from people with less flexible schedules. These results use invented risks and measure access to offers.

[Optimizer](../../../scripts/matching-research/uncertainty.ts) · [How it works](uncertainty.md#how-a-choice-is-made) · [Reproduce the benchmark](uncertainty.md#reproduce-and-verify) · [All results](uncertainty-results.json)

## Experiment 4 · Dynamic matching

[Experiment 4](dynamic.md) compares six new settings with the 26 earlier policies and controls. Across 400 fictional turnover pools, the earlier hybrid used up a displaced member’s last option **128 times** at the point of displacement. The dynamic rule did so **zero times**. It checks that the people moved out of a batch can all still find distinct partners at the same time. Across later weeks, 29 conflicts arose where the new graph could no longer cover everyone on the reference shortlist and an earlier deferral together.

Dynamic matching reached **30.07 of 40** entrants with an uncancelled offer within four observed weeks, compared with **30.00** for the hybrid. Pool fit fell from **26.91 to 26.58**. In 304 of 451 batches that displaced someone, the departure of at least one particular person could break joint coverage. A stricter check removed that vulnerability and reduced fit to **25.81**. None of these simulations establishes that a real introduction will lead to a meeting.

[Implementation](../../../scripts/matching-research/dynamic.ts) · [How the protection works](dynamic.md#what-changed) · [Reproduce the benchmark](dynamic.md#reproduce-and-verify) · [All results](dynamic-results.json)

## Experiment 3 · Reciprocal fit under waiting and access constraints

[Experiment 3](hybrid.md) tested eight hybrid settings against all 18 existing policies and controls. The optimizer chooses the best set of pairs within explicit limits on who may lose a place in the current batch. With changing schedules, a two-person limit raised pool fit from **26.86 to 31.78** and inclusion from **33.10 to 34.28** versus today's shortlist. Of the ten longest waits, **5.43** appeared in round one versus **7.20** today.

Protecting everyone among the first ten who already had a place on the coverage-preserving shortlist brought early access to **6.62** and fit to **29.56**. A second set of 200 changing pools showed the same trade-off. The main hybrid showed no consistent fit advantage over personalized matching. Keep the first-ten variant for offline access tests and track displaced people through schedule changes before considering a trial.

[Optimizer](../../../scripts/matching-research/hybrid.ts) · [Run the comparison](hybrid.md#reproduce-and-verify) · [All results](hybrid-results.json) · [Independent checks](../../../tests/matching-hybrid-oracle.test.ts)

## Experiment 2 · Personalized reciprocal matching

[Experiment 2](personalized.md) compares the new rule, controls and follow-up variants with all ten existing policies on the same fictional pools. Each partner states their priorities separately. The rule protects the maximum feasible pair count, considers the longest-waiting person first and compares their partners only when the evidence supports a clear preference. An unknown optional answer widens the range of possible fit.

With changing schedules the rule included **34.11 people out of 40**, versus **33.10** for the current shortlist. It delayed **7.375 people per pool** among those included under both rules. Individual weights contributed **0.59 points out of 100** beyond equal priorities on the pool-wide preference measure. The rule that maximized the lower of each pair's two scores led on fit but gave fewer long-waiting people an early opportunity. These results concern fictional preferences and queue access. No real meeting outcome was measured.

[Run the comparison](personalized.md#reproduce-and-verify) · [All results](preference-results.json) · [Scorer](../../../scripts/matching-research/preferences.ts) · [Allocator](../../../scripts/matching-research/personalized.ts) · [Candidate checks](../../../scripts/matching-research/candidates.ts)

## What the first experiment found

Suppose one review slot remains. A and B have waited longest. The only suitable pairs are **AB, AC and BD**. Choosing AB fills the slot and leaves C and D without a partner. Choosing AC fills the same slot and leaves BD possible. If B's availability changes tomorrow, BD might disappear. Nothing about the later pair is promised or reserved.

We tested ten policies on 200 fictional pools per scenario. Each pool has 40 people, four rounds and up to five pairs per round. Each person can be suggested once in the exercise. The table shows **mean distinct people included in a suggestion**, out of 40. No one received an offer.

| Selection rule | Fixed schedules | Changing schedules | Contested pool | Longest-waiting 10 included in round one¹ |
|---|---:|---:|---:|---:|
| Current shortlist rule | 31.37 | 33.10 | 24.00 | 7.20 |
| Protect enough pairs for two batches | 32.32 | 33.38 | 24.00 | 7.20 |
| Protect the full pool, keep wait order | **36.64** | **34.16** | 24.00 | 6.60 |
| Protect the full pool, favor fewest options | 36.64 | 35.44 | 24.00 | 3.29 |
| Optimize this batch's total harmonic score | 30.59 | 32.87 | 24.00 | 2.50 |

¹ Fixed and changing scenarios start with the same choices. Wait order is synthetic. The contested pool has four separate groups of three people who can each pair with any of seven others. No allocator can include more than 24 of the 40.

**Who loses when the average improves?** With changing schedules, full protection in wait order gained 2.89 people per pool and lost 1.83 who would have been included under the current rule. Among people included by both policies, 4.905 per pool appeared later. The protected rule included fewer people in 26 of 200 pools. The two-batch alternative gained only 0.28 people on average but delayed 0.52. The [experiment](experiment.md) reports the full comparison and the assumptions behind it.

**Decision.** Advance both wait-ordered alternatives to more realistic simulations. Use fewest-options-first to test the cost of giving priority to scarcity. Its higher total came with a substantial drop in early access for the longest waits. Keep all three out of the reviewer queue. The primary product outcome remains [28-day member reach](../Shero_Product_Roadmap.md#6-how-we-will-know-whether-shero-works), which requires a real meeting and two independent yeses to another date.

## Which algorithms deserve investment?

| Priority | Approach | Why it fits Shero | Where the evidence ends |
|---|---|---|---|
| Keep | Bilateral rules, exhaustive pair checks and Edmonds' blossom algorithm | At 40 people there are 780 unordered pairs. A general graph permits overlapping preferences, triangles and isolated people. Count them all. | A feasible pair can still lack an approved explanation or a reviewer’s go-ahead. [Existing constraints and implementation](allocation.md#what-shero-does-today) |
| Test first | Capacity-aware allocation across batches | Check what happens to the remaining graph before taking each pair. Compare full protection, two batches and wait order. | Today's graph omits departures, reconfirmations and new arrivals. [Dynamic matching research](allocation.md#what-changes-over-time) |
| Tested on fictional facts | Explicit directional preferences, then minimum, harmonic mean, product and arithmetic mean | A's preferred planning style can differ from A's own habits. A high average can hide a poor fit for B. | The [RECON and CCR studies](reciprocal.md) measured reciprocal responses. Our numeric inputs are deliberately artificial. |
| Tested on synthetic events | [Regularized models and text scores](multi-outcome.md) for mutual acceptance and meetings | Check calibration on new wording and later cohorts. A future comparison can test two independent yeses to another date. | [Approval, permission and outcome coverage](evaluation.md) come first. No outcomes exist for a pair that was never introduced. |
| Revisit at scale | Collaborative filtering, two-tower retrieval, graph learning, market-wide ranking and fair exposure | Large platforms can learn from repeated interactions and have real retrieval costs. | At this scale a shortlist can discard someone's only option. Published match-rate gains do not establish a gain in second dates. [Industry evidence](industry.md) |
| Use as comparisons | Deferred acceptance, stable roommates, Hungarian assignment and bandits | Each illustrates a different plausible objective or constraint. | A gender partition, complete rankings or permission to explore are all inappropriate assumptions here. [Algorithm comparison](allocation.md) |

## Why the published evidence changes our priorities

- **The allocation rule matters even with the same predictions.** [Chen, Hsieh and Lin](https://onlinelibrary.wiley.com/doi/10.1111/iere.12631) accounted for competition for the same people. Their field test reduced concentration and produced more mutual likes, but most redistribution was among frequently recommended people. Count people who never get an opportunity.
- **A reported “date” may be a mutual like.** [Sekiya and colleagues, Tables 4–5](https://arxiv.org/pdf/2602.19689) found higher receiver likes on CoupLink. The full sample showed no clear change in realized mutual-like probability. Positive findings on that measure depended on trimming extreme receiver-days. Measure each step separately.
- **An intake interview cannot establish chemistry.** [Joel, Eastwick and Finkel](https://pubmed.ncbi.nlm.nih.gov/28853645/) struggled to predict attraction unique to a pair before meeting. [Baxter and colleagues](https://pubmed.ncbi.nlm.nih.gov/36322750/) found that impressions after interaction predicted later interest. Ask both people privately after a meeting. Never use chat, private reports, or inferred personality traits to fill in missing signals.

## Development order

1. **Reproduce the structural comparison.** The [allocator](../../../scripts/matching-research/allocator.ts), [simulation](../../../scripts/matching-research/simulate.ts) and [tests](../../../tests/matching-research.test.ts) are isolated from the app. In the repository root, run `pnpm exec tsx scripts/matching-research/simulate.ts` and `pnpm test tests/matching-research.test.ts tests/graph.test.ts tests/metrics.test.ts`. No database or provider is needed.
2. **Test persistence and the cost of delay.** Extend the [proactive replay](proactive.md) with pauses, 48-hour offer expiries, reviewer holds and staffing gaps. Recompute from the current eligible and explainable graph. Compare all originally ready people, waits past 14 days, losses among one-option members, and introductions displaced by each policy. Reject any rule that needs future knowledge or overrides a hold.
3. **Test recovery under shared staffing.** Test the [loss-only rule](downstream.md) with frozen thresholds, advance bookings and reviewers covering several pools. Measure how protection changes the number of people who meet and those who lose their last opportunity. Measure any extra recovery offers against the cost to other waiting members. Check readiness calibration on more varied wording.
4. **Evaluate predictions only at the approved research stage.** Follow the [P3-01 contract](../Shero_Technical_Blueprint.md#p3-01-outcome-trained-matching) and [evaluation protocol](evaluation.md). Require consent, adequate power, independent review and a separate decision for any live trial. A model cannot reserve slots, approve explanations or release introductions.

## Scope of the search

This targeted review covers reciprocal scoring, stable and weighted graph matching, congestion, dynamic allocation, causal evaluation and relationship science. [Palomares et al.'s survey](https://www.sciencedirect.com/science/article/pii/S1566253520304267) provides an entry point to the reciprocal recommendation literature. We also checked product help pages and engineering articles for seven dating services. We favored primary papers, methods and results tables over promotional summaries. Public sources leave proprietary weights and many deployment details unknown. The priorities and experimental settings are Shero research proposals.
