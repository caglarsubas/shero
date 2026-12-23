# M1b review · What does protecting today’s roster leave exposed?

**23 December 2026 · CAP-021/022/043/050/075/163/247/259 · P0-04, P3-01, FG-12, EXT-32 · J05**

**Keep the reviewed baseline.** [Algorithm’s M1b result](../matching-research/returning.md) rules out a guarantee that keeping everyone selected today preserves future first offers. Even with complete answers, protected swaps delayed or missed five first offers against wait order in two ordinary pools. A rule about missing data alone would leave this failure possible. [M1c](m1c.md) asks whether a swap can help anyone when every changed pair must already be at its final permitted appearance.

## What happened to first offers?

In the [five-person check](m1b.md), wait pairs AB and CD. Complete answers support AC and BD. With two facts about C hidden, the protected rule keeps AB and CD. E arrives later with only A eligible. If an unused AC can return, C takes the place that went to E under complete answers. Allowing AB to return instead reverses the result. With no returns E gets the offer both ways. All versions review the same four people initially and spend 45 minutes overall.

The table uses **ordinary staffing with returns**. The first two rows hide two mismatches for one person per pool and track everyone else. Each row compares the named rule to its own reference. Rows overlap and cannot be added.

| Comparison | People | Delayed | Missed | Earlier or new | First losses recovered within four more openings | Pools with first loss |
|---|---:|---:|---:|---:|---:|---:|
| Protected with hidden answers vs complete protected | 19,968 | 2 | 2 | 4 | 2 of 4 | 1 of 512 |
| Protected with hidden answers vs wait | 19,968 | 0 | 1 | 1 | 1 of 1 | 1 of 512 |
| Complete protected vs wait | 20,480 | 1 | 4 | 5 | 2 of 5 | 2 of 512 |

A **delay** means a later first offer within the entrant’s first four weekly openings. A **miss** means the reference offered within those four openings and this rule did not. Recovery is any subsequent offer within four openings after the lost opportunity, up to day 28 inclusive. A miss can recover. A gain goes to a different person and cannot restore the lost time.

- **Against complete protected**, all four first losses occurred in pool 1,120,010. Person 19 moved from opening 2 to 3. Person 20 arrived at opening 1, lost offers at 1 and 4 and received none through opening 9. Both delays recovered within the specified window. Neither miss did. Three of the four people arrived late. One of the three later arrivals had a single window. One began with no eligible options. Groups can overlap. No masked person lost a first offer in this comparison.
- **Against wait**, the loss was in a different pool, 1,120,148. Person 23 entered at opening 1 with one scheduling window. Wait offered at opening 4. Protected offered at 8. This missed the entrant’s fourth opening and recovered exactly 28 days after the loss. The day-14 count was identical in both arms and missed this delay.
- **Across all offer types**, the first row has eight missed openings across seven people. Four were first offers and four were repeat offers. Four people recovered and three remained unresolved. These are different denominators from the two of four first losses recovered. In the third row, one missed reference opening followed an earlier first offer. The corrected `advancedThenAbsent` field keeps it separate. The saved example of losing a sole option in the first row is person 12’s repeat opening.

## How much can we infer?

**The mechanism is demonstrated. Its frequency is uncertain.** Four losses among 19,968 people is 0.020% of the unmasked people in this replay. One independent pool supplied all four. The paired normal interval for this person-level rate extends below zero and the conditional recovery interval is unavailable. Report the counts. For one affected pool out of 512 the one-sided exact 95% upper bound for **any first loss in a new simulated pool** is 0.923%. With two affected pools it is 1.224%. Neither bound estimates risk to a member or to a pool selected because it switched.

**Exposure matters.** Through opening 5 the masked protected rule changed partners in only two of 110 ordinary openings with a feasible alternative and one of 11 constrained openings with returns. There were zero first losses at constrained capacity against either complete protected or wait. Zero affected pools still gives a 0.583% upper bound across all pools. With the fixed calendar, there were also zero first losses at both capacities. The protected procedure switched three times with ordinary staffing and never under constrained staffing. In the fixed replay choice of partner cannot change later eligibility by design. The multiple-person mask repeated the same ordinary failure pool. Hiding two matching answers or a random complementary set caused zero first losses against complete protected in this panel. Pools, masks and capacities are paired, with no independent replication across panels.

**The choice of reference changes the question.** Under the ordinary mismatch condition, interval selection versus its complete version lost 98 first offers among 19,968 unmasked people across 55 pools. The paired descriptive 95% interval for the loss rate was 0.344–0.638%. Sixty-one recovered within four openings, 62.2% [52.7%, 71.8%]. Against interval selection directly, protected selection had 2,104 losses and 1,527 gains. It follows wait closely and forgoes some earlier offers from interval selection. Comparing four losses with 98 would overlook the two different complete references. The fixed budgets covered the same teams. Actual minutes across ten openings were 382,440 each for wait and protected, and 382,335 for interval.

M1b assumed that everyone remained available for other pairs and that prior offers alone changed which pairs could recur. The larger runs used valid permissions. Denials and expiry were separate fixtures. These simulations supply no estimate of acceptance, relationship quality, real disclosure behavior or fairness in DC. They give no reason to penalize someone who skips a question.

## Evidence and handoff

Algorithm returned commit `95d647a` through Session Manager. I checked the [protocol](../matching-research/returning-protocol.md), [selection](../../../scripts/matching-research/returning-model.ts), [replay](../../../scripts/matching-research/returning-replay.ts), [aggregation](../../../scripts/matching-research/benchmark-returning.ts), [tests](../../../tests/matching-returning.test.ts) and all four saved panels. From the repository root run `python3 -B resources/docs/relationship-science/verify_m1b.py`.

[The checker](verify_m1b.py) pins the four file hashes, verifies 100 contrasts and 600 group summaries, and checks 477 saved example records, some repeated. It checks timing, recovery accounting, workload, ratios, interval arithmetic from supplied standard errors and the sparse upper bounds for zero to two affected pools. Algorithm owns simulation and statistical validation. I did not regenerate the pools or independently estimate standard errors.

[Request 6](m1c.md) asks Algorithm to test the proposed safeguard against both failure pools and positive controls, then report first offers, recovery, remaining useful swaps and paired uncertainty. This is an offline proposal only.
