# How to score an introduction from both sides

We [compared four ways to combine synthetic directional utilities](experiment.md#results) and then [replaced random edge scores with confirmed fictional preferences](personalized.md). The second experiment isolates the contribution of personal priorities and tests missing answers.

## What the evidence supports

The two questions are different. Would each person welcome this introduction? If so, who else would lose their only opportunity if these two are paired now?

### Estimating interest in both directions

| Study | What the authors measured | Implication for Shero |
|---|---|---|
| [Pizzato et al., RECON, RecSys 2010](https://doi.org/10.1145/1864708.1864747) | They inferred preferences from past contacts, then combined the two directional fits with a harmonic mean. Adding reciprocity improved positive replies among historically observed contacts in the top recommendations. [Section 4](https://www.researchgate.net/publication/221140972_RECON_A_reciprocal_recommender_for_online_dating) gives different top-ten figures from the abstract. | Borrow the aggregation rule. Use fictional, explicit preferences and leave message histories out. Positive replies alone tell us little about a first meeting. |
| [Akehurst et al., CCR, IJCAI 2011, §§5–6](https://ijcai.org/proceedings/2011/367) | They borrowed interactions from people with similar profiles. For users who sent at least two expressions of interest, top-ten success averaged 69.26% with nearest neighbors and 35.19% with random neighbors. Only observed interactions counted. | This can help a new member entering a mature platform. A new community with no comparable histories still has a cold start. |
| [Xia et al., 2015](https://arxiv.org/abs/1501.06247) and [Neve & Palomares, RecSys 2019](https://doi.org/10.1145/3298689.3347026) | Xia et al. use overlaps in incoming and outgoing contacts. Neve and Palomares learn latent factors and show that the rule for combining the scores affects the result. | Test the combination rule independently of the model. Sparse, one-at-a-time introductions limit repeated observations for collaborative filtering. |
| [Ramanathan et al., Tapple, AAAI 2021, Table 1](https://cdn.aaai.org/ojs/17807/17807-13-21301-1-2-20210518.pdf) | Directional models improved offline match recall by 16.9% relative to learning only from past matches. The first online version improved likes with little change in conversion from likes to mutual likes. Conversion improved after reranking. | Measure the effect of scoring and allocation separately. Avoid the study's assumptions of two disjoint gender groups and a common encoding for dislikes and unknowns. |
| [Luo et al., DCRS, 2022](https://doi.org/10.1007/s00521-021-06749-2) | The model uses neighboring interactions and contrastive learning to distinguish reciprocal from nonreciprocal relationships on two datasets. | Defer graph models. The pilot lacks a dense history, and the model's attractiveness objective conflicts with Shero's boundaries. |

### Allocating scarce opportunities

| Study | Evidence and limits | Testable implication |
|---|---|---|
| [Chen, Hsieh & Lin, 2023, §3.4](https://onlinelibrary.wiley.com/doi/full/10.1111/iere.12631) | A randomized field experiment in Taiwan combined predicted preferences with a Choo–Siow scarcity adjustment. Recommendation counts were less concentrated (Gini 0.60 vs 0.75 for regression alone) and more pairs exchanged likes. Redistribution occurred mainly among already frequently recommended people. | Measure people left unserved and the longest waits alongside any aggregate inequality metric. |
| [Rios, Saban & Zheng, 2022 online publication](https://iriosu.github.io/assets/pdf/msom.2022.1107.pdf) | Recent matches reduced subsequent likes. Two field tests of daily profile selection reported at least 27% more mutual matches than the partner's algorithm on a service showing three to nine profiles daily. | Simulate multiple rounds including occupied slots, expiries and returns. Shero offers one introduction at a time, so the reported lift cannot be imported. |
| [Tomita, MODE, RecSys 2026, §4](https://arxiv.org/html/2608.01731v1) | The method revises each user's list given the other lists, accounting for competition for attention. The real-data evaluation estimated preferences from dating activity and ran 100 simulations. | Audit individual cost when an allocator spreads opportunities. MODE optimizes expected matches in ranked lists. Shero needs a feasible set of disjoint pairs. |

## A diagnostic that distinguishes the objectives

Suppose A can meet B or C. Each directional score represents how well the other person's confirmed attributes satisfy an explicitly stated soft preference. A person who plans early may be happy with either style. A description of one's own behavior alone supplies no preference about a partner.

| Pair | A's fit x | Other person's fit y | Mean | Harmonic mean | Minimum | Product |
|---|---:|---:|---:|---:|---:|---:|
| A–B | 0.95 | 0.35 | 0.65 | 0.512 | 0.35 | 0.3325 |
| A–C | 0.60 | 0.60 | 0.60 | 0.600 | 0.60 | 0.3600 |

The arithmetic mean favors A–B. All three other rules favor A–C. The harmonic mean is `2xy/(x+y)`, defined as zero for two zeros. The minimum ignores gains to the stronger side. The product is a utility heuristic here. Interpreting it as the chance of two yeses would require calibrated marginal probabilities and conditional independence. Even with calibrated marginals of 0.60 each, the joint probability can range from 0.20 to 0.60.

**Run a second case.** Add D whose only option is C. Choosing A–C now strands both B and D. A–B plus C–D covers everyone if both pairs meet the suitability standard and two slots are available. Repeat with C–D withdrawn. An allocator should never restore that edge to meet a coverage target.

For an optional field with unknown fit, record the missing evidence separately. Test a fallback to the existing wait policy when directional scores are unavailable. Check whether omitting a voluntary answer systematically delays service. A missing **requirement** still holds the pair. [Current eligibility](../../../packages/domain/candidates.ts) can return an eligible pair without publishable cards. [Reviewer selection](../../../packages/db/pairing.ts) also checks exclusions, slots and evidence. Do not score an eligible-only graph as though all of its edges could be released.

## A concrete proposal for fictional preferences

For each voluntary topic, record A's acceptable partner choices, importance and permission separately from A's description of themselves. Compare those choices with B's confirmed, match-enabled answer. Never infer a desired partner trait from a self-description. Score both directions independently.

For example, A gives weight 3 to agreeing on plans early and weight 1 to spending weekends outdoors. B confirms early planning and prefers indoor weekends. With exact agreement worth 1 and disagreement 0, A's directional fit is 3/4. If B's weekend answer is missing, the known topics have 3/3 agreement but cover only 3/4 of the requested weight. Keep the possible full fit as an interval from 3/4 to 1. Never rank that as a known perfect fit.

In general let W be the sum of positive weights, M the weight confirmed to match and U the weight with missing evidence. The fit lies in [M/W, (M+U)/W] under this binary rule. If W is zero, abstain from scoring. All four combination rules above are monotone on nonnegative inputs, so combining each direction's lower bounds and then its upper bounds gives an interval for the pair.

For a conservative test, first restrict the set to edges that preserve the required capacity. Among scored edges, remove a choice from consideration for this step only if another choice's lower bound exceeds its upper bound. Keep unscored choices in contention. Pick the earliest wait among the remaining options and repeat on the new graph. A comparison that breaks ties by wait whenever intervals overlap can create cycles if used directly as a sort function. Check sensitivity to skipped topics before considering broader use.

## When learning becomes worth testing

1. **Start with a joint baseline.** After the [P3-01 approval and permission checks](../Shero_Technical_Blueprint.md#p3-01-outcome-trained-matching), compare a regularized logistic model of two yeses on resolved offers against two directional models. Use symmetric inputs such as the smaller and larger fit and check that swapping identities leaves the joint score unchanged. Fit later stages separately on their eligible observations. Evaluate later cohorts and unseen members.
2. **Audit the labels.** [Yang et al., KDD 2024, §§5.4–6.1](https://arxiv.org/html/2408.09748v1) define dating success as mutual ratings of at least eight, use a random split and treat duplicate two-way recommendations as wasteful. Shero deliberately offers the same introduction to both people. Compare [28-day reach, paired feedback and actual second dates](../Shero_Product_Roadmap.md#6-how-we-will-know-whether-shero-works).
3. **Check who could have been observed.** [Kawamura et al., CFRR, 2025, §4.1](https://arxiv.org/html/2508.01867v1) weight examples by inverse exposure probability. Their evidence covers simulations, coauthorship and trust networks, with sampled nonlinks as negatives. Leave unseen pairs and silence unlabeled. A policy that never offers an alternative supplies no outcome evidence for it.
4. **Test the explanation separately.** [Kleinerman et al., RecSys 2018](https://arxiv.org/abs/1807.01227) found that explaining both sides helped when accepting was costly and hurt when the cost was negligible. Hold the pair fixed in fictional comprehension tests. Check whether each reader can identify a supported shared reason and an uncertainty without seeing the other person's private criteria or a numerical score.
