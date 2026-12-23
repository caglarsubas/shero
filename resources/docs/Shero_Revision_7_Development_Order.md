# Shero · Revision 7 development order

**23 December 2026 · Engineering assessment of 88 decisions**

[Relationship Science priorities](#relationship-science-priorities) · [Full development order](#full-development-order) · [Consent checks](#two-independent-choices-in-one-connection)

Start with **CAP-254 under P0-03**. Someone who leaves needs contact to stop immediately and a way to tell which copies remain. Fix that before adding new uses of their data. Keep the earlier work on memory permissions and two-way eligibility as foundations. FG-13 at 12 remains the next distinct support project.

The [six owner decisions](Shero_Product_Roadmap.md#six-owner-decisions) add nine capabilities to eight parents. The [Revision 6 order](Shero_Revision_6_Development_Order.md) and the [workbook after M26 and speech verification](https://github.com/caglarsubas/shero/blob/bd3bd54713d024f4e972486c514126b3ebe17d47/resources/docs/Shero_Capabilities.xlsx) preserve the previous 84 positions. I compared remaining dependencies, harm from acting too early, member benefit, implementation effort and what a small test can establish now. Each parent takes the position of its first useful increment. Existing local work retains its evidence. The following tests are proposed.

## Pilot decisions and first checks

| Rank and scope | Why here and what to reuse | First check and failure to prevent |
| --- | --- | --- |
| **3 · P0-03** · CAP-254 · 1.8 · J14 | High effort. Reuse CAP-040, 057 and 070. [Account closure](../../packages/db/controls.ts) revokes local access and [deletion jobs](../../packages/db/deletion.ts) simulate cleanup. Pull the applicable booking and payment consequences from CAP-205 forward. A member must be able to verify what remains without signing back in. | Cancel, then confirm once on two active sessions with open chat, queued work, media, a booking, an offline processor and a held case. Retry for the same status-only receipt. Stop contact immediately. A restored backup cannot restore access. Show processor copies, memory, hold owner and purge deadlines accurately. Wait for verified erasure before marking complete. |
| **21 · FG-12** · CAP-259 · 14.1 B · J05 | Medium effort. Move up from 40, after EXT-20 and before weekly search updates. A member should understand which practical needs can be honored before waiting. Leave the chart and equivalent table for the seven-axis work with EXT-31. | Skip values, then try an unsupported requirement. Offer pause or explicit continuation with supported checks. Test conflicting family plans. Protect age, travel, partner and children requirements both ways. Never infer identity from values. |
| **27 · P1-02** · CAP-255 · 3.14 B · J04 | Medium effort. Extend the existing venue suggestion after private fact controls, practical preferences and correction review. Show source, uncertainty, change and next use. A suggestion cannot authorize a second date. | Contrast a tentative statement with two records of one date, then a second distinct permitted date. Dismiss, edit for a fresh preview, approve with and without matching permission, withdraw and undo. Exclude private report, chat, peer and safety material. |
| **28 · EXT-34** · CAP-261 · 16.6 B · J13 | High effort. Follow P1-02 so staff cannot change preferences through notes. Reuse assigned case ownership, M26 appeals and EXT-23 visibility. Separate logistics, proposed corrections and restricted cases. | Transfer a case and amend evidence. Check authorship, history, expiry and loss of access. Duplicated complaints cannot restrict a member. Require a reasoned human decision and independent appeal. Reversal must preserve blocks. |
| **47 · EXT-27 first** · CAP-258 · 8.3 B · J07 | Medium effort once edit and deletion versions exist at COM-07. Establish safe advice, usage limits and private draft help first. Selected incoming text exposes less context than a conversation window. | Contrast an ambiguous message, refusal and threat. Separate literal content from uncertainty. Offer neutral clarification where safe. Withdraw a grant or edit the message during inference. Drop stale output. No diagnosis, prediction of interest or reply access. |
| **47 · EXT-27 second** · CAP-257 · 8.2 C · J07 | High effort. Reuse the checks above while requiring its own mutual grant. This C choice belongs to the pilot. Keep a private draft possible without chat access. | Supply eleven delivered texts plus hidden, deleted and foreign markers. Read at most ten eligible texts. Give two or three tones with reasons. Test separate style consent, a busy composer and Cancel. Only an explicit manual Send can deliver. |

### Two independent choices in one connection

Start with CAP-234 denying chat access and CAP-233 supporting personal drafts. The table gives permitted context only after a request. Each cell is the intersection of the two people’s current choices. Test all 16 combinations, including the nine with no mutual permission.

| My choice / their choice | Neither | Clarify | Reply | Both |
| --- | --- | --- | --- | --- |
| Neither | None | None | None | None |
| Clarify | None | Clarify | None | Clarify |
| Reply | None | None | Reply | Reply |
| Both | None | Clarify | Reply | Both |

Recheck both people and the source revisions before reading, inference, display and transfer. Repeat on another connection, after withdrawal, block and closure. Require no partner signal, chat retention, training or automatic delivery. Apply CAP-235 and CAP-253 once per usable request. Test fallback and ordinary writing independently.

## Later work with separate approval gates

| Rank and scope | Why wait | Smallest useful offline test |
| --- | --- | --- |
| **58 · EXT-35** · CAP-256 · 3.14 C · J10 | High effort. Wait for P1-02, FG-12 and the complete EXT-17 feedback cycle. Use a private preview and a low-risk venue preference after P2-01 and EXT-08 to expose cumulative drift. | Delegate one expiring soft weight. Hit the single and cumulative limits. Race revocation against a newer manual change. Undo restores only a permitted baseline. Exclude firm, sensitive and safety decisions. |
| **61 · EXT-37** · CAP-262 · 16.6 C · J13 | High effort. Require audited EXT-34 cases, FG-14 appeals and authorized feedback. Check longitudinal evidence quality after BASE-02 before relying on recurrence. Complaint counts are especially easy to manipulate. | Deduplicate reports, withdraw evidence and reverse a finding. A qualified human sees provenance and can dismiss a false alert. A flag alone must never affect rank, eligibility or penalties. |
| **83 · EXT-36** · CAP-260 · 14.1 C · J05 | Very high risk and effort. Depend on P0-04, FG-12 and EXT-23. First examine sparse groups, delay, fairness and access alongside offline P3-01 and EXT-32 research. Keep political and religious identity out of the pilot. | With fictional data, independently vary ignore, prefer, require and withhold per topic in both directions. Withdraw before release. Missing answers fail a firm requirement. Never leak the reason or silently relax a requirement. |

## Relationship Science priorities

**23 December 2026 · Planning only.** Start with verified exit, then immediate protection, reciprocal access, correctable evidence and permissioned message help. The five topics overlap. An urgent report can proceed without an interview, meeting or second report. Deletion must work before any new processing. The first distinct support project remains FG-13 at 12.

| First check by topic | Why this goes first in its area | What stays out |
| --- | --- | --- |
| **1 · RS-04** · Outcomes and exit | Trust & Safety’s local CAP-254 restore rehearsal found a correct-looking receipt with stale underlying records. Verify the records first. | No follow-up enrollment or new research linkage. |
| **2 · RS-05** · Staff review | Use M26 appeal controls to protect someone reporting a first serious incident. Count distinct events separately from sources. | No automatic restriction or reinstated contact. |
| **3 · RS-02** · Matching and access | [M1b](matching-research/returning.md) exposed delays. [M1d](matching-research/permitted.md) found no additional beneficiaries over M1c in 512 fresh pools, and no returning swaps. | Keep waiting order and human review. Zero losses supplies no recovery denominator. |
| **4 · RS-01** · Interviews and learning | Get the speaker, correction and source right before inferring recurrence or proposing a weight change. | No forced trade-off, automatic learning or evidence from a private safety case. |
| **5 · RS-03** · Nosy | Metering and version checks can be tested early. Only add assisted reading after the access, meaning and manual delivery checks. | No activity signal, generic Ask read, automatic reply or use of a stale grant. |

### How the checks fit the 88 decisions

I compared the 25 affected decisions with the other 63. **All 88 parent ranks stand.** The first useful part of each parent still has the same prerequisites. The 25 check numbers below prioritize the additional work inside those decisions. They do not change an existing milestone, promote a later feature or add a second roadmap. The workbook records each check in **Development order** under **Rank rationale or open question**.

- **1–11.** Retain the permission and reciprocal checks at 1–2. The open erasure work at 3 comes first. Reuse existing chat, reporting, account, media and staffing controls. Verify the corrected source before rerunning a report even though the first report release preceded voice.
- **12–29.** Keep accessible support, crisis help, basic privacy, identity and location ahead of preferences. One person’s weekly status at 22 and in-place help at 23 need authorized facts. They need no aggregate experiment. Keep population comparisons at 24 before metering and learning.
- **30–47.** Preserve planning, stale-message protection, reminders and post-pass closure before the complete feedback test. A person must be able to write directly before Nosy reads any chat. Basic drafting, editing and independent mutual authorization precede the two assisted uses.
- **48–80.** Message utilities, admission, device work and private comparisons still precede broader exposure. Voluntary milestones and reversible display checks can be verified before risky delegated decisions. They never depend on opting in to delegation. Preserve the later gates on monitoring, export, ephemeral chat and off-platform contact.
- **81–88.** Keep predictions, reviewer scoring and sensitive preferences behind offline evidence checks. Replay access losses now under P0-04 without changing ranking. The free pilot and approval gates for payments, purchase recovery and expansion remain unchanged.

### First checks within each decision

Each line shows the existing rank, stable capability IDs and primary journeys. Medium effort extends an existing fixture or view. High effort crosses services, time windows, consent versions or roles. Test these on fictional data. No check here claims a new implementation result.

#### Safety, evidence and measurement

| Check and parent | Existing scope | Dependency, risk and reason to retain the rank | Smallest useful test |
| --- | --- | --- | --- |
| **01 · P0-03** · Rank 3 | RS-04 · CAP-254 · J14 · High effort | Existing local account closure and the Safety model leave processor erasure unverified. Make exit the first open check because every later use depends on revocation. | Confirm once with two fictional sessions. Restore the old backup before the deletion journal. Inspect follow-up, Nosy and research records as well as the receipt. Require zero renewed use and pending status until all copies reconcile. |
| **02 · FG-14** · Rank 11 | RS-05 · CAP-172 · J13 · Medium effort | M26 tested a reversal. Use FG-18 ownership to handle urgent harm before adding support intake at 12. Waiting for recurrence could leave a person exposed. | Run I09 with one urgent report and two duplicates. Preserve the original deadline on transfer, remove the old handler and overturn the decision without reopening contact. |
| **03 · P0-04** · Rank 2 | RS-02 · CAP-021, CAP-022, CAP-043, CAP-050 · J05 · Medium effort | Local two-way checks exist. Keep them immediately after P0-05. A better average cannot repay a delay for the person with one opening. Waiting order remains the comparison. | Repeat the two M1b loss pools with a late arrival and revocation. Check 512 masked and 19,968 unchanged people in each view. Stop on any new delay or sole-option loss. |
| **04 · P0-01** · Rank 6 | RS-01 · CAP-010, CAP-065 · J03 · Medium effort | The typed interview supports review today. Keep the voice extension after report controls. Check the source first in this retest because a wrong subject or unit contaminates every later claim. | In I01–08 and I10, negate a relative’s quote and correct the units in a caption. Ask one consequential question, allow Skip and Finish, and hold the affected requirement until confirmed. |
| **05 · P0-02** · Rank 5 | RS-01 · CAP-088, CAP-089 · J04 · Medium effort | The ten-section local report can use typed evidence before new voice work. Recheck it against the corrected input from the prior test. Repeated accounts can inflate confidence. | Repeat one event by text and speech. Expect one source and nine open sections. Correct the source during generation. Reject stale report text, invented spans and obsolete export previews. |
| **06 · FG-12** · Rank 21 | RS-02 · CAP-163, CAP-259 · J05 · Medium effort | After location rules at 20, a member needs to understand unsupported needs before waiting. Keep visualization with EXT-31 and sensitive identity choices disabled. | Skip values, then set a practical exception. Offer pause or explicit continuation when unsupported. Expire the exception. Confirm neither a duplicate axis nor an inferred belief changes eligibility. |
| **07 · FG-19** · Rank 24 | RS-04 · CAP-189, CAP-190, CAP-191, CAP-192 · J01, J10, J11 · Medium effort | Weekly status and Ask can show individual facts first. Establish aggregate denominators before usage limits or experiments so a lower response rate cannot masquerade as a gain. | Reconcile O01–03 by hand. Require reach 6/40, paired quality 3/5 and coverage 5/6. Selective replies giving 2/2 with 2/6 coverage cannot establish improvement. Check the late response and risk of exposing a small group by subtraction. |
| **08 · EXT-28** · Rank 25 | RS-03 · CAP-235 · J07 · Medium effort | Use FG-19 counts before metering assistance. Cost controls must work across entry points before Nosy can consume capacity. No sale or payment is implied. | Race two requests for the last unit. Expire one grant during inference. Release the failed hold, charge a valid retry once, and verify writing, safety and exit remain usable. |

#### Member decisions and communication

| Check and parent | Existing scope | Dependency, risk and reason to retain the rank | Smallest useful test |
| --- | --- | --- | --- |
| **09 · P1-02** · Rank 27 | RS-01 · CAP-068, CAP-093, CAP-094, CAP-095, CAP-255 · J04, J10 · High effort | The local venue suggestion is narrower than learning. Follow corrected decisions at 26 so a rejected inference cannot become a new preference or an invitation. | Repeat one meeting, then add a second with permission and an exception. Offer both preferences unchanged. Preview all normalized effects. Approve without matching, revoke, retry and undo. No use outside the grant. |
| **10 · EXT-34** · Rank 28 | RS-05 · CAP-261 · J13 · High effort | Reuse assigned cases, FG-14 appeals, EXT-23 access and P1-02 approvals. This is the first point at which a staff suggestion can be refused without changing the member’s record. | Reassign a case with a pending correction. Deny the first assignee, retain the amendment history and require the member’s approval. A safety note alone cannot change matching. |
| **11 · EXT-02** · Rank 29 | RS-01 · CAP-198 · J06 · Medium effort | Test optional input after approval and role boundaries. Capturing hopes should never delay the introduction decision or bias a later answer. | Skip both fields and decide. Then enter an expectation, edit it later and decline recall. Compare an open account with the older leading cue. Preserve timestamps and leave the decision and the other view unchanged. |
| **12 · P1-04** · Rank 39 | RS-04 · CAP-035 · J11 · Medium effort | Private interest already exists. Wait for distinct plans and expiry so a reported meeting cannot fabricate joint intent or overwrite a previous agreement. | Test O04–05 with a prior unsure answer, one request and a self-arranged date. Require two fresh requests to plan. Check 2/6 confirmations and 4/6 coverage separately from cumulative counts. |
| **13 · EXT-17** · Rank 41 | RS-01 · CAP-213 · J10 · High effort | Build the complete comparison after private decisions, first impressions, feedback and second-date controls. This joins the earlier work without counting it again. | Compare two dates with an exception. Keep both priorities, then request one edit. Prove expiry, later explanation and undo. A declined offer must not start a check-in. |
| **14 · EXT-31** · Rank 42 | RS-02 · CAP-244, CAP-245, CAP-246, CAP-248 · J04, J05 · Medium effort | After FG-12 and the feedback path, test how priorities are explained before treating them as ranking evidence. A blank, a tie and no priority have different meanings. | Run M2 on seven axes with a gap and a tied top choice. Compare a chart with the same table. Show zero to three confirmed priorities and correct one source. Keep attraction private and count no firm rule twice. |
| **15 · COM-07** · Rank 46 | RS-03 · CAP-116 · J07 · High effort | A mutable message needs an author and version before a reply or Nosy can reference it. Retain already submitted evidence without exposing a deleted message again. | Edit at inference, then delete before transfer. Deny stale reads and retries on both devices. Keep the author’s new draft and submitted report intact. |
| **16 · EXT-27** · Rank 47 | RS-03 · CAP-233, CAP-234, CAP-257, CAP-258 · J07 · High effort | After metering, private practice and versioning, check denial and personal writing before any assisted read. One incoming line exposes less than a reply window. | Start with CAP-234 and 233, then 258 and 257. Cross 16 grant pairs with two speakers and purposes. Expect 16 allowed and 48 denied before other limits. Revoke only Reply mid-operation. No stale revival, softened refusal or partner signal. |

#### Voluntary follow-up and later controls

| Check and parent | Existing scope | Dependency, risk and reason to retain the rank | Smallest useful test |
| --- | --- | --- | --- |
| **17 · FG-08** · Rank 59 | RS-04 · CAP-149, CAP-150, CAP-151 · J11 · Medium effort | After separate later plans and private reflection, an optional continuation control can reduce pressure. This does not require enabling delegated changes at 58. | Give two members different answers about a milestone. Let one pause and then leave. Preserve the other person’s independent search and do not create follow-up consent. |
| **18 · BASE-02** · Rank 60 | RS-04 · CAP-077 · J11 · High effort | FG-08 supplies explicit milestones. Follow-up introduces fresh contact and retention risk. Keep it fictional until erasure and each wave’s separate permission are verified. | Use O06–09 with a short month, a reunion, conflicting replies and one withdrawn wave. Expect 1/3 continuity, 2/3 coverage and 1/2 among paired replies. No restored reminder or combined partner rating. |
| **19 · EXT-24** · Rank 62 | RS-01 · CAP-228 · J04 · Medium effort | Wait for source controls and restricted media review. Even a voluntary external copy can outlive consent, so keep public export outside the pilot. | Preview a short excerpt with one supported fact. Correct the fact before export, then try a stale retry. Require new review and zero old cards or raw citations. |
| **20 · COM-11** · Rank 79 | RS-03 · CAP-120 · J07 · High effort | Extending COM-07 to offline copies involves reporting and retention trade-offs. Test only after versioned text, preview and expiry behavior are available. | Expire the selected message during inference and reconnect an offline client. Remove all dependent previews while preserving valid submitted evidence. Explain the limit on disappearance. |
| **21 · EXT-35** · Rank 58 | RS-01 · CAP-256 · J10 · High effort | The venue comparator at 57 offers one low-risk fixture after approved learning and EXT-17. Test reversibility later. Small delegated edits could compound beyond the stated cap. | With fictional soft weights compare disabled, preview and bounded operation. Reach both caps, expire the grant and undo after a manual edit. Do not restore revoked or firm settings. |
| **22 · EXT-37** · Rank 61 | RS-05 · CAP-262 · J13 · High effort | Require auditable EXT-34 records and FG-14 appeals. Use separate authorized events. The follow-up checks at 60 test deletion practices without supplying cases or private replies. | Compare three accounts of one incident with a separate verified incident. Withdraw evidence and overturn a finding. Clear unsupported flags without changing rank, eligibility or blocks. |

#### Offline research and sensitive choices

| Check and parent | Existing scope | Dependency, risk and reason to retain the rank | Smallest useful test |
| --- | --- | --- | --- |
| **23 · P3-01** · Rank 81 | RS-02 and RS-04 · CAP-048, CAP-049, CAP-074, CAP-075, CAP-109 · J05, J10 · High effort | Run the loss checks now under P0-04 and FG-19. Defer outcome prediction until independent stage-specific validation is possible. Censored results cannot establish rejection. | Join RS-02 and RS-04 once. Compare complete and masked wait policies with identical populations, given only then-current facts. Check loss at opening 9 with unknown recovery through 13. Keep future periods and both people unseen in M4. |
| **24 · EXT-32** · Rank 82 | RS-02 · CAP-247, CAP-249, CAP-251 · J05, J10 · High effort | Require P3-01 comparisons and confirmed priorities before reviewer scoring. M1d added no beneficiaries in the simulated pools. Keep waiting order and limit this work to diagnostics. | Run M1e on tied totals, confirmed and shuffled priorities. Count losses hidden by averages. Remove one axis, abstain on a missing direction and verify zero changed decisions. |
| **25 · EXT-36** · Rank 83 | RS-02 · CAP-260 · J05 · High effort | After FG-12, EXT-23 and access research, this remains a separate later decision. Even accurate reciprocal choices can expose identity or eliminate the sole option. | Use fictional reciprocal ignore, prefer, require and withhold choices. Withdraw one before release. Hold the affected firm pair without a revealing reason. Compare thin-pool waits. Keep disabled. |

The [contracts](Shero_Technical_Blueprint.md#relationship-science-contracts) and [full acceptance cases](Shero_Acceptance_Tests.md#relationship-science-checks) govern edge cases beyond these first checks. The 52 primary assignments span ten journeys. P3-01 covers two topics once. Support links do not add to progress. The order comparison uses the earlier Revision 7 ranks and preserves the Revision 6 column below.

## Full development order

The first 20 positions stay stable. Moving practical needs earlier protects the search and learning workflows. EXT-03 moves from 28 to 35 so FG-05 has closed the offer before anyone suggests a preference change after a pass. The remaining shifts accommodate dependencies and the four new decisions. The free pilot stays closed. Research, payment and expansion remain gated.

See [implementation safeguards](Shero_Technical_Blueprint.md#decision-safeguards), [acceptance checks](Shero_Acceptance_Tests.md#six-decision-checks) and [journeys](Shero_Customer_Journeys.md#owner-core-workflows). The [workbook](Shero_Capabilities.xlsx) gives the rationale and remaining work for every row. “New” means there was no Revision 6 rank.

| Rank | Previous | ID | Decision | Recorded status |
| ---: | ---: | --- | --- | --- |
| 1 | 1 | P0-05 | Memory controls and match explanations | Built locally |
| 2 | 2 | P0-04 | Two-way eligibility in Washington, DC | Built locally |
| 3 | 3 | P0-03 | Identity, safety and staffed support | Partial locally |
| 4 | 4 | BASE-01 | Mutual chat | Built locally |
| 5 | 5 | P0-02 | Ten-section private relationship report | Built locally |
| 6 | 6 | P0-01 | AI interview by voice or text | Partial locally |
| 7 | 7 | FG-18 | Staffing, case ownership and configuration | Built locally |
| 8 | 8 | FG-01 | Account recovery and device access | Built locally |
| 9 | 9 | FG-03 | Private visibility and data access | Built locally |
| 10 | 10 | EXT-07 | Image safety before display | Partial locally |
| 11 | 11 | FG-14 | Fraud response and reinstatement | Built locally |
| 12 | 12 | FG-13 | Two-way member support | Proposed |
| 13 | 13 | FG-15 | Language and access preferences | Proposed |
| 14 | 14 | EXT-29 | Crisis support and referral | Planned |
| 15 | 15 | EXT-23 | Private facts and visibility | Planned |
| 16 | 16 | EXT-26 | Chat safety and immediate reporting | Planned |
| 17 | 17 | EXT-19 | Terms and returning access | Planned |
| 18 | 18 | EXT-21 | Age checks and live selfie review | Planned |
| 19 | 19 | EXT-22 | Welcome and inclusive setup | Planned |
| 20 | 20 | EXT-20 | Location choice and distance limits | Planned |
| 21 | 40 | FG-12 | Contextual preferences and history | Proposed |
| 22 | 21 | P1-05 | Weekly search updates and human review | Partial locally |
| 23 | 22 | EXT-18 | AI-managed minimal-click UX | Partial locally |
| 24 | 23 | FG-19 | Product measurement and experiments | Proposed |
| 25 | 24 | EXT-28 | Usage allowances and spending | Planned |
| 26 | 25 | EXT-05 | Review a corrected match decision | Proposed |
| 27 | 26 | P1-02 | Member-approved learning from dates | Partial locally |
| 28 | New | EXT-34 | Structured staff observations | Planned |
| 29 | 27 | EXT-02 | Private first impressions | Proposed |
| 30 | 29 | P1-03 | Date planning and trusted contacts | Partial locally |
| 31 | 30 | EXT-04 | Availability at acceptance | Proposed |
| 32 | 31 | FG-04 | Notification center and delivery preferences | Proposed |
| 33 | 32 | FG-07 | Personal check-ins during dates | Proposed |
| 34 | 33 | FG-05 | Stalled connections and second chances | Proposed |
| 35 | 28 | EXT-03 | Conversational feedback after a pass | Proposed |
| 36 | 34 | EXT-09 | Upcoming dates on pause or deletion | Proposed |
| 37 | 35 | EXT-01 | Conversational date scheduling | Proposed |
| 38 | 36 | EXT-25 | Offer expiry and quiet conversations | Planned |
| 39 | 37 | P1-04 | Second-date planning assistance | Planned |
| 40 | 38 | FG-06 | Day-of-date coordination | Proposed |
| 41 | 39 | EXT-17 | Complete dating feedback cycle | Proposed |
| 42 | 41 | EXT-31 | Personal matching priorities | Planned |
| 43 | 42 | P1-01 | Ask Shero | Planned |
| 44 | 43 | FG-11 | Private coaching and practice | Proposed |
| 45 | 45 | EXT-30 | Voice controls and listening sessions | Planned |
| 46 | 46 | COM-07 | Edit or delete sent messages | Proposed |
| 47 | 44 | EXT-27 | Private Nosy assistance | Planned |
| 48 | 47 | COM-06 | Replies to individual messages | Proposed |
| 49 | 48 | COM-10 | Search within a chat | Proposed |
| 50 | 49 | COM-05 | Message reactions | Proposed |
| 51 | 50 | COM-04 | Delivery and read receipts | Partial locally |
| 52 | 51 | FG-17 | Invitation and recruitment lifecycle | Proposed |
| 53 | 52 | P2-04 | Native apps and private media | Planned |
| 54 | 53 | FG-02 | Profile introductions and completion | Proposed |
| 55 | 54 | P2-03 | Optional self-discovery | Planned |
| 56 | 55 | P2-01 | Private “what if” search | Planned |
| 57 | 56 | EXT-08 | Rank favorite venues and activities | Proposed |
| 58 | New | EXT-35 | Delegated preference adjustments | Future option |
| 59 | 57 | FG-08 | Support for an ongoing relationship | Proposed |
| 60 | 58 | BASE-02 | Longer-term check-ins | Future option |
| 61 | New | EXT-37 | Human review of recurring behavior | Future option |
| 62 | 59 | EXT-24 | Share a selected reflection | Planned |
| 63 | 60 | EXT-15 | Conversation card games | Proposed |
| 64 | 61 | COM-09 | Message translation | Proposed |
| 65 | 62 | EXT-14 | Public local dating guides | Proposed |
| 66 | 63 | FG-20 | External service connections | Proposed |
| 67 | 64 | P2-02 | Calendar access and reservations | Planned |
| 68 | 65 | EXT-06 | Calendar updates and cancellations | Proposed |
| 69 | 66 | EXT-11 | Scheduled interview callbacks | Proposed |
| 70 | 67 | COM-01 | In-app voice calls | Proposed |
| 71 | 68 | COM-02 | In-app video calls | Proposed |
| 72 | 69 | COM-03 | Typing indicators | Proposed |
| 73 | 70 | COM-08 | GIFs and stickers | Proposed |
| 74 | 71 | FG-10 | Optional help from friends | Proposed |
| 75 | 72 | EXT-10 | Private friend compatibility | Proposed |
| 76 | 73 | FG-09 | Private group events and introductions | Proposed |
| 77 | 74 | EXT-12 | Partner event onboarding | Proposed |
| 78 | 75 | EXT-13 | Public city launch progress | Proposed |
| 79 | 76 | COM-11 | Optional disappearing messages | Proposed |
| 80 | 77 | COM-12 | Mutual phone number exchange | Proposed |
| 81 | 78 | P3-01 | Outcome-based matching research | Research only |
| 82 | 79 | EXT-32 | Two-way fit and reviewer evidence | Research only |
| 83 | New | EXT-36 | Optional political and religious preferences | Future option |
| 84 | 80 | FG-16 | Billing and payment remedies | Proposed |
| 85 | 81 | BASE-03 | Paid introduction experiment | Future option |
| 86 | 82 | EXT-33 | App Store purchase and recovery | Planned |
| 87 | 83 | EXT-16 | Pay per planned date | Proposed |
| 88 | 84 | BASE-04 | Second city and languages | Future option |

## Reconciliation

All six dashboard tables matched the reopened workbook. The 262 primary assignments cover 15 journeys. The 153 supporting links give 415 rows of coverage without double counting. Progress remains 75 built locally, 4 partial, 11 simulated and 172 not started. Six pilot capabilities are planned and three are future options. The assessment changed no implementation status, evidence link or attribution.

All 5,779 formulas and 779 links were preserved. In a discarded copy, changing CAP-261 moved the primary count once and updated both supporting links. Changing its parent rank propagated across all three links. The saved workbook retains the planned status and rank 28.
