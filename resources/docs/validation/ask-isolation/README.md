# Ask Shero under competing local workloads

23 December 2026 UTC · Fictional requests · EXT-18 / CAP-214

**Use `pnpm dev:isolated` when long jobs compete with Shero.** Four paired requests that fell back on the shared service all received correct model answers on the dedicated queue. The normal `pnpm dev` command still uses the configured service. It can still time out.

[Original model measurements and phone results](../ask-reliability/README.md) · [Phone comparison](../ask-reliability/comparison.png) · [Commute and date travel](../commute-context/README.md) · [Workbook verification](workbook.txt)

## Start and stop

1. Follow the [database setup](../../../../README.md) before starting the web app. Use a disposable local database and fictional members only.
2. The tested Mac has Python 3.12, `lsof`, Ollama 0.32.14 on PATH and the LLM Engine virtual environment in `../llm_inference_engine_v1/.venv` at engine revision `df0aa53`. The environment must have the engine package and Uvicorn installed. Set `SHERO_ENGINE_DIR` to the engine checkout if needed. The model store defaults to `~/.cache/inference_engine/ollama`. Set `SHERO_MODELS_DIR` to the directory containing `blobs` and `manifests` if needed. This launcher uses the installed `ministral-3:8b` manifest `1922accd5827`. It does not fetch weights.
3. Start `pnpm dev:isolated`. The [launcher](../../../../scripts/ask_isolated.py) creates a temporary copy of the 5.6 GiB model store for this model only, using copy-on-write on APFS. Allow memory for another loaded model. It starts Ollama and LLM Engine on temporary loopback ports. It verifies listener ownership and warms the model with an empty prompt. The private engine has one slot, a 2,048-token context, bearer authentication and no upstream retry or external fallback. It never uses the shared credential. `SHERO_ASK_ENGINE=0` prevents isolated startup.
4. Stop with Ctrl+C. The supervisor removes its temporary directory, model copy and key and stops its child processes. A missing runtime or foreign listener stops startup. A terminated runtime stops the private web session. A failed individual classification still returns local guidance or examples. Restart with `pnpm dev` to use the ordinary configuration. No installation, launch service, database migration or shared daemon edits are part of this change.

## What happened

Each row counts real classifications matching the expected journey. Local guidance on timeout or rejection counts as fallback. Each sample was a new synthetic request with one classification attempt. The application still has one eight-second budget and a ten-second browser limit. It never resends the question to another service.

| Experiment | Comparison engine | Private queue |
| --- | --- | --- |
| [Both engines warm](controlled.jsonl) | 4/4 in 429–617 ms | 4/4 in 478–694 ms |
| [Same engines, one busy slot](controlled.jsonl) | 0/4. Four timeouts in 8,007–8,019 ms | 4/4 in 664–925 ms |
| [Paired during other project work](paired.jsonl) | 0/4. Two timeouts before headers and two HTTP 429 responses | 4/4 in 416–561 ms |
| Authenticated browser paraphrases | Earlier [configured run](../ask-reliability/browser/engine.json) on the mobile build | [5/5](engine.json) and [5/5 on repeat](repeat.json) on `5E9RxNGvObrk7oA_kjGx4` |

**Controlled comparison.** Two disposable instances ran identical code, weights, context size and slot count. One instance received a 650-token counting job before each pair. Its scheduler showed one active job before dispatch and one waiting while the application was pending. The paired prompts were J07, J05, J04 and J07. No work was injected into a shared queue. The private responses reported zero admission wait. Both runtimes closed after the test. An [earlier experiment](incomplete.jsonl) used a two-slot, larger-context control. All three completed pairs favored isolation, but a background generator hit the test harness’s 75-second timeout. We excluded that experiment from the table.

**Configured service.** A [warm check](configured-warm.jsonl) on the previous mobile source returned 4/4. A [later check](configured-saturated.jsonl) on the application with the commute fix returned 0/4 before headers. In the paired comparison, the application source was identical on both sides. No artificial workload was added. There were two separate failure modes. The two HTTP 429 responses arrived in 3,230 and 386 ms. The two timeouts had no queue headers. The measurements do not identify the reason for the 429s or the wait inside those timed-out requests. Host load alone cannot predict availability. A private queue separates scheduling and avoids loading weights on the first member turn. It cannot reserve the CPU or GPU, resolve contention among simultaneous Shero requests or guarantee a response.

## Verify

Run `python3 -B -m unittest discover -s tests -p 'test_ask_isolated.py' -v` for the offline guards. Run `pnpm test:ask-isolated` with the disposable database to exercise the authenticated browser and actual local inference. Both browser runs checked five supported paraphrases, an unchanged profile, zero off-origin browser requests and local-only permission refreshes. [Chromium frame](engine.png) · [Commands and results](checks.txt) · [Code hashes](sources.sha256)

To repeat the paired tests, copy [probe.mjs](probe.mjs.txt), [controlled.py](controlled.py.txt) and [actual.py](actual.py.txt) into one temporary folder, removing the final `.txt` extension. From the repository root set `PYTHONPATH="$PWD/scripts"` for the Python command. The controlled run starts two local copies and needs spare RAM. `actual.py` requires the authorized loopback service in the ignored root `.env` and submits four synthetic classification requests there. It does not generate background work. Neither probe contains a credential. Timing samples are illustrative and use the same host for both sides.
