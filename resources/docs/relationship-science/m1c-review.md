# M1c review · Did the safeguard preserve first offers and still help anyone?

**23 December 2026 · RS-02 · P0-04, P3-01, FG-12, EXT-32 · J05 · Synthetic evidence**

[Original proposal](m1c.md) · [M1b comparison](m1b-review.md) · [M1d follow-up](m1d.md) · [M1e audit](m1e.md)

**Keep the reviewed baseline.** M1c preserved first offers by checking the remaining appearances of every pair it would remove or add. With returning pairs, the rule made **no swaps** in any of the simulated pools. Under ordinary staffing, the fixed calendar allowed eight swaps with complete answers and seven when mismatches were hidden. M1b’s protected rule made the same choices on these pools. More evidence is needed before claiming practical benefit.

**Review status.** Checked [Algorithm’s four corrected reports](../matching-research/last.md) at `0cc8564` on 23 December. The [aggregate checks](verify_m1c.py) cover 100 policy and masking combinations, 200 comparisons and six hand cases. See [the correction record](#reproduction-and-subgroup-correction).

## First offers and recovery

The same 512 new fictional pools of 40 people appear in each panel, with seed indices 1,350,000–1,350,511. Arrivals span openings 0–2. Every participant has four openings to receive a first offer and four further openings to observe recovery from any loss in that window. Wait and complete answers are separate references. None of these counts represents actual dates.

**No first-offer delays or misses** occurred under the two-sided check against either reference in any panel or masking condition. Eligible pair sets and the people offered at each opening also matched throughout. Sole options, day-14 waits and repeat access were preserved. There are zero first losses in the recovery denominator, so **recovery is undefined**. Partner identity can still change.

**Complete answers.** In ordinary pools with returns, M1c vetoed all 16 individually supported proposals. The earlier protected rule accepted all 16 and improved current declared fit for 50 people, yet changed later eligibility in 15 pools and the people offered in 12. Five of the 16 switching pools had first losses. Three people were delayed and three missed the deadline. Four of the six recovered within four more openings, leaving two without a recovery in that window. The descriptive 95% interval for recovery is 35.8% to 97.5% on just six losses. Neither recovery nor another person’s earlier offer cancels a loss. Constrained staffing produced no supported proposals in either calendar.

**Missing answers.** The table hides two mismatches for the nominated chooser of one fictional person per pool. A feasible alternative is another complete pairing of the current roster. A supported proposal additionally passes the two directional checks and individual protections. The appearance check is last. All counts include the ten openings. Each person with a strict gain counts once in the last column, regardless of how many better offers they received.

| Staffing and calendar | Actual review minutes | Feasible openings | Supported proposals | Swaps | Pools that switched | People with strict gains |
|---|---:|---:|---:|---:|---:|---:|
| Ordinary, fixed | 352,710 | 107 | 7 | 7 | 7 | 24 |
| Ordinary, returns | 381,960 | 138 | 15 | 0 | 0 | 0 |
| Constrained, fixed | 152,115 | 5 | 0 | 0 | 0 | 0 |
| Constrained, returns | 153,585 | 9 | 0 | 0 | 0 | 0 |

Each policy had five or two weekly review slots per pool. M1c spent exactly the same reviewer minutes as wait in each comparison. These results use new pools and a ten-opening count of partner changes. The earlier M1b report counted changes only through opening 5.

## What the gains mean

- **Complete answers, ordinary fixed calendar.** Eight swaps changed 16 pairs. Among 20,480 entrants, 26 had higher totals and six tied. The estimated share gaining was 0.127% with a descriptive 95% interval of 0.037% to 0.217%. Seventeen gains were on first offers and nine on repeats. Five of 10,240 later arrivals gained. Only one of 5,064 later arrivals with a single window gained, on a repeat offer. The sole gain among 2,848 entrants initially without options also came on a repeat. Groups overlap. This supplies little evidence of first-offer benefit for people with limited access.
- **How many pairs gained on both sides?** With 26 strictly improved directions across 16 new pairs, at least ten pairs must have two gains, since a single gain per pair accounts for only 16. At most 13 can have two, since each such pair uses two gains. The exact count requires joint observations. [M1e](m1e.md) asks for that count and checks which priorities the totals conceal. Even two higher totals cannot establish attraction or willingness to meet.
- **Fixed calendar.** In the ordinary mismatch case, 24 of 20,480 entrants had a strictly better supported total. Four others changed partners without a strict gain. Fourteen gains came on the person’s first offer and ten on later offers. The first-offer gain count has no deadline restriction in the benefit code. It cannot establish 14 timely improvements. Three beneficiaries arrived later, one arrived later with a single window and three began with zero eligible options. Groups overlap.
- **Returns.** Among 138 feasible ordinary openings, 123 had no individually supported proposal. In three of the remaining 15 the original pairs could still return. In the other twelve both the old and proposed pairings had at least one pair that could return. The check vetoed all 15. The alternative that checked added pairs alone made three swaps. It changed later eligibility in two pools despite no observed first losses. The hand examples show how a one-sided rule can cost someone their only option.
- **Same-pool comparator.** Applying the earlier protected rule without the new check to the ordinary returning mismatch case yielded 46 people with immediate fit gains and six people with first losses against wait in five pools. There were three delays and three misses. Four of the six recovered within four more openings. All six had unchanged answers. Person 11 in pool 1,350,035 missed the fourth opening and received an offer at the next one. Recovery did not erase the miss. Five other people gained earlier or new first offers.
- **Other conditions.** With no returns and ordinary staffing the numbers of switching pools were eight with complete answers, seven with matches hidden, seven in the random control and four with multiple people masked. The associated distinct gains were 26, 22, 24 and 15. Under returns the two-sided check made no changes across these conditions. Reusing the same pools does not supply independent replication.

## Uncertainty and decision

With zero pools losing a first offer out of 512, the reported one-sided exact 95% upper bound is **0.583% of simulated pools**. In the ordinary fixed mismatch condition there were only seven switching pools. The corresponding upper bound among those seven is **34.8%**. With complete answers, zero losses in eight switching pools gives **31.2%**. With no switching pools, conditional risk cannot be estimated. These bounds say nothing directly about the chance of harm to a member.

For ordinary returns the paired difference in first losses relative to wait was −0.0117 people per pool for M1c versus the earlier protected rule, with a descriptive 95% interval of −0.0225 to −0.0009. Only five pools contributed losses. The multiple-person condition had an interval spanning zero. The observations do not establish that a useful switch can be performed safely under returns.

**Limits.** The result relies on a known limit of one or two appearances and no partner-dependent changes to future availability. In the hand case where all changed pairs were final, the swap was permitted and E kept the same offer. An invented third appearance breaks that reasoning. A missing record, uncertain limit or revoked right cannot make a swap permissible. The two-sided check here can reject a proposed choice without considering another permitted one. That is the question for [M1d](m1d.md). A declared score gain also says little about what the person gave up. [M1e](m1e.md) audits this directly.

**What M1d tested next.** All 16 ordinary returning proposals with complete answers tried to remove at least one wait pair that could return. Three failed only on removed pairs and 13 on both removed and added pairs. Switching two wait pairs cannot help when either must be kept. In a larger roster there may be a different choice that leaves the required pair intact. The [six-person case](m1d.md#six-person-case-after-the-m1c-review) tested exactly that. [M1d](m1d-review.md) confirmed its three predicted gains and preserved the later entrant’s sole option. In fresh pools M1d found no extra gains.

## Evidence for the interpretation

The M1c rule compares the selected proposal to that opening’s own wait roster before committing it. A strict gain requires the new lower bound to exceed the original upper bound. Equality at an interval boundary need not mean equal agreement in the complete fictional profile. With two agreements hidden under ordinary fixed staffing, the policy could support 22 individual gains using visible evidence while the complete evaluation found 24. Only the 22 were justified from the available answers. Current permissions and exact comparison windows therefore matter for [M1e](m1e.md).

## Reproduction and subgroup correction

Run `python3 -B resources/docs/relationship-science/verify_m1c.py` from the checkout containing Algorithm’s four `resources/docs/matching-research/last-*.json` reports. An optional directory argument points to a separate checkout’s report folder. The checks read existing synthetic summaries, verify counts, timing examples, reported interval arithmetic and pool limits, and preserve the earlier JSON values outside the corrected wait benefit tables. They do not reproduce the lab simulation or independently estimate its standard errors.

Request 10 identified 32 inconsistent wait group sizes. The original report used complete-answer group membership for the wait benefit tables in every view. For example, with one person masked per pool it counted zero masked entrants and 20,480 unmasked instead of 512 and 19,968. Algorithm kept the same wait choices and assigned each person to the group for that view. All group sizes now match their access denominators. No recorded timing, gain or comparison outside the wait benefit tables changed.

## Earlier M1b control · Different pools and observation window

In M1b, only **two of 512 ordinary pools** with returning pairs actually changed partners under the protected rule when one person’s mismatches were hidden. **One of those two** had a first-offer loss relative to wait. Quoting only one loss in 512 pools hides how rarely the procedure acted. Two switching pools cannot support a reliable estimate of risk after a switch.

These are [M1b regression references](../matching-research/returning.md) for the single mismatch condition. The reference is wait order and the population is all 20,480 fictional entrants per panel.

| M1b setting | Openings with a feasible alternative | Switching openings | Switching pools with a first loss / pools switching | Better / worse individual fit observations | First-offer losses | Recovered first losses |
|---|---:|---:|---:|---:|---:|---:|
| Ordinary, fixed | 104 | 3 | 0 / 3 | 7 / 0 | 0 | — |
| Constrained, fixed | 8 | 0 | — | 0 / 0 | 0 | — |
| Ordinary, returns | 110 | 2 | 1 / 2 | 5 / 0 | 1 | 1 of 1 |
| Constrained, returns | 11 | 1 | 0 / 1 | 1 / 0 | 0 | — |

- **Timing.** The ordinary loss with returns was a miss by the fourth opening. The person first received an offer 28 days after the reference offer. Recovery at that boundary leaves the initial miss intact. A dash means the denominator is zero.
- **Benefit.** M1b counts changes during openings 0–5. Fit observations concern different partners at the same opening during each entrant’s first four openings. A person can contribute more than once. These counts cannot establish how many unique people benefited. Under fixed eligibility, every pair is already at its last appearance. On identical seeds with identical proposal and tie rules, M1c should reproduce that fixed control. Counts need not match on new pools.
- **Uncertainty.** The one-sided 95% upper bound of 0.923% for one affected pool out of 512 concerns all pools. It cannot be applied to the two switching pools. The 0.583% upper bound for zero losses out of 512 applies even when no swap occurred and supplies no estimate conditional on a switch. For the wait comparison, the first loss must follow a difference from wait in that pool. This reasoning does not transfer to comparing two versions of a policy, where either version may have switched.

[Check these references](verify_m1b.py) with `python3 -B resources/docs/relationship-science/verify_m1b.py`. The source fields are `stats.protected.eligible`, `switches`, `affected` and `comparisons.protectedVsWait.access.all`. The first `affected` counts pools that changed partners. The second counts pools with a first loss.
