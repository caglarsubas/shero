# CAP-254 · Can the deletion witness survive a shared administrator?

**23 December 2026 UTC · D5 / P0-03 remains open.** The proposed witness records each deletion request and decision outside the application database. In the rehearsal one inherited permission let the restore operator roll it back too. All three restored records agreed on **one exit when two had occurred**. Revoking the permission and restoring the missing history still left an incident requiring review.

[Synthetic results](cap-254-witness.json) · [Rehearsal code](rehearse_cap_254_witness.py) · [Developer tests](#developer-acceptance-tests) · [Previous rollback exercise](cap-254-rollback.md)

## Evidence required before trusting a restore

**Independence** means a person or automated process that can roll back the application cannot also rewrite the evidence or decide that its own restore is safe. **Freshness** means this specific restore covers every accepted request and decision through the instant it starts serving. A new reply can describe an old database.

| Proposed check | Evidence to collect | Reject when |
|---|---|---|
| **Trace effective authority** · Infrastructure and security | From independently obtained inventories, trace people, service accounts, parent organizations, nested groups, identity resets, emergency access, automation and provider recovery to their effective permissions. Include temporary grants from the oldest recoverable copy through activation. Reconcile the inventory against the approved baseline and change history. | A role, identity, delegation or interval is unknown. One actor can rewind the witness, replace its verifier or expected sources, weaken retention, erase the audit trail or override isolation. Include indirect paths and control of both approver identities. |
| **Protect the last accepted state** · Developer and Infrastructure | Maintain a checkpoint outside the shared restore permissions. For every source, bind the service identity, generation, position, decision revision and exact history of reservations and commitments. Advance conditionally from the previous version before acknowledging either step. Preserve proof of continuity across rotation, migration and failover. | A snapshot can reset the checkpoint, the latest write is uncertain or replication can lag an acknowledged decision. Keep ordinary access blocked for reserved exits. Never initialize the expected position from recovered rows. |
| **Read current evidence** · Developer | Use a separately provisioned verifier and an approved source inventory. Obtain an authenticated, uncached read bound to a new single-use request, this candidate and writer generation. Measure elapsed time at the verifier. Compare every source and outstanding intent against a current read of the protected checkpoint and the [admissions and journal](cap-254-cutover.md). | Missing, additional, substituted or retired sources, mismatched content at equal counts, expired or reused responses, uncertain time or an unreachable authority. A timestamp alone cannot show that no newer decision exists. |
| **Authorize the switch once** · Developer and incident lead | Recheck during isolated replay, at verification and at activation. Serialize the switch with admissions and policy changes. Bind it to the same candidate, build, source inventory, policy revision, writer generation and decision history. Enforce revocation on subsequent reads and dispatch. | Any change invalidates the earlier decision. Require fresh verification. Reopening after a suspected compromise also requires a reviewed incident disposition. |

**Where the proof ends.** The checkpoint is the independently protected record of what the witness had already accepted. It can be a provider-enforced capability if its guarantees and control boundaries are verified. Another copy under the same recovery authority adds no independent evidence. Require provider documentation, effective-policy exports, witnessed denials and recovery evidence showing that the protected state and verification rules survive the modeled failure. Document residual dependence on privileged provider access and collusion. If those assumptions cannot be supported, keep the copy isolated.

## Shared administrator rehearsal

| Step | Observed in the [fictional run](cap-254-witness.json#L3-L19) |
|---|---|
| 1. Record A, then E | Each exit had a reservation and commitment. Four events were protected. A had one outstanding cleanup job and E had five. |
| 2. Lose the primary and grant indirect access | The restore operator inherited witness recovery through a restore group, recovery desk and backup maintainer. Restoring admissions, journal and witness to A alone left two events. The ordinary comparison accepted their agreement. The permissions check stopped recovery before replay. |
| 3. Revoke the extra grant | The restored witness still returned two events against four in the protected checkpoint. The comparison blocked recovery and status publication. |
| 4. Supply the complete fictional archive | Data agreed again. Unreviewed permission changes kept the incident open and the candidate isolated. No clearance was simulated for this copy. |

**Other synthetic checks**

- [Permissions](cap-254-witness.json#L20-L34). With separate permissions the operator could restore the databases but could not rewind the witness. The first version of the model accepted an inventory missing the recovery desk. After adding an inventory check, the missing role, unknown delegation, missing membership, temporary grant and automated delegation all stopped recovery.
- [Inventory regression checks](cap-254-witness.json#L73-L89). Removing each of the 10 declared entries separately stopped recovery. Giving any of the five fictional identities any of six protected actions also stopped recovery in all 30 combinations. These checks cannot reveal an identity omitted from both the baseline and the supplied inventory.
- [Freshness and writes](cap-254-witness.json#L35-L54). All **12** faults after verification stopped activation. A reused reply failed the request check. A new reply carrying old data failed the position check. Replacing scope at the same position failed the content check. Two unavailable checkpoint writes and one stale writer were refused. Changing the candidate before verification also invalidated replay.
- [Separate clean recovery](cap-254-witness.json#L55-L66). Two receipts survived, six jobs remained pending and only unrelated B retained ordinary access. Reusing the switch failed. A subsequent role conflict blocked ordinary access and status.
- [Limit of detection](cap-254-witness.json#L67-L72). When the exercise also rewound the checkpoint and policy history, the compared evidence matched a history with no second exit. **The comparison missed the loss.** Activation was deliberately left unattempted.

**Model assumptions.** The [verifier](rehearse_cap_254_witness.py#L81-L149) uses a declared role inventory, one fictional source, local counters, two simulated ticks as an expiry boundary and full synthetic tuples for exact comparison. The checkpoint advances in a serialized in-memory step. This replaces the [earlier supplied freshness flag](rehearse_cap_254_rollback.py#L436-L461) with explicit checks. Authenticity, complete inventories, independent custody, distributed atomicity and a production timeout still need separate evidence.

Reproduce from the repository root.

```sh
python3 -B resources/docs/trust-safety/rehearse_cap_254_witness.py | cmp - resources/docs/trust-safety/cap-254-witness.json
```

## Developer acceptance tests

**Proposed and unrun on Shero.** Extend [D5](cap-254-tests.md#recovery-and-completion) on one disposable build with two fictional exits, two devices, B, an outstanding processor, a leased send and a separately held expected history unavailable to recovery. Use test doubles for identity, time, infrastructure and provider operations.

| ID | Exercise | Required result |
|---|---|---|
| **02c · Checkpoint writes** | Interrupt reservation and commitment separately. Lose the reply after persistence, then race a stale writer with a retry. | No destructive change or success without both records. Keep a reserved account denied. Resolve uncertainty by lookup. One original exit, receipt and job per destination survive. |
| **12k · Authority** | Compare approved and effective permissions. Omit a group, a membership and a service identity. Exercise indirect identity recovery, emergency access, automated deployment and both approvers controlled by one person. | Return the precise conflict or missing evidence. Reject every unverified path. Under separate permissions, show that ordinary restore succeeds only for the application copy and cannot change protected evidence. |
| **12l · Shared administrator** | Repeat the four steps above. Also grant and remove the role between observations. | Preserve the original permission history and denial independently. Block missing decisions even after revocation. Data repair alone cannot clear the incident. No candidate traffic or success receipt. |
| **12m · Current reply** | Replay a prior reply with correct content. Request a fresh reply from a stale source. Vary source identity, generation, deadline, clock continuity and connectivity. | Record separate reasons. Require an unused request and current content from every expected source. Fail at the approved expiry boundary. No cached fallback. |
| **12n · Complete history** | Substitute cleanup scope at the same position, lose a partition or add a source. Rehearse migration and rotation with and without verified continuity. | Reject every unexplained difference. Require the full interval from the oldest recoverable copy through the last event, including open intents. |
| **12o · Activation race** | Change the candidate before verification. After verification vary permissions, admit another request, retry a consumed decision and return a former writer. Repeat just after activation. | No stale activation, renewed use or dispatch. Revalidate the exact candidate. Stop affected access immediately if authority becomes uncertain after activation. |
| **12p · Shared trust failure** | In an intentionally invalid fixture rewind policy history and checkpoint too. Keep the true history outside the process for comparison. | Demonstrate the false agreement. Require separate evidence of control boundaries before opening. If the actual design permits this reset or cannot exclude it, block release. |
| **13d · Clean control** | Use a fresh, independently scoped fixture. Replay twice, inspect stores and retry both private receipts. Include [RS-04](../Shero_Acceptance_Tests.md#rs-04--denominators-consent-and-deletion). | Two original receipts, six pending jobs in this fixture, B intact. No revived session, contact, Nosy data, follow-up, research linkage or inferred result. No final erasure claim while any obligation remains. |

**Incident response.** Stop affected access, dispatch, destructive work, status claims and activation. Preserve the conflicting versions and alert the safety lead and backup. Maintain separate safe reporting and private request intake. Review the affected period, possible exposure and obligations with privacy and counsel. Require independently verified history, corrected authority, clean store checks, a fresh switch decision and documented human clearance before restart.

**Evidence to return.** Record the build and fixture, reviewer roles, authority paths, protected change history, per-source versions, observed elapsed times, denial reasons, switch outcomes, access and dispatch counts and corrective reruns. Use opaque test references. Exclude secrets, member or case content and receipt credentials. Privacy review must set retention and disposal rules.

## Evidence boundary

The [roadmap](../Shero_Product_Roadmap.md#L299), [exit contract](../Shero_Technical_Blueprint.md#L640), [acceptance case](../Shero_Acceptance_Tests.md#L278) and [first Revision 7 check](../Shero_Revision_7_Development_Order.md#L73) require safe recovery. Rechecked at `9a75a6a`, [local jobs](../../../packages/db/deletion.ts#L11-L26), the [restore source](../../../scripts/restore.ts#L91-L115) and [saved M5 result](../validation/m5/restore.json) show one reconciled synthetic exit. They do not establish independent administration or current external evidence.

[NIST SP 800-53 Rev. 5 AC-5](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-53r5.pdf#page=63) and [AU-9](https://pages.nist.gov/oscal-tools/demos/csx/baseline-reviewer/) inform separation of duties and audit protection. [NIST SP 800-61r3 RC.RP-03 and RC.RP-05](https://nvlpubs.nist.gov/nistpubs/specialpublications/nist.sp.800-61r3.pdf#page=42) inform recovery checks. The protocol and tests are proposals for Shero.

**No sign-off.** No application, real identity system, device or provider was tested. Infrastructure evidence, privacy and retention decisions, staffed response, qualified independent security review and product-owner approval remain outstanding. Unverified restores, real intake, image uploads and introductions stay closed.
