# CAP-254 · Preventing unrecorded exits and detecting shared rollback

**23 December 2026 · D5 / P0-03 remains open.** Require an independently recorded decision before removing account data or acknowledging closure. Require independent evidence of the latest decision before restoring service. If all surviving records can roll back together, **agreement cannot prove that a deletion never happened**.

[Synthetic results](cap-254-rollback.json) · [Offline model](rehearse_cap_254_rollback.py) · [Developer tests](#developer-acceptance-tests) · [Earlier cutover exercise](cap-254-cutover.md)

**Follow-up.** The [shared administrator rehearsal](cap-254-witness.md) replaces this exercise’s supplied freshness flag with checks on effective permissions, protected history and fresh responses.

## Local evidence and gaps

[Roadmap 1.8](../Shero_Product_Roadmap.md#L299), the [exit contract](../Shero_Technical_Blueprint.md#L640) and [acceptance case](../Shero_Acceptance_Tests.md#L278) require immediate loss of ordinary access, one private receipt and safe replay. Reviewed working files at base `95d647a` show two paths.

| Path | Evidence checked | Proof still needed |
|---|---|---|
| Member confirmation | [DELETE me](../../../packages/db/account.ts#L401-L403) calls [closeAccount](../../../packages/db/controls.ts#L115-L158). The same database receives the deleted marker, [receipt and jobs](../../../packages/db/deletion.ts#L11-L26). The [migration](../../../packages/db/migrations/021_deletion.sql#L43-L52) revokes public privileges and backfills earlier local markers. | Which identities can change closure state or issue success, including indirect writes and historical imports? A primary-only exit disappeared without a trace in the [earlier control](cap-254-cutover.json#L210-L219). |
| Recovery | The [saved M5 drill](../validation/m5/restore.json) used a reconciled exit. The [restore helper](../../../scripts/restore.ts#L54-L82) calls the closure routine with an existing receipt from a [surviving source](../../../scripts/restore.ts#L107-L115). | Prove recovery can apply only a previously recorded decision, including pending exits. Show that a common restore cannot also erase the evidence used to check it. |

## Proposed controls

1. **Restrict who can start a deletion.** Only the authorized exit service may accept explicit confirmation. Cancel is inert. Enforce this at the storage boundary. Deny direct account removal, closure markers, receipt creation and cleanup jobs to ordinary application, support, worker and restore roles. Give recovery only verified replay rights. Require two authorized people and independent audit for exceptional maintenance. Reconcile storage changes and success responses to decisions, including legacy routes.
2. **Record the intent before acting.** Use an append-only record called the witness, outside the administration, backups, account recovery and restore permissions of both the admission service and deletion journal. Reserve a unique position and immediately deny ordinary access and dispatch for that account generation. Persist the admission and journal decision, then record their exact agreement at the witness before any destructive action. An asynchronous copy made after success leaves a loss window.
3. **Require the same evidence on every route.** Bind each position to the source, account generation, request, private receipt reference, time, scope version and decision revision. Under the existing locks, apply that decision once, verify revocation and required jobs, then expose one status-only closure receipt. Check this on retry and private lookup too. A timeout stays unresolved. Locate the original intent, verify authority and resume once. Never infer consent or rebuild an already committed decision from a retry.
4. **Compare before replay and again at activation.** Read the latest witness directly from its independently controlled service. Verify its identity, continuity from the approved baseline and current writer generation. Compare all positions and fields in both directions, including outstanding intents. Reject a cached response, an unexplained gap, an extra entry, a changed scope or a reset history. Serialize activation with new reservations and decision changes. Check fresh evidence during normal operation as well.

**How to establish freshness.** For each source the witness must durably advance its last accepted position and revision with each append. Allow conditional append only against the current version. The recovery team must obtain a fresh read of that version using a separately provisioned identity. Verify the expected source list and witness identity from outside the restore. Prove that ordinary administrators cannot replace the service, revert its version or change its retention rules. If the same recovery authority can reset all of these, treat the whole interval as unverified.

**On disagreement or uncertain independence**, stop affected reads, matching, sends, destructive work, success claims and activation. Preserve all versions, alert the incident lead and backup, and investigate possible exposure. Keep safe reporting and private request intake available separately. Show uncertainty without disclosing account existence. Never choose a winner by majority or reset the witness to match the restore.

**To resume**, independently verify a complete source, resolve outstanding intents under original authority, replay twice in isolation and check [actual stores, holds, processors and backups](cap-254-restore.md). Repeat the [conditional switch](cap-254-cutover.md#developer-acceptance-tests) against unchanged evidence. Keep isolation if any interval lacks proof. A witness can identify missing decisions without containing enough information to reconstruct them.

Minimize linkable data to opaque references and necessary versions. Keep receipt secrets, member content, contact details and case material out. Require a reviewed retention and disposal rule covering every restorable generation and unresolved duty. [NIST SP 800-53 Rev. 5 AU-9(2)](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-53r5.pdf#page=101) addresses separate audit storage. [NIST SP 800-61r3 RC.RP-03 and RC.RP-05](https://nvlpubs.nist.gov/nistpubs/specialpublications/nist.sp.800-61r3.pdf#page=42) address integrity checks before and after restoration. The protocol above is a Shero proposal.

## Synthetic results

The fictional first account A has one outstanding job. E confirms a new exit with five jobs. B is unrelated. The candidate predates both exits.

| Exercise | Observed in memory |
|---|---|
| [Unrecorded deletion](cap-254-rollback.json#L3-L23) | Cancel changed nothing. Thirteen invalid attempts failed, including direct removal, a marker, a job, replay, success without a record and a changed-scope retry. Valid confirmation and retry returned `R-cut` with one new position and five new jobs. |
| [Loss at six stages](cap-254-rollback.json#L24-L55) | Withheld success at reservation, admission, journal write, resolution and witness commitment before local application. After application a lost reply was recoverable. All six recovered the same receipt and retry result. |
| [Shared rollback](cap-254-rollback.json#L56-L109) | In all six variants the admissions and journal agreed. Rolling both back through position 1 conflicted with witness position 2. At equal length, changing E’s generation, request, receipt or scope in both records also failed. A lagging witness failed in the opposite direction. All stopped before replay. Only the missing-tail case received a verified archive in the exercise. Replaying it twice preserved two receipts, six pending jobs and only B’s ordinary data. |
| [Late changes](cap-254-rollback.json#L110-L114) | Unverified evidence stopped confirmation and a later switch. A new reservation after verification also stopped activation before the admission count changed. |
| [Blind control](cap-254-rollback.json#L115-L124) | Rewind all three histories, including the witness. The surviving state was identical to a run in which E never exited. **Comparison missed the rollback.** Only the separately supplied loss of trust prevented activation. |

**Assumptions and correction.** This single-process model serializes in-memory SQLite steps. Its [three storage guards](rehearse_cap_254_rollback.py#L64-L96) cover only the modeled writes. The [witness](rehearse_cap_254_rollback.py#L24-L62) uses fictional labels, ordered positions and a supplied freshness flag. Identity, the ability to resume an authorized intent and archive integrity are assumptions. An unresolved record or untrusted witness blocks ordinary access across the fixture. The prior model’s internal decision lookup could reveal a reference before the new checks. [Lookup and retry](rehearse_cap_254_rollback.py#L168-L196) now share the publication check, including after switching to the restored copy.

Reproduce locally from the repository root.

```sh
python3 -B resources/docs/trust-safety/rehearse_cap_254_rollback.py | cmp - resources/docs/trust-safety/cap-254-rollback.json
```

## Developer acceptance tests

**Proposed and unrun on Shero.** Extend [D5](cap-254-tests.md) and [M5-02](../Shero_Acceptance_Tests.md#L75) on one disposable build with fictional identities, two devices, a leased send and a separately held expected history unavailable to recovery. Developer owns integration tests. Infrastructure supplies deployed-role equivalents and evidence of separation.

| ID | Arrange and act | Required result |
|---|---|---|
| **02a · Exclusive intake** | Enumerate service, worker, support, import, maintenance and restore identities. Exercise permitted test doubles for direct closure, cascades, marker, job and receipt writes without a decision. Repeat through normal confirmation and cancel. | Every unauthorized action is denied and recorded outside the restore domain. No change or success on refusal or cancel. One legitimate decision. Restore can only reapply that exact decision. |
| **02b · Interrupted confirmation** | Disconnect the witness before acceptance. Then lose the primary at each of the six stages above. Retry concurrently with the same request and with changed scope. | No unwitnessed removal or success. From reservation, deny reads and contact on both devices. Recover once using original authority. Reject conflicts, preserve one job per destination and withhold activation for unresolved positions. |
| **03a · Private status** | Drop each response. Check status via an authorized fresh client and separately with a support reference alone. Remove a required job before publication. | No premature receipt through either response or lookup. Privately recover the same receipt after verified application. No account disclosure from a reference alone. An absent required job blocks success. |
| **12h · Shared rollback** | Restore both earlier histories including their claimed end position. Substitute the four fields above at equal length. Also omit a partition and lag the witness. | The two-record comparison alone can pass. The independent comparison must block every discrepancy before replay or activation. No ordinary access, retry that recreates history, or stale dispatch. Preserve evidence and alert. |
| **12i · Trust lost** | Simulate a single administrator, backup policy or recovery credential affecting all copies. Repeat with an old cached response and with the witness unreachable. | Demonstrate the blind control. Require independent evidence that normal administrators cannot rewind the witness, its history or its trust settings. Withhold activation whenever that proof is unavailable. Equality alone never clears this test. |
| **12j · Late reservation** | Pause between verification and switch. Lose witness access or reserve another exit before its admission appears. Reverse the order in a second run. | Invalidate stale verification or immediately deny access on the newly active copy. Verify no stale writer, session or delivery succeeds. Safe reporting remains reachable. |
| **13c · Recovery** | Withhold the archive, then provide an independently validated full copy. Replay twice with one processor offline, an active hold and a scheduled reminder. Include [RS-04](../Shero_Acceptance_Tests.md#rs-04--denominators-consent-and-deletion) where supported. | Stay isolated without a complete source. After repair verify two receipts, six distinct pending jobs for this fixture, B intact and zero restored access for A or E. No [research keys, linkage, reminders or results](../Shero_Technical_Blueprint.md#L709) return. Keep final completion pending until all remaining obligations clear. |

**Return for review.** Attach build, schema, role and restore-permission matrix, independently observed request and response counts, per-source boundaries, mismatches, route decisions, access and dispatch checks, corrective reruns and redacted incident evidence. Label unsupported paths explicitly.

**Sign-off remains separate.** No application, live system, provider or device was tested. Independent durability, access control, privacy and retention review, processor evidence, a staffed lead and backup, qualified independent assessment and product-owner release approval remain outstanding. Keep unverified restores, real intake, image uploads and introductions closed.
