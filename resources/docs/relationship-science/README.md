# Shero Relationship Science

**23 December 2026 · Revision 7 · Research for owner review**

**The feedback wording has changed.** The historical prompt suggested lowering shared hobbies after two dates with thoughtful questions. [EXT-17, steps 3 and 4](../Shero_Conversation_and_Report_Spec.md#ext-17--complete-dating-feedback-cycle) now asks about the experience first, offers a separate comparison and leaves both preferences untouched unless the member chooses a change. Keep the old prompt only as a [fictional comparison](interview.md#i1--remove-the-assumed-trade-off). This is a specification change. Implementation and outcome evidence remain separate.

**Keep waiting order.** [M1](m1-review.md) found ranking reversals when facts were hidden. [M1b](m1b-review.md) showed first-offer losses even with complete answers. [M1c](m1c-review.md) and [M1d](m1d-review.md) preserved timing and made no swaps when pairs could return. Looking for a second choice worked in the hand examples and added no beneficiaries in 512 fresh simulated pools.

**A higher score can conceal an individual trade-off.** In the [M1e comparison](m1e-review.md), A’s total rose and D’s stayed level. Both lost an agreement on their highest confirmed flexible topic. In a control with the same totals neither did. None of the 40 saved views establishes the frequency of such losses. In the [M1f hand check](m1f-review.md) D loses one tied priority and gains another while staying at 5/10. [M1g](m1g.md) tests how correction or withdrawal changes the comparison.

## The five assignments

| Deliverable | Finding and next decision |
|---|---|
| [1 · Capability inventory](inventory.md) | All 262 capabilities assessed individually, with current number, stable CAP ID, parent, rank, primary and supporting journeys, workbook status, evidence class and assessment. [Reproduce the reconciliation](verify.py). |
| [2 · Interview and report](interview.md) | Clarify consequential ambiguity once. Trace every claim, allow sparse sections and separate an experience, a possible pattern, a member-approved change and a human protection decision. Ten report sections and ten acceptance cases. |
| [3 · Seven matching dimensions](matching.md) | Use as optional topics. Distinguish self, desired partner, firmness and context in each direction. Keep attraction private. Test timing and recovery with complete and partial answers before changing weights. No paper supplies a production weight. |
| [4 · Nosy](nosy.md) | Check both people’s choices separately for each purpose. Preserve clear meaning, a refusal and an occupied composer. Includes 13 language cases, the permission matrix checks and failure criteria. |
| [5 · Longitudinal outcomes](outcomes.md) | Keep the 28-day member measure. Add proposed equal follow-up, explicit formation, continuity, person-level satisfaction and separately optional wellbeing. Nine fictional checks include attrition, conflicting reports and erasure. |

[Evidence register](evidence.md) gives direct research links, populations, strengths, conflicts and transfer limits. This is a targeted review. Its product judgments remain proposals. The register groups 30 source links under 22 study keys. Some sources were reviewed through indexed abstracts. No local independent outcome validation has taken place. [M1e](m1e.md) tests the interpretation of a higher score with two hand examples. Run `python3 -B resources/docs/relationship-science/verify_examples.py` to check the [M1d and M1e arithmetic](verify_examples.py).

## What deserves owner review first

The project already covers the underlying journeys. These are refinements of existing capabilities, with no proposed change to development ranks. Verified erasure remains the first new safeguard under Revision 7.

| Priority and risk | Existing decisions | Practical comparison and decision rule |
|---|---|---|
| 1 · A suggestion can create the apparent preference it later claims to discover | CAP-068/093–095/198/213/245/255 · P1-02, EXT-02/17/31 · J04/J06/J10 | Roadmap, AI and UX can compare an open question first with the historical expectation cue. Vary the context and contradictory evidence. Reject any unsupported priority change, missing correction path or lost explicit request. [I1–I4](interview.md). |
| 2 · A partner change today can delay a first offer tomorrow | CAP-021/022/043/050/163/244–248/251/259 · P0-04, FG-12, EXT-31/32 · J05 | Reject added delays. [M1c](m1c-review.md) and [M1d](m1d-review.md) give no estimate of risk after a returning-pair swap. Retain current access protections. Check [individual trade-offs](m1e-review.md) before describing a higher score as a benefit. |
| 3 · A coaching tool can soften a refusal or manufacture uncertainty | CAP-116/233–235/257/258 · COM-07, EXT-27 · J07 | AI, UX and Safety can compare literal-only, own-draft and permitted help. Reject any invented commitment, pressured contact, unauthorized read, partner signal or automated send. [N1–N3](nosy.md). |
| 4 · A successful departure, a breakup and missing feedback can disappear into one retention number | CAP-035/036/048/049/077/149–151/189–192 · P1-04, BASE-02, FG-08/19 · J10/J11 | Growth and Roadmap can compare fixed follow-up against the cumulative view and separate formation from status and continuity. Require correct denominators under selective loss, no new outreach rights and no exposure of a partner’s response. [O1–O3](outcomes.md). |
| 5 · Several accounts of one event can masquerade as recurrence | CAP-172/261/262 · FG-14, EXT-34/37 · J13 | Safety can compare duplicate reports, independent events and overturned findings. No automated decisions. One serious concern always has a direct human route. [I4](interview.md#i4--change-authority-and-staff-evidence). |

## Six owner decisions

The [roadmap](../Shero_Product_Roadmap.md#six-owner-decisions) and [Revision 7 order](../Shero_Revision_7_Development_Order.md) govern all nine additions. Pilot scope does not establish implementation or release approval.

| Owner choice | Pilot boundary and evidence to check | Later gate |
|---|---|---|
| 1.8 · CAP-254 · P0-03 · J14 · rank 3 | After one confirmation, stop contact, revoke access and cancel follow-ups, drafts and dependent work. Compare cancellation with confirmed deletion, a delayed processor and a restored backup. Require zero revived use and an accurate pending receipt. Reuse the [Safety review](../trust-safety/README.md). | Verify actual erasure, holds, backups and provider copies. No new research store before deletion safeguards. |
| 3.14 · CAP-255 · P1-02 · J04 · rank 27 | B. Evidence, uncertainty, scope, before and after, approval, matching permission, expiry and undo. Two relevant dates are a minimum to ask about recurrence. A direct correction needs no second date. | C · CAP-256 · EXT-35 · J10 · 58. Separate, bounded delegation only after validation. |
| 8.2 · CAP-257 · EXT-27 · J07 · 47 | C is in pilot scope. Test after clarification. Mutual reply grants, stated intent, ten eligible texts maximum, separate style consent and human Send. | No expansion of context or reuse rights assumed. |
| 8.3 · CAP-258 · EXT-27 · J07 · 47 | B. Independent mutual clarification grants. Start with the selected incoming revision. Literal content, grounded possibilities when useful and explicit uncertainty. | No implied reply access, diagnosis or predicted interest. |
| 14.1 · CAP-259 · FG-12 · J05 · 21 | B. Confirm supported practical requirements both ways. Private optional values never establish agreement. Offer pause or explicit continuation for unsupported needs. | C · CAP-260 · EXT-36 · J05 · 83. Separate private topic choices, disclosure and matching rights. No pilot belief collection. |
| 16.6 · CAP-261 · EXT-34 · J13 · 28 | B. Separate operational facts, preference proposals and restricted cases. Human decision, reason and appeal. | C · CAP-262 · EXT-37 · J13 · 61. Qualified review only. Deduplicate, invalidate after withdrawal and preserve blocks on reversal. |

## Evidence and verification

A [large registered study](https://doi.org/10.1037/pspp0000524) found modest average preference alignment with evaluations. [Seven months of early dating reports](https://doi.org/10.1177/08902070221085877) yielded no support for ideal matching in those tests. [Post-meeting impressions](https://pubmed.ncbi.nlm.nih.gov/36322750/) can predict subsequent pursuit. [Couples research](https://pubmed.ncbi.nlm.nih.gov/32719123/) found quality change hard to predict. These findings concern different stages. They support asking members directly and measuring each stage separately. None validates a personality label, a compatibility percentage or a policy benefit in the DC pilot.

**Revision 7 reconciliation passed.** Roadmap added [RS-01 through RS-05](../Shero_Technical_Blueprint.md#relationship-science-contracts) to the existing decisions. [The audit history](inventory.md#source-history) preserves the earlier snapshot. The five annotations cover 52 capabilities, 25 distinct decisions and ten primary journeys. They leave the earlier assessments intact.

The read-only [source workbook](../Shero_Capabilities.xlsx) has 262 primary assignments across 15 journeys plus 153 supporting links, making 415 unique capability–journey pairs. All 88 parent IDs, ranks, names and statuses agree with Revision 7 when joined by key. The worksheet’s physical order differs from rank. The roadmap names BASE-02 and BASE-03 through the BASE-01 through BASE-04 range and describes their scope under long-term value and the paid test. Revision 7 and the [journey document](../Shero_Customer_Journeys.md) disambiguate those IDs.

| Classification of the main audit question | Count |
|---|---:|
| Construct supported for measurement at its stage | 5 |
| Benefit or inference to test | 53 |
| Protection or measurement boundary | 106 |
| Outside relationship science, with reason | 98 |
| **Total** | **262** |

These counts classify the question each row raises. The workbook separately records 75 built locally, 4 partial, 11 simulated and 172 not started. The last group includes 86 proposed, 57 planned, 16 future options, seven pilot plans and six research-only entries. No status was changed.

From the repository root run `python3 -B resources/docs/relationship-science/verify.py` with openpyxl installed. It reads the source bytes once, checks the snapshot SHA-256, compares cached values with independent counts and source keys, and verifies every Markdown row and study reference. It never saves the workbook. Review any later source change before accepting a new snapshot. The checks also reconcile the 16 settings in the Revision 7 permission matrix, the 32 case IDs across the three reviews and local document links. They do not execute those scenarios in Shero. No fresh Excel recalculation or provider test was performed.

## Handoff record

Session Manager coordinates the local **RELATIONSHIP-SCIENCE** topic. Roadmap owns scope. Developer owns implementation and ranking. Algorithm owns mathematical methods, simulations and statistical validation. Trust & Safety owns protection decisions.

- **Request 2** reached Algorithm. Read the [M1 design review](matching.md#m1-review-record), [results and uncertainty](m1-review.md) and [aggregate checks](verify_m1.py). Algorithm returned [M1](../matching-research/optional.md) at `8fbd651` and reported reproducing all three results. The science review independently checked the saved arithmetic.
- **Request 3** was routed to Roadmap, AI Intelligence, UI&UX and Trust & Safety for their next Revision 7 review. No acceptance or implementation is assumed.
- **Request 4** was routed to Growth & Operations and Roadmap to check attrition, suppression, windows and relationship definitions on nine fictional cases. No collection, outreach, training, external publication, live experiment or product change is authorized by these materials.
- **Request 5** was routed by Session Manager to Algorithm on 23 December at 12:42 UTC. [M1b](m1b.md) starts with a five-person counterexample and asks for first-offer delays, recovery and paired uncertainty. Algorithm returned [the results](../matching-research/returning.md) at `95d647a`. Read the [review](m1b-review.md) and [aggregate checks](verify_m1b.py).
- **Request 6** was routed by Session Manager to Algorithm on 23 December at 13:07 UTC. [M1c](m1c.md) kept timing unchanged. With ordinary staffing and complete answers there were eight switching pools and 26 distinct gains on a fixed calendar, zero switches with returns. Read [the results at `0cc8564`](../matching-research/last.md), [four-panel review](m1c-review.md) and [aggregate checks](verify_m1c.py).
- **Request 7** was routed by Session Manager to Algorithm on 23 December at 13:13 UTC. [M1d](m1d.md) found permitted alternatives in the hand cases. With ordinary staffing and complete answers, the fixed calendar gave six swaps and 17 gains, all available under M1c on the same pools. Read [the results at `6b3815c`](../matching-research/permitted.md), [review](m1d-review.md) and [aggregate checks](verify_m1d.py).
- **Request 8** was routed to Algorithm at 13:21 UTC. Algorithm returned [M1e](m1e-review.md) on the board at 14:04 UTC. The [read-only checks](verify_m1e.py) reconcile 40 views. Thirty have no swaps. Ten have swaps without enough evidence to identify confirmed topic losses.
- **Request 10** flagged 32 discrepant wait subgroup sizes. [Checked all four corrected reports](m1c-review.md#reproduction-and-subgroup-correction) against their earlier values. All group sizes reconcile. The correction left offer results unchanged.
- **Request 12** from Roadmap. Rechecked the annotated Revision 7 workbook read-only, preserved both fingerprints and marked the leading hobbies prompt historical. The 262 labels, parent ranks, statuses and 415 links match the inventory. No change to rank or implementation.
- **Request 13** was routed on 23 December at 13:47 UTC. M1d confirmed the [six-person case](m1d.md#six-person-case-after-the-m1c-review). Keeping EF preserved G’s sole option and allowed three gains. Of seven ordinary returning vetoes in fresh pools, six lacked enough pairs at their last appearance and one lacked an allowed improvement.
- **Request 15** returned with M1e. The [three reporting cases](m1e.md#reporting-check-after-m1d) separate no exposure from two ways to obtain two of four across two pools. Equal observed fractions yielded zero estimated standard error. Precision remains uncertain.
- **Requests 16–17** reconciled the [new workbook and 25 priority checks](inventory.md#source-history) at `9a75a6a` with the previous annotated copy. All 88 ranks stand.
- **Request 18** was routed by Session Manager to Algorithm at 16:38 UTC. [M1f](m1f.md) tests tied priorities, individual gains and losses, default weights, omission and revocation on unchanged decisions. The [independent arithmetic](m1f-review.md) is verified. The lab checks remain separate.
- **Request 19** asks Algorithm to [test evidence changes](m1g.md). Check both partners against a single authorized version and invalidate every affected comparison on withdrawal. [The static examples](verify_m1f.py) distinguish revoking a fact from revoking a request.
