import { expect, test } from "vitest";
import { settings } from "../packages/db/config";
import { preparePoolDemo } from "../scripts/pool";

const env = { SHERO_RUNTIME: "local", SHERO_POOL_DEMO: "1" };
const demo = settings(env);

test("pool mode is explicit, loopback only and separate from dev and tests", () => {
  expect(demo.connection.database).toBe("shero_pool_demo");
  expect(settings({ SHERO_RUNTIME: "local" }).connection.database).toBe(
    "shero_dev",
  );
  expect(settings({ SHERO_RUNTIME: "test" }).connection.database).toBe(
    "shero_test_unit",
  );
  const local = settings({
    ...env,
    SHERO_DATABASE_URL: "postgres://demo:local@localhost:59000/shero_dev",
  });
  expect(local.connection).toMatchObject({
    host: "127.0.0.1",
    port: 59000,
    user: "demo",
    database: "shero_pool_demo",
  });
  for (const invalid of [
    { SHERO_RUNTIME: undefined },
    { SHERO_RUNTIME: "test" },
    { SHERO_RUNTIME: "production" },
    { NODE_ENV: "production" },
    { SHERO_POOL_DEMO: "other" },
    { OPENAI_API_KEY: "fixture" },
    { SHERO_PROVIDER: "live" },
    { SHERO_DATABASE_URL: "postgres://localhost/shero_dev" },
    { SHERO_DATABASE_URL: "postgres://demo:local@example.invalid/shero_dev" },
    { SHERO_DATABASE_URL: "postgres://demo:local@localhost/shero_pool_demo" },
  ])
    expect(() => settings({ ...env, ...invalid })).toThrow();
});

// In-memory query recorders exercise startup without creating a real demo.
function scenario(
  state: "new" | "ready" | "foreign" | "wrong-marker" | "wrong-db",
) {
  const calls: string[] = [];
  const admin = {
    async query(sql: string, args?: string[]) {
      calls.push(sql);
      if (sql.includes("pg_database")) {
        expect(args).toEqual(["shero_pool_demo"]);
        return { rowCount: state === "new" ? 0 : 1 };
      }
      return { rowCount: null };
    },
  };
  const target = {
    async query(sql: string, args?: string[]) {
      calls.push(sql);
      if (sql.includes("current_database()")) {
        expect(args).toEqual(["shero_pool_demo"]);
        return { rowCount: state === "wrong-db" ? 0 : 1 };
      }
      if (sql.includes("to_regclass"))
        return { rowCount: state === "foreign" ? 0 : 1 };
      if (sql.includes("$1"))
        expect(args).toEqual(["shero-pool-synthetic-only-v1"]);
      return { rowCount: state === "wrong-marker" ? 0 : 1 };
    },
  };
  const actions = {
    async migrate() {
      calls.push("migrate");
    },
    async seed() {
      calls.push("seed");
    },
    async seedPool() {
      calls.push("seedPool");
    },
  };
  return {
    calls,
    actions,
    run: (config = demo) => preparePoolDemo(config, admin, target, actions),
  };
}

test("first pool launch serializes setup and marks complete only after both seeds", async () => {
  const { calls, run } = scenario("new");
  await run();
  expect(calls).toEqual([
    expect.stringContaining("pg_advisory_lock"),
    expect.stringContaining("FROM pg_database"),
    'CREATE DATABASE "shero_pool_demo"',
    expect.stringContaining("current_database()"),
    "migrate",
    "seed",
    "seedPool",
    expect.stringContaining("CREATE TABLE public.shero_pool_marker"),
    expect.stringContaining("INSERT INTO public.shero_pool_marker"),
  ]);
  const failed = scenario("new");
  failed.actions.seedPool = async () => {
    throw new Error("seed failed");
  };
  await expect(failed.run()).rejects.toThrow("seed failed");
  expect(failed.calls.join(" ")).not.toContain("shero_pool_marker");
});

test("restart applies outstanding migrations without reseeding existing work", async () => {
  const { calls, run } = scenario("ready");
  await run();
  expect(calls.filter((call) => !call.startsWith("SELECT"))).toEqual([
    "migrate",
  ]);
});

test("missing opt-in, wrong target or missing marker prevent initialization", async () => {
  const normal = scenario("new");
  await expect(
    normal.run(settings({ SHERO_RUNTIME: "local" })),
  ).rejects.toThrow("POOL_DEMO_LOCAL_ONLY");
  expect(normal.calls).toEqual([]);
  for (const state of ["foreign", "wrong-marker", "wrong-db"] as const) {
    const { calls, run } = scenario(state);
    await expect(run()).rejects.toThrow(
      state === "wrong-db"
        ? "POOL_DEMO_DATABASE_REQUIRED"
        : "POOL_DEMO_MARKER_REQUIRED",
    );
    expect(calls.every((sql) => sql.startsWith("SELECT"))).toBe(true);
  }
});
