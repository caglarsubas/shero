# M1d · Can a rejected swap hide a different, permitted improvement?

**Proposed for Algorithm through Session Manager after [M1c](m1c.md) · 23 December 2026**

CAP-021/022/043/050/075/163/247/259 · P0-04, P3-01, FG-12, EXT-32 · J05. Synthetic only.

[Read the results, recovery examples and limits](m1d-review.md). The original four-person test and the subsequent six-person extension follow.

**Question.** A check applied to the single most attractive proposal may veto that proposal even when a different pairing on the same roster satisfies every protection. Is there any remaining benefit from considering those alternatives before choosing? This test leaves the protections unchanged. If M1c already checks all alternatives, use its results and add only the missing comparison or fixture.

**Sequence.** First return request 6. If M1c fails any access or rights check, reproduce and resolve that failure before considering further swaps. If it preserves timing, measure how many allowable improvements the choice procedure passes over. The hand case below is useful even if no such opportunities occur naturally.

## Four-person case with competing alternatives

Use two review slots, people A, B, C, D in wait order, six eligible pairs and an independent reason for each. No previous offers to these four. In an earlier opening two disjoint pairs ahead in the queue used both slots while AB, CD, AC and BD were eligible. Those four pairs are now on their last permitted appearance in the two-appearance model. AD and BC are new and could return. This information is available at the decision. No future calendar is visible.

Use M1b’s four equally weighted fictional topics with current bilateral permissions. All four people agree on three optional topics. The last is preferred running day, independent of meeting availability. No answer here is a requirement.

| Person | Own running day | Days accepted in a partner |
|---|---|---|
| A | Monday | Wednesday or Thursday |
| B | Tuesday | Wednesday or Thursday |
| C | Wednesday | Monday or Tuesday |
| D | Thursday | Monday |

| Pairing | Agreements out of four for A, B, C, D | Prediction against wait |
|---|---|---|
| AB and CD | 3, 3, 3, 3 | Wait reference |
| AD and BC | 4, 4, 4, 4 | Four strict gains. Both added pairs may return, so reject. |
| AC and BD | 4, 4, 4, 3 | Three strict gains. D ties. All four changed pairs are at their last appearance. |

If the procedure picks the most strict gains first and stops at a veto, it should retain AB and CD. Considering only permitted alternatives should allow AC and BD. E arrives later with A as the only option. Replay both AD returning and no return. In each replay the permitted pairing and wait should leave the same future options for E, including when wait itself fails to serve E.

**Negative controls.** Make BD new, remove its permitted reason or withhold two common facts about C so that A’s lower bound for C falls below the known agreement with B. Each separate change should prevent AC and BD. Keep blocked or ineligible pairs outside scoring. Include a stale history record and a changed future calendar with an identical past. Neither a duplicated appearance nor a known study endpoint can authorize a swap. Reordering equally eligible options must preserve the protections.

## Six-person case after the M1c review

**Why add this case?** In [M1c](m1c-review.md), all 16 ordinary returning vetoes with complete answers involved removal of a wait pair that could return. Three failed on removals alone and 13 failed on both sides. None failed on additions alone, the situation in the four-person example. The same pattern holds under all masks. With just two wait pairs any different complete pairing must remove both. With three, it can preserve the pair that could return and change the other two. The aggregate data do not establish how often that alternative exists.

**Synthetic prediction, separate from the original test.** Use three slots, A through F in wait order, the same three common topics and a fourth flexible preference for running day. Use current permissions and independent eligibility for exactly AB, CD, EF, AC, BD, AE and BF. The only possibilities are the three rows below. Picking A’s partner determines the other two pairs.

| Person | Own running day | Days accepted in a partner |
|---|---|---|
| A | Monday | Wednesday or Friday |
| B | Tuesday | Thursday or Saturday |
| C | Wednesday | Monday |
| D | Thursday | Monday |
| E | Friday | Monday |
| F | Saturday | Tuesday |

| Pairing | Agreements out of four for A through F | Prediction |
|---|---|---|
| AB and CD and EF | 3, 3, 3, 3, 3, 3 | Wait |
| AE and BF and CD | 4, 4, 3, 3, 4, 4 | Four strict gains. Reject because EF could return. |
| AC and BD and EF | 4, 4, 4, 3, 3, 3 | Preserve EF. Three strict gains and one tie among the four changing partners. |

1. In an earlier opening, three unrelated pairs ahead of A fill the slots. AB, CD, AC and BD appeared then without offers. EF first appears now. Let AE and BF have appeared previously in one version and first appear now in another. The preferred proposal should therefore fail on removals alone in the first version and on both sides in the second. M1c should retain wait. M1d should find AC and BD while keeping EF in both versions. An unchanged pair needs no last-appearance check.
2. At the next opening, G arrives behind F with E as the only option. Compare two calendars with the same past. In one, only EG can appear. In the other, EF also returns if unused. Wait and the permitted change both used EF and should give G an offer in either calendar. The unrestricted four-gain change can leave EF eligible ahead of EG. Track G separately. A lost opening alone cannot establish a missed four-opening deadline or recovery.
3. As a negative control make CD new too. Only AB is then final among wait pairs, so no change can pass. Preserve the roster, access, rights and reviewer minutes in all comparisons. On ordinary returning pools, distinguish vetoes with fewer than two final wait pairs from those with enough final wait pairs but no authorized, supported replacement. Report a skipped permitted improvement only if one actually exists.

The [arithmetic check](verify_examples.py) verifies these directional totals. Algorithm owns the replay. These constructed predictions cannot establish frequency or justify easing a protection.

## What would count as a useful result?

- Compare wait, M1b protected, a veto of the selected proposal and selection among allowed pairings. Preserve the wait roster, both directional minima, individual guarantees, at least one strict improvement and the last-appearance check on all added and removed pairs. Never spend an unused opportunity or change the number of times a pair can appear. Algorithm owns the search method and validation.
- In each arm’s own history, count openings with any alternative, a supported alternative, a permitted improvement, a rejected top choice with another permitted improvement, and a realized swap. Separate opportunities missed by the procedure from cases with no permitted alternative. Check small cases independently. Separate constructed cases from fresh, unselected pools at both capacities. Keep equal review capacity, disclose actual minutes and include empty slots.
- Count unique people with strictly improved declared fit, tied people and individual losses against wait. Count a person once even if helped twice. Return separate counts for first offers and repeat opportunities, people with unchanged answers, later single-window arrivals and those initially without an option. Keep scores and outcomes distinct. Verify gain against the current permitted evidence and separately against the complete fictional fixture.
- Require identical timing against wait, including first-offer delays and misses by the fourth opening, sole opportunities, later offer weeks and future eligibility. Report gains and losses separately and retain individual failure traces. Measure recovery over four openings after the loss. Keep observation ending early separate from failure. No losses leaves recovery undefined.
- For inference, return paired uncertainty by independent pool, numbers of switching pools, and upper bounds on timing loss across all pools and among switching pools when estimable. Include the denominator of people benefiting across all entrants. Fix selection criteria before confirmation. Identify any reused pools and keep prospective replication separate.

**Decision.** Any new delay, access loss, personal downgrade against wait, stale use or forbidden read stops advancement. Passing the hand case establishes that a useful alternative can be found in that example. No extra beneficiaries or very sparse switches in fresh pools leaves practical value unestablished. Keep the reviewed baseline. No new weights, member experiments or product changes.
