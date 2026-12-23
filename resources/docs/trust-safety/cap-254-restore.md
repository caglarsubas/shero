# CAP-254 · Detecting an incomplete restore

**23 December 2026 · Offline rehearsal only · P0-03 remains open.** In 27 of 30 cases introduced after an initially clean replay, a fresh receipt matched every saved field even though the restored copy had to stay isolated. Fourteen of those matches said **complete**. Check the deletion history against an independent record of committed decisions, then inspect what actually survived in each store.

[Recorded results](cap-254-restore.json) · [Reproducible model](rehearse_cap_254_restore.py) · [Earlier lost-reply rehearsal](cap-254-rehearsal.md) · [Developer tests 11–13](cap-254-tests.md#recovery-and-completion)

## What would catch it

The [primary-loss rehearsal](cap-254-cutover.md) follows a new deletion through cutover and identifies what must be independently durable before recovery can establish coverage.

**Proposed decision rule.** Until every check below succeeds, deny ordinary reads, writes, processing, notifications and sends on the recovered copy. Keep deletion intake and safe reporting on a separately verified path. If no trustworthy record survives outside the restore, **completeness is unknown**. Two equally stale copies can agree. Keep the candidate isolated and escalate to the recovery owner.

1. **Establish the last committed change.** Before recovery, obtain an independently maintained, access-restricted record of accepted exits, including lost replies and pending work. Identify the environment, data generation, affected stores, start point and last committed position for each source. Include holds, releases, purges, processor decisions and backup generations. Preserve coverage back to the oldest restorable copy. Demonstrate that an exit acknowledged to the member cannot disappear in the interval before this record is durable.
2. **Prove coverage before replay.** Check each source against that record. Look for missing positions, missing subjects, conflicting duplicates and old generations. Compare the exact request, destination, job and scope to the current provider evidence. Validate hold authority and disposal separately. A count, largest observed ID or timestamp cannot establish full coverage.
3. **Replay and inspect.** Apply every exit twice in isolation, including accounts already marked deleted. Recheck after commit using a fresh reader. Compare the expected records with actual sessions, jobs, grants, derived data, media and restricted items in both directions. Check for missing required records too, including a pending job, protected evidence or an unrelated member’s profile. An unavailable store leaves the result unverified.
4. **Check again at handover.** Prevent an unverified writer from changing the candidate. Recheck the independently recorded end position and all stores immediately before switching traffic. If a new exit arrived, apply it and repeat verification. Discard the earlier result if anything changed. Require an authorized recovery decision before enabling service.

**Keep three decisions separate.** A verified copy may correctly carry the original voice job as pending at 4/5. Completion requires verified erasure and disposal across all obligations. A discrepancy after a previous completion requires incident review, preservation of the original decision and correction of the status. Never reopen the account or issue a second final receipt.

## Synthetic results

The [first exercise](rehearse_cap_254.py#L199-L217) used a perfect copy of its own journal. This exercise uses [separately specified fictional checkpoints and decisions](rehearse_cap_254_restore.py#L14-L47) and the exact R-254 views saved at day 0, 10:06 and day 2, 09:26. The latter uses a later, sanitized snapshot. All data is fictional and held in memory.

| R-254 view | Clean controls accepted | Stopped before replay | Isolated after replay with identical fresh receipt | Isolated after replay with changed receipt |
|---|---:|---:|---:|---:|
| [4/5 · Voice pending](cap-254-restore.json#L5-L56) | 4 | 57 | 13 | 1 |
| [5/5 · Complete](cap-254-restore.json#L225-L271) | 3 | 69 | 14 | 2 |
| **Total** | **7** | **126** | **27** | **3** |

The [position tests](rehearse_cap_254_restore.py#L236-L259) removed each of 14 pending and 18 final records in turn, then repeated with an older account generation and with a duplicate replacing the missing record. These account for 96 of the 126 early stops. The other 30 tested specific omissions, conflicting results and missing or stale authority. No fresh receipt was computed for these early stops.

**Corrective rework.** The first model accepted a notification confirmation dated 08:40 for a 09:00 exit when the snapshot predated deletion. The later snapshot caught the discrepancy only because it already held a different value. The revised model checks the independently specified result for that request and destination. It rejected both the pre-exit result and a 09:01 result that predated the actual 09:02 proof. The [clean pre-exit control and both regressions](cap-254-restore.json#L138-L153) now behave as expected.

**Limits.** Authority, current processor results and a single contiguous journal are assumptions. Fixture timestamps distinguish result versions. Production needs independently verifiable, scoped result references and coverage for each source, including legitimate sequence gaps. The model cannot detect a fact omitted from every trusted source. It checks markers and decisions, with no live authentication, provider data, storage or traffic switch. These counts describe chosen scenarios and give no production failure rate.

## Developer acceptance tests

Extend [M5-02](../Shero_Acceptance_Tests.md#L75) and [Revision 7](../Shero_Acceptance_Tests.md#L278) on one disposable candidate build. The working files at base `95d647a` still [select one reconciled request](../../../scripts/restore.ts#L107-L115) and [skip closure for an existing deleted marker](../../../scripts/restore.ts#L54-L82). Keep the [existing after-commit checks](../../../scripts/restore.ts#L150-L196). Add these cases before relying on the receipt.

| ID | Arrange and act | Required result |
|---|---|---|
| **11a · Correct receipt, wrong records** | After a clean replay, separately return a session, queued send, AI observation, thumbnail or sharing grant. Remove the other account’s deletion marker or an unrelated profile. Read R-254 again. | Even with an identical view, isolate on each mismatch. Zero ordinary reads, sends, recreated access or new final events. Preserve unaffected records. [Examples](cap-254-restore.json#L163-L218) |
| **11b · Correct count, wrong job** | At 4/5 replace the voice job with an earlier attempt. At 5/5 remove a verified photo job. Try a different set of four completed destinations and a stale acknowledgment on a pre-exit snapshot. | Reject every substitution. Require exact current job identities and independent provider results. A verified 4/5 restore retains one unchanged retry and a pending receipt. |
| **11c · Missing history** | Include two exits and an unrelated active account. Remove each record, a whole exit, the newest record or a middle record replaced by a duplicate. Try the prior environment and an old account generation. | Detect each incomplete or conflicting range even if totals match. With no independent source, stop as unverified. Accept an intact replay, identical redelivery and correctly reordered delivery without extra effects. |
| **12a · Retention and backups** | Remove purge proof, restore a held copy after purge, substitute an old release or disposal decision, then remove the disposal record entirely. Repeat with an active authorized hold. | Keep the active hold only as authorized. Reject stale evidence and missing proof. [A stale disposal time left the full receipt unchanged, while a missing disposal changed it](cap-254-restore.json#L428-L443). Both must stop recovery. |
| **12b · Last-minute change** | After initial verification, commit another exit, make media unreachable or let a stale callback create an observation. Repeat while the primary is unavailable. | Invalidate prior checks. Isolate until all sources are current and all stores can be verified. Demonstrate the final check and switch cannot race a write. |
| **13a · Correct and repeat** | Repair the missing records from the authoritative sources, replay twice and deliver old callbacks. Compare the pending and complete controls on fresh clients. | No duplicate job, contact or completion. Preserve the original request time. Log any earlier false claim for separate review. Keep private status available only through verified proof. |

**Return evidence.** Record build, schema, snapshot generation, source coverage, before and after positions, rejected reason, per-store differences, late actions blocked, repair and retest result. Use opaque correlations and aggregate counts. Exclude credentials, receipt secrets and case content. [NIST SP 800-61r3, RC.RP-03 and RC.RP-05](https://nvlpubs.nist.gov/nistpubs/specialpublications/nist.sp.800-61r3.pdf#page=42) provide the recovery integrity context. The tests here are proposed Shero checks.

Run the offline comparison from the checkout root.

```sh
python3 -B resources/docs/trust-safety/rehearse_cap_254_restore.py | cmp - resources/docs/trust-safety/cap-254-restore.json
```

**Sign-off remains open.** Developer owns application tests. Infrastructure and providers must establish independent durability and actual disposal. Privacy, safety and counsel own exception scope and retention. Qualified independent review, human responder coverage and product-owner release approval remain separate.
