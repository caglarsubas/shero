# M1c · Preserve later offers by checking every changed pair

**Relationship Science and Algorithm · 23 December 2026 UTC · Synthetic only**

**Keep waiting order.** In 512 fresh ordinary-capacity pools where pairs could return, the two-sided check preserved every person's offer timing. It did so by declining all 16 supported changes with complete answers. There were **zero switching pools** under that rule, so the risk after a switch remains unknown. A positive control shows that the rule can allow a change.

In the separate fixed calendar the rule allowed eight changes with 26 distinct beneficiaries among 20,480 entrants. A better score on declared preferences does not establish better relationships, more meetings or consent.

## Hypothesis and intervention

[The earlier study](returning.md) found that changing partners while preserving the current roster could change later eligibility. In M1c, an eligible pair can appear once in the fixed calendar or twice in the returning calendar. An offer removes the pair. At each opening, generate the same waiting roster and strongest individually supported proposal as M1b. Compare the sets of pairs removed and added. Ignore common pairs.

- Require **all changed pairs** to be at their last permitted appearance. Under the two-appearance rule, each must have one verifiable earlier eligible appearance without an offer. The [decision](../../../scripts/matching-research/last-model.ts) receives the current opening and earlier ledger. No access to future calendars is required.
- Keep both people's current permissions, independent reasons, eligibility, firm answers and availability authoritative. A prior record cannot reactivate a withdrawn grant. Both directions need at least half the evidence weight and at least one quarter agreement among observed values. Every changed member's new lower bound must meet their prior upper bound. At least one must improve strictly.
- Missing or duplicated history fails closed. The absence of a known appearance limit disables the shortcut. The study creates no lifetime limit for real members, cancels no returns and grants no new permission.
- Use waiting order, M1b, removed pairs alone and added pairs alone as controls. M1c vetoes a selected proposal as a whole. It does not search again after rejection.

**Why this can work.** Suppose previous pair offers are the only mechanism by which partner choice affects future eligibility. If every changed pair is about to leave eligibility anyway, both assignments leave exactly the same options next time. The next waiting roster then agrees. Repeating the argument preserves who receives offers in every opening. This relies on exogenous availability, no change to scheduling or permissions caused by a partner, and a verified bound on appearances. The [tests](../../../tests/matching-last.test.ts) deliberately let AC appear a third time after a supposed final appearance. The later result differs. An unknown limit must disable this rule.

## Five-person controls

Two earlier disjoint offers consume both slots while the designated prior pairs are eligible but unoffered. Then AB and CD are the waiting assignment. Full answers support AC and BD. Withholding two facts about C removes that support. E arrives with only A as a possible partner.

| Prior pairs reaching their limit | Subsequent return | Result |
| --- | --- | --- |
| None | None, AB or AC | Both versions stay with AB and CD. E matches waiting order on each path. When AC returns, waiting order itself leaves E out. |
| AB and CD only | AC | Checking removals alone permits AC and BD with complete facts. E gets AE. With hidden facts AC returns and E misses out. The full check preserves the waiting result. |
| AC and BD only | AB | Checking additions alone permits AC and BD. AB then returns instead of AE. The full check keeps AE available. |
| All four | None | The full check switches with complete answers and abstains with hidden answers. E receives AE either way. |

Regression pools 1,120,010 and 1,120,148 reproduced four and one M1b first-offer losses respectively. M1c removed both divergences. These cases and the hand controls are excluded from the confirmation estimates.

## Confirmation

The [replay](../../../scripts/matching-research/last-replay.ts) uses pools 1,350,000 through 1,350,511. Each has 40 artificial entrants and ten weekly openings. The same pools are reused across conditions, masks and policies. Results across views cannot be added as independent evidence. Complete answers, balanced hiding of matches or mismatches, a seeded choice between them, and multiple people with hidden answers retain the M1b fixtures. Unchanged copies and restored fictional copies reproduce the full choices. No restoration is attempted for a revoked grant.

The [benchmark](../../../scripts/matching-research/benchmark-last.ts) checks the eligible graph and people served in **all ten openings**, including later offers. Timely outcomes use each person's first four openings. Arrival is no later than opening 2, so even a loss at opening 5 has four more observed openings. A recovery rate cannot be estimated when nobody lost an offer. Had follow-up been incomplete, the benchmark would reject the input. M1b's exposure counters covered the first six openings, so the new totals are not directly comparable to its published frequencies.

Each reviewed pair costs 15 minutes. Ordinary staffing allows five pairs per opening and constrained staffing allows two. Feasible means some other complete pairing of the waiting roster exists. Supported means M1b proposes at least one strict improvement. Numbers below use complete answers. The candidate and waiting order use the same realized minutes in every mask.

| Panel and data | Budget | Minutes | Empty slots | Feasible openings | Supported | M1c switches | Distinct strict gains |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Ordinary fixed](last-ordinary-fixed.json) | 384,000 | 352,710 | 2,086 | 107 | 8 | 8 | 26 |
| [Ordinary returning](last-ordinary-returning.json) | 384,000 | 381,960 | 136 | 138 | 16 | 0 | 0 |
| [Constrained fixed](last-constrained-fixed.json) | 153,600 | 152,115 | 99 | 5 | 0 | 0 | 0 |
| [Constrained returning](last-constrained-returning.json) | 153,600 | 153,585 | 1 | 9 | 0 | 0 | 0 |

### What the extra check costs

With ordinary returning pairs and complete answers, 122 of 138 feasible openings lacked a supported proposal. Of the remaining 16, three failed on removed pairs alone and 13 failed on both sides. Checking only added pairs allowed three switches and changed later eligibility in two pools. Checking only removals accepted none. The hand cases demonstrate why either one-sided rule can fail.

| View, ordinary capacity | Fixed switches | Fixed beneficiaries | Returning M1b switches | Returning M1b first losses vs wait | Returning M1c switches |
| --- | ---: | ---: | ---: | ---: | ---: |
| Complete | 8 | 26 | 16 | 6 | 0 |
| Hide matches | 7 | 22 | 16 | 6 | 0 |
| Hide mismatches | 7 | 24 | 15 | 6 | 0 |
| Random side | 7 | 24 | 15 | 6 | 0 |
| Multiple people | 4 | 15 | 13 | 3 | 0 |

M1c changed no future graph, served roster, first-offer date, later offer date, sole option or day-14 wait relative to waiting order or its own complete version. No person was downgraded against waiting order. The reports separate masked and unchanged people, later arrivals, later arrivals with one window and entrants initially without an option. Better fit is audited twice, once against permitted intervals and once against complete fictional facts after selection. People are counted once in each group.

For the fixed ordinary calendar with complete evidence, 17 people gained on a first offer and nine on a later offer. Six more tied. Five of the 26 beneficiaries were later arrivals, including one of 5,064 later single-window entrants. One beneficiary came from 2,848 people initially without options. The overall proportion was 0.127% with a descriptive paired 95% interval of 0.037% to 0.217%.

### Timing and uncertainty

In ordinary returning pools with complete facts, M1b changed later eligibility in 15 pools and the people served in 12. In pool 1,350,032 a change at opening 6 made pair 10/31 eligible again at opening 8. Five pools lost a timely first offer. Across them three people were delayed and three missed the deadline, while five others gained. Four of the six recovered an offer within the next four openings. Three of the six were later arrivals, including one with a single window. Three sole options and seven repeat offers were lost. The net count still waiting at day 14 increased by one. The multiple-person mask also produced one first loss versus that policy's own complete path.

The paired change from M1b to M1c in first losses per pool was −0.01172 with a descriptive 95% interval from −0.02251 to −0.00093. The interval uses independent pools and has only five affected units. Interpret it cautiously. Paired rates use the pool residual around the aggregate ratio and the finite-sample correction. Each report preserves examples, exposures and uncertainty by comparison and group.

One-sided exact 95% upper bounds for a timing loss with zero observed events are **0.583% across 512 pools** in each condition. Among the eight ordinary fixed switching pools the bound rises to **31.23%**. In the returning and constrained panels there is no conditional estimate for M1c. The narrow population bound cannot establish safety after selection. No result here validates a product change.

[M1d](permitted.md) tested the follow-up search on fresh pools and on cases where preserving a repeatable pair protects a later arrival.

## Next test and reproduction

Check whether another individually protected pairing can survive when the top proposal fails the history check. Preserve the same roster and count exact improvements separately from fixed examples.

```sh
for staffing in ordinary constrained
do
  for calendar in fixed returning
  do
    pnpm exec tsx scripts/matching-research/benchmark-last.ts "$staffing" "$calendar" > "/tmp/last-$staffing-$calendar.json"
    cmp "/tmp/last-$staffing-$calendar.json" "resources/docs/matching-research/last-$staffing-$calendar.json"
  done
done
```
