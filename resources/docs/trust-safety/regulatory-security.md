# DC pilot · Regulatory and cybersecurity review

**23 December 2026 · Hold real intake, image uploads and introductions.** Shero has local safeguards for revocation, restricted evidence, withdrawal, deletion and fraud appeals. The reviewed records do not establish which real parties may process member information, whether deployment controls work together or whether an incident can be contained and recovered from. These are release evidence gaps. No exploit finding or compliance certification is implied.

[CAP-254 deletion trace](cap-254.md) · [Developer tasks and acceptance checks](developer-security.md) · [DC and federal review for counsel](dc-federal.md) · [Pilot register](README.md) · [Roadmap §5](../Shero_Product_Roadmap.md#5-what-must-work-before-real-introductions)

## Priorities for Developer

| Order | Release consequence | First deliverable |
|---|---|---|
| **1 · Start now** | No sensitive intake. People need to control access to their information and verify what remains after leaving. | Start [D5 · verified erasure](developer-security.md#d5--reconcile-deletion-holds-and-recovery) in line with [Revision 7](../Shero_Revision_7_Development_Order.md#pilot-decisions-and-first-checks). [D1](developer-security.md#d1--match-data-use-to-permission) traces data and recipients. [D2](developer-security.md#d2--bind-identity-to-each-authorized-action) verifies login, recovery, MFA and revocation. |
| **2 · Also blocks intake** | Hold enrollment until the deployment, incident response, child protection and accessible recourse are verified. | Prepare the legal routes now. Connect [D3–D4](developer-security.md#d3--establish-the-deployment-baseline) deployment and detection controls to [D6–D7](developer-security.md#d6--separate-age-holds-from-child-protection-reports) reporting, access and appeals in one authorized rehearsal. |
| **3 · Before enabling each path** | Keep unapproved AI processing, recording, real images and proposals off. A required path also blocks intake. | [D8–D10](developer-security.md#additional-gates) prove isolation, screening, removal and suppression of stale contact. Determine platform-level removal duties before opening even a text-only pilot. |
| **4 · Dated follow-up** | No external fraud notices from the fixture. | [D11](developer-security.md#d11--before-the-october-2027-fraud-notice-rule) plan the federal notice workflow before October 20, 2027. |

## Regulatory review

The [DC and federal issue list](dc-federal.md) assumes a free, invitation-only DC web pilot for adults. It distinguishes obligations that depend on jurisdiction, data, provider or platform status from Shero’s own stricter choices. The most important operational gap is the difference between a case record and a completed response. A pause does not prove containment. An image screen cannot fulfill a removal request. A fraud finding and a notice to another member are separate actions.

## Cybersecurity review

The table compares selected [NIST CSF 2.0 outcomes, Appendix A](https://nvlpubs.nist.gov/nistpubs/CSWP/NIST.CSWP.29.pdf) and [OWASP ASVS 5.0.0 requirements](https://asvs.owasp.org/) with the evidence available. Numbers in the last column refer to the [pinned ASVS requirements](https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.csv). They identify related technical checks. Legal decisions remain with counsel. No ASVS level or CSF tier has been assessed.

| NIST outcomes | Evidence checked | Missing proof and proposed handoff | Related ASVS 5.0.0 |
|---|---|---|---|
| **Govern** · GV.OC-03, GV.RR-02, GV.SC-05 | [Research checkpoints](../Shero_Market_Research_and_Engineering_Guide.md#L464-L483) and [release requirements](../Shero_Acceptance_Tests.md#release-decision) | **D1, D4.** Decide applicability, assign incident authority and review processor terms against actual data uses. | 14.1.1, 14.1.2 |
| **Identify** · ID.AM-02, ID.AM-07, ID.RA-03, ID.RA-05 | [Record types](../Shero_Technical_Blueprint.md#L47-L59) and [local build checks](../BUILD_STATUS.md#L117-L125) | **D1, D3.** Reconcile actual stores, dependencies, service boundaries, likelihood, impact and treatment owners. | 15.1.1, 15.1.2 |
| **Protect** · PR.AA-02, PR.AA-03, PR.AA-05 | [Session controls](../validation/m19/README.md#L35-L38), [handover](../validation/m22/README.md#L16-L18), [recovery](../validation/m23/README.md#L13-L18) | **D2, D7, D10.** Verify live-provider assurance in approved staging and current actor, role, object and field permissions at every use. | 6.3.3, 6.3.4, 6.4.4, 7.4.1, 8.2.1–8.2.3, 8.3.2 |
| **Protect** · PR.DS-01, PR.DS-02, PR.PS-01, PR.PS-02 | [Demo deployment refusal](../../../tests/account.test.ts#L46-L86). No deployment-wide assurance report located. | **D3.** Prove secure configuration, transport, private caching, keys, secrets, dependency upkeep and separation from test modes. | 3.3.1, 3.3.2, 11.1.1, 12.2.1, 13.3.1, 14.3.2, 15.2.1, 15.2.3 |
| **Protect** · PR.DS-10, PR.AA-05 | [M24 privacy](../validation/m24/README.md#L11-L16), [M25 screening](../validation/m25/README.md#what-was-checked), [local voice limits](../validation/voice-route/README.md#L24-L30) | **D1, D8, D9.** Verify approved destinations and data minimization, actual upload restrictions and protection of metadata. | 5.2.1, 5.2.2, 13.2.4, 14.2.3, 14.2.6, 14.2.8 |
| **Detect** · PR.PS-04 supports DE.CM-03, DE.CM-06, DE.AE-08 | [Staff access records](../../../tests/access.test.ts#L92-L99) and [case evidence access](../../../tests/evidence.test.ts#L191-L241) | **D4.** Demonstrate protected logs, actionable alerts, provider monitoring and acknowledgment without leaking evidence. | 16.1.1, 16.2.5, 16.3.1, 16.3.2, 16.4.2, 16.4.3 |
| **Respond** · RS.MA-04, RS.AN-06, RS.CO-02, RS.MI-01 | [Fictional incident](incident-tabletop.md#L37-L49), [M5 metadata drills](../validation/m5/README.md#L18) and [M26 appeal](../validation/m26/README.md#acceptance-checks) | **D4, D6, D7, D9, D11.** Verify containment, independent review of interventions, separate reporting routes and auditable decisions. | 2.3.1, 8.3.1, 16.3.3 |
| **Recover** · PR.DS-11 supports RC.RP-03, RC.RP-05, RC.RP-06 | [Simulated restore](../validation/m24/restore.json) and [queue stop tests](../../../tests/operations.test.ts#L247) | **D5, D10.** Demonstrate backup integrity, processor reconciliation, lawful holds, safe expiry and controlled restart. | 7.4.2, 14.2.4, 14.2.7 |

Use [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html) to select authentication and recovery assurance and [SP 800-61 Rev. 3](https://csrc.nist.gov/pubs/sp/800/61/r3/final) for incident planning. For D8, [OWASP LLM01, LLM02 and LLM06](https://genai.owasp.org/llm-top-10/) support treating model input as untrusted, limiting disclosure and keeping action authority in the service. The [federal preservation rule](https://www.law.cornell.edu/uscode/text/18/2258A) has a specific NIST connection if it applies. This comparison cannot establish that preservation duties are met.

## What was verified

Reviewed the working Revision 7 specifications alongside saved evidence at checkout `d7b133a`. All **315 listed files** matched their respective manifests. [M25](../validation/m25/evidence.sha256) accounted for 38, [M26](../validation/m26/evidence.sha256) for 99 and [offline voice](../validation/voice-route/evidence.sha256) for 178. The three builds differ.

The [M5](../validation/m5/restore.json), [M19](../validation/m19/restore.json), [M22](../validation/m22/restore.json), [M23](../validation/m23/restore.json) and [M24](../validation/m24/restore.json) restore records each show two ledger replays, five simulated confirmations, preserved selected evidence and zero remaining delivery jobs. These checks establish consistency of saved artifacts. No application, live service, provider, real member or staffed test was run in this review.

## Decisions still open

1. **Founder and qualified counsel** confirm geography, providers, data use, legal triggers, policies and budget. The [roadmap’s $400 review allowance](../Shero_Product_Roadmap.md#8-revenue-capital-and-expansion) is a planning figure.
2. **Developer** returns the [evidence package](developer-security.md#evidence-to-return) for a single identified candidate. **Safety lead and backup** separately demonstrate response and recovery. The original [human protocol](../validation/m5/acceptance/human.md) is pending.
3. **Independent privacy, security and safety reviewers** evaluate scope, unresolved issues and corrected retests. **The product owner** separately decides release for a named build, environment and cohort under the [release criteria](../Shero_Acceptance_Tests.md#release-decision). No approval is recorded here.
