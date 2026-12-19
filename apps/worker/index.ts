import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import { pool } from "../../packages/db/core";
import { draftReflection } from "../../packages/providers/report";
import { sweep, tick } from "./jobs";

const shutdown = new AbortController();
process.once("SIGINT", () => shutdown.abort());
process.once("SIGTERM", () => shutdown.abort());

async function main() {
  if (process.argv.includes("--health")) {
    await pool.query("select 1 from outbox limit 1");
    console.log("worker healthy");
    return;
  }
  const once = process.argv.includes("--once");
  const delayMs = z.coerce
    .number()
    .int()
    .nonnegative()
    .max(180000)
    .parse(process.env.SHERO_REPORT_DELAY_MS ?? 350);
  const provider =
    process.env.SHERO_REPORT_FAILURE === "1"
      ? async () => {
          throw new Error("SYNTHETIC_FAILURE");
        }
      : draftReflection;
  let nextSweep = 0;
  console.log("worker started");
  do {
    if (Date.now() >= nextSweep) {
      await sweep();
      nextSweep = Date.now() + 1000;
    }
    const worked = await tick({
      delayMs,
      provider,
      signal: shutdown.signal,
      onStage: (stage) => console.log("report", stage),
    });
    if (!worked && !once && !shutdown.signal.aborted) await wait(200);
  } while (!shutdown.signal.aborted && !once);
}

main()
  .catch(() => {
    console.error("WORKER_UNAVAILABLE");
    process.exitCode = 1;
  })
  .finally(() => pool.end());
