# Shero | Acceptance tests

**Greenfield build · 19 December 2026 · M0–M5**

This is a test specification. Each row is a scenario to implement, with its ID in the test name. A passing local suite proves behavior against controlled inputs. Keep live enrollment disabled until the independent pilot checks at the end are complete.

## Test harness

- From the pnpm workspace root run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm test:e2e`. Include Vitest unit and real PostgreSQL integration tests in `pnpm test`. Use Playwright on the mobile web app for member journeys.
- Use an isolated, disposable database per worker. Freeze time at `2027-02-08T15:00:00Z`. Advance the same clock across web, jobs and tests. Control worker delivery, retries and transaction barriers explicitly. Avoid wall-clock sleeps.
- Use synthetic adults A–J in DC and separate reviewer, support, safety and organizer roles. Fake speech, language, verification, media, payment and messaging adapters. Reject unexpected outbound requests. Never load the research PDF, actual interviews or real identifiers into tests.
- Assert the visible result, authoritative database state and allowed side effects. Inspect both parties’ API responses, queued notifications and fake-provider payloads. Clear fixtures between tests. Report failed IDs, seed, clock and sanitized event codes.

## M0 · Bootstrap and isolation

| ID | Exercise | Expected result |
|---|---|---|
| M0-01 | Start from empty PostgreSQL, apply migrations twice, seed twice and restart web and worker. | Stable identities and counts. Health checks pass. No duplicate jobs or external credentials needed. |
| M0-02 | Remove the database test marker and attempt fixture reset. Boot a deployment configuration with test sign-in enabled. | Refuse unsafe reset and reject test access outside isolated environments. |
| M0-03 | Stop the worker, queue one fixture job, restart and deliver twice. | One durable result. The web request returns before job completion. |

## M1 · Text journey and private reflection

| ID | Exercise | Expected result |
|---|---|---|
| M1-01 | Try uninvited, out-of-area, underage and missing-consent sessions through UI and API. | No sensitive intake or paid processing. Only eligible waitlist cases receive minimal opt-in. Declining optional research never blocks service. |
| M1-02 | Complete intake by keyboard with microphone denied. Interrupt, reload, retry a turn and resume. | Same confirmed progress, one stored answer per turn, no audio permission request. Visible focus and usable progress controls. |
| M1-03 | Finish with the private report option off. Repeat in a fresh case with explicit opt-in and a suspended worker. | Immediate editable summary in both cases. Zero report jobs when off. One job when on, even after duplicate Finish. Review, confirmation and other setup continue independently. |
| M1-04 | Resume the worker through assembling, drafting and checking, then reload on another device as A. | Show actual progress and the private result. No fabricated ETA. B and routine reviewers cannot read it. Report contents never enter ranking. |
| M1-05 | Stall an opted-in run. Advance to 89, 90 and 180 seconds from Finish. Retry twice concurrently, then release the old result. | Ordinary progress at 89, delayed notice at 90, `timed_out` at 180. One new attempt per explicit retry action. Old completion cannot overwrite it. |
| M1-06 | Simulate a worker crash after provider response, an explicit failure and a stale profile revision. | No duplicate published result. Failed attempt offers recovery. Superseded content cannot reappear. A valid profile remains independently usable. |
| M1-07 | Set private route `ROUTE-X`, matching-only family plans and shareable “weekend runs.” Preview a correction, cancel, then confirm once. Replay an older preview. | Cancel changes nothing. Confirm affects only selected fields. Reject a fresh confirmation of a stale preview. Replaying an identical idempotency key never repeats a change. Portrait shows approved wording only. Hidden facts cannot be reconstructed from explanations. |
| M1-08 | Inject Sunday for Saturday, combine a relative's age with an age gap, or replace “unsure about marriage” with a firm requirement. | Reject each unsupported claim or request clarification. Keep intent, exclusivity, marriage and children independent. No incorrect claim reaches a publishable output. |
| M1-09 | Use a fixture-only ready state with no counterpart. Refresh readiness weekly and reload after 14 days. No live verification or release. | Home shows the next review date, edit and pause. No guaranteed match or identifiable counts. A reviewer sees the prolonged wait. |

## M2 · Voice, quick setup and trust

| ID | Exercise | Expected result |
|---|---|---|
| M2-01 | Simulate quiet, noise, a short yes, interruption, recognition failure and disconnection. Switch to text mid-turn and back. | Text always works. Offer it after one missed capture, foreground it after two. Preserve position without forcing repetition. No phantom answer. Stop capture on pause or mode switch. |
| M2-02 | Reach the eight-minute target, decline extra depth, then test a separate opt-in for five more minutes. | No automatic extension or forced disclosures. One topic at a time. Missing required facts stay unresolved and block only dependent decisions. |
| M2-03 | Say “Remove my running route but keep the weekend activity.” Review and confirm the change. | Same preview and confirmation rules as text. Revoke affected content and stale drafts. Unrelated preferences remain intact. |
| M2-04 | While processing a report, add a synthetic photo, skip optional quick taps, decline notifications and inspect account controls. | Progress survives navigation. No automatic disclosure or permission prompt loop. Pause, delete, safety help and bug reporting are reachable. |
| M2-05 | Follow a community link. Join explicitly. Separately permit matching, then disclosure, then revoke both. | Attribution alone gives no membership. Self-declared affiliation is optional, revocable and at most a soft signal. No priority, bypass, roster exposure or disclosure without permission. |
| M2-06 | Supply a prohibited ethnicity preference, an unsolicited health detail and a private values answer. | No ethnicity filtering or inferred substitutes. No health memory. Allowed private values stay out of prose, cards, reports and openers. |
| M2-07 | Exercise failed selfie capture, pending appeal, successful retry and duplicated verification callback. | Separate account, age and photo checks. Hold unresolved cases. One final verification decision. Media never enters matching inputs. |

## M3 · Pairing and release

| ID | Exercise | Expected result |
|---|---|---|
| M3-01 | Violate one reciprocal requirement, leave a must-have unanswered, remove shared availability or test a prior pass. Try reviewer override. | Each variant excludes the pair. Neither a shared community nor staff approval can bypass eligibility. |
| M3-02 | Use the graph below. Submit simultaneous approvals for A–D and A–B from separate transactions. Retry the winning request. | One proposal involving A, two reserved members, no orphan reservation and one delivery per recipient. |
| M3-03 | Revoke disclosure or change intent between review and dispatch. Repeat after one yes. | Withdraw stale proposal, suppress queued content, release both slots and require fresh review. |
| M3-04 | At 47h59m record A's yes. At exactly 48h attempt B's yes and replay expiry. Separately test two timely yeses. | First offer expires once, revealing no private choice. Two timely yeses open one connection that survives proposal expiry. |
| M3-05 | Compare pass, withdrawal, pause and silence. Try releasing without human review. | Neutral closure, distinct private reasons and no automatic replacement. Unreviewed proposals cannot be delivered. |

**Graph oracle.** Seven ready members A–G have only edges AB, AC, BC, AD and EF. Sorted degrees are 0, 1, 1, 1, 2, 2, 3. Median is 1. Zero-option share is 1/7. Maximum simultaneous coverage is 6/7 via AD, BC and EF. Block BC and coverage becomes 4/7. G remains in both denominators. Compute this diagnostic before any batch cap or reservations. Empty pools display unavailable.

## M4 · Connection, safety and learning

| ID | Exercise | Expected result |
|---|---|---|
| M4-01 | Attempt messaging before mutual acceptance. After acceptance, send a unique chat marker and propose meeting windows. | Chat opens only after two yeses. Show shared options only. No private message reaches the matchmaker. A plan cannot establish attendance. |
| M4-02 | Hold an outgoing message and notification, commit a block, then resume delivery. Report after closure. | No queued contact or future pairing. Report remains possible. Only relevant evidence reaches authorized safety staff. |
| M4-03 | Simulate rescheduling, disputed attendance, a one-sided yes and two private yeses. | No inferred meeting, disclosure, automatic message or second booking. Missing answers remain unknown. |
| M4-04 | “The place was loud.” Dismiss, then approve a separate quiet-venue suggestion and later forget it. | Only approval changes venue preferences. Partner criteria never change. Forget removes future use. |
| M4-05 | Pause with an active chat, close, return and reconfirm readiness. | Pause stops routine prompts and preserves chat. Closure releases both slots. Return alone never starts a search. |

## M5 · Operations, privacy and measurement

| ID | Exercise | Expected result |
|---|---|---|
| M5-01 | Remove responder coverage and activate the incident stop. Try an already queued proposal. | Suspend release and dispatch. Existing reporting, blocking and account controls remain available. |
| M5-02 | Delete a seeded account during work, replay callbacks and rehearse a restore. | No resurrection or contact. Verify processor deletion requests, media and derived-data handling, isolated exceptions and sanitized logs. |
| M5-03 | Run the cohort below twice with duplicate events. | Stable member and pair counts. No early final reporting or missing-as-negative classification. |
| M5-04 | Inject ten successful report durations of 10, 15, 20, 25, 30, 35, 40, 50, 60 and 110 seconds. | Nearest-rank p90 equals 60s. Raising the ninth to 61s misses target. Show failures and timeouts alongside latency. |

**Cohort oracle.** A–J first become ready together. Within 28 days AB, CD and EF jointly confirm first dates. AB answer yes/yes, CD yes/unsure and EF yes/missing. GH have one-sided attendance. IJ receive no offer. After day 28 and the seven-day response allowance, member reach is **2/10**, date quality **1/2** and feedback coverage **2/3**. Show one unresolved meeting separately. Moving AB's date to day 29 makes 28-day reach zero. With no jointly confirmed dates, quality and coverage are undefined.

## Provisional latency benchmark

Run 30 fresh opted-in text sessions in groups of three on a warmed build and worker. Use identical permitted inputs and a foreground mobile browser. Record machine, network, adapter, concurrency and build. Use elapsed time without advancing test clocks. Record synthetic runs separately from authorized staging measurements.

- **Basic review p90 ≤2s.** Measure browser Finish action to interactive summary, even when the report worker is busy. Repeat with reporting disabled.
- **Private report p90 ≤60s.** Measure server acceptance of Finish to validated ready publication. Track visible delivery separately.

Use nearest rank, position 27 for 30 sessions. Failures and timeouts count as misses sorted last. Report withdrawals, superseded runs and retries separately. Replace only withdrawn or superseded requests to reach 30 eligible first attempts. Never discard failed or late attempts. Require ≥90% of all eligible requested first attempts on time, at least 27 of 30. Publish counts alongside p90.

## M22 · FG-18 customer journey checks

Use separate fictional staff sessions and a controlled DC clock. See the [automated evidence](validation/m22/README.md).

| Journey | Exercise | Required result |
|---|---|---|
| J01 · Admission | End a backup shift with an offer queued. Try joining, reporting and sending. Renew coverage, then restore service. | M5-01 stops admission and dispatch. Reporting remains available. A new shift alone cannot restart service. Old work cannot be delivered after restart. |
| J05 → J06 · Review | Race two settings saves. Reassign the batch with an open hold. Resolve as the new reviewer, revoke one member’s permission and try to release. | One settings version wins. The former reviewer loses access. A hold needs an explicit decision. Recheck both people and fresh intent without extending the deadline. Never exceed five pairs or the lower staffed limit. |
| J13 · Safety | Offer a case to the backup. Inspect both sessions before and after acceptance. Revoke staff access and restore earlier settings. | Keep evidence with the sender until acceptance. The backup inherits the original deadline. Remove former access. Record the changes. Restoring settings cannot restore access, shift coverage or a stopped service. |

## M23 · FG-01 customer journey checks

| Journey | Exercise | Required result |
|---|---|---|
| J02 · CAP-122 | Request recovery for a known and unavailable fixture. Ask for a review without access to the previous contact. Redeem a valid link, replay it and try another after ten minutes. | The initial response is neutral. Only a valid, unused proof changes access. End older sessions. A review never signs the requester in. Preserve withdrawn consent. |
| J02 · CAP-123 | Try verifying the replacement first, cancel mid-check, expire the proof and then change a phone and an email. | Require both proofs. Invalidate obsolete sessions, device tokens and pending number exchanges, including peer references. Simulated notices to the prior contacts contain no new address or number. |
| J02 → J14 · CAP-124 | Sign out a single device, race sign-outs, end all other sessions and delete the account. | Preserve the initiating session on remote sign-out. Reject revoked access on the next request. A safety-only login cannot recreate private history after deletion. |
| J02 → J13 · CAP-125 | Inspect recent sign-ins and report unfamiliar activity. Lose the response and retry. | Keep a limited history without location. Create one restricted case and no copies of contacts or device history. |

See [M23 verification](validation/m23/README.md).

## Release decision

Automate through the implemented milestone and rerun earlier IDs. Mark incomplete cases explicitly. Attach sanitized evidence and record owner, build, environment, unresolved defects and rollback decision. A simulated latency sample validates arithmetic only.

Before a staffed pilot, require all milestones, real-device accessibility and speech checks with authorized testers, measured report latency and completion, processor and deletion reviews, incident drills, local support and backup coverage, and sign-off on launch scope. Keep enrollment closed for unresolved critical eligibility, privacy, safety or blocking defects.

### M24 · FG-03 customer journey checks

Use [M24 evidence](validation/m24/README.md) and fictional members A and D. Keep the local worker under test control.

1. **J05 → J06.** Request a review, confirm both intents, then preview and cancel incognito. No write on cancel. Enable it and try the waiting form, an old approval, a competing approval, direct card reads and queued delivery. Neither side may receive a new card without current authorization. Leave an existing chat open. Retain blocks and exclusions.
2. **J14 → J04.** Preview the specific introduction before allowing it. Show only the owner’s eligible lines, photos and conditional context. Reject a missing decision, altered preview, wrong audience, stale version, expired permission or intervening withdrawal. Confirming does not accept a date. Record disclosure categories at reviewer or member delivery, once per presentation or offer. Reveal no peer identity, decision, confirmed viewing or private content.
3. **J14.** Recheck the fictional login, stop the worker, request a copy and return. Run two workers. Change a grant before collection. Require fresh proof on the original login before the ten-minute deadline. Inspect the JSON. Reject wrong, expired, deleted, superseded and replayed attempts. Closing the panel during the response must prevent a late browser save.
4. **J14 → J13.** Request access or correction. Lose a reply and retry. Keep the original due time. Reject an unassigned role, free text, a stale support transition and attempts to resolve before review. Show the owner the private next step. Support cannot edit data, verify contacts or change a permission. Delete and reconcile.
