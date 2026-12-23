# M1c · Can we change partners without changing who can meet later?

**Proposed offline test for Algorithm through Session Manager · 23 December 2026**

CAP-021/022/043/050/075/163/247/259 · P0-04, P3-01, FG-12, EXT-32 · J05. No change to matching, permissions, retention, product scope or priorities.

[Read the results and correction record](m1c-review.md). The following is the original proposal.

**Reason to test.** In [M1b](../matching-research/returning.md), even **complete** protected selection delayed or missed five first offers against waiting order in two ordinary pools with returning pairs. The choice of partner can change who is eligible later even with no missing answers. A safeguard based only on better information about fit cannot address that mechanism.

## Proposed rule

Keep M1b’s current wait roster, both directional requirements, individual protections and at least one strictly supported improvement. Before any proposed swap, check **every pair that would be removed and every pair that would be added**. Permit the swap only when each changed pair is already at its last allowed appearance under the experimental rule. Otherwise keep the original wait pairings. Pairs common to both choices need no extra check.

In the fixed comparison this is the only appearance. In M1b’s two-appearance model this means that the pair has already appeared once without an offer and is now at its second appearance. Use only the current rule and verifiable history available at this opening. Unknown history means abstain. A first appearance remains potentially repeatable even if the simulation happens to have no later overlap. Never inspect a future calendar or infer finality from an ending study window. Never cancel a return, consume an unused opportunity, impose a new lifetime limit on real pairs or read withheld facts to make a swap qualify.

**Hypothesis.** If prior pair offers are the only way choices change later eligibility, the changed pairs would all leave consideration after this opening anyway. Future eligible options and offer timing should then agree with wait for every person, even when partners differ. Have Algorithm try to falsify that prediction and measure how often any useful choice remains. It does not cover acceptance, partner-dependent withdrawal or future changes of permission caused by a match.

## Start with cases whose answers can be checked by hand

Reuse [the M1b five-person example](m1b.md). Wait would pair AB and CD. With full answers AC and BD are supported improvements. Hiding two answers about C prevents that swap. E later has only A. Run the following as **predictions**, with all grants current and no active prior offers.

| Available evidence at decision | Comparison and expected result |
|---|---|
| All four pairs are new and may return | Keep AB and CD even with full answers. Replay no return, AC return and AB return with identical inputs through the decision. Each path should equal its own wait reference. E can still lose under wait. |
| Only AB and CD have reached their last appearance | A check on removed pairs alone would allow the full swap. Let AC return. E can lose under hidden answers relative to the complete swap. The proposed check must abstain in both versions. |
| Only AC and BD have reached their last appearance | A check on added pairs alone would allow the swap. Let AB return. E can lose under the complete swap relative to wait. The proposed check must abstain. |
| All four are at their last appearance | Switch with full answers. Retain AB and CD with insufficient evidence. Future options and E’s timing should coincide with wait under both choices. This positive control detects an implementation that always abstains. |

To create the preceding appearance, give two earlier disjoint pairs both available review slots while whichever of AB, CD, AC and BD should recur are eligible but unoffered. Use the same history for every policy. Also test a missing record, duplicated record, previously offered pair, new block, lapse, withdrawal, missing firm answer and one optional grant revoked at review. Duplicate records cannot establish a second appearance. Recheck both sides before selection or use of optional data. A withdrawn permission cannot be restored by replay.

## Comparison and decision

1. **Compare wait, M1b protected and the additional check.** Keep the two one-sided checks as diagnostic controls. Compare each masked arm to its own complete version and to wait separately. Replay the two M1b failure pools 1,120,010 and 1,120,148 as regression cases. Then freeze the rule and use fresh paired pools across both capacities and both calendars. Retain M1b’s mask controls, no-change copy and restoration. Keep simulated histories separate from any live data.
2. **Primary check.** At each opening compare the eligible pair set before selection, people served, first-offer week and later offer weeks against wait. Compare future eligible pairs after a swap, allowing the historical list of offered partners to differ. Separate delays from misses by each entrant’s fourth opening, gains, repeat losses, sole options, day-14 waits and recovery over four openings after loss. Report people with unchanged answers, masked people, later single-window arrivals and zero-option entrants. Return the first divergence and its preceding decision.
3. **Measure what survives.** Return counts of feasible alternatives, individually protected proposals, rejected proposals by reason, actual switches, independent switching pools and people with a strict directional gain against wait. Include all pools, equal capacity, realized reviewer minutes and unfilled places. Report exposure and paired uncertainty across independent pools, including a one-sided upper bound for any timing loss. Show results after selection separately from all-pool incidence. Keep constructed opportunities separate from natural frequencies. Algorithm owns design details, statistical methods and reproducibility.
4. **Stop on any violation.** A lost or delayed offer, changed future eligibility from the swap, individual downgrade against wait, stale permission, forbidden read or false improvement defeats this proposal. If switches vanish or are too sparse, record that the protection leaves no demonstrated practical benefit. Do not relax the protections to force a result. A clean result with useful switches warrants independent offline review only.

**Boundary check.** In a separate fictional example let a selected partner’s identity affect future availability, or allow a third appearance without a known limit. Verify that the rationale above no longer supports a general guarantee. The second-appearance shortcut must stay disabled whenever the rule allowing it is absent.
