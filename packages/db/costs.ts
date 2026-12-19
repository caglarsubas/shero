import type { PoolClient } from "pg";
import {
  approvalPoint,
  authorization,
  cap,
  costCommand,
  dailyLimit,
  interviewLimit,
  thresholds,
  type Allocation,
  type Costs,
} from "../contracts/costs";
import { type Ctx, clock, fail } from "./core";

export async function accruedCostsByDay({ db, now }: Ctx) {
  const { rows } = await db.query<{ day: string; cents: number }>(
    `SELECT (recorded_at AT TIME ZONE 'America/New_York')::date::text AS day,
      sum(simulated_cents)::int AS cents FROM cost_entries WHERE recorded_at <= $1 GROUP BY 1 ORDER BY 1`,
    [now],
  );
  return rows;
}

// Lock before reading the balance under READ COMMITTED. A member or worker
// already holds its own member lock. The local owner CLI takes only this lock.
async function lock(db: PoolClient, write: boolean) {
  await db.query(
    write
      ? "SELECT pg_advisory_xact_lock(7331,23)"
      : "SELECT pg_advisory_xact_lock_shared(7331,23)",
  );
}

async function balance(db: PoolClient, now: Date): Promise<Costs> {
  const { rows: groups } = await db.query<Costs["groups"][number]>(
    `SELECT kind,purpose,sum(simulated_cents)::int simulated_cents,count(*)::int calls
     FROM cost_entries GROUP BY kind,purpose ORDER BY kind,purpose`,
  );
  const { rows: holds } = await db.query<Costs["holds"][number]>(
    "SELECT id,bucket,kind,reserved_cents FROM cost_holds WHERE closed_at IS NULL ORDER BY reserved_at,id",
  );
  const { rows: approvals } = await db.query<Costs["approvals"][number]>(
    "SELECT ceiling,reason FROM cost_authorizations ORDER BY ceiling",
  );
  const { rows: alerts } = await db.query<{ threshold: number }>(
    "SELECT threshold FROM cost_alerts ORDER BY threshold",
  );
  // Every outstanding attempt follows the daily cap across midnight. When
  // settled, it moves to that day's usage with any unspent amount released.
  const {
    rows: [today],
  } = await db.query<{ spent: number }>(
    `SELECT coalesce(sum(simulated_cents),0)::int spent FROM cost_entries
       WHERE purpose IN ('session','retry','failure')
       AND (recorded_at AT TIME ZONE 'America/New_York')::date
         = ($1::timestamptz AT TIME ZONE 'America/New_York')::date`,
    [now],
  );
  const accrued = groups.reduce((sum, g) => sum + g.simulated_cents, 0);
  const reserved = holds.reduce((sum, h) => sum + h.reserved_cents, 0);
  const dailyUsed = holds.reduce(
    (sum, h) => sum + (h.bucket === "pending" ? h.reserved_cents : 0),
    today.spent,
  );
  const simulated = accrued + reserved;
  const ceiling = approvals.at(-1)?.ceiling ?? approvalPoint;
  const available = Math.max(0, ceiling - simulated);
  return {
    limit: cap,
    simulated,
    remaining: cap - simulated,
    actual: 0,
    groups,
    accrued,
    reserved,
    available,
    daily_used: dailyUsed,
    daily_available: Math.min(available, Math.max(0, dailyLimit - dailyUsed)),
    approvals,
    alerts: alerts.map((a) => a.threshold),
    holds,
  };
}

async function crossings({ db, now }: Ctx, before: number, amount: number) {
  for (const threshold of thresholds) {
    if (before < threshold && threshold <= before + amount) {
      await db.query(
        "INSERT INTO cost_alerts(threshold,crossed_at) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [threshold, now],
      );
    }
  }
}

// For local owner rehearsals only. No web role can create an allocation.
// An absolute cap makes a repeated approval non-additive.
export async function documentAllocation(db: PoolClient, input: unknown) {
  const { ceiling, reason } = authorization.parse(input);
  await lock(db, true);
  const now = await clock(db);
  const totals = await balance(db, now);
  if (
    totals.approvals.some((a) => a.ceiling === ceiling && a.reason === reason)
  )
    return;
  if (
    totals.simulated < approvalPoint ||
    totals.available > 0 ||
    ceiling <= totals.simulated
  )
    fail("ALLOCATION_NOT_REQUIRED", 409);
  await db.query(
    "INSERT INTO cost_authorizations(ceiling,reason,approved_at) VALUES($1,$2,$3)",
    [ceiling, reason, now],
  );
}

async function record(ctx: Ctx, entry: Allocation, holdId?: string) {
  await ctx.db.query(
    "INSERT INTO cost_entries(kind,purpose,simulated_cents,recorded_at,hold_id) VALUES($1,$2,$3,$4,$5)",
    [entry.kind, entry.purpose, entry.simulated_cents, ctx.now, holdId],
  );
}

// The simulated adapter bills a fixed amount on dispatch, including failures
// and abandoned captures. Admission and accrual happen in the same transaction.
export async function reserve(
  ctx: Ctx,
  entry: Allocation,
  extraction?: Allocation,
) {
  await lock(ctx.db, true);
  const totals = await balance(ctx.db, ctx.now);
  const amount = entry.simulated_cents + (extraction?.simulated_cents ?? 0);
  if (totals.daily_available < amount) return false;
  const updated = await ctx.db.query(
    `UPDATE interviews SET provider_cents=provider_cents+$2
       WHERE member_id=$1 AND provider_cents+$2<=$3`,
    [ctx.owner, amount, interviewLimit],
  );
  if (!updated.rowCount) return false;
  await record(ctx, entry);
  if (extraction) await record(ctx, extraction);
  await crossings(ctx, totals.simulated, amount);
  return true;
}

export async function budgetAvailable(ctx: Ctx) {
  await lock(ctx.db, false);
  const remaining = (await balance(ctx.db, ctx.now)).daily_available;
  return (
    remaining > 0 &&
    !!(
      await ctx.db.query(
        "SELECT 1 FROM interviews WHERE member_id=$1 AND provider_cents<$2",
        [ctx.owner, interviewLimit],
      )
    ).rowCount
  );
}
export async function requireBudget(ctx: Ctx) {
  await lock(ctx.db, false);
  if (!(await balance(ctx.db, ctx.now)).daily_available)
    fail("BUDGET_LIMIT", 409);
}

export async function meterSpeech(ctx: Ctx) {
  if (
    !ctx.replay &&
    !(await reserve(
      ctx,
      { kind: "voice", purpose: "session", simulated_cents: 1 },
      { kind: "model", purpose: "session", simulated_cents: 1 },
    ))
  )
    fail("BUDGET_LIMIT", 409);
}

async function change(ctx: Ctx, body: unknown, totals: Costs) {
  const cmd = costCommand.parse(body);
  if (ctx.replay) return;
  const amount = cmd.simulated_cents;
  if (!("action" in cmd)) {
    // Historical usage is already incurred, not permission to start new work.
    if (amount > totals.remaining) fail("BUDGET_LIMIT", 409);
    await record(ctx, cmd);
  } else if (cmd.action === "reserve") {
    if (
      amount >
      (cmd.bucket === "pending" ? totals.daily_available : totals.available)
    )
      fail("BUDGET_LIMIT", 409);
    await ctx.db.query(
      "INSERT INTO cost_holds(bucket,kind,reserved_cents,reserved_at) VALUES($1,$2,$3,$4)",
      [cmd.bucket, cmd.kind, amount, ctx.now],
    );
  } else {
    const hold = totals.holds.find((h) => h.id === cmd.id);
    if (!hold) fail("STALE", 409);
    if (amount > hold.reserved_cents) fail("BUDGET_LIMIT", 409);
    await ctx.db.query("UPDATE cost_holds SET closed_at=$2 WHERE id=$1", [
      hold.id,
      ctx.now,
    ]);
    if (amount)
      await record(
        ctx,
        {
          kind: hold.kind,
          purpose:
            hold.bucket === "qa"
              ? "evaluation"
              : hold.bucket === "pending"
                ? "session"
                : "development",
          simulated_cents: amount,
        },
        hold.id,
      );
    return;
  }
  await crossings(ctx, totals.simulated, amount);
}

export async function costsRoute(ctx: Ctx, method: string, body: unknown) {
  if (method !== "GET" && method !== "POST") fail("NOT_FOUND", 404);
  await lock(ctx.db, method === "POST");
  const totals = await balance(ctx.db, ctx.now);
  if (method === "GET") return totals;
  await change(ctx, body, totals);
  return balance(ctx.db, ctx.now);
}
