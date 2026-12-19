import { budgetAvailable } from "./costs";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  citationSchema,
  editReport,
  expectedReport,
  reportState,
  retryRequest,
  type Report,
  type ReportPreview,
} from "../contracts/report";
import { prohibited } from "../domain/interview";
import {
  permittedObservation,
  delayMs,
  isTerminal,
  nextAction,
  timeoutMs,
} from "../domain/report";
import { type Ctx, fail, grant } from "./core";
import { reportEvidence } from "./interview";

type Run = {
  id: string;
  report_revision: number;
  attempt: number;
  source_digest: string;
  source_changed: boolean;
  state: string;
  started_at: Date;
  ready_at: Date | null;
  failed_at: Date | null;
};

async function current(ctx: Ctx): Promise<Run | undefined> {
  const { rows } = await ctx.db.query<Run>(
    `
    select r.id,r.report_revision,r.attempt,r.source_digest,r.source_changed,r.state,r.started_at,r.ready_at,r.failed_at
    from report_heads h join report_runs r using(member_id,report_revision,attempt)
    where h.member_id=$1 and h.active for update of r`,
    [ctx.owner],
  );
  return rows[0];
}

// Only the fingerprint of the ordered, permitted spans is copied into a job.
// Each provider call, publication and ready read rechecks the live projection.
export async function sources(ctx: Ctx) {
  const evidence = citationSchema.array().parse(await reportEvidence(ctx));
  const digest = createHash("sha256")
    .update(JSON.stringify(evidence))
    .digest("hex");
  return { evidence, digest };
}

const unfinished = "state in ('queued','assembling','drafting','checking')";

// Invoked even if the worker is stopped. A deadline is independent of a lease.
export async function expireReports(db: Ctx["db"], now: Date, owner?: string) {
  await db.query(
    `with expired as (
    update report_runs set state='timed_out',failed_at=deadline
    where ${unfinished} and deadline <= $1 and ($2::uuid is null or member_id=$2)
    returning id
  ) insert into job_effects(event_id,effect_type,completed_at)
    select o.event_id,'report.completed',$1 from expired e join outbox o on o.aggregate_id=e.id
    where o.event_type='report.requested' on conflict do nothing`,
    [now, owner ?? null],
  );
}

async function queue(
  ctx: Ctx,
  origin: "finish" | "retry" | "source_change",
  retry?: Run,
): Promise<Report> {
  if (!ctx.reportAllowed) return fail("REPORT_PERMISSION_REQUIRED", 403);
  // Reuse the empty revision reserved by retire(). Retry instead advances an
  // attempt on the same evidence. All callers own the member lock.
  const {
    rows: [head],
  } = await ctx.db.query<{ report_revision: number; attempt: number }>(
    `
    insert into report_heads(member_id,report_revision,attempt,active)
    values($1,1,1,true) on conflict(member_id) do update set
      active=true,attempt=case when $2 then report_heads.attempt+1 else 1 end
    returning report_revision,attempt`,
    [ctx.owner, !!retry],
  );
  const changed = origin === "source_change" || retry?.source_changed === true;
  const digest = retry?.source_digest ?? (await sources(ctx)).digest;
  await ctx.db.query(
    `
    with run as (
      insert into report_runs(member_id,report_revision,attempt,origin,source_digest,source_changed,state,started_at,deadline)
      values ($1,$2,$3,$4,$5,$6,'queued',$7,$8)
      returning id,report_revision,started_at
    )
    insert into outbox(event_type,schema_version,aggregate_id,aggregate_version,occurred_at)
    select 'report.requested',1,id,report_revision,started_at from run`,
    [
      ctx.owner,
      head.report_revision,
      head.attempt,
      origin,
      digest,
      changed,
      ctx.now,
      new Date(ctx.now.getTime() + timeoutMs),
    ],
  );
  return {
    report_revision: head.report_revision,
    attempt: head.attempt,
    source_changed: changed,
    state: "queued",
    delayed: false,
    elapsed_seconds: 0,
    next_action: "wait",
    content: null,
  };
}

// Called by Finish exclusively. Read retries through getReport instead.
export async function requestReport(ctx: Ctx): Promise<Report> {
  if (await current(ctx)) return fail("REPORT_ALREADY_REQUESTED", 409);
  return queue(ctx, "finish");
}

async function retire(ctx: Ctx): Promise<number | undefined> {
  const {
    rows: [head],
  } = await ctx.db.query<{ report_revision: number }>(
    `
    update report_heads set active=false,report_revision=report_revision+1,attempt=1
    where member_id=$1 and active returning report_revision`,
    [ctx.owner],
  );
  if (!head) return;
  await ctx.db.query("delete from local_inbox where member_id=$1", [ctx.owner]);
  await ctx.db.query("delete from report_sections where member_id=$1", [
    ctx.owner,
  ]);
  await ctx.db.query("delete from report_previews where member_id=$1", [
    ctx.owner,
  ]);
  // Keep latency and failed first-attempt evidence even after retries.
  await ctx.db.query(
    `with retired as (
    update report_runs set state=case when ${unfinished} or state='ready' then 'superseded' else state end,
      source_digest=null,superseded_at=$2 where member_id=$1 and superseded_at is null returning id
    ) insert into job_effects(event_id,effect_type,completed_at)
      select o.event_id,'report.completed',$2 from retired r join outbox o on o.aggregate_id=r.id
      where o.event_type='report.requested' on conflict do nothing`,
    [ctx.owner, ctx.now],
  );
  return head.report_revision;
}

export async function invalidateReport(
  ctx: Ctx,
  regenerate: boolean,
): Promise<void> {
  const revision = await retire(ctx);
  if (revision && regenerate && ctx.reportAllowed)
    await queue(ctx, "source_change");
}

type Section = {
  evidence: unknown;
  observation: string;
  question: string;
  edited: boolean;
};
async function section(ctx: Ctx, run: Run) {
  const {
    rows: [record],
  } = await ctx.db.query<Section>(
    `select evidence,observation,question,edited from report_sections
    where member_id=$1 and run_id=$2`,
    [ctx.owner, run.id],
  );
  if (!record) return fail("REPORT_SECTION_UNAVAILABLE", 409);
  return record;
}

export async function getReport(ctx: Ctx): Promise<Report | null> {
  if (!ctx.reportAllowed) return null;
  await expireReports(ctx.db, ctx.now, ctx.owner);
  const run = await current(ctx);
  if (!run) return null;
  const state = reportState.parse(run.state);
  const elapsed =
    (run.ready_at ?? run.failed_at ?? ctx.now).getTime() -
    run.started_at.getTime();
  let content: Report["content"] = null;
  if (state === "ready") {
    if ((await sources(ctx)).digest !== run.source_digest) {
      // Expired sources must not leak through an otherwise valid run.
      await retire(ctx);
      return null;
    }
    const record = await section(ctx, run);
    content = {
      quote: citationSchema.nullable().parse(record.evidence)?.quote ?? null,
      observation: record.observation,
      question: record.question,
      edited: record.edited,
    };
  }
  return {
    report_revision: run.report_revision,
    attempt: run.attempt,
    state,
    source_changed: run.source_changed && state !== "ready",
    next_action:
      nextAction(state) === "retry" && !(await budgetAvailable(ctx))
        ? "budget_hold"
        : nextAction(state),
    elapsed_seconds: Math.max(0, Math.floor(elapsed / 1000)),
    delayed: !isTerminal(state) && elapsed >= delayMs,
    content,
  };
}

async function retry(ctx: Ctx, body: unknown) {
  const { report_revision, attempt } = retryRequest.parse(body);
  const latest = await getReport(ctx);
  if (ctx.replay) return latest;
  if (!latest || latest.report_revision !== report_revision)
    return fail("STALE_REPORT", 409);
  // Two devices can retry the same failed attempt with different command keys.
  if (latest.attempt === attempt + 1) return latest;
  if (latest.next_action === "budget_hold") fail("BUDGET_LIMIT", 409);
  if (latest.attempt !== attempt || latest.next_action !== "retry")
    return fail("REPORT_NOT_RETRYABLE", 409);
  const run = await current(ctx);
  if (!run || run.source_digest !== (await sources(ctx)).digest)
    return fail("STALE_REPORT", 409);
  return queue(ctx, "retry", run);
}

async function editable(ctx: Ctx, revision: number) {
  const run = await current(ctx);
  if (
    !run ||
    run.report_revision !== revision ||
    run.state !== "ready" ||
    (await sources(ctx)).digest !== run.source_digest
  )
    return fail("STALE_REPORT", 409);
  return run;
}

async function readPreview(
  ctx: Ctx,
  run: Run,
  id: string,
): Promise<ReportPreview> {
  const {
    rows: [row],
  } = await ctx.db.query<{ proposed: string; observation: string }>(
    `
    select p.proposed,s.observation from report_previews p join report_sections s using(member_id,run_id)
    where p.member_id=$1 and p.id=$2 and p.run_id=$3 and p.expires_at>$4`,
    [ctx.owner, id, run.id, ctx.now],
  );
  if (!row) return fail("PREVIEW_UNAVAILABLE", 409);
  return {
    edit_id: id,
    base_report_revision: run.report_revision,
    before: row.observation,
    after: row.proposed,
  };
}

async function preview(ctx: Ctx, body: unknown) {
  const { text, expected_report_revision } = editReport.parse(body);
  const run = await editable(ctx, expected_report_revision);
  if (prohibited(text) || !permittedObservation(text))
    return fail("REFORMULATE");
  if (ctx.replay?.reference) return readPreview(ctx, run, ctx.replay.reference);
  const {
    rows: [row],
  } = await ctx.db.query<{ id: string }>(
    `insert into report_previews (member_id,run_id,proposed,expires_at)
      values ($1,$2,$3,$4) returning id`,
    [ctx.owner, run.id, text, new Date(ctx.now.getTime() + 600_000)],
  );
  return readPreview(ctx, run, row.id);
}

async function confirm(ctx: Ctx, id: string, body: unknown) {
  const { expected_report_revision } = expectedReport.parse(body);
  if (ctx.replay) return getReport(ctx);
  const run = await editable(ctx, expected_report_revision);
  const { after } = await readPreview(ctx, run, id);
  const { evidence, question } = await section(ctx, run);
  const revision = await retire(ctx);
  // An owner revision replaces only their private observation. The source
  // quotation and question cannot be supplied or changed by the caller.
  await ctx.db.query(`update report_heads set active=true where member_id=$1`, [
    ctx.owner,
  ]);
  await ctx.db.query(
    `
    with edited as (
      insert into report_runs(member_id,report_revision,attempt,origin,source_digest,source_changed,state,started_at,deadline,ready_at)
      values($1,$2,1,'member_edit',$3,false,'ready',$4,$4,$4) returning id
    )
    insert into report_sections(member_id,run_id,evidence,observation,question,edited)
      select $1,id,$5,$6,$7,true from edited`,
    [
      ctx.owner,
      revision,
      run.source_digest,
      ctx.now,
      evidence,
      after,
      question,
    ],
  );
  return getReport(ctx);
}

export async function reportRoute(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
) {
  if (method === "GET" && path === "me/report") return getReport(ctx);
  if (method === "DELETE" && path === "me/report" && ctx.replay)
    return { deleted: true };
  if (!ctx.reportAllowed) return fail("REPORT_PERMISSION_REQUIRED", 403);
  if (method === "DELETE" && path === "me/report") {
    const { expected_report_revision } = expectedReport.parse(body);
    const run = await current(ctx);
    if (!run || run.report_revision !== expected_report_revision)
      return fail("STALE_REPORT", 409);
    await invalidateReport(ctx, false);
    await grant(ctx, "report", false);
    return { deleted: true };
  }
  if (method === "POST") {
    if (path === "me/report/retry") return retry(ctx, body);
    if (path === "me/report/edits/preview") return preview(ctx, body);
    const match = path.match(/^me\/report\/edits\/([^/]+)\/confirm$/);
    if (match) return confirm(ctx, z.uuid().parse(match[1]), body);
  }
  return fail("NOT_FOUND", 404);
}
