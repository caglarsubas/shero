import type { PoolClient } from "pg";
import {
  appeal,
  caseDecision,
  serviceDecision,
  type Operations,
  type Task,
  type Stage,
  type Appeals,
} from "../contracts/operations";
import { type Ctx, fail } from "./core";
import { silenceMeetings } from "./meetings";
import { lockMembers, uuidPattern } from "./pair-locks";
import { inspectProposal } from "./proposals";

const cases = new RegExp(`^operations/cases/(${uuidPattern})$`);
const appeals = new RegExp(`^operations/appeals/(${uuidPattern})$`);

// Every effect takes the shared side *before* its ordinary member locks.
// A stop exclusively fences admissions, releases, reads and worker dispatch.
// There is no network I/O under this transaction-scoped lock.
export async function operationLock(db: PoolClient, method = "GET", path = "") {
  const exclusive =
    method === "POST" &&
    (path === "operations" || cases.test(path) || appeals.test(path));
  await db.query(
    exclusive
      ? "SELECT pg_advisory_xact_lock(7331,22)"
      : "SELECT pg_advisory_xact_lock_shared(7331,22)",
  );
}

async function status(db: PoolClient): Promise<Operations> {
  const {
    rows: [row],
  } = await db.query(`SELECT d.*,
 EXISTS(SELECT FROM safety_cases WHERE urgent_reason IS NOT NULL AND state IN ('open','acknowledged','appealed')) AS unresolved,
 EXISTS(SELECT FROM on_duty_responders WHERE actor='safety') AS duty_primary,
 EXISTS(SELECT FROM on_duty_responders WHERE actor='backup') AS duty_backup
 FROM (SELECT 1) x LEFT JOIN (SELECT * FROM operating_decisions ORDER BY revision DESC LIMIT 1) d ON true`);
  const primary = row.duty_primary,
    backup = row.duty_backup;
  const mode = row.mode ?? "running";
  return {
    revision: row.revision ?? 0,
    primary,
    backup,
    mode,
    service_open: primary && backup && mode === "running" && !row.unresolved,
    unresolved: row.unresolved,
    last_change: row.decided_at?.toISOString() ?? null,
  };
}

export async function serviceOpen(db: PoolClient) {
  return (await status(db)).service_open;
}

export async function requireAdmission(ctx: Ctx) {
  if (!(await serviceOpen(ctx.db))) fail("SERVICE_PAUSED", 409);
}

async function contain(ctx: Ctx) {
  const { db, now } = ctx;
  // The worker can still finish private reflections. Their pending optional
  // alerts cannot become eligible again when the operator restores service.
  await db.query(
    `INSERT INTO job_effects(event_id,effect_type,completed_at)
 SELECT o.event_id,'alert.suppressed',$1 FROM outbox o JOIN report_runs r ON r.id=o.aggregate_id
 WHERE o.event_type='report.requested' AND r.state IN ('queued','assembling','drafting','checking')
 ON CONFLICT DO NOTHING`,
    [now],
  );
  const pending = await db.query(
    "SELECT id,a,b FROM proposals WHERE state='open' ORDER BY a,b",
  );
  if (pending.rowCount) {
    await lockMembers(
      db,
      pending.rows.flatMap((p) => [p.a, p.b]),
    );
    for (const offer of pending.rows) await inspectProposal(db, offer.id);
  }
  await db.query(
    "UPDATE pair_reviews SET state='stale',version=version+1 WHERE state='waiting'",
  );
  await db.query(
    `UPDATE messages SET alert=false,
   suppressed_at=CASE WHEN delivered_at IS NULL THEN coalesce(suppressed_at,$1) ELSE NULL END
   WHERE alert OR (delivered_at IS NULL AND suppressed_at IS NULL)`,
    [now],
  );
  const reminders = await db.query(
    "SELECT DISTINCT member_id FROM plan_offers WHERE reminder",
  );
  for (const row of reminders.rows) await silenceMeetings(db, row.member_id);
  await db.query("UPDATE proposal_deliveries SET alert=false WHERE alert");
}

type Decision = ReturnType<typeof serviceDecision.parse> | { action: "urgent" };
async function control(ctx: Ctx, command: Decision) {
  const { db, owner, now } = ctx;
  const before = await status(db);
  if (
    command.action !== "urgent" &&
    before.revision !== command.expected_revision
  )
    fail("STALE", 409);
  const primary =
    command.action === "coverage" ? command.primary : before.primary;
  const backup = command.action === "coverage" ? command.backup : before.backup;
  let mode = before.mode;
  switch (command.action) {
    case "coverage":
      // A checked box alone cannot make a suspended, removed or
      // reassigned account eligible to access restricted evidence.
      if (
        (
          await db.query(
            `SELECT FROM eligible_responders
            WHERE (actor='safety' AND $1) OR (actor='backup' AND $2)`,
            [primary, backup],
          )
        ).rowCount !==
        Number(primary) + Number(backup)
      )
        fail("COVERAGE_REQUIRED", 409);
      if (mode === "running" && (!primary || !backup)) mode = "coverage";
      break;
    case "resume":
      if (!primary || !backup || before.unresolved)
        fail("COVERAGE_REQUIRED", 409);
      mode = "running";
      break;
    case "shutdown":
      mode = "shutdown";
      break;
    default:
      if (mode !== "shutdown") mode = "incident";
  }
  // Also suppress alerts for private work queued during the pause.
  if (command.action === "resume" && before.mode !== "running")
    await contain(ctx);
  await db.query(
    `INSERT INTO operating_decisions
 (revision,decided_by,decided_at,action,primary_available,backup_available,mode)
 VALUES($1,$2,$3,$4,$5,$6,$7)`,
    [before.revision + 1, owner, now, command.action, primary, backup, mode],
  );
  if (mode !== "running") await contain(ctx);
  if (command.action === "resume" && !(await serviceOpen(db)))
    fail("COVERAGE_REQUIRED", 409);
}

async function assignedTasks({ db, owner, now }: Ctx): Promise<Task[]> {
  await db.query("SELECT set_config('shero.responder',$1,true)", [owner]);
  await db.query("SET LOCAL ROLE shero_safety_reader");
  const { rows } = await db.query(
    `SELECT id,revision,state,urgent_reason,due_at,
 state IN ('open','appealed') AND due_at <= $1 AS overdue FROM assigned_safety_tasks ORDER BY due_at,id`,
    [now],
  );
  await db.query("RESET ROLE");
  await db.query(
    "INSERT INTO safety_case_access(responder_id,action,accessed_at) VALUES($1,'list',$2)",
    [owner, now],
  );
  return rows.map((task) => ({ ...task, due_at: task.due_at.toISOString() }));
}

async function advance(ctx: Ctx, id: string, body: unknown, reporter = false) {
  const { db, owner, now } = ctx;
  const command = reporter
    ? { ...appeal.parse(body), action: "appeal" as const }
    : caseDecision.parse(body);
  const {
    rows: [row],
  } = await db.query<{
    revision: number;
    state: Stage;
    urgent_reason: string | null;
  }>(
    `SELECT c.revision,c.state,c.urgent_reason FROM safety_cases c JOIN safety_reports r USING(id)
   WHERE c.id=$1 AND (CASE WHEN $3 THEN r.reporter_id ELSE c.assigned_to END)=$2
     AND ($3 OR EXISTS (SELECT FROM on_duty_responders m WHERE m.id=c.assigned_to))
   FOR UPDATE OF c`,
    [id, owner, reporter],
  );
  if (!row) fail("NOT_FOUND", 404);
  if (ctx.replay) return;
  if (row.revision !== command.expected_revision) fail("STALE", 409);
  let state: Stage = row.state;
  switch (command.action) {
    case "urgent":
      if (row.urgent_reason || !["open", "acknowledged"].includes(state))
        fail("STALE", 409);
      // An escalation after routine triage needs a separate urgent response.
      // The prior acknowledgement remains in the audit trail.
      state = "open";
      break;
    case "acknowledge":
      if (state !== "open") fail("STALE", 409);
      state = "acknowledged";
      break;
    case "resolve":
      if (state !== "acknowledged") fail("STALE", 409);
      state = "resolved";
      break;
    case "appeal":
      if (state !== "resolved") fail("STALE", 409);
      state = "appealed";
      break;
    case "uphold":
    case "reverse":
      if (state !== "appealed") fail("STALE", 409);
      state = command.action === "uphold" ? "upheld" : "reversed";
      break;
  }
  await db.query(
    `UPDATE safety_cases c SET state=$2,revision=revision+1,
   assigned_to=CASE WHEN $2='appealed' AND NOT EXISTS
     (SELECT FROM on_duty_responders m WHERE m.id=c.assigned_to)
     THEN on_call_responder() ELSE assigned_to END,
   urgent_reason=coalesce($3,urgent_reason),
   due_at=CASE WHEN $3::text IS NOT NULL THEN least(due_at,$4::timestamptz+interval '1 hour')
    WHEN $2='appealed' THEN $4::timestamptz + interval '24 hours' ELSE due_at END WHERE id=$1`,
    [id, state, command.action === "urgent" ? command.reason : null, now],
  );
  await db.query(
    `INSERT INTO safety_actions(case_id,revision,responder_id,action,acted_at)
 VALUES($1,$2,$3,$4,$5)`,
    [id, row.revision + 1, reporter ? null : owner, command.action, now],
  );
  // An appeal must not grant a member the ability to change operational
  // controls. An urgent case holds release until safety resolves it again.
  if (
    command.action === "urgent" ||
    (row.urgent_reason &&
      row.state === "appealed" &&
      (await status(db)).mode === "running")
  )
    await control(ctx, { action: "urgent" });
  if (command.action === "appeal" && row.urgent_reason) await contain(ctx);
  ctx.reference = id;
}

async function myAppeals({ db, owner }: Ctx): Promise<Appeals> {
  // A reporter can follow their receipt before a decision, too. Keep the
  // category, evidence, identities and internal triage with the safety desk.
  const { rows } = await db.query(
    `SELECT c.id,c.revision,c.state
 FROM safety_cases c JOIN safety_reports r USING(id)
 WHERE r.reporter_id=$1
 ORDER BY r.submitted_at DESC,c.id`,
    [owner],
  );
  return { reports: rows };
}

export async function operationsRoute(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
) {
  const {
    rows: [actor],
  } = await ctx.db.query(
    "SELECT role,actor,suspended FROM members WHERE id=$1 AND deleted_at IS NULL",
    [ctx.owner],
  );
  if (!actor || actor.suspended) fail("ACCESS_DENIED", 403);
  if (actor.role === "member") {
    const own = appeals.exec(path);
    if (own && method === "POST") await advance(ctx, own[1], body, true);
    else if (path !== "operations/appeals" || method !== "GET")
      fail("ACCESS_DENIED", 403);
    return myAppeals(ctx);
  }
  if (!["support", "safety"].includes(actor.role)) fail("ACCESS_DENIED", 403);
  const task = cases.exec(path);
  if (task && method === "POST") {
    if (actor.role !== "safety") fail("ACCESS_DENIED", 403);
    await advance(ctx, task[1], body);
  } else if (path === "operations" && method === "POST") {
    if (
      actor.role === "safety" &&
      !(
        await ctx.db.query("SELECT FROM on_duty_responders WHERE id=$1", [
          ctx.owner,
        ])
      ).rowCount
    )
      fail("ACCESS_DENIED", 403);
    if (!ctx.replay) await control(ctx, serviceDecision.parse(body));
  } else if (path !== "operations" || method !== "GET") fail("NOT_FOUND", 404);
  const result = await status(ctx.db);
  if (actor.role === "safety") {
    result.responder = actor.actor === "backup" ? "backup" : "primary";
    result.tasks = await assignedTasks(ctx);
  }
  return result;
}
