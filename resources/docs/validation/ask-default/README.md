# The private Ask Shero queue is the local default

23 December 2026 UTC · Synthetic members · EXT-18 / CAP-214 · Enrollment closed

**The default returned 64 of 64 model classifications with a second inference queue continuously occupied.** The single-slot control returned 58 of 64. During separate machine-wide CPU saturation the four-slot configuration returned 42 of 64 model answers and 22 correct local fallbacks. A private queue cannot reserve host compute.

## Start a local session

Follow the [database setup](../../../../README.md#start). Choose the mode in the shell before startup.

| Command | What starts |
| --- | --- |
| `pnpm dev` | Private warmed queue, web app and worker |
| `pnpm dev:web` | Private warmed queue and web app only |
| `SHERO_ASK_ENGINE=0 pnpm dev` | Local rules without model processes or provider requests |
| `SHERO_ASK_QUEUE=shared pnpm dev` | An explicitly configured loopback provider, web app and worker |

Both options work with `dev:web`. Offline mode wins. The existing `dev:isolated` alias selects private inference unless offline. The pool demo uses the same launcher with its own database. For shared mode supply the three server fields together in the ignored root `.env` or in the shell. Only the explicit shared path reads them during local development. Keep credentials out of Git.

The tested Mac used 18 logical CPUs, Python 3.12.11, Node 24.21.0, pnpm 11.23.0, PostgreSQL 16, Ollama 0.32.14 and LLM Engine `df0aa53`. Use Python 3.10+, Ollama and `lsof` on PATH. The launcher expects the installed engine and Uvicorn in `../llm_inference_engine_v1/.venv`. Set `SHERO_ENGINE_DIR` to a different local engine checkout if necessary. The installed model store defaults to `~/.cache/inference_engine/ollama`. Set `SHERO_MODELS_DIR` to its root containing `manifests` and `blobs` if different.

The [supervisor](../../../../scripts/ask_isolated.py) checks the pinned `ministral-3:8b` manifest, copies only those local weights into temporary storage and warms the model with an empty prompt. Allow memory for an additional model and space for a 5.6 GiB copy when copy-on-write is unavailable. It does not download weights. Apple Silicon uses four slots with 2,048 tokens per context and `LLAMA_ARG_THREADS=1` in the disposable Ollama process. Other platforms retain one slot and their CPU defaults. Only Apple Silicon was load-tested.

Stop with Ctrl+C before changing modes. A missing dependency or failed private startup stops the session with offline guidance. An unexpected private service exit stops the web process. A failed individual classification keeps the current app session, resolves through local rules or offers examples. No automatic resend, shared endpoint switch or external fallback. The worker never receives the private bearer.

## Measurements

The [test](verify.py.txt) used real `pnpm dev`, four authenticated fictional members and the normal request endpoint. A second disposable engine acted as the configured shared option in an isolated checkout. Two synthetic clients kept that separate one-slot engine busy generating counts of up to 450 tokens each. The host continued running other work. No load went to the user's configured service.

We sent 13 waves of 1, 2, 4, 4, 8, 2, 4, 4, 8, 4, 2, 4 and 1 reads at a nominal six-second interval, then 16 simultaneous reads. Prompts covered J07, J05 and J04. Each had an expected local interpretation. Latency covers the authenticated HTTP request through the parsed response. Percentiles use the nearest rank and include fallbacks.

| Run | Competing queue active / samples | Model results in waves | Median / p95 in waves | Model results in burst | Slowest burst read | Fallbacks |
| --- | --- | --- | --- | --- | --- | --- |
| [Default, four slots](default.jsonl) | 168/168 over 78.6 s | 48/48 | 1,086 / 2,430 ms | 16/16 | 5,566 ms | 0 |
| [One-slot control](one-slot.jsonl) | 173/173 over 81.1 s | 48/48 | 1,635 / 5,709 ms | 10/16 | 8,061 ms | 6 |
| [Four slots with CPU saturation](saturated.jsonl) | 169/169 over 93.5 s | 26/48 | 2,722 / 8,051 ms | 16/16 | 5,784 ms | 22 |

The first two runs differed only in the private slot setting and ambient host conditions. The second engine had work waiting in every sample in both runs. During the saturated run it had work waiting in 166/169 samples. Those results include the same inference settings before the launcher explicitly supplied the development value of `NODE_ENV` when unset. All three runs used one private attempt per eligible read. Each fallback in the table followed an aborted attempt near the eight-second deadline. There were no HTTP 429 responses to Shero. Some competing generation jobs hit their own limits during saturation. Those are separate from member outcomes. A fresh J05 request succeeded in each run. All four profiles were unchanged.

**How to interpret the failures.** The one-minute load average ranged from 16.58 to 43.76 during the default run and from 55.21 to 65.01 in the saturated run. A [separate four-slot probe](four-probe.jsonl) recorded a daemon scheduling priority change from 31 to 4 while the host was busy. The first five model calls succeeded and the next 13 timed out. Priority 4 also occurred during successful runs. Neither observation establishes a threshold or the cause of every missed deadline. Keep the single attempt and reserve host capacity separately if running concurrent CPU-heavy jobs.

The [single-slot paired probe](paired.jsonl) observed 0/4 classifications with automatic threading and 3/4 with one CPU thread. Earlier [automatic](auto-partial.jsonl) and [one-thread](one-partial.jsonl) diagnostics completed the member waves but ended early when the competing generator returned HTTP 503 or timed out. These partial runs are excluded from the startup totals. The final observer records generator failures independently. See [all counts](results.txt) and the [earlier mixed-queue comparison](../ask-isolation/README.md).

## Startup, privacy and recovery

The final default run reached health in 4,584 ms with the worker and 4,864 ms for web only. Normal reads returned three model answers in 293–434 ms, including a phrase outside the local rules. Refresh made zero provider calls. Web-only private and explicit shared mode each returned 3/3 model classifications on their selected loopback service. Both offline modes returned three local answers each with zero inference calls. A missing engine stopped startup even with a working alternative configured. Cleanup verified the web port, observed private listeners, temporary model directories and disposable configuration.

The [observer](observe.cjs.txt) subscribes to native HTTP client events. It checks the destination against the web runtime and the configured control. Receipts omit addresses, keys, headers other than numeric queue metrics, cookies, request bodies and profile data. Concurrent responses and transport events are counted separately within each wave. No attribution relies on array order.

[Chromium](engine.json) on build `ABGhpxpNDGyh8H3o2U83E` returned 5/5 authenticated model results, including two truthful unavailable states. Permissions refreshed locally. No profile change or off-origin browser request occurred. The browser tests also exercised a stalled body, cancellation and fresh recovery with a controlled provider. See the [private answer](engine.png), [simulated outage](provider-outage.png) and [examples after one tap](supported-examples.png). These are browser captures. The [earlier S22 and simulator evidence](../ask-reliability/README.md) covers its own build only.

## Reproduce

See [commands and checks](checks.txt), [workbook](workbook.txt) and [hashes](evidence.sha256). For the real startup test, use a fresh Git archive in a disposable directory without a Git working tree, environment file or real credentials. Use a separate empty loopback PostgreSQL 16 cluster on port 55462 with database `shero_dev`. Export its local `SHERO_DATABASE_URL`. Install dependencies, migrate and seed. Set `SHERO_ENGINE_DIR` if the installed engine is elsewhere. Leave port 3210 free.

Copy [run.py](run.py.txt), [verify.py](verify.py.txt) and [observe.cjs](observe.cjs.txt) into a separate temporary directory, removing the final `.txt`. Set `HARNESS` to that directory. From the disposable project root run the following command.

```sh
QUEUE_DISPOSABLE=1 PYTHONPATH="$PWD/scripts:$HARNESS" python3 -B "$HARNESS/run.py"
```

To reproduce the one-slot control, change only the Apple Silicon slot count from 4 to 1 in a second disposable copy. Keep the CPU thread setting. For the short diagnostic probes, place [probe.mjs](probe.mjs.txt), [paired.py](paired.py.txt) and [trial.py](trial.py.txt) together outside the checkout and use the same Python path. To recalculate the results from the published receipts without starting services, run this command in the evidence directory.

```sh
python3 -B summarize.py.txt default.jsonl one-slot.jsonl saturated.jsonl auto-partial.jsonl one-partial.jsonl
```
