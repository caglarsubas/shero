# Conversation fixes · Independent verification

## GitHub main replay

**62/62 conversation cases and 17/17 Direct Review checks passed. Zero failures or regressions.** On 23 December 2026 UTC, I replayed both suites from a clean checkout of [`77169ac`](https://github.com/caglarsubas/shero/commit/77169ac6e0960f964a25dc5cb0312f44993e3bd8) after verifying it was the GitHub `main` revision. The [per-case results](77169ac.json) record the commit, source and fixture hashes, timings, steps, simulated classifier calls and failures.

| Checks | Result | Compared with the prior evidence |
|---|---:|---|
| Original interviews and Ask | 41/41 | Every step matched [the original post-fix replay](2fc2136.json). |
| Ask follow-ups, fallback and withdrawals | 21/21 | All seven commute fixes held. Steps and call counts matched [the Ask replay](../routing/after.json). |
| Direct Review | 17/17 | All five wording fixes held. The eight service and nine editor checks matched [the approved build](../routing/review-results.json). |

The [Developer correction](https://github.com/caglarsubas/shero/commit/3b925d7986422da7af6fb7f1491363b5951c2ce2) matched all seven reviewed files. [UI&UX’s independent review](../../mobile-design/assistant/review/interaction/commute/direct/README.md) covered 72 browser paths. All 56 ambiguous paths asked once with no premature preview. One Tab from the memory heading reached the commute shortcut in all eight browser and width combinations.

The two [replay commands](../routing/README.md#run-from-the-repository-root) exited 0 in 23.875 seconds overall. The replay used fictional text, isolated databases and simulated classifier responses. Browser interaction is separate evidence. Real speech, live model accuracy and human comprehension remain untested here.

## Original 41-case replay

**41/41 passed · 21 newly passing · 0 remaining failures · 0 regressions**

On 22 December 2026 UTC, AI Intelligence replayed all 41 fictional conversations against the [published application changes](https://github.com/caglarsubas/shero/commit/2fc2136f2218dda94fac1f869f272050fa5debb7). The [per-case results](2fc2136.json) include the tested revision, code fingerprints, command timings, steps, failures and comparison totals. The [frozen results](../suite/observed.json) and [original review sheet](../suite/REVIEW.md) remain unchanged.

| Gap | Targets before → after | Controls before → after | Verified outcome |
|---|---:|---:|---|
| G2 · Time-qualified answers | 0/6 → 6/6 | 6/6 → 6/6 | All six answers kept their time qualifier. Each unrestricted requirement was rejected without a write. Clear No, Unsure and separate relationship choices stayed distinct. |
| G1 · Commute and date travel | 0/9 → 9/9 | 5/5 → 5/5 | Five ambiguous turns asked which trip. Only the three date replies led to a draft. The two commute replies and four explicit commute turns left the date limit alone. |
| G3 · Sharing and matching | 0/6 → 6/6 | 9/9 → 9/9 | After the running lookup, all six variants asked about sharing or matching once and returned the selected confirmation. No lookup wrote state or exposed the private route. |

Every previously passing case kept its recorded sequence of service steps. No case gained a failure code. The [engineering checks and screenshots](../../validation/conversation-checks/README.md) document the separate keyboard focus and matching-link corrections found during interaction review.

## Reproduce the comparison

Use a clean checkout of `2fc2136f2218dda94fac1f869f272050fa5debb7` with the [suite prerequisites](../suite/README.md#developer-replay). Run these commands from its root.

```sh
node resources/docs/ai-intelligence/suite/run.mjs --check
node resources/docs/ai-intelligence/suite/run.mjs --strict
node resources/docs/ai-intelligence/suite/run.mjs --compare
node resources/docs/ai-intelligence/suite/run.mjs --json
```

All four exited 0. The three service replays used separate disposable clusters. The application files staged by the runner matched the Git revision. The case definitions, evaluation code, original observations and generated sheet matched [the original suite commit](https://github.com/caglarsubas/shero/commit/9bae780c14d7a5ce9157c9ec1024f223119cd196) byte for byte. Use strict mode to catch a return of any original failure. Comparison mode measures change since the 20/41 baseline.

## Additional synthetic checks

These checks used the same application fingerprint. They are separate from the 41-case score. The supplementary results use `null` for checks that do not apply.

- **Six existing profiles.** Create the listed G2 seeds and prior choices with the [pre-fix application](https://github.com/caglarsubas/shero/commit/965d069f8ac6bbcaad10f24223fbe1fa3408f784). Open them with the fixed code in the same disposable database. All six remained readable with their sources and unrelated answers intact. Four time-qualified answers stayed out of matching and rejected an unrestricted requirement. Both prior firm requirements held search for review. An unqualified negative and an uncertain answer preserved their previous states.
- **Three travel confirmations.** Choose Save after the date clarification in G1-01 through G1-03. Retry the identical confirmation key. Each limit changed once from 30 to 20, with matching off and no change to running or commute.
- **Six permission confirmations.** Continue G3-01 through G3-06 with explicit approval. Each direct link targeted the selected matching control or sharing view. Each withdrawal affected only the selected use. The other deadline stayed intact. Both the obsolete decision and the pre-change context were rejected.

**Scope** · These checks exercised scripted text, local rules and application services. They do not establish real speech accuracy, live model performance, device accessibility, human comprehension or the frequency of these errors in use.
