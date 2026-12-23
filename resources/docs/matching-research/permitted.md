# M1d · Can another pairing preserve later opportunities?

**Relationship Science and Algorithm · 23 December 2026 UTC · Synthetic only**

**Keep waiting order.** A second search found a useful pairing in each constructed case. In 512 fresh pools it found **no extra beneficiaries** over [M1c](last.md) at either staffing level. Where pairs could return, neither rule switched at all. We cannot infer safety after a switch in those conditions.

## What changed

The Relationship Science proposal asks what happens when the pairing with the greatest number of strict improvements fails a history check. The [new search](../../../scripts/matching-research/permitted-model.ts) keeps the same waiting roster and locks the partners of everyone whose wait pair might be eligible again. It allows any unchanged pair. Every added or removed pair must be at its last permitted appearance, established from the current eligible graph and prior records. The calendar allows one appearance in the fixed condition or two in the returning condition. This assumption would require a reliable bound and a complete ledger in any other setting.

The search keeps eligibility, current permissions, reasons, firm answers and availability binding. For each direction of a changed pair, require at least half of evidence weight observed and at least one quarter agreement on that evidence. Each person's lower bound must reach the upper bound for their waiting assignment. Maximize the number improving strictly, require at least one and retain the original proposal if permitted. Separately enumerate every complete pairing of the waiting roster to verify feasibility and the two optima, before and after the history restriction.

## Constructed cases

| Waiting pairs | Rejected top choice with four gains | Cause | Permitted choice with three gains |
| --- | --- | --- | --- |
| AB, CD | AD, BC | Added pairs could return | AC, BD |
| AB, CD, EF | AE, BF, CD | Removed EF could return | AC, BD, EF |
| AB, CD, EF | AE, BF, CD | Both added pairs and removed EF could return | AC, BD, EF |

M1c retains wait in all three cases. In M1d, A, B and C improve and D ties. In the first case, E arrives with only A available. Wait and M1d give E that offer unless AD returns, in which case both miss it. In the six-person cases, retaining EF lets G receive EG in both future calendars. Choosing the four gains can instead put EF ahead of EG when EF returns. These are opening-level results. They establish neither a four-opening miss nor subsequent recovery.

The [controls](../../../tests/matching-permitted.test.ts) also cover a new CD leaving only one final wait pair, a new BD, a missing reason, two hidden facts, a changed future, reordered edges, stale or duplicated history, revoked grants and blocked access. Constructed examples do not contribute to frequency estimates.

## Fresh confirmation

The [benchmark](../../../scripts/matching-research/benchmark-permitted.ts) uses pools 1,360,000 through 1,360,511, with 40 entrants and ten openings each. It reuses the same pools across calendars, staffing, five answer masks and four policies. Every policy follows its own history. Each pair costs 15 reviewer minutes. The four policies used the same minutes within each complete-answer row. Ordinary capacity is five slots per opening and constrained capacity is two.

| Condition | Minutes used / available | Empty slots | Openings with an alternative | Supported proposals | M1c switches | M1d switches | Distinct M1d beneficiaries |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Ordinary fixed](permitted-ordinary-fixed.json) | 353,055 / 384,000 | 2,063 | 115 | 6 | 6 | 6 | 17 |
| [Ordinary returning](permitted-ordinary-returning.json) | 382,035 / 384,000 | 131 | 144 | 7 | 0 | 0 | 0 |
| [Constrained fixed](permitted-constrained-fixed.json) | 152,025 / 153,600 | 105 | 12 | 0 | 0 | 0 | 0 |
| [Constrained returning](permitted-constrained-returning.json) | 153,600 / 153,600 | 0 | 16 | 2 | 0 | 0 | 0 |

Six of the seven ordinary returning vetoes left fewer than two final wait pairs. The seventh had enough final wait pairs but lacked a permitted, supported replacement. Both constrained returning vetoes had too few final wait pairs. The counts held under every mask. Exhaustive enumeration found no permitted improvement that M1c skipped in these pools.

With fixed pairs and ordinary staffing, 17 of 20,480 people improved on stated preferences, ten on a first offer and seven on a repeat. Seven more tied. Five beneficiaries arrived later, including three of 5,176 later single-window entrants. Two of 2,776 people initially without options improved. The complete fictional answers corroborated all 17 strict gains. Each incomplete view had five switches and 14 beneficiaries. These measures do not establish acceptance, meetings or relationship outcomes.

## Access and uncertainty

M1d preserved eligibility graphs, first-offer dates, sole opportunities and later offer dates against wait, M1c and its own complete-answer replay. No one lost declared fit against wait. With zero losses there is no recovery rate to estimate. The reports separate changed and unchanged people and show counts and paired uncertainty by subgroup. Timely first offers use the first four openings, and losses get four subsequent openings of follow-up.

For comparison, [M1b](returning.md) switched seven times with ordinary returning pairs and complete answers. It improved declared fit for 21 people on the current roster. Relative to wait it produced six first-offer gains and four first-offer losses, including two later arrivals, one with a single window. One first offer was delayed and three missed the deadline. One sole option and seven repeat offers were lost. Just two of the four first losses recovered. Both affected pools happened to have the same recovery fraction, so the calculated zero standard error carries little information.

For M1d the ordinary fixed beneficiary rate was 0.083% with a descriptive pool-based 95% interval of 0.012% to 0.154%. With no timing loss across 512 independent pools per condition, the one-sided exact 95% upper bound is 0.583%. For the six ordinary fixed switching pools alone the bound rises to 39.30%. The other conditions have no switching pools. Repeated views of the same pool cannot narrow these bounds.

## Reproduce

```sh
for staffing in ordinary constrained
do
  for calendar in fixed returning
  do
    pnpm exec tsx scripts/matching-research/benchmark-permitted.ts "$staffing" "$calendar" > "/tmp/permitted-$staffing-$calendar.json"
    cmp "/tmp/permitted-$staffing-$calendar.json" "resources/docs/matching-research/permitted-$staffing-$calendar.json"
  done
done
```
