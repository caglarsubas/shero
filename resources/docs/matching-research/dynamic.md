# Experiment 4 · Dynamic matching and displaced members

[Overview](README.md) · [Earlier hybrid](hybrid.md) · [Replay engine](../../../scripts/matching-research/dynamic.ts) · [Benchmark](../../../scripts/matching-research/benchmark-dynamic.ts) · [All 32 policies](dynamic-results.json)

**Decision.** Keep production unchanged. Carry the dynamic rule forward for offline research. It eliminated immediate loss of a displaced person's last option across the simulated pools. Compared with the earlier hybrid it gave up 0.33 pool fit points and left 31 displaced people waiting at the end, down from 48. For a queue where protecting the longest waits matters most, the stricter combined rule is worth testing alongside it. Its lower loss count comes largely from displacing far fewer people.

## What changed

The [earlier hybrid](hybrid.md) kept the maximum number of pairs feasible. That alone can leave a particular person with no partner. Even checking everyone separately can miss a problem. Suppose the wait order selects AB and CD, but fit favors AC and EF. B and D now each have one remaining option, G. They cannot both pair with G.

The [optimizer](../../../scripts/matching-research/hybrid.ts) now requires a single maximum matching that contains the proposed batch and covers **all displaced members together**. The [opportunity checks](../../../scripts/matching-research/opportunity.ts) use the existing general-graph matching algorithm with the people in question first in the coverage order. They keep a continuation feasible without reserving any person or future slot.

Each week, the reference is the coverage-preserving wait shortlist on the policy's own current graph. A displaced person is someone omitted from that reference batch. The default dynamic rule keeps the original roster size, the earliest reference person and every reference person with a 14-day wait, a single option or an outstanding deferral. At most two reference people can be displaced. Unscored reference pairs remain intact. Only eligible edges with complete, authorized reciprocal evidence may replace them.

1. **Preserve earlier opportunities.** After fixing the reference edges, find the jointly coverable earlier deferrals in order of displacement, then wait rank. Keep these covered under every proposed change, either immediately or in the continuation.
2. **Check other ways to pair the roster.** The reference itself may consume a returning person's only partner. In deferral order, try adding each remaining person to the protected group, retaining the addition whenever a legal solution exists. This can require a lower-fit batch. The reference roster stays jointly coverable throughout.
3. **Choose the batch.** Among feasible batches, serve the most previously deferred people now. Then maximize the sum of the two-sided minimum scores, prefer fewer displacements and break remaining ties by wait order. Only the current graph enters the search. The one-million-visit limit spans all search passes and raises an error if reached. All runs completed.
4. **Remember who is still waiting.** Carry deferrals by stable member identity across reordering, missed renewals and cancellations. Clear them after an uncancelled offer or permanent withdrawal. No private preference or score is returned in the selected pairs.

The six new settings separate the effect of these choices. `jointOnly` applies the joint check to new displacements with the earlier hybrid's deferral locks. `dynamic` adds the continuing protections and priority above. `dynamicFour` raises the displacement budget to four. `dynamicTen` also keeps everyone in the **current** ten longest waits who had a reference place. `dynamicBackup` tests each possible single departure in the residual graph, requiring all surviving newly displaced people to remain jointly coverable. `dynamicBackupTen` combines that test with the first-ten rule. The withdrawal test allows different partners under each hypothetical departure. It cannot guarantee anything about a second departure, changed availability or another person's consent.

## Results across 400 turnover pools

We used two sets of 200 fictional pools with changing schedules, arrivals, withdrawals, cancellations and five weekly slots. Each pool had 40 entrants. **Access** counts people with an uncancelled offer in their first four observed weeks. **Fit** credits each such person with the lower of the pair's two preference percentages, then divides the sum by all 40. **Early** counts people in the opening ten longest waits selected in week one, even if their offer was later cancelled.

The first three numeric columns are per-pool means. The last three are totals across 400 pools. **Moved** counts distinct displaced members in each replay. **Immediate losses** counts displacement events that left no remaining eligible partner at the time of selection. **Waiting** counts displaced people still waiting after week eight. The groups of people displaced differ by policy.

| Policy | Access / 40 | Fit / 100 | Early / 10 | Moved | Immediate losses | Waiting |
|---|---:|---:|---:|---:|---:|---:|
| Current shortlist | 29.88 | 24.23 | 7.08 | 730 | 610 | 101 |
| Coverage-preserving wait reference | 30.10 | 24.75 | 6.80 | 0 | 0 | 0 |
| Fewest options first | 30.15 | 24.50 | 5.13 | 2,127 | 285 | 161 |
| Maximize weaker-side fit | 29.52 | 32.73 | 4.48 | 2,918 | 1,732 | 473 |
| Personalized | 29.83 | 26.21 | 6.43 | 810 | 463 | 136 |
| Earlier hybrid | 30.00 | 26.91 | 5.91 | 879 | 128 | 48 |
| Earlier hybrid protecting ten | 30.08 | 25.54 | 6.81 | 212 | 62 | 15 |
| Joint check only | 30.06 | 26.62 | 5.92 | 794 | 0 | 29 |
| **Dynamic** | **30.07** | **26.58** | **5.92** | **806** | **0** | **31** |
| Dynamic allowing four moves | 30.07 | 26.64 | 5.56 | 1,055 | 0 | 46 |
| Dynamic protecting ten | 30.13 | 25.42 | 6.80 | 156 | 0 | 6 |
| Dynamic with withdrawal protection | 30.03 | 25.81 | 6.14 | 519 | 0 | 12 |
| **Both protections** | **30.11** | **25.11** | **6.80** | **57** | **0** | **1** |

**What happened after displacement?** Of the 806 people displaced by the dynamic rule, 705 eventually had an uncancelled offer, 70 withdrew and 31 remained waiting. There were 147 distinct displaced people who started at least one later active week without any edge. In 29 later decisions an earlier deferral had an edge before selection and none afterward. In all 29, the current graph could no longer cover both that person and the complete reference roster, even with different partners. A person can experience a loss in one week and recover later. These counts overlap.

**Cost of stronger protection.** Of 451 batches that displaced someone under the dynamic rule, 304 were vulnerable to at least one hypothetical withdrawal. The backup rule produced 286 displacing batches with zero such vulnerabilities and 11 later losses of a last option. The combined rule made 49 displacing batches. It had five later losses, four of which conflicted with covering the whole reference roster. Among the 57 displaced people, 50 later had an uncancelled offer, six withdrew and one remained waiting. Total fit fell 1.47 points versus dynamic. The stricter rule changes who gets displaced, so these figures cannot isolate a causal recovery effect for the same people.

**What changed for everyone?** Against the current shortlist, dynamic added 2.50 and lost 2.305 people per pool on 28-day access. Among people with an attempt under both policies, 3.768 appeared earlier and 4.363 later. Against the previous hybrid, fit was lower by 0.310 ± 0.122 and 0.341 ± 0.117 points in the two samples. Changes in access were +0.045 ± 0.059 and +0.100 ± 0.055 people. The ± values are paired Monte Carlo standard errors across the 200 pools in each sample. The simpler joint check produced similar access and fit. The case for continuing protection rests on its explicit constraint, with little evidence of extra aggregate benefit in these fixtures.

## Stress tests

Entries are mean people with an uncancelled offer within their own 28-day window. The turnover samples use separate pool indices. Other rows reuse the first 200 indices to change one condition at a time.

| Setting | Current | Personalized | Earlier hybrid | Dynamic | Backup | Both protections |
|---|---:|---:|---:|---:|---:|---:|
| Arrivals and changing schedules only | 33.74 | 34.00 | 33.91 | 33.92 | 34.17 | 34.06 |
| Turnover, first sample | 29.96 | 29.89 | 30.20 | 30.24 | 30.09 | 30.23 |
| Turnover, second sample | 29.79 | 29.78 | 29.80 | 29.90 | 29.97 | 29.98 |
| Turnover, three weekly slots | 24.22 | 24.49 | 24.33 | 24.36 | 24.56 | 24.74 |
| Contested groups with turnover | 22.10 | 22.13 | 22.13 | 22.17 | 22.15 | 22.15 |

Cutting capacity from five weekly slots to three cost the dynamic rule 5.88 people per pool. That difference was much larger than the observed access changes between the hybrid and dynamic rules. The second sample also informed the follow-up safeguards. Treat these as exploratory simulations. [Experiment 5](uncertainty.md) tests irregular renewals, shared schedule disruptions, cancellation risk and simultaneous withdrawals.

## Event order and measurement

- [Inputs](../../../scripts/matching-research/dynamic-fixtures.ts) use the original synthetic profiles and graphs. Twenty-four people enter in week zero with 0–322 hours of prior queue age. Four more enter in each of weeks 1–4. Each week uses a pre-generated schedule graph, with the contested case using four separate 3-by-7 groups. Each arm gets identical potential events by member and week. Actual cancellations depend on whom it selects.
- From the week after arrival each person has a 5% weekly withdrawal chance. Apply permanent exits before allocating. Require a fresh readiness list and remove completed members and excluded pairs. The generated cases assume everyone still participating renews weekly. A missed renewal prevents selection and preserves the original queue clock. Only the current wait-ordered snapshot reaches the selector.
- After selection, an independent 12% shock per person cancels the offer if either endpoint is affected. That implies a 22.56% cancellation probability per selected pair. Both slots stay spent for this decision. Both people can re-enter the next week with fresh readiness and preserved queue age. The experiment excludes the cancelled pairing for the rest of the replay. An uncancelled offer removes both members. This abstracts the [live proposal lifecycle](../../../packages/db/proposals.ts). It does not simulate a calendar-plan edit, a meeting, acceptance, automatic reintroduction or a real delivery.
- Score the four decisions at days 0, 7, 14 and 21 after each person's simulated entry. Carried-in age affects priority only. Count each endpoint separately, since partners can have different entry dates. Everyone stays in the denominator, including withdrawals and people without any partner. First-attempt waiting includes cancelled attempts and is capped at 28 days, with 28 assigned to anyone without an attempt in the window. End-of-replay statistics span all eight weeks, giving later arrivals fewer total follow-up weeks.
- [Raw results](dynamic-results.json) include all 26 previous policies and controls, the six new settings, paired comparisons, lost capacity, cancellations, returns and unmet opportunities. Five comparisons × 200 pools × eight weeks × 32 policies give **256,000 weekly decisions**. Fit is a measure of synthetic preference agreement. The [outcome protocol](evaluation.md) requires separate evidence for real dates.

## Reproduce and verify

Run from the repository root without a database or provider. The seed is 20261220. The first sample uses indices 0–199 and the second uses 200–399.

```sh
pnpm exec tsx scripts/matching-research/benchmark-dynamic.ts | cmp - resources/docs/matching-research/dynamic-results.json
pnpm test tests/matching-{research,personalized,intervals,candidates,hybrid,hybrid-oracle,opportunity,dynamic,dynamic-fixtures,dynamic-benchmark}.test.ts tests/graph.test.ts tests/metrics.test.ts
pnpm typecheck
```

The [lifecycle tests](../../../tests/matching-dynamic.test.ts) check identity, re-entry, eligibility, absence of future information and permanent withdrawals. The [input tests](../../../tests/matching-dynamic-fixtures.test.ts) replay independent event streams. The [coverage oracle](../../../tests/matching-opportunity.test.ts) checks every five-person graph and required subset. The [optimizer oracle](../../../tests/matching-hybrid-oracle.test.ts) compares 24,976 tiny and mixed-evidence cases with independent enumeration, including each possible single departure. The [benchmark regressions](../../../tests/matching-dynamic-benchmark.test.ts) replay the results and exercise two cases where changing the batch preserved a returning person's last opportunities. The optimizer retains the research bounds of 40 people and five slots. No production queue or member records were accessed.
