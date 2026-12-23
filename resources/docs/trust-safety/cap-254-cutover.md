# CAP-254 · Proving deletion coverage after primary loss

**23 December 2026 · Synthetic rehearsal · P0-03 remains open.** Shero needs evidence from outside the failed database that every confirmed exit entered recovery. The strongest check in this rehearsal was to admit a new deletion **after verification but before switching traffic**. The old verification became invalid. A fresh replay removed the new member’s data while keeping both cleanup requests pending.

[Recorded results](cap-254-cutover.json) · [Offline model](rehearse_cap_254_cutover.py) · [Store checks](cap-254-restore.md) · [Acceptance requirement](../Shero_Acceptance_Tests.md#L278)

**Follow-up.** The [unrecorded deletion and shared rollback rehearsal](cap-254-rollback.md) tests the two assumptions below. It adds an independent record and withholds the closure receipt until application has been verified.

## What can be proved

**The limit matters.** We produced [three identical surviving views](cap-254-cutover.json#L210-L220) from three different histories. In one, no second deletion occurred. In another, only the lost primary recorded it. In the third, both surviving records and their last known position rolled back together. Recovery cannot distinguish these histories from those records alone. If the system cannot establish exclusive intake and a current, independently durable record, **keep the restored copy isolated**.

The reviewed working files at base `95d647a` [write the deleted marker](../../../packages/db/controls.ts#L150-L158) and [queue processor requests](../../../packages/db/deletion.ts#L11-L26) using the same database transaction. The [existing drill](../../../scripts/restore.ts#L107-L115) reads reconciled receipts from a surviving source. The [previous model](rehearse_cap_254_restore.py#L14-L47) supplied fixed checkpoints. None establishes completeness after losing that source.

### Proposed proof for Developer and Infrastructure

| When | Evidence needed | Stop condition |
|---|---|---|
| **Before failure** | Inventory every closure route, service identity, worker, partition and store. Require one authorized acceptance path. Show through configuration and failure tests that no path can return success using only the primary. Establish a verified starting inventory covering the oldest restorable copy and earlier unresolved obligations. | An unaccounted route, legacy period, partition or shared rollback risk. |
| **At confirmation** | After explicit confirmation, an independent service durably reserves one position for the request and denies further ordinary access and delivery for that account generation. A separate journal persists the same request, receipt and cleanup scope. Resolve the reservation only after durable confirmation from the journal. Return the private closure receipt only then. Cancel creates no reservation. | An uncertain write keeps access denied and the request unresolved. Look up the original request before retry. Never count a timeout as success or rebuild a missing, previously confirmed decision from assumptions. |
| **After loss** | Fence the former primary and workers. Obtain a fresh authoritative read including the writer generation, last admitted position per source and current decision revision. Compare every reserved position through that boundary with exactly one matching journal decision. Check both directions, including pending exits and lost replies. Reconcile holds, purges, processor results and backups against their own current sources. | Missing or conflicting records, unresolved reservations, unavailable evidence or stale authority. An end position derived solely from the recovered rows cannot reveal a missing tail. |
| **At cutover** | Replay twice in isolation. Check actual stores after commit. Make activation conditional on the same authority, writer generation, position and decision revision that were verified. Serialize that decision with new admissions. Bind it to the verified candidate and prevent concurrent changes. Reject old workers at the point of use. | Any intervening admission, changed decision, stale writer or store mismatch invalidates verification. Catch up, inspect again and retry under a new decision. |

**Acceptance criterion.** For each source, every position in the verified range must have a documented outcome. The resolved exits must match the journal exactly on request, account generation, scope, receipt and decision version. Every obligation must be either independently verified as discharged or retained once as pending. Require zero unexplained gaps, extra decisions, restored access or stale sends. Production must account for legitimate sequence gaps and migration boundaries. A count or timestamp alone cannot do this.

Keep access to the record restricted. Store minimal opaque correlations, versions and dispositions. Retain enough information to cover all recoverable copies under a reviewed schedule. Keep case content, member text and receipt secrets out of this record. Preserve separately verified routes for deletion, status and safety reporting during a stop.

## Rehearsal results

The [model](rehearse_cap_254_cutover.py#L42-L158) used four isolated in-memory SQLite databases for the primary, a stale candidate, admission control and the deletion journal. It closed the primary connection and discarded it. Admissions generated the positions. The coverage check read only the two surviving authorities. No original primary query or saved full history supplied the answer.

| [Cutover trace](cap-254-cutover.json#L4-L105) | What happened |
|---|---|
| Verified at position 1, revision 2 | R-254 still had one voice retry. The candidate remained isolated. |
| New confirmation arrived | The second reservation advanced the position to 2 and revision to 3. The model denied ordinary access immediately. The separate decision then advanced the revision to 4. |
| Reply lost | The same R-cut receipt was recovered. Redelivery created no duplicate. Six stale markers for the newly closed account still existed on the isolated candidate. |
| Old switch attempted | The conditional switch refused the outdated verification. The old writer remained fenced. |
| Replayed and rechecked | Both exits were applied twice. The six markers were gone. The route changed once, preserving the unrelated profile, R-254’s one retry and R-cut’s five jobs. Neither receipt asserted final erasure. |

**[All 35 serialized orderings](cap-254-cutover.json#L106-L153)** combined four deletion steps (A reserve, J journal, C confirm, R retry) with three recovery steps (P replay, V verify, S switch). The first attempt stopped 16 times at replay, 10 at verification and four at activation. Four orderings already included the new decision before replay. Once, activation won first and the new deletion applied to the active candidate. All 35 reached [the same verified state](cap-254-cutover.json#L220-L255) after any required recheck.

**[Five primary-loss points](cap-254-cutover.json#L154-L185)** covered loss before reservation, after reservation, after journal storage, after resolution with the reply lost and after reply delivery. The first produced no phantom exit. The middle two required resolution before activation. The last two preserved the same receipt. **[Twelve damaged or uncertain cases](cap-254-cutover.json#L186-L209)** stopped activation, including the loss of the newest row in both stores while the authoritative position survived, a late send and a lost retry. A journal outage withheld success. A lost switch response did not trigger a second switch.

**Assumptions.** The independent admission service, its freshness signal, verified identity, protected access checks and serialized switch are simulated. A position represents one accepted intent in this model. The five processor categories are fixtures. A simulated switch changes a local value. This gives no evidence of separate failure domains, disk durability, real concurrency, service availability or provider erasure.

## Developer acceptance tests

Extend [D5 tests 11–13](cap-254-tests.md#recovery-and-completion) on one isolated candidate build. Keep the [earlier missing-record and store checks](cap-254-restore.md#developer-acceptance-tests).

| ID | Inject in an authorized test environment | Required result |
|---|---|---|
| **12c · Independent intake** | Enumerate every delete path. Stop the external journal, then separately withdraw access to the admission authority. Cancel, confirm and retry. | No primary-only success, no duplicate request, no false completion. An already reserved exit remains denied. Recovery can identify unresolved work without the primary. |
| **12d · Primary unavailable** | Repeat the five loss points. Withhold the original database, its credentials and its local outbox from the recovery process. Keep an independently recorded test inventory of authorized requests and replies for comparison only. | Recover every committed exit and its original receipt, including replies never delivered. Resolve uncertain positions once. No success before durable coverage. Show that the recovery process never read the test inventory or lost source. |
| **12e · Stale agreement** | Omit a middle position, truncate both copies, substitute a previous account generation and replay a stale authority response. Include a legitimate unused position with evidence. | Reject unexplained gaps and wrong scope. Accept a documented unused position only if it cannot represent a deletion. Without a trusted current boundary, keep isolation even when both copies agree. |
| **12f · Deletion during switch** | Pause after verification. Confirm another exit, drop the reply and resume activation. Reverse the order in a second run. Repeat with a new hold decision while the last exit number stays constant. | Earlier verification fails when the exit or decision wins. If activation wins, new admissions immediately fence the active candidate. Prove zero stale reads or sends across both orders. |
| **12g · Old writer returns** | Resume an old dispatcher with a leased send. Deliver a stale callback after the first store check. Drop the switch reply and retry. | No old worker can publish or revive private data. Reject a dirty candidate. At most one active writer generation and one route change survive. |
| **13b · Closure vs completion** | Verify both receipts from fresh clients after cutover. Resume the outstanding processor jobs. Compare hold and backup obligations before and after recovery. | One stable receipt per exit, no reopened session, six distinct pending jobs in this fixture, zero premature final confirmations. Run the [completion checks](cap-254-rehearsal.md) separately. |

**Evidence to return.** Include build and schema, failure domains and access boundaries, route inventory, per-source start and end positions, unresolved and mismatched counts, denied old-worker actions, cutover order, before and after store results and corrective reruns. Redact identifiers and content. [NIST SP 800-61r3, RC.RP-03 and RC.RP-05](https://nvlpubs.nist.gov/nistpubs/specialpublications/nist.sp.800-61r3.pdf#page=42) provide the recovery integrity context. This protocol is a proposed Shero design.

```sh
python3 -B resources/docs/trust-safety/rehearse_cap_254_cutover.py | cmp - resources/docs/trust-safety/cap-254-cutover.json
```

**No sign-off.** Developer and Infrastructure own implementation and recovery evidence. Privacy, safety and counsel must review the record, retention and incident procedure. Provider evidence, qualified independent assessment, staffed coverage and product-owner release approval remain open. Keep real intake, image uploads, introductions and any unverified restore closed.
