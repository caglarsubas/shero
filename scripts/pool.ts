import { Client } from "pg";
import { config } from "../packages/db/config";

const database = "shero_pool_demo";
const marker = "shero-pool-synthetic-only-v1";

interface Connection {
  query(sql: string, args?: string[]): Promise<{ rowCount: number | null }>;
}

export async function preparePoolDemo(
  settings: typeof config,
  admin: Connection,
  demo: Connection,
  actions: {
    migrate(): Promise<void>;
    seed(): Promise<void>;
    seedPool(): Promise<void>;
  },
) {
  if (
    !settings.poolDemo ||
    settings.runtime !== "local" ||
    settings.connection.database !== database
  )
    throw new Error("POOL_DEMO_LOCAL_ONLY");

  // Serialize even the first launch, when the target database does not exist.
  // This session lock ends with the dedicated maintenance connection.
  await admin.query("SELECT pg_advisory_lock(829211)");
  const existing = await admin.query(
    "SELECT 1 FROM pg_database WHERE datname=$1",
    [database],
  );
  const fresh = existing.rowCount === 0;
  if (fresh) await admin.query('CREATE DATABASE "shero_pool_demo"');
  if (
    !(await demo.query("SELECT 1 WHERE current_database()=$1", [database]))
      .rowCount
  )
    throw new Error("POOL_DEMO_DATABASE_REQUIRED");

  if (!fresh) {
    if (
      !(
        await demo.query(
          "SELECT 1 WHERE to_regclass('public.shero_pool_marker') IS NOT NULL",
        )
      ).rowCount ||
      !(
        await demo.query(
          "SELECT 1 FROM public.shero_pool_marker WHERE label=$1",
          [marker],
        )
      ).rowCount
    )
      throw new Error("POOL_DEMO_MARKER_REQUIRED");
  }
  await actions.migrate();
  if (fresh) {
    await actions.seed();
    await actions.seedPool();
    // A failed first launch remains unmarked. Never adopt or reseed it silently.
    await demo.query(
      "CREATE TABLE public.shero_pool_marker (label text PRIMARY KEY)",
    );
    await demo.query("INSERT INTO public.shero_pool_marker VALUES ($1)", [
      marker,
    ]);
  }
}

if (import.meta.main) {
  if (!config.poolDemo) throw new Error("POOL_DEMO_LOCAL_ONLY");
  const { pool } = await import("../packages/db/core");
  const { migrate, seed } = await import("../packages/db/bootstrap");
  const { seedPool } = await import("../packages/db/pairing");
  const admin = new Client({ ...config.connection, database: "postgres" });
  try {
    await admin.connect();
    await preparePoolDemo(config, admin, pool, { migrate, seed, seedPool });
  } finally {
    await Promise.all([admin.end(), pool.end()]);
  }
  console.log("Shero synthetic pool ready in shero_pool_demo");
  await import("./dev");
}
