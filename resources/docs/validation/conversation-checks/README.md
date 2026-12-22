# Clarifying private choices in Review and Ask Shero

22 December 2026 UTC · Fictional accounts · Local rules · Enrollment closed

The [unchanged conversation suite](../../ai-intelligence/suite/README.md) passed **41/41** on the isolated application changes. The [baseline](../../ai-intelligence/suite/observed.json) passed 20 controls and missed 21 targets. Strict replay after G2 passed 26, after G1 passed 35 and after G3 passed all 41. The separate checkout without any timeout changes also passed 41. The comparison detected zero new failures. No expectation was edited. This is a targeted regression set and says nothing about the prevalence of these mistakes.

| Scope | Targets | Controls | Engineering checks |
| --- | ---: | ---: | --- |
| G2 · J03 → J04 | 6/6 | 6/6 | A time qualifier remains with its source through Skip, Finish and private confirmation. A firm matching choice is rejected. No and Unsure remain distinct. |
| G1 · J04 | 9/9 | 5/5 | One question distinguishes commute from date travel. Only the date path can carry the proposed minutes into a private draft. Replaying an explicit save makes one change. |
| G3 · J04 | 6/6 | 9/9 | An ambiguous change after the running lookup asks which use. Typing the purpose or selecting its button opens a preview. Cancel restores input focus. Only the final button revokes the selected use. |

## Recovery and access

A previously collapsed family answer is revalidated against the original quote, field, span and polarity for the owner only. The old approval cannot authorize a new interpretation. An existing firm requirement holds the candidate out of search pending a correction and readiness check. An unrelated mismatch still fails source validation. There is no bulk rewrite of stored answers or permissions.

Two keyboard and navigation regressions were caught outside the 41-case score. The direct trip question lost focus when the preview button disappeared. It now receives focus with both answers in view before the first Tab. Keyboard tests cover the commute path, editing the answer, and choosing travel for dates. From a matching withdrawal preview, “Review my choices” used to open the sharing page. The link now takes the member to the selected fact’s matching section. The next Tab reaches its stop control. A sharing preview still leads to sharing. Both paths leave the profile unchanged.

The existing request and response shapes carry the clarification. A trip reference binds the proposed minutes to the owner, source and permission snapshot. A permission answer requires the purpose question for that same fact. No prompt log or new conversation table is involved. Tests include altered references, another owner, grant expiry without a revision change, unchanged wording and independent matching and sharing. Explicit revocation still checks the profile revision and both previous uses.

## Screenshots

Browser tests used a 390 × 844 CSS pixel viewport with typed keyboard events. These screenshots do not establish software-keyboard clearance, native-device coverage, screen-reader performance or live speech.

| Step | Chromium | WebKit |
| --- | --- | --- |
| Time-qualified source | [Review](chromium/time.png) | [Review](webkit/time.png) |
| Choose a trip | [Ask](chromium/trip.png) | [Ask](webkit/trip.png) |
| Private date limit | [Draft](chromium/date.png) | [Draft](webkit/date.png) |
| Direct correction | [Review](chromium/direct.png) | [Review](webkit/direct.png) |
| Choose a use | [Question](chromium/uses.png) | [Question](webkit/uses.png) |
| Keep sharing | [Matching decision](chromium/matching.png) | [Matching decision](webkit/matching.png) |
| Keep matching | [Sharing decision](chromium/sharing.png) | [Sharing decision](webkit/sharing.png) |
| Matching controls after Tab | [Running](chromium/matching-direct.png) | [Running](webkit/matching-direct.png) |
| Sharing controls | [Running](chromium/sharing-direct.png) | [Running](webkit/sharing-direct.png) |

See [verification](checks.txt) and [source hashes](sources.sha256). AI Intelligence maintains its independent replay and UI&UX maintains its design assessment.
