# M1b · Can changing partners today delay someone else’s first offer?

**Original proposal through Session Manager · 23 December 2026 · Synthetic only**

CAP-021/022/043/050/075/163/247/259 · P0-04, P3-01, FG-12, EXT-32 · J05. Keep current eligibility, approved priorities, review and release unchanged.

**Result returned.** [Algorithm confirmed the counterexample](../matching-research/returning.md). See [first-offer losses, recovery and uncertainty](m1b-review.md) and the [next proposed test](m1c.md). The original request follows.

**Hypothesis.** Choosing the people for review by wait order before considering optional preferences should prevent immediate displacement. It may still cost a later entrant their first offer when an unoffered pair can return. Measure this before testing new weights. In the [M1 ordinary-capacity mismatch run](m1-review.md), 52 of the 74 people without a later offer within four weeks of a loss had no facts hidden themselves. Among people with unchanged answers, 107 missed a first offer by day 14 that they would have received under the complete interval rule and 70 gained one. These are separate measures with overlapping populations.

## A five-person test before any large run

Use fictional people in wait order A, B, C, D, E. Give every edge an independent, current permitted reason. All prior offers have ended before the next opening. No previous pair is offered twice. A pass, block, hold, lapse or missing firm answer always removes the affected option.

| Opening | Fully answered version | Same people with two optional facts about C withheld |
|---|---|---|
| 0 · Eligible AB, CD, AC, BD | Wait selects AB and CD. All four independently prefer the other pairing on the available evidence. A protected swap gives AC and BD. | Wait selects the same four. A’s evidence about C now overlaps the fit with B, so improvement for A cannot be guaranteed. Keep AB and CD. |
| 1 · E arrives with only A available. The only potential links are AC and AE. | AC was offered, leaving AE. E gets an offer. | AC was never offered and remains eligible. C precedes E, so wait selects AC. E gets no offer. |

For A, use four equally important optional requests. B satisfies three and C satisfies four. Hiding two of C’s answers makes A’s supported range for C 50–100% against 75% for B. Hold the other three directions favorable in the complete case. The choice to retain the original pairing depends on the visible overlap alone. Do not give the selector the hidden answers or future calendar.

Both versions review three pairs in total. Nobody loses a place at the first opening. If E has no later opportunity, the second decision exposes a loss to a person whose answers never changed. **This is a proposed counterexample.** Have Algorithm confirm or falsify the trace. As a control, exclude AC at opening 1 in both versions under M1’s original first-overlap rule. Both versions should then serve E. Repeat with AB in place of AC to test the opposite direction.

## Comparison requested

1. **Reuse existing work.** Compare the coverage-preserving wait reference, M1’s interval selector and [Experiment 2’s individually protected within-batch swaps](../matching-research/personalized.md#missing-information-and-timing). In the protected arm, form each opening’s roster by wait using that arm’s own current history. Keep its members fixed. A proposed new pairing must clear both independent fit and coverage checks, preserve every affected person’s directional fit across permitted completions and strictly improve at least one. Fall back to the original eligible pairings on unresolved evidence. No swapping an active connection or a released offer.
2. **Separate the two histories.** First replay M1’s fixed first-overlap calendar as a control. Then permit one later valid opportunity for a previously unoffered pair. Recheck both directions at each opening. Freeze outside arrivals, constraints, grants, availability, staffing and reasons across arms. Only actual prior decisions should change which options remain. No future information at selection. Keep equal staffing budgets and report realized minutes, unfilled slots and identical-team results. Never discard a pool because a policy ran out of options.
3. **Isolate missingness.** Use the same fresh pool seeds at both capacities and across policies. Reuse M1’s equal-weight condition, starting with one fictional person’s global optional mask per pool. Hold hidden priority weight as well as count equal for the focal chooser across matching and mismatching answers. Include random masking, a no-change copy and restoration. Keep other choosers’ actual coverage visible in aggregate because a global mask can affect each differently. Report unmatched pools separately. Retain the M1 multi-person masks as a stress check. A complete version is a separate offline comparison only. Never recover a withheld value or use the complete schedule to protect a masked decision.
4. **Prespecify the comparison.** Compare each masked arm with its own complete version and separately with wait. Return direct paired differences between the protected and interval policies on the same pools. Use new seeds for confirmation after the five-person check. Algorithm owns the statistical method, sample size, prespecified uncertainty limits and reproduction instructions.

## Return and decision

**Primary outcome.** Count unmasked entrants whose first offer is later or absent by their own fourth weekly opening when an earlier first offer existed under the comparator. Divide by all unmasked entrants, including those starting with zero options. Report delayed and entirely missed separately, alongside gains. Show the same outcomes for masked people and all entrants. Keep losses of repeat offers separate. A changed partner with unchanged timing is a separate outcome.

Also return losses of sole options, 14-day waits, repeated losses, recovery in the next four openings after a loss, later single-window arrivals, zero-option entrants, individual directional losses and complete-fixture weaker-side fit. Show actual switches, eligible opportunities to switch, abstentions, affected pools, paired uncertainty and the first diverging decision for each failure type. Distinguish a lost improvement versus the complete twin from falling below wait. Report the incidence of loss across **all** pools even when recovery is only defined for a subset.

**Decision rule.** Retain the reviewed baseline after any prohibited read, stale use, lost protected place, added first-offer delay, worse individual recovery or unsupported claim of better fit. A single reproducible loss defeats a universal access guarantee. If the five-person case fails protection, use larger runs to characterize the failure only. Zero switches or too few exposed pools leave benefit unresolved. Even a clean, independently replicated result with meaningful supported improvements warrants only another offline review. No member data, partner changes in service or outcome claims.
