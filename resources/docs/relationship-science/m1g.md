# M1g · Does the comparison change when the evidence changes?

**Proposed for Algorithm after [M1f](m1f.md) · 23 December 2026 UTC · Synthetic only**

RS-01/02 · CAP-019/021/082/084/163/245–248/251/259 · P0-04/05, FG-12, EXT-31/32 · J04/J05/J06. Refer to [the matching contract](../Shero_Technical_Blueprint.md#rs-02--reciprocal-fit-and-opportunity) and [acceptance cases](../Shero_Acceptance_Tests.md#rs-02--matching-and-access).

**Question.** Can the audit distinguish a different partner from a changed preference or a withdrawn answer? A cached comparison can attribute a change to the wrong cause. A single fact can also support claims about two different people. Test both problems on the existing four fictional people. Reuse any M1f coverage and report only the additional evidence needed.

## 1 · Compare both partners using the same version

Use the [M1e trade-off answers](m1e.md#two-cases-with-identical-totals), the M1f weights and confirmed tie for D. Keep CD under wait and BD under the alternative. Each of the following is a separate, fully authorized synthetic example. In the second version D explicitly corrects the answers accepted on topics 1 and 2. D’s top topics, their weights and the partner facts stay fixed.

| Version of D’s request | D accepts on topics 1–4 | D with C | D with B | Correct statement within this version |
|---|---|---|---|---|
| 1 | N N Y Tue | 5/10, top 1 met | 5/10, top 2 met | Loses 1, gains 2 |
| 2 | Y Y Y Tue | 5/10, top 2 met | 5/10, top 1 met | Loses 2, gains 1 |

Comparing C under version 1 with B under version 2 would falsely suggest topic 1 stayed matched. Comparing C with C across revisions would suggest a partner trade-off even though the partner did not change. These two invalid comparisons are negative controls. Reject a mixed version before reading outdated values. Invalidate the old preview, then compare both options from the same current authorized evidence or return unavailable. No history of superseded answers is needed.

## 2 · Follow one answer through both pairings

In the fully authorized version 1 example there are five confirmed person-topic comparisons. A, B and C each selected topic 1. D selected 1 and 2 together. Wait pairs are AB and CD, and the proposed pairs are AC and BD. Run the following branches independently. A person’s own answer and what they want in a partner have independent matching grants in this fixture. Keep unrelated permissions valid.

| Change before a fresh comparison | A, topic 1 | B, topic 1 | C, topic 1 | D, topic 1 | D, topic 2 |
|---|---|---|---|---|---|
| All permitted | Lost | Kept | Kept | Lost | Gained |
| Withdraw use of B’s own answer on topic 1 across both pairings | Unknown before | Kept | Kept | Unknown after | Gained |
| Instead withdraw only B’s request for topic 1 in a partner | Lost | Unavailable | Kept | Lost | Gained |

The second row affects A’s **wait** comparison and D’s **alternative**. Two agreements are observably kept and D has one observable gain. Neither a loss nor retention can be asserted on the two incomplete comparisons. Report that missing evidence even if the observable subset has zero losses. In the third row B has withdrawn one request. Do not infer that B chose no priorities, that B’s own answer changed or that A’s or D’s preference disappeared.

## 3 · Test stale results and uncertainty

- Compare a fresh evaluation with a preview started before correction or withdrawal and completed afterward. Replay late completion, retry, expiry at the boundary and a separately authorized new version with the same visible answers. A new grant cannot revive a stale result. Use guarded fictional values to detect prohibited reads. Check outputs and counts for both affected directions, including after reversing comparison order.
- Require identical permitted results when an unavailable value is absent or replaced by a value that must never be read. If a whole direction is missing, withhold reciprocal scoring. If a required answer becomes unavailable, hold the affected pair under the existing rule. Compare audit off and on **within the same permission state**. The withdrawal itself may legitimately change what the underlying policy permits.
- Return a reproducible result table with current and rejected versions, known and unknown transitions, previously met topics with observable follow-up, unique people with any loss, any gain and both, and any stale output or prohibited read. Separate losing everything previously matched from having nothing matched now. No rate when its denominator is unavailable. These are constructed cases. Reporting more masks or event orders does not add independent pools.
- Fail on any invented or missed observable transition, stale claim, use of a withdrawn value, unsupported reciprocal conclusion or decision difference caused by the audit. Verify partners, timing, sole options, recovery and reviewer time where a replay supports those measures. Mark untested measures unavailable. Preserve waiting order and human review. No new data collection, storage, weighting or presentation decision.

[Check the static examples](verify_m1f.py) with `python3 -B resources/docs/relationship-science/verify_m1f.py`. Algorithm owns the independent implementation and validation.
