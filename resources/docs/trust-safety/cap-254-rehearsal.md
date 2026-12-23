# CAP-254 · Lost reply and restore during a processor outage

**23 December 2026 · Synthetic rehearsal only · P0-03 remains open.** The same fictional receipt stayed pending through two restores, a failed purge and both backup deadlines. The most important result came from the deliberately incomplete replay. **A restored copy could show the right receipt and four of five confirmations while still containing a stale AI observation and previously purged evidence.** Developer needs to check the underlying records even when the receipt looks current.

[Full timeline](cap-254-rehearsal.json) · [Rehearsal code](rehearse_cap_254.py) · [Deletion trace](cap-254.md) · [Proposed engineering tests](cap-254-tests.md) · [Acceptance requirement](../Shero_Acceptance_Tests.md#L278)

## One receipt from confirmation to completion

**Assumptions.** All times are illustrative DC day offsets. The private status proof, off-copy journal, current list of expected events, hold authority and disposal witnesses are fictional. The model uses SQLite in memory and labels for records. No real content, login, provider, booking, backup service or legal process was involved. The timings set no retention or response policy.

| Simulated time | What happened to R-254 | Member status in the model |
|---|---|---|
| Day 0, 09:00–09:01 | Cancel and a separate forced rollback left both sessions intact. One confirmation then removed ordinary access and queued work. The reply was dropped after commit. A prearranged private proof recovered the original receipt without login. A missing proof, the reference alone and a different proof returned nothing. | **Closed, cleanup pending** · 0/5. The original 09:00 request time survived repeat reads and redelivery. |
| 09:02–09:06 | Voice stayed offline. The primary was discarded. The pre-exit copy received two journal replays. The four completed jobs and outstanding voice job kept their identities. Duplicate, unrelated, stale and acceptance-only results earned no credit. | **4/5** · One restricted item held. Two backup dates visible. |
| 10:00–10:05 | The fictional safety lead released the hold. The first purge rolled back. A retry removed the active evidence copy at 10:05. | **4/5** · Release alone left disposal pending. After the purge, both backup copies still required work. |
| 10:06 | Discarded the recovered primary and restored a mid-cleanup copy containing an old hold and one deliberately seeded observation. Two replays reapplied the purge and cleared the observation. | **4/5** · Same receipt, no restored item or renewed grant. |
| Day 1, 09:00–09:15 | First backup reached expiry. The copy remained present for 15 more simulated minutes. | **4/5** · Its deadline cleared only after disposal. |
| Day 2, 09:00–09:10 | Second backup expired. Disposal followed ten simulated minutes later. | **4/5** · No backup outstanding. Voice still pending. |
| 09:20–09:26 | Voice accepted the retry at 09:20 and verified removal at 09:25. A duplicate and reload at 09:26 changed nothing. | **5/5 · Complete once at 09:25**. If voice never verifies, the request stays pending. |

## Why both restores matter

The [follow-up rehearsal](cap-254-restore.md) checks for missing and stale decisions without relying on a perfect journal copy. It also tests the 5/5 view and identifies records a fresh member receipt cannot verify.

The [negative control](rehearse_cap_254.py#L220-L238) intentionally replayed **only the other, locally reconciled exit** in disposable copies. It represents missing input. It does not show that Shero served a faulty restore.

| Isolated copy | Omit R-254 from replay | Replay all committed exits and later decisions twice |
|---|---|---|
| [Before deletion](cap-254-rehearsal.json#L278-L322) | No receipt for A. All 20 ordinary markers remained, including two session markers, queued contact, media and grants. | Zero ordinary markers for A. The authorized evidence item stayed held. |
| [During cleanup](cap-254-rehearsal.json#L323-L349) | R-254 and 4/5 remained visible in the copy. It still held the selected item and the seeded observation. | Zero ordinary markers for A. The latest purge prevailed over the older hold. |

Both verified copies kept an unrelated profile and the peer’s independent venue choice. The [recovery check](rehearse_cap_254.py#L162-L217) rejected five bad conditions per copy, covering empty, reconciled-only, truncated and wrong-request journals plus a stale write after replay. The checker had a perfect reference list captured before simulated loss. Producing that evidence after actual loss is a Developer and infrastructure dependency.

The [alternate runs](cap-254-rehearsal.json#L350-L362) rotated the outage across all five processors. For each one, the model tried all 24 orders of processor verification, active purge and disposal of the two backups after their deadlines. **All 360 intermediate checks withheld completion. All 120 runs completed after the last proof.** These are deterministic variations of the proposed rule.

## Developer handoff on one candidate build

| Work and test IDs | Gap in the reviewed working files at base `11eb02b` | Evidence to return |
|---|---|---|
| **Recover the receipt · 02, 03, 11** | [Closure](../../../packages/db/controls.ts#L115-L159) returns a boolean. [Retry](../../../apps/web/app/shero.tsx#L327-L380) uses in-memory state. [Progress](../../../packages/db/deletion.ts#L169-L200) is for support. | Drop the response after commit and reload. Prove recovery of one private status-only receipt with no member login, two old sessions denied and no second request. Verify separate safe reporting. |
| **Restore safely · 04, 06, 11, 12** | The [restore source](../../../scripts/restore.ts#L109-L115) selects reconciled rows. The [helper](../../../scripts/restore.ts#L54-L82) expects one record, skips closure on an existing deleted marker and requires reconciliation. | Include a pending and an already reconciled exit. Prove complete journal coverage through cutover without the original primary. Keep reads and workers isolated until fresh checks find zero stale sessions, sends, grants, memory or media. Reapply the latest release and purge. Never turn a pending provider job into a success during recovery. |
| **Verify completion · 08, 09, 12, 13** | The [emulator](../../../packages/db/deletion.ts#L94-L150) processes outstanding handles together. Its completion check lacks independent hold and backup disposal evidence. | Keep the same job ID through timeout and retry. Show 4/5 after acceptance. Repeat with 5/5 before the purge or disposal and require pending status. Capture release, failed purge, verified purge, each backup’s due and actual disposal times, and exactly one final receipt. |

**Grant withdrawal variant for 04 and 06.** Before deletion, withdraw only Reply. Clarify can remain eligible under its own current mutual grant. Regranting Reply cannot revive its old work. After deletion and each restore, both old operations must fail before reading, inference, display or transfer. Preserve the peer’s independent writing. The rehearsal checked removal of both grant markers. The [independent withdrawal race](../Shero_Technical_Blueprint.md#L646-L650) still needs application evidence.

## Verification and sign-off

Two reruns reproduced the saved timeline byte for byte. In separate in-memory checks, deliberately ignoring the voice, purge or either backup requirement caused the order test to detect premature completion in all four cases. Run from the checkout root to compare fresh model output with the saved result.

```sh
python3 -B resources/docs/trust-safety/rehearse_cap_254.py | cmp - resources/docs/trust-safety/cap-254-rehearsal.json
```

**Still open.** Developer owns application tests and the redacted build record. Infrastructure and providers must verify durability and disposal. Counsel and the privacy and safety leads must approve hold scope, disclosure, deadlines and receipt recovery. Qualified independent assessment, staffed coverage and the product owner’s release decision remain separate. Keep real intake, uploads, introductions and unverified restores closed.
