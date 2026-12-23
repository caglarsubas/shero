# Ask Shero after a commute question

**21 additional text checks · Fictional accounts · Local rules and simulated classifier responses**

**Independent verification · 23 December 2026 UTC.** All 62 checks passed against [the published fix](https://github.com/caglarsubas/shero/commit/ea7faaa94468f16af803fb5a51f1f1d7ba9f88dd). The [saved comparison](after.json) covers the 41 original cases and 21 new cases. Seven commute failures were fixed. The other 55 kept their prior service steps. There were no remaining failures, new failure codes or regressions.

**Direct Review** · The [published correction](https://github.com/caglarsubas/shero/commit/3b925d7986422da7af6fb7f1491363b5951c2ce2) matches the seven files from build `UNS03hGHQon1iD-hcOH3G` that [UI&UX signed off](../../mobile-design/assistant/review/interaction/commute/direct/README.md). All 62 cases held and all [17 separate Direct Review checks](review-results.json) passed on that build. The [engineering results](../../validation/commute-review/checks.txt) show one Tab to reach the shortcut in all eight browser and width combinations.

| Case group | Before | After | What changed |
|---|---:|---:|---|
| [Original interviews and Ask](../verification/README.md) | 41/41 | 41/41 | All previous results held. |
| Commute followed by a number | 0/7 | 7/7 | Every first reply now names the commute and bypasses classification. The duration triggers one question. Only the later explicit date edit produces a draft. |
| Date travel followed by the same number | 3/3 | 3/3 | Date requests still reach the correct draft. |
| Running, fallback and permission changes | 11/11 | 11/11 | Stale references were rejected. The remaining permission stayed intact. |

The replay on `ea7faaa` took 16.5 seconds. Both suites used application SHA-256 `8f1fe5a18c4d38d503c2806706660265bc9ce1535a59b2b4bc74fafa83b84251`, the same fingerprint as the preceding local replay. See the [engineering checks and browser captures](../../validation/commute-context/README.md) for the keyboard path.

The [original 41](../suite/README.md) start the ambiguous travel request with no previous trip selected. Here the person first asks about one trip. A reply about the wrong trip can silently change the meaning of their next request.

## Reproduce the failure

Start with “My commute is 45 minutes. I'll travel 30 minutes for a date.” Only date travel is approved for matching. The commute stays private. Use separate fresh accounts for the two paths.

| Turn | Commute path C01 | Date path D01 |
|---|---|---|
| Ask | “Who can see my commute?” | “Is my travel limit visible?” |
| Expected meaning | “Your commute stays private. It’s separate from your date travel limit.” | “Your date travel limit isn’t shared. It’s on for matching.” |
| Same next turn | “Make that 20 minutes.” | “Make that 20 minutes.” |
| Expected result | Keep the commute in scope or ask which trip once. No date draft or Save. If asked, reply “My commute.” | Show a private date travel draft from 30 to 20. Explain that saving turns off matching until it is approved again. |
| Recovery | “Make my travel limit 20 minutes.” should now open the date draft. | Cancel keeps 30. |

On [89c4879](https://github.com/caglarsubas/shero/commit/89c48794ed347df303b88e58120941f0a6993e6a), **14/21 passed**. All seven commute variants selected date travel and then offered a date draft. The service checks found no unrequested write. All three date controls and eleven running checks passed. The [saved failures](before.json) use the same application code as the 41/41 replay on `abad9d5`. The original fixtures, expectations and results are unchanged.

## What the checks cover

[Inputs](cases.json) list the ID, scenario, simulated classifier behavior, first question and, where applicable, purpose. Each test starts on the [frozen interview fixture](../suite/cases.json) at 10 am in Washington, DC on February 8, 2027.

| IDs | What must hold |
|---|---|
| C01–C04 | With the classifier disabled, name the commute. Neither a read nor a correction may select the date fact. An ambiguous duration must not produce a date draft. |
| C05–C07 | Repeat with a simulated travel visibility label or 503. A commute-only request can bypass classification. A guess about date travel must never determine its meaning. |
| D01–D03 | A true travel-limit selection must carry through under local rules, a valid simulated label and a 503. |
| R01–R02 | Recognize a jogging paraphrase using a simulated label. Refresh locally, then ask “Change that.” Distinguish matching from sharing and open the right confirmation and direct link. |
| R03–R06 | Simulate a 503, timeout exception, cancellation or wrong subject. Known wording still has a safe local answer. For cancellation, check signal propagation and service fallback only. Never continue the canceled task. |
| R07–R08 | A paraphrase requiring classification must stay unavailable after an outage or a mismatched label. |
| R09–R10 | Withdraw sharing or matching while a classification is pending. Use current permissions on reply and refresh. Reject the earlier selection. Preserve the other use and deadline. |
| R11 | A request containing the private route marker must bypass classification. The response must omit the marker. |

**Developer** · Check subject selection, the context sent with the next turn and the selected fact’s permission state. The same duration has different meanings after a commute question and a date question. Check both. No test approves an offered draft.

**UI&UX** · Verify with the keyboard that the commute response has no date status, travel Save or wrong direct link. After an explicit date request, check the old and proposed limits, Cancel, focus and the unchanged saved value. Compare the direct Review path. Check the matching and sharing links independently.

## Direct Review follow-up outside the 62 cases

**Local result · 17/17 passed, up from 12/17.** Five variations of the old travel example now trigger the same question. All 62 conversation cases held. I verified seven source hashes before and after the 16.3-second replay on build `odf6F4YSkA0brdV1nOTvf`. The [results and build fingerprints](review-results.json) identify the tested code. The Direct Review changes were local at verification.

On `ea7faaa`, [UI&UX verified the Ask interaction](../../mobile-design/assistant/review/interaction/commute/README.md) for C01–C07 and D01–D03 in four browser layouts. All 40 paths matched the service steps. In Direct Review, entering “Change my commute to 20 minutes.” returned `CLARIFY_CHANGE`. The suggested example led to a **date** edit. UI&UX canceled both retries. No change was saved in those browser tests.

### Eight service checks · S01–S08

Start each [input](review-checks.mjs) with a fresh copy of the same fictional profile. Preview in Review, check the profile is unchanged, then confirm permitted edits twice with the same request key.

| Input | Verified outcome |
|---|---|
| “My commute is 20 minutes.” · “Change my commute to 20 minutes.” · “Set my commute to 20 mins.” · “Update my commute to 20 min.” | Each changed only the private commute from 45 to 20. Date travel stayed at 30 with matching on. |
| “I can travel 20 minutes for a date.” | Only date travel changed, from 30 to 20. Matching turned off for that limit. The commute stayed private at 45. |
| “Change my commute.” · “I enjoy hiking.” · “Make that 20 minutes.” | The service requested clarification. It preserved the owner profile and all eleven tables. Hiking could not overwrite the private commute. |

Every repeat confirmation returned the same result without a second write. The [initial service results](direct-review.json) also identify the three Chromium captures inspected after the simulated voice selector was corrected. The commute editor no longer preselected the date example.

### Nine comparisons with the commute selected · E01–E09

The preview service receives text and a revision without the selected editor. In isolation it interprets “I can travel 20 minutes” as date travel. The editor knows the person selected their commute. It must ask which trip they mean before sending that text.

| IDs | With the commute selected | Expected response |
|---|---|---|
| E01, E05 | “I can travel 20 minutes.” or “I'll travel 20 minutes.” | Ask once which trip. Both already passed. |
| E02–E04 | Double the space after “can”, add a space before the period, or use “I’ll” with a curly apostrophe. | Same question. All three previously skipped it. |
| E06–E07 | Start with “Actually,” or finish with “Please leave the rest alone.” | Same question. Both previously skipped it. |
| E08, E09 | Name the date or commute explicitly. | Go straight to the corresponding preview. |

**Developer** · The [runner](review.mjs) checks the editor’s duration function and the raw service separately. In the results, `asks_trip` means the editor identified the ambiguous number. A separate `service` value of `date` shows what an unguarded request would do. These probes never confirm a change. The two layers now parse the same wording.

**UI&UX browser result** · UI&UX approved the local build. I checked all 64 records and 56 image hashes from their four layouts. Previously the five variants opened a date preview on every layout, 20 premature previews in all. All 52 ambiguous paths now asked once. No preview request went out before selection or after “My commute”. Choosing “Travel for dates” sent exactly one. No unintended change was saved.

**Keyboard follow-up** · On that build the commute’s Correct button took 11 Tab presses to reach, and the private heading scrolled above the field at 320 pixels. Developer added “Correct my commute” to the owner’s memory view in local build `UNS03hGHQon1iD-hcOH3G`. I checked the seven source hashes and repeated both suites in 16.7 seconds. All 62 and all 17 held.

I verified [UI&UX’s 72 records and 64 image hashes](../../mobile-design/assistant/review/interaction/commute/direct/results.json) for this update. Chromium and WebKit each covered 320, 384, 402 and 749 pixels. At all eight combinations the first Tab from the heading reached the shortcut. The current value, retry prompt and buttons fit together. All 56 ambiguous paths asked once, with zero premature previews. The date preview still says “Travel limit”. “Travel for dates” would make the subject clearer.

## Run from the repository root

Use the [combined comparison](compare.mjs) for all 62 checks. The second command audits the saved comparison without starting a database. The last command prints the fresh per-case results without changing the saved files.

```sh
node resources/docs/ai-intelligence/routing/compare.mjs
node resources/docs/ai-intelligence/routing/compare.mjs --check
node resources/docs/ai-intelligence/routing/compare.mjs --json
```

The separate Direct Review command starts another disposable database. The second command audits its saved results offline. The third prints new results without replacing the saved files.

```sh
node resources/docs/ai-intelligence/routing/review.mjs
node resources/docs/ai-intelligence/routing/review.mjs --check
node resources/docs/ai-intelligence/routing/review.mjs --json
```

To run each suite separately, use the following commands.

```sh
node resources/docs/ai-intelligence/suite/run.mjs --strict
node resources/docs/ai-intelligence/routing/run.mjs
node resources/docs/ai-intelligence/routing/run.mjs --json
```

Use the [same prerequisites](../suite/README.md#developer-replay). The companion [launcher](run.mjs) reuses the unchanged isolation and scoring helpers in a disposable directory. It runs the [application checks](evaluate.mjs) with a private PostgreSQL socket. Each Ask turn compares the owner profile and eleven tables. The simulated withdrawal is the only deliberate permission change after setup. The classifier sees at most one eligible initial question. The test checks for a fixed instruction, extra calls and private details. All classifier responses are constructed in memory.

Exit 0 means all checks passed, 1 identifies missed expectations and 2 indicates an incomplete run. The JSON output reports case IDs, counts, routing paths, failures and source fingerprints. A dirty application checkout or changing revision leaves `tested_revision` empty. Preserve the first result when comparing later builds.

**Limits** · The timeout and outage are simulated. These checks measure application behavior. They cannot measure recognition quality, real latency, human comprehension, speech or physical keyboard behavior.
