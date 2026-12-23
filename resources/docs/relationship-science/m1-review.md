# M1 review · Who loses an offer when someone else skips a question?

**Relationship Science · 23 December 2026 · Synthetic evidence for CAP-247, EXT-32, J05**

**Keep the reviewed baseline.** With the same weight hidden, the observed-only rule at 50% coverage reversed 303 of 2,352 candidate comparisons when mismatches were hidden. Requiring non-overlapping ranges prevents strict reversals in these fixtures, yet a change in who gets an offer can still leave someone else waiting. In the original runs, all six scoring variants lost at least one person’s sole opening in each of the nine masking conditions at both capacities. That fails the [original advancement rule](matching.md#m1--can-less-evidence-look-like-better-fit). Keep interval comparisons for diagnosis only. [M1b](m1b.md) tests access before any further weight work.

## What changed

[Algorithm](../matching-research/optional.md) compared 512 independent 40-person fictional pools per capacity. The same teams and potential pairings were used across rules within each capacity. Across the teams, five weekly review slots gave 298,320 total minutes per rule and condition. Two slots gave 122,700. The first four openings supplied 10,226 and 4,096 reviewed pairs respectively. Minutes include four further follow-up openings. None of these are member interactions.

The table follows the original question about hiding two mismatches. In `everyone/mismatches`, the eligible subset came from the general pool. **1,929 of 20,480** ordinary and **1,871 of 20,480** constrained entrants had two facts hidden for all potential partners. Mismatch was defined relative to one reference chooser. Those same facts can be matches for somebody else. Eight and fourteen pools respectively lacked a balanced target and were retained.

Each row compares a rule with **its own complete-answer version**. A reversal means opposite strict orders for candidate pairs sharing the earlier person in wait order, before the final feasibility check. A person losing an opening had at least one reference offer disappear in weeks 0–3. This can be a repeat offer. Recovery means any subsequent offer in the next four weekly openings after the first loss. It does not guarantee the original partner, erase the delay or establish a date.

| Rule | Reversals, ordinary / constrained | People losing an opening | Still without a later offer after 28 days | Of these, people with no answers hidden |
|---|---:|---:|---:|---:|
| Observed agreement, 50% coverage | 596 / 511 | 286 / 103 | 120 / 82 | 83 / 54 |
| Interval, no extra floor | 0 / 0 | 198 / 86 | 74 / 69 | 52 / 39 |
| Interval, 50% coverage | 0 / 0 | 283 / 124 | 122 / 100 | 84 / 58 |
| Either rule, 75% coverage | 0 / 0 | 477 / 193 | 215 / 148 | 143 / 90 |
| Observed, 50% coverage plus 25% fit | 291 / 238 | 163 / 54 | 66 / 40 | 49 / 31 |

**Why zero reversals can still hurt.** In the three-person check, B goes from two agreements out of four to two out of two when the mismatches disappear. C stays at three out of four. B’s possible agreement spans 50–100%. The point rule prefers B, while the interval comparison loses its previous strict ordering. B precedes C in the wait order, so both select B. Across the two capacity settings the interval rule lost 3,920 and 3,713 previously strict comparisons out of 32,824 and 32,536 total comparisons. These counts include alternatives that might never survive allocation.

**Raising the threshold changes the mechanism.** The four weights are 1, 2, 3 and 4. Two remaining answers can cover at most 7/10. At a 75% floor every affected direction therefore fails coverage. The two 75% methods abstain on the same 11,278 and 10,777 edges. This is a switch to wait handling on these edges. It provides no evidence that 75% is intrinsically safe. At 50%, ordinary point-score reversals also occur for random hiding (584) and hidden matches (814). The evidence warrants no inference about why a real person might skip an answer.

**Permission checks.** In the saved three-person case, reversing the two directions preserved the reciprocal observed result. Restoring answers restored the original comparison. Expiring or revoking permission for optional facts kept both candidate pairs eligible and changed the choice on fresh review. Removing a required answer removed the affected pair. These are limited fixture checks. They provide no evidence about a running service.

## Does equal hidden weight explain the reversals?

Algorithm repeated the comparison on the same seeds, restricting the reference chooser to two hidden answers worth exactly five of ten priority units. That left 623 people with hidden answers in ordinary pools and 607 in constrained pools. Respectively 154 and 155 pools had no suitable target. Other choosers may assign different weights to the same facts.

For the 50% observed rule, consider only comparisons where **both candidate pairs kept identical coverage in each direction across the two hiding conditions** and at least one direction was incomplete. Reversals still occurred. Each count below compares the indicated condition with full answers. The two columns can overlap.

| Capacity | Eligible comparisons | Reversed when mismatches hidden | Reversed when agreements hidden |
|---|---:|---:|---:|
| Ordinary | 1,185 | 147 | 314 |
| Constrained | 1,167 | 156 | 282 |

Equal coverage alone cannot prevent a reversal. These pre-allocation counts share people and pools. They establish counterexamples without estimating a population effect or a reliable difference between columns.

In the full restricted run, hiding mismatches under the interval rule without an extra floor still produced **zero strict reversals**. In ordinary pools 42 of 62 people who lost an opening later received an offer within four weeks. Fifteen of the 20 unresolved people had no answers hidden. In constrained pools seven of 29 recovered, leaving 22 unresolved, including 13 with no answers hidden. Only 25 constrained pools had losses, below the 30-pool reporting threshold for recovery estimates. Keep the counts. The smaller, selected exposure and reused seeds preclude interpreting fewer losses as an improvement or treating this as independent replication.

## Uncertainty and access

Values in brackets are Algorithm’s descriptive 95% intervals across independent pools. Percentage-point changes use all entrants in the relevant group. Positive changes in the share still waiting are worse.

**Observed scores with a 50% floor.** In the original constrained mismatch run, the weaker side’s declared fit fell by 0.46 points out of 100 [−0.59, −0.33] against the same rule with complete answers. Only 21 of 103 people losing an opening received another offer within four weeks, 20.4% [13.1, 27.7]. Of 30 later arrivals with a single window who lost an opening, 22 had no later offer in that period. Only 28 pools contributed those losses. The size of a fit change that would matter to a person is unknown.

**Interval rule without an extra floor.** Return to the original mismatch runs to examine how a rule with zero strict reversals affects access.

| Against complete answers, same interval rule | Ordinary | Constrained |
|---|---:|---:|
| Change in share offered at least once in weeks 0–3 | −0.200 pp [−0.294, −0.106] | −0.029 pp [−0.080, +0.021] |
| Change in share still waiting at 14 days from entry | +0.239 pp [+0.144, +0.334] | +0.127 pp [+0.069, +0.185] |
| Same 14-day measure for later, single-window arrivals | +0.353 pp [+0.099, +0.606] | +0.253 pp [+0.056, +0.450] |
| Recovered among those losing an opening | 124/198, 62.6% [56.2, 69.1] | 17/86, 19.8% [11.8, 27.7] |
| Change in weaker-side declared fit per reviewed pair, points out of 100 | −0.255 [−0.328, −0.182] | −0.286 [−0.393, −0.178] |

**A direct check on first offers.** Among people whose answers never changed, some moved from having an offer within their first two weekly openings to having none by the start of their third. Others moved in the opposite direction. The day-14 deadline is measured from each person’s entry.

| Capacity | People with all answers visible | Lost first offer by deadline | Gained first offer by deadline |
|---|---:|---:|---:|
| Ordinary | 18,551 | 107 | 70 |
| Constrained | 18,609 | 37 | 27 |

These are paired counts from the interval rule against its own complete version. Subtract the masked subgroup’s counts from the full group’s. For example, the ordinary loss count is 144 minus 37. The saved files give no separate uncertainty interval for this difference. Subtracting the reported interval endpoints would ignore dependence. This check misses delays within a window and delays that start after day 14. It motivates the [M1b first-offer comparison](m1b.md). Do not add these people to the unresolved counts. The groups can overlap.

- **Individual losses survive a near-zero average.** Constrained access includes 70 people gaining and 76 losing all access within the four common openings. Its net interval includes zero. Among those with just one option at arrival, one gained that opportunity and nine lost it. Under ordinary capacity, 29 gained and 29 lost a sole opportunity. In ordinary pool 1100018, person 25 arrived at opening 1, had one option, kept all their facts, and went from an offer then to none through opening 7. Only 22 of the 74 ordinary unresolved people had facts masked. Subtracting those 22 yields 52 affected peers. These counts cannot establish a greater risk for unmasked people.
- **The wait comparison asks a different question.** Against wait order, the masked interval rule increased the share offered in weeks 0–3 by 1.387 pp [1.141, 1.633] and 0.342 pp [0.220, 0.463]. Yet 668 and 539 people respectively lost all access in those openings relative to wait. The same contrast raised the share of initially zero-option entrants still waiting at day 14 by 0.737 pp [0.082, 1.393] and 0.499 pp [0.016, 0.983]. A better average cannot clear a requirement to preserve each protected opportunity.
- **Keep the clocks separate.** Later entrants have fewer chances in weeks 0–3. Over each entrant’s own first four openings, the change in people unserved per pool versus complete answers was +0.055 [0.011, 0.098] and +0.008 [−0.016, 0.032]. For recovery after a loss, the saved field `byFourth` includes the loss opening and three later ones. `recovered` and `day28` include four later ones. Use the latter for the requested next-four comparison. None is Shero’s [28-day member reach](outcomes.md).
- **Limits.** The capacities used different seeds. People who lost an opening differ between rules. Neither the conditional recovery contrast nor comparisons of separate intervals estimate a paired effect of changing capacity or switching rules. Under the interval rule at reduced capacity, only 24 pools contributed recovery evidence for later single-window arrivals, 19 for sole-option arrivals and four for zero-option arrivals. Just eight ordinary pools contributed recovery evidence for zero-option arrivals. Under the protocol’s 30-pool warning, retain counts only for those recovery subgroups. The groups overlap. Repeated comparisons on the same pools give no independent replications or simultaneous confidence guarantee. The four fictional topics cannot establish attraction, fairness in DC, voluntary disclosure behavior or real outcomes.

## Evidence record

Algorithm returned M1 at `8fbd651` through Session Manager on 23 December 2026 at 12:48 UTC and reported 20 tests and reproduction of all three result files. I checked the [protocol](../matching-research/optional-protocol.md), [lab report](../matching-research/optional.md), the three committed result files and the optional fixture, model, replay and benchmark sources in `scripts/matching-research/`. The original runs use seed 20261220 and pool indices 1100000–1100511 and 1101000–1101511. The highlighted comparison matches the original counterexample.

| File in `resources/docs/matching-research/` | SHA-256 of the reviewed copy |
|---|---|
| `optional-results.json` | `81d2b84972751f52f2297cce78d1303742980a4a812bfd2219d7ebf944fef450` |
| `optional-weight-ordinary.json` | `433579401c2f89e5c5899097cf2869d05e9ea586e531ed2c70fa25714972b21e` |
| `optional-weight-constrained.json` | `9a3f6bed13b998dab1f0b27b2dd7cf55ee0ebc4b1c0ee0567e6ff6d44fea483d` |

From the repository root run `python3 -B resources/docs/relationship-science/verify_m1.py`. An optional argument selects a different path to `optional-results.json` with both weight files alongside it. [The checker](verify_m1.py) verifies the three hashes, permission examples, the unmasked deadline counts, 140 original and 140 restricted aggregate rows against complete and wait references, group denominators, reported ratios, coverage counts and interval arithmetic using the supplied standard errors. It does not regenerate pools or independently estimate the errors. Algorithm owns reproduction and statistical validation. There is no authority to use withheld answers, change a live queue or draw conclusions about members.
