# Choosing a set of introductions

[Research overview](README.md) · [Scoring a pair](reciprocal.md) · [Experiment](experiment.md)

An introduction uses two people's time and one staffed slot. The best pair for A can be the only pair available to C. This makes **which pairs can coexist** a separate question from **how promising each pair looks**.

## What Shero does today

1. [Candidate loading](../../../packages/db/candidates.ts) and [review queue construction](../../../packages/db/pairing.ts) check readiness, availability, occupied slots and exclusions. A member with no options still counts in the ready pool.
2. [Pair evaluation](../../../packages/domain/candidates.ts) checks both directions, intent, explicit requirements, travel and an overlapping time within 14 days. An eligible pair may return `NO_SHARED_REASON`. Two publishable cards require additional permission and evidence.
3. [Pool diagnostics](../../../packages/domain/pool.ts) measure uncapped coverage. The queue separately considers viable suggestions, excluding holds, disputed cases and those already served in the batch. A suggestion can still await intent checks. The subset with both confirmations has its own count. The oldest-first intake diagnostic does not limit the queue to those people.
4. The private `shortlist` orders edges by the earlier wait rank, then the later rank. It keeps a pair only if the remaining graph can still fill the remaining **current** slots, subject to the initial maximum. Staff, intent, expiry, review, release and reservation checks remain independent.

The experiment starts at step 4 with fictional admissible edges. It cannot tell which pairs would pass steps 1–3. In any future integration, run the same server checks on the latest revisions before use. A planning calculation grants no authority to reserve, contact, disclose or release.

## The choice of algorithm

| Method | What it solves | Fit and failure case |
|---|---|---|
| Greedy disjoint selection | Take the highest-ranked edge still available. | Useful baseline. With AB, AC and BD, taking AB loses a pair when two slots are open. Sorting every person's private list also cannot enforce disjointness. |
| [Edmonds, 1965, maximum cardinality](https://www.cambridge.org/core/journals/canadian-journal-of-mathematics/article/paths-trees-and-flowers/08B492B72322C4130AE800C0610E0E21) | Find as many non-overlapping edges as possible. Blossom contraction handles odd cycles. | Keep [Shero's implementation](../../../packages/domain/graph.ts) as the feasibility check. It answers how many pairs can coexist. A choice among equally large solutions needs an explicit priority rule. |
| [Edmonds, 1965, maximum weight](https://nvlpubs.nist.gov/nistpubs/jres/69B/jresv69Bn1-2p125_A1b.pdf) | Maximize total edge weight on a general graph. | A strong candidate when weights are credible. An uncapped solution can exceed staffing. Maximizing weight alone may choose one edge worth 10 over two worth 4 each. Define cardinality and abstention explicitly. |
| [Kuhn's Hungarian method](https://web.eecs.umich.edu/~pettie/matching/Kuhn-hungarian-assignment.pdf) | Optimize assignments across two distinct sets. | Useful for people and available appointment slots under suitable constraints. Splitting each person into two copies can select A→B and B→C, occupying B twice. A triangle has no bipartition. |
| [Gale–Shapley deferred acceptance](https://www.math.toronto.edu/mccann/assignments/477/GaleShapley62.pdf) | Use two sets of ordinal preferences to produce an assignment with no pair who would both prefer one another over their assignments. | [Hitsch, Hortaçsu and Ariely](https://pubs.aeaweb.org/doi/10.1257/aer.100.1.130) used it to study sorting in dating. That application estimates aggregate patterns. Shero has overlapping partner sets and uncertain preferences. Stability alone does not maximize meetings or coverage. |
| [Irving's stable roommates algorithm](https://www.sciencedirect.com/science/article/abs/pii/0196677485900331) | Find a stable pairing in a single group with classic strict rankings, or determine that none exists. | Closer topology. A stable solution may fail to exist even when all people can be paired. Use invented rankings in a stress test only. |
| [Choo–Siow adjustment in Chen et al.](https://onlinelibrary.wiley.com/doi/10.1111/iere.12631) | Combine bilateral estimated surplus with competition for each side's limited opportunities. | Relevant to repeated exposure. Derived choice probabilities in their two-sided setting differ from Shero's simultaneous assignments and require an allocation step. |
| [Su, Bayoumi and Joachims, 2022](https://doi.org/10.1145/3485447.3511961) | Jointly optimize rankings through a tractable lower bound on expected matches under limited attention. | Strong evidence for modeling competition. Shero has one slot per person and no ranked feed. Simulate competing offers instead of modeling browsing positions. |
| [Tomita and Yokoyama, 2024](https://arxiv.org/abs/2409.00720) and [2026 extension](https://arxiv.org/abs/2601.13609) | Balance expected matches with opportunity using Nash social welfare, with an adjustable trade-off and faster optimization in the extension. | Compare opportunity over repeated batches. The product of individual utilities in a single capped batch collapses to zero whenever someone has no assignment. Separate zero-option members from people regularly skipped. |
| [Li, Cheng and Dai, ICML 2024](https://proceedings.mlr.press/v235/li24n.html) | Explore uncertain preferences through Thompson sampling with worker types, complementary preferences and quotas. | An example of learning while matching. The assumptions concern firms and workers. A poor dating recommendation has a real opportunity cost. Restrict exploration to fictional draws. |

**Stability can conflict with access even in a bipartite pool.** Give A the options B then C, and B the options A then D. C accepts only A and D accepts only B. AB is stable, leaving C and D out. AC plus BD covers everyone but A and B would both prefer each other. The preferred policy depends on what members actually agreed to and the evidence behind the ranking. Synthetic score order alone cannot settle it.

## Computing the batch

Let `G = (V, E)` be a snapshot after independent admissibility checks. Let `ν(G)` be its maximum matching size, `c` the remaining staffed pair capacity and `k = min(c, ν(G))`. For binary decisions `xₑ`, require at most one selected incident edge at every vertex and at most `c` selected edges overall. Missing edges are forbidden. Soft penalties cannot substitute for exclusions.

**Scenario A, all supplied edges already meet the standard.** First require exactly `k` pairs, then choose among the feasible sets. This is the benchmark's assumption. A candidate policy can maximize `Σ wₑ xₑ` with integer weights, or prioritize specific edges subject to a feasibility test. Maximizing the sum and taking the best individual edges in order are different objectives.

**Scenario B, evidence can be insufficient.** Allow abstention before solving. Exclude unsuitable edges, keep unknown optional preferences distinct from disagreement, and rerun on a hold or withdrawal. Any threshold for suitability calls for a separate evaluation of access and missingness. A full batch is never a release criterion.

### Preserving options

In a given round choose a target `t` equal to `k`, `min(2c, ν(G))` or `ν(G)`. Inspect edges in priority order. For a candidate AB, check whether

```text
ν(G without A and B) ≥ t − 1
```

If true, select AB, remove A and B and decrement the target. Stop after `k` selections. For the full target, each selection preserves the possibility of extending the chosen pairs to a maximum matching. A feasible continuation always exists because any edge in a maximum matching qualifies. A previously skipped edge cannot become feasible after more choices, since such a continuation would have proved it feasible earlier. No future member is reserved.

Under a fixed graph with permanent removal, enough batches and no other changes, this rule attains the original maximum by construction. The measurement of interest is the cost in delays and the loss of that advantage when assumptions break. Ordering by the waits on each edge also differs from optimizing the entire set of people by rank. With AC, AD, BC and DE in alphabetical wait order, AC plus DE is feasible, yet AD plus BC includes B sooner.

### Exact weights under a cap

For a scalable independent reference, add `|V| − 2k` artificial vertices. Connect each to every original vertex at weight zero, with no edges between artificial vertices. A perfect matching leaves exactly `2k` original vertices paired with each other. Every size-`k` solution extends to such a perfect matching with the same weight. This is the construction in [Krumke et al., Lemma 3](https://webdoc.sub.gwdg.de/ebook/e/2003/zib_3/reports/ZR-02-24.pdf#page=4). With [NetworkX weighted blossom](https://networkx.org/documentation/stable/reference/algorithms/generated/networkx.algorithms.matching.max_weight_matching.html) use integer weights and maximum cardinality first, assert a perfect solution, then discard artificial edges.

The [implemented reference](../../../scripts/matching-research/allocator.ts) uses exact branch and bound for up to five pairs, avoiding a new solver dependency. With weights sorted in descending order, the sum of the next required weights ignoring collisions bounds any completion from above. The solver prunes only if no improvement is possible. It fails explicitly at its search limit. For larger pools, compare weighted blossom with this small oracle before replacing it. Additional cross-batch constraints may warrant a binary optimization model.

## What changes over time

[Akbarpour, Li and Oveis Gharan](https://www.journals.uchicago.edu/doi/10.1086/704761) show why information about imminent departures alters the value of waiting. [Ashlagi, Nikzad and Strack](https://academic.oup.com/restud/article-abstract/90/3/1084/6653316) find that in their large imbalanced exchange model greedy matching can reduce waits. The models differ in compatibility, arrivals, information and size. Neither supplies a universal batching rule for a small DC dating service.

A separate lesson from [Rios, Saban and Zheng](https://iriosu.github.io/assets/pdf/msom.2022.1107.pdf) is that a match changes subsequent behavior. In Shero it also changes availability directly through the occupied slot. Test changes to the same member's future options, using fresh approvals every round. A service can protect options while still offering a suitable pair immediately. Delaying all introductions to build a larger pool is a separate intervention.
