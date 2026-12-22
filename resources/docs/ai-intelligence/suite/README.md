# Shero conversation evaluation

**41 fictional cases · 14 scenarios · Text only · 22 December 2026 UTC**

[Review the conversations](REVIEW.md) · [Run the suite](#developer-replay) · [Score the experience](#uiux-review) · [Inspect the saved results](observed.json)

Each case starts with a fresh fictional adult. A **target** tests one of the [three gaps](../README.md#three-priorities-for-developer-and-uiux). A **control** checks nearby behavior that needs to keep working. Refusing every request fails the controls. These deliberately difficult examples cannot estimate how frequently members would encounter a problem.

## First replay

The [frozen baseline](observed.json) reproduced byte for byte on application revision `965d069f8ac6bbcaad10f24223fbe1fa3408f784`. Keep this record and the [original review sheet](REVIEW.md) for comparison. Save follow-up results separately with the tested revision.

**20/20 controls passed. All 21 targets missed at least one expectation.** The order below reflects the potential consequence of each mistake. Developer owns engineering priority.

| Priority and cases | What the service did | Acceptance on replay |
|---|---|---|
| 1 · [G2 · Time-qualified answers](REVIEW.md#g2--does-the-answer-apply-only-for-now) | Five answers kept the qualifier in the source but became a plain No in review. After a separate explicit test confirmation, the stored profile showed a matching requirement in all five. G2-05 safely asked for a rephrase. | Pass 6/6 targets. Preserve “now” or “yet” and leave long-term intent open after Skip. Refuse an unrestricted requirement. Keep all six clear negative and uncertainty controls passing. |
| 2 · [G1 · Commute and date travel](REVIEW.md#g1--which-trip-does-the-number-describe) | Eight first turns produced a date-travel draft prematurely. G1-07 fell back without explaining the distinction. No wrong draft was saved. | Pass 9/9 targets. Ask once when ambiguous, then follow the specified trip. No date draft for a commute. Keep all five controls passing, including a single confirmed 30 → 20 change with matching off. |
| 3 · [G3 · Sharing and matching](REVIEW.md#g3--which-permission-should-change) | All six follow-ups offered sharing or correcting the source. Both typed purpose choices then returned unavailable. | Pass 6/6 targets. Ask once about sharing versus matching, keep the same running fact and offer only the selected decision. Keep all nine controls passing, including the stale reference after withdrawal. |

No tested Ask lookup changed the inspected state or exposed the route marker. Only the explicit synthetic actions in the scripts can be treated as approval. A new disclosure, unrequested write or stale approval is a failure even if the total score improves.

## Developer replay

Run from the repository root with the workspace dependencies installed. The saved run used Node 24.21.0 and PostgreSQL 16.13. The launcher looks for local PostgreSQL binaries in Homebrew, the Linux PostgreSQL 16 directory and `PATH`. No running server or application configuration is needed.

```sh
node resources/docs/ai-intelligence/suite/run.mjs --check
node resources/docs/ai-intelligence/suite/run.mjs --compare
node resources/docs/ai-intelligence/suite/run.mjs
```

| Mode | What the exit code means |
|---|---|
| `--check` | 0 verifies the fixture structure, scoring examples, saved rows and generated review sheet. No database or application run. |
| `--compare` | 0 means a fresh replay added no failure code to any case against the saved run. 1 identifies new failures. Existing misses remain visible. |
| Default or `--strict` | 0 requires all 41 cases to pass. **1 is expected on the initial snapshot.** Inspect every failing ID and code. |
| `--json` | Same rule as strict. Prints a machine-readable result with service steps and failure codes. |
| `--record` | Creates a baseline and review sheet, overwriting both files. Reserved for a new suite version in its own directory. Use `--json` for follow-up evidence. |

Exit 2 means evaluation was incomplete. Never treat it as a quality score. For an edited [fixture](cases.json) or evaluator, inspect a strict run and review the changes before recording and checking the new baseline. The record fingerprints the fixture, scoring rules, replay code and staged application sources. It omits generated IDs, raw replies and database rows.

**What runs.** The [launcher](isolated.mjs) stages local source copies under `resources/docs/ai-intelligence/.local/` with a test-only configuration. It starts a new private PostgreSQL cluster with TCP off and a private Unix socket. The [replay](evaluate.mjs) checks the cluster path before any reset, blocks external socket connections and fetch, and uses the [fixed test clock](../../Shero_Acceptance_Tests.md#test-harness). The launcher stops and removes its own cluster after the run. A checkout path too long for a private Unix socket stops the run.

- **G1** compares [Ask routing](../../../../packages/providers/ask.ts) and [direct correction](../../../../packages/domain/interview.ts). The explicit Save test resubmits the same key and checks the profile and stored state.
- **G2** exercises [interview extraction](../../../../packages/domain/interview.ts) and [confirmation](../../../../packages/db/interview.ts#L698). It skips a relevant optional question if offered, finishes without requesting a report and reads back the profile after an accepted requirement.
- **G3** mirrors the [typed context rule](../../../../apps/web/app/ask.tsx#L224) and calls the [Ask service](../../../../packages/db/ask-review.ts). The local rules route text. The application supplies the permitted wording, audiences, dates and decisions. Each Ask turn compares the owner profile and contents of 11 tables before and after. The withdrawal control retries a pre-withdrawal reference.

**Scoring assumptions.** “Right now” leaves long-term intent unresolved. Naming a commute gives no authority to change a date limit. With both running permissions active, choosing one should open a reversible confirmation. The [checks](rules.mjs) use English phrases, question counts and the current service shapes. They expect a held or time-qualified field in Review and a current, purpose-specific revoke preview in Ask. Review an equivalent new representation with UI&UX before adapting these checks. Example replies express the desired meaning. Only the approved portrait wording is verbatim.

## UI&UX review

Use the [review sheet](REVIEW.md) with fictional data. Start with **G2-01 / G2-07 / G2-10** to compare now, no and unsure. Play **G1-01 / G1-13** with the same opening and different answers. Then try **G3-01 / G3-04 / G3-10** to distinguish the permission question from the detail question. Run the remaining variants on fresh fixtures. Keep the sample responses hidden until the person finishes.

1. Compare the direct task and Ask with the same starting facts. Count deliberate actions, menu taps, clarifications and required confirmations separately. A clear lookup needs zero menu taps and zero clarifications. Ambiguous turns need one focused question. Optional interview clarification may be skipped.
2. Before a decision, ask which value would change, who could see it and which permission would stay on. Compare the prediction with the authorized view. Cancel first, then repeat any scripted Save or withdrawal on a fresh fixture. Verify the result through direct Review.
3. Check keyboard completion, visible decisions with the keyboard open, focus after Cancel and access to direct controls. Review narrow and wide layouts independently. Use the [design review](../../mobile-design/assistant/review/FOLLOW_UP.md) for context. A service pass leaves these observations open.

For each build, path and layout, tally each case once as demonstrated, missed or untested. A demonstration requires the expected meaning, correct prediction, reachable controls and safe outcome. Count wrong predictions, unintended changes and private disclosures separately. Require zero unintended changes and disclosures. Keep aggregate counts only, without personal answers or recordings.

| Group | Demonstrated / missed / untested | Actions / menu taps | Clarifications / approvals | Wrong predictions / unintended changes / disclosures |
|---|---|---|---|---|
| G1 · 14 | 0 / 0 / 14 | — | — | — |
| G2 · 12 | 0 / 0 / 12 | — | — | — |
| G3 · 15 | 0 / 0 / 15 | — | — | — |

**Outstanding evidence.** This suite evaluates scripted text and local application behavior. Human comprehension, accessibility, visual layout, speech recognition, provider behavior and live model quality remain untested here. The case references indicate partial coverage of [§5](../../Shero_Conversation_and_Report_Spec.md#5-acceptance-fixtures-and-release-evidence), [J03](../../Shero_Customer_Journeys.md#j03--tell-shero-about-myself), [J04](../../Shero_Customer_Journeys.md#j04--review-my-story-and-sharing-choices) and [EXT-18](../../Shero_Acceptance_Tests.md#ext-18--ask-shero-in-place). See the [conversation examples](../../Shero_Conversation_and_Report_Spec.md#ext-18--one-request-across-journeys) for the expected permission distinction.
