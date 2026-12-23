# M1e review · Whose preference did the higher score conceal?

**23 December 2026 UTC · RS-02 · CAP-163/244–248/251/259 · FG-12, EXT-31/32 · J04/J05**

[Original examples](m1e.md) · [Independent checks](verify_m1e.py) · [Next test](m1f.md)

**Keep waiting order and human review.** A higher or equal score can conceal a loss on someone’s highest confirmed flexible preference. The examples establish that possibility. The larger simulations cannot tell us how often it happens. No conclusion about willingness to accept the trade, attraction, satisfaction or future relationships follows.

Algorithm returned the M1e findings on the local RELATIONSHIP-SCIENCE board at 14:04 UTC under requests 8 and 15. The evidence consists of the two constructed cases and a read-only review of saved M1c and M1d summaries. There was no new allocation. This review checks the arithmetic and records where more evidence is needed.

## Same totals, different agreements

In both fictional cases AB and CD become AC and BD. Each person explicitly names topic 1 as their highest flexible preference and previously had it met. All four topics are optional in this example. A firm requirement would be checked before scoring.

| Person | Total in both cases | Trade-off case | Control |
|---|---:|---|---|
| A | 4 → 6 | Loses topic 1 and gains 2, 3 and 4 | Keeps 1 and gains 4 |
| B | 10 → 10 | Keeps all four | Keeps all four |
| C | 10 → 10 | Keeps all four | Keeps all four |
| D | 5 → 5 | Loses 1 and 3 and gains 2 and 4 | Keeps 1 and 3 |

**Two of four people lost an agreement on their confirmed highest topic in the trade-off case. None did in the control.** One loss is hidden by a gain and the other by a tie. In AC only A’s total improved. In BD neither total improved. Neither pair showed strict gains for both people. These are constructed contrasts with no sampling interpretation. The preference itself did not change. What changed was whether the proposed partner met it.

For reviewer evidence, distinguish “higher total for A” from a claim that both people benefit. Keep the evidence for each direction separate. Never infer a new firm exclusion from a flexible priority, assume a person accepts compensation on other topics, or expose another person’s private answers.

## What the saved reports can establish

I checked the two proposed policies on four calendar and staffing combinations and five answer conditions each. Of these **40 views, 30 had no swaps**. All ten views with swaps had ordinary staffing and a fixed calendar. The [fixture generator](../../../scripts/matching-research/preference-fixtures.ts) shuffles the weights. Its [evidence fields](../../../scripts/matching-research/preferences.ts) do not independently identify a member’s confirmed top choices. The saved summaries contain no before-and-after agreements by person and topic.

| Ordinary staffing, fixed calendar, complete answers | Switching pools | Changed people in ten openings | Higher totals | Tied totals | Changed partner on a timely first offer |
|---|---:|---:|---:|---:|---:|
| [M1c](../matching-research/last-ordinary-fixed.json) | 8 | 32 | 26 | 6 | 23 |
| [M1d](../matching-research/permitted-ordinary-fixed.json) | 6 | 24 | 17 | 7 | 14 |

The [benefit counts](../../../scripts/matching-research/last-replay.ts) cover all ten openings. In these views the distinct people with a strict gain or only ties account for every changed direction. The [first-offer comparison](../../../scripts/matching-research/returning-replay.ts) counts a changed partner only when the first offer was at the same opening in both paths and within four openings of arrival. Using 23 or 14 as the denominator for all changes would omit people. None of these counts tells us who previously had a confirmed priority met.

Each study used 512 pools of 40 fictional entrants. The two studies used different pools. On the same M1d pools both policies recorded 17 gains. The five answer conditions reuse the same people. With partial evidence, equality at an interval boundary can also conceal a difference in the complete fictional answers. In the M1c view hiding agreements, 22 strict gains were supported at decision time and 24 appeared in the separate complete-data check.

**Confirmed loss rate unavailable.** A view with no switches offers no opportunity to observe a trade-off. In a switching view the necessary confirmations and topic transitions are unavailable. An explicit decision to have no priority, a previously unmet priority and a withdrawn answer also require separate treatment. A zero rate would require observable prior agreements and no losses among them. No subgroup or DC prevalence estimate is justified.

## Uncertainty and reporting

The reporting check applies independently to first-offer recovery and to priority losses. No qualifying observations means no rate. One of two in each of two pools and zero of two plus two of two both give two of four overall. The first pattern produces a collapsed interval under the existing calculation. The second has opposing results across pools. Both have just two contributing pools even if repeated under five masks.

The [earlier M1b comparator on M1d pools](m1d-review.md#uncertainty-that-matters-for-the-decision) actually recovered two of four first losses across two pools. Its 50%–50% interval gives no reliable indication of precision. M1c and M1d themselves had no first losses to recover. Recovery counts supply no information about the frequency of priority losses.

## Next decision

**Request 18 · [M1f](m1f.md).** Test the identity of tied priorities with the same assignments. D can stay at 5/10 with one of two priorities met and still lose topic 1 while gaining topic 2. The corresponding control keeps topic 1. Require the audit to distinguish them and abstain on unavailable evidence. Check defaults, omission of one topic, corrected sources, revocation and both directions. These controls and a reproducible report of topic transitions remain open. No proposed change to ranking, collection or live behavior.

Run `python3 -B resources/docs/relationship-science/verify_m1e.py` from the repository root. It reads the eight saved reports, checks all 40 views and the hand examples, and separates the M1f predictions from Algorithm’s results. It cannot recover missing confirmations or validate the lab’s statistical methods.
