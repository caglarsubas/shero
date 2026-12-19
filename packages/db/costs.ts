import {
  allocation,
  cap,
  type Allocation,
  type Costs,
} from "../contracts/costs";
import { type Ctx, fail } from "./core";

async function balance({ db }: Ctx): Promise<Costs> {
  const { rows: groups } = await db.query<Costs["groups"][number]>(
    `SELECT kind,purpose,sum(simulated_cents)::int simulated_cents,count(*)::int calls
     FROM cost_entries GROUP BY kind,purpose ORDER BY kind,purpose`,
  );
  const simulated = groups.reduce((sum, g) => sum + g.simulated_cents, 0);
  return {
    limit: cap,
    simulated,
    remaining: cap - simulated,
    actual: 0,
    groups,
  };
}

// A single transaction lock covers every category, across workers and members.
// Check after acquiring it under READ COMMITTED. No provider I/O under this lock.
// An accepted attempt consumes its fictional allowance even if the draft fails.
export async function reserve(ctx: Ctx, entry: Allocation) {
  await ctx.db.query("SELECT pg_advisory_xact_lock(7331,23)");
  if ((await balance(ctx)).remaining < entry.simulated_cents) return false;
  await ctx.db.query(
    "INSERT INTO cost_entries(kind,purpose,simulated_cents,recorded_at) VALUES($1,$2,$3,$4)",
    [entry.kind, entry.purpose, entry.simulated_cents, ctx.now],
  );
  return true;
}

export async function budgetAvailable(ctx: Ctx) {
  return (await balance(ctx)).remaining > 0;
}
export async function requireBudget(ctx: Ctx) {
  await ctx.db.query("SELECT pg_advisory_xact_lock_shared(7331,23)");
  if (!(await budgetAvailable(ctx))) fail("BUDGET_LIMIT", 409);
}

export async function meterSpeech(ctx: Ctx) {
  if (
    !ctx.replay &&
    !(await reserve(ctx, {
      kind: "voice",
      purpose: "session",
      simulated_cents: 1,
    }))
  )
    fail("BUDGET_LIMIT", 409);
}

export async function costsRoute(ctx: Ctx, method: string, body: unknown) {
  if (method === "POST") {
    const entry = allocation.parse(body);
    if (!ctx.replay && !(await reserve(ctx, entry))) fail("BUDGET_LIMIT", 409);
  } else if (method !== "GET") fail("NOT_FOUND", 404);
  return balance(ctx);
}
