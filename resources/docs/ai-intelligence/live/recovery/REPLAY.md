# Reproduce the speech recovery checks

Use the repository root with Node 24, the existing workspace dependencies, the installed Playwright Chromium and PostgreSQL 16 binaries. Use a dedicated checkout at the same source as [the saved run](after.json). Later documentation-only commits are fine if the measured source hashes match. The [original evaluation](../../verification/77169ac.json) supplies all 79 expected outcomes.

## Check the saved evidence

```sh
lane=resources/docs/ai-intelligence/live
node "$lane/recovery/verify.mjs"
```

This reads the saved records and checks Git blobs for the measured revision. It compares all case IDs, service failures, held faults, label counts, action outcomes, UI submissions, permissions and the trip-change controls. It uses no model, speech software, database or device.

## Run the service and component checks

```sh
node "$lane/recovery/prepare.mjs"
node "$lane/recovery/capture.mjs"
node "$lane/run.mjs" --offline text us gb corrected
node "$lane/run.mjs" --boundaries
node "$lane/run.mjs" --edits
```

- **Inputs.** [The two small lists of differences](synthetic.json) reproduce the exact output of the earlier synthetic speech recognition run. They include punctuation. Each set of 65 sentences must reproduce its original digest. They stand in for a repeat decode so only the application changes. [Speech baseline instructions](../REPLAY.md) describe the audio generation and decoding.
- **Capture.** [The headless check](capture.mjs) bundles Ask Shero, the request hook, the application styles and local fonts. It uses an isolated browser context per case, simulated setup and reply endpoints and intercepted requests. It never opens an external site. The reviewer sees each unclear sample exactly as decoded. The test edits it to the original fictional question and submits using Ask. It records the actual outgoing text and mode privately. A missing review, extra send, wrong question or loss of keyboard focus fails the check.
- **Visible actions.** Before automation can scroll a button into view, the check reduces the viewport to 411 × 543 or 749 × 428 CSS pixels and checks the bounds and hit targets of Cancel and Ask. All three unclear prompts are tested at both sizes. These dimensions reproduce the visible area with the Fold7 keyboard open. The independent physical checks exercise the actual keyboard.
- **Service replay.** [The worker](../make-worker.mjs) uses private copies of the frozen tests, temporary PostgreSQL databases and either simulated responses or the isolated local classifier. The corrected input differs from the original Daniel input only for the three reviewed lines. [Validation](fixed.mjs) requires six matching captures, including separate copies for R01, R07, R08 and R09. The request ID is fresh. The application still owns permission checks, facts, deadlines, drafts and actions. The other 73 cases use exactly the original recognized inputs.
- **Extra diagnostics.** [The nine boundaries](../boundary.mjs) and [six repeated edit paths](edits.mjs) sit outside the 79-case denominator. The older-preview check inserts an unexpired fictional record of the previous format inside the disposable database. It was actionable on the old build. No changes are made to a shared database.

## Repeat the live comparison

Use a coordinated local inference window. The host needs the existing local engine virtual environment and cached `ministral-3:8b` manifest. Set `SHERO_ENGINE_DIR` to the installed sibling engine if using a disposable copy. The private supervisor starts and stops its own processes and does not import application credentials.

```sh
env -i HOME="$HOME" PATH="$PATH" SHERO_ENGINE_DIR="$PWD/../llm_inference_engine_v1" \
  python3 -IB "$lane/private.py" corrected text us gb
node "$lane/recovery/compare.mjs" --after
node "$lane/recovery/verify.mjs" --scratch
```

The comparison writes to `resources/docs/ai-intelligence/.local/speech/after.json`. It never overwrites saved records. Offline runs and live-enabled runs retain all 79 expectations. The reporting script records failures even when the process exits normally. The verification command exits unsuccessfully on an unexpected result. It deliberately requires the six original raw failures to remain visible when replaying this exact comparison.

In the receipts, each dispatch in `calls_by_case` records the HTTP outcome, returned label, expected label and elapsed milliseconds in that order. The case list, recorded exceptions and original expectations identify every result. `simulated_faults` records injected conditions separately. The extra probes exercise seven eligible question forms and six requests that should stay local. The same prompts recur across checks. These results cannot establish general speech or model accuracy.
