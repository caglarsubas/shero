import { budgetAvailable } from "./costs";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  citationSchema,
  sectionKey,
  sectionsSchema,
  type ReportSection,
  type SectionKey,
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
  schema_version: 1 | 2;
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
    select r.schema_version,r.id,r.report_revision,r.attempt,r.source_digest,r.source_changed,r.state,r.started_at,r.ready_at,r.failed_at
    from report_heads h join report_runs r using(member_id,report_revision,attempt)
    where h.member_id=$1 and h.active for update of r`,
    [ctx.owner],
  );
  return rows[0];
}

// Only the fingerprint of the ordered, permitted spans is copied into a job.
// Each provider call, publication and ready read rechecks the live projection.
function fingerprint(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export async function sources(ctx: Ctx, version: 1 | 2 = 2) {
  const evidence = citationSchema.array().parse(await reportEvidence(ctx));
  if (version === 2) return { evidence, digest: fingerprint(evidence) };
  // Legacy fingerprints include just the first eligible span of each answer.
  const seen = new Set<string>();
  const prior = evidence.flatMap(
    ({ source_turn_id, evidence_span, quote, field }) => {
      if (
        seen.has(source_turn_id) ||
        ![
          "running_day",
          "travel_limit",
          "relationship_intent",
          "availability",
          "planning",
        ].includes(field)
      )
        return [];
      seen.add(source_turn_id);
      return [{ source_turn_id, evidence_span, quote, field }];
    },
  );
  return { evidence, digest: fingerprint(prior) };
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
  const digest = (await sources(ctx)).digest;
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

async function retire(
  ctx: Ctx,
  keepChoices = false,
): Promise<number | undefined> {
  const {
    rows: [head],
  } = await ctx.db.query<{ report_revision: number }>(
    `
    update report_heads set active=false,report_revision=report_revision+1,attempt=1, passage_choices=case when $2 then passage_choices else '{}'::jsonb end
    where member_id=$1 and active returning report_revision`,
    [ctx.owner, keepChoices],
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
  const carry = regenerate && ctx.reportAllowed;
  const revision = await retire(ctx, carry);
  if (revision && carry) {
    // Erase dependent member text immediately even if the worker is stopped.
    const choices = await readChoices(ctx);
    const valid = new Set((await sources(ctx)).evidence.map(fingerprint));
    for (const [key, choice] of Object.entries(choices))
      if (choice && !choice.depends.every((id) => valid.has(id)))
        delete choices[key];
    await writeChoices(ctx, choices);
    await queue(ctx, "source_change");
  }
}

type Choices = Record<string, { text: string; depends: string[] } | null>;
async function readChoices(ctx: Ctx) {
  const {
    rows: [row],
  } = await ctx.db.query<{ passage_choices: Choices }>(
    "SELECT passage_choices FROM report_heads WHERE member_id=$1",
    [ctx.owner],
  );
  return row.passage_choices;
}

async function writeChoices(ctx: Ctx, choices: Choices) {
  await ctx.db.query(
    "UPDATE report_heads SET passage_choices=$2 WHERE member_id=$1",
    [ctx.owner, choices],
  );
}

// Apply private edits only to a validated draft with the same dependencies.
// Neither removed text nor edits are sent to the writer.
export async function applyPassageChoices(ctx: Ctx, sections: ReportSection[]) {
  const choices = await readChoices(ctx);
  const result = sections.map((s) => {
    const edit = choices[s.key];
    if (edit === undefined) return s;
    if (edit === null)
      return {
        key: s.key,
        state: "removed",
        evidence: [],
        observation: null,
        kind: null,
        question: null,
        edited: true,
      };
    const refs = s.evidence.map(fingerprint);
    if (
      s.state !== "supported" ||
      refs.length !== edit.depends.length ||
      refs.some((hash, i) => edit.depends[i] !== hash)
    ) {
      delete choices[s.key];
      return s;
    }
    return {
      ...s,
      edited: true,
      kind: "member",
      observation: edit.text,
      question: null,
    };
  });
  await writeChoices(ctx, choices);
  return sectionsSchema.parse(result);
}

type Section = {
  passages: ReportSection[] | null;
  evidence: unknown;
  observation: string;
  question: string;
  edited: boolean;
};
async function section(ctx: Ctx, run: Run) {
  const {
    rows: [record],
  } = await ctx.db.query<Section>(
    `select evidence,observation,question,edited,passages from report_sections
    where member_id=$1 and run_id=$2`,
    [ctx.owner, run.id],
  );
  if (!record) return fail("REPORT_SECTION_UNAVAILABLE", 409);
  if (run.schema_version === 2)
    record.passages = sectionsSchema.parse(record.passages);
  return record;
}

export async function getReport(
  ctx: Ctx,
  statusOnly = false,
): Promise<Report | null> {
  if (!ctx.reportAllowed) return null;
  await expireReports(ctx.db, ctx.now, ctx.owner);
  const run = await current(ctx);
  if (!run) return null;
  const state = reportState.parse(run.state);
  const elapsed =
    (run.ready_at ?? run.failed_at ?? ctx.now).getTime() -
    run.started_at.getTime();
  let content: Report["content"] = null;
  // Never offer to retry an expired source or retain an edit on a failed job.
  if ((await sources(ctx, run.schema_version)).digest !== run.source_digest) {
    await retire(ctx);
    return null;
  }
  if (state === "ready" && !statusOnly) {
    const record = await section(ctx, run);
    content = {
      schema_version: run.schema_version,
      sections: record.passages ?? [],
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
  if (
    !run ||
    run.source_digest !== (await sources(ctx, run.schema_version)).digest
  )
    return fail("STALE_REPORT", 409);
  return queue(ctx, "retry", run);
}

async function editable(ctx: Ctx, revision: number) {
  const run = await current(ctx);
  if (
    !run ||
    run.report_revision !== revision ||
    run.state !== "ready" ||
    (await sources(ctx, run.schema_version)).digest !== run.source_digest
  )
    return fail("STALE_REPORT", 409);
  return run;
}

async function readPreview(
  ctx: Ctx,
  run: Run,
  id: string,
): Promise<ReportPreview & { section_key?: SectionKey }> {
  const {
    rows: [row],
  } = await ctx.db.query<{
    proposed: string;
    observation: string;
    section_key: SectionKey | null;
  }>(
    `
    select p.proposed,s.observation,p.section_key from report_previews p join report_sections s using(member_id,run_id)
    where p.member_id=$1 and p.id=$2 and p.run_id=$3 and p.expires_at>$4`,
    [ctx.owner, id, run.id, ctx.now],
  );
  if (!row) return fail("PREVIEW_UNAVAILABLE", 409);
  return {
    edit_id: id,
    base_report_revision: run.report_revision,
    ...(row.section_key ? { section_key: row.section_key } : {}),
    before: row.section_key
      ? (await passage(ctx, run, row.section_key)).observation
      : row.observation,
    after: row.proposed,
  };
}

async function passage(ctx: Ctx, run: Run, key: SectionKey) {
  const item = (await section(ctx, run)).passages?.find((s) => s.key === key);
  if (item?.state !== "supported" || !item.observation)
    return fail("REPORT_SECTION_UNAVAILABLE", 409);
  return { ...item, observation: item.observation };
}

async function preview(ctx: Ctx, body: unknown) {
  const { text, expected_report_revision, section_key } = editReport
    .extend({ section_key: sectionKey.optional() })
    .parse(body);
  const run = await editable(ctx, expected_report_revision);
  if (section_key) await passage(ctx, run, section_key);
  if (prohibited(text) || !permittedObservation(text))
    return fail("REFORMULATE");
  if (ctx.replay?.reference) return readPreview(ctx, run, ctx.replay.reference);
  const {
    rows: [row],
  } = await ctx.db.query<{ id: string }>(
    `insert into report_previews (member_id,run_id,proposed,expires_at,section_key)
      values ($1,$2,$3,$4,$5) returning id`,
    [
      ctx.owner,
      run.id,
      text,
      new Date(ctx.now.getTime() + 600_000),
      section_key ?? null,
    ],
  );
  return readPreview(ctx, run, row.id);
}

async function confirm(ctx: Ctx, id: string, body: unknown) {
  const { expected_report_revision } = expectedReport.parse(body);
  if (ctx.replay) return getReport(ctx);
  const run = await editable(ctx, expected_report_revision);
  const { after, section_key } = await readPreview(ctx, run, id);
  return replace(ctx, run, after, section_key);
}

async function replace(
  ctx: Ctx,
  run: Run,
  text: string | null,
  key?: SectionKey,
) {
  const record = await section(ctx, run);
  if (key) {
    if (!record.passages) return fail("REPORT_SECTION_UNAVAILABLE", 409);
    const item = await passage(ctx, run, key);
    const choices = await readChoices(ctx);
    choices[key] =
      text === null ? null : { text, depends: item.evidence.map(fingerprint) };
    await writeChoices(ctx, choices);
    record.passages = await applyPassageChoices(ctx, record.passages);
  } else if (text !== null) {
    record.observation = text;
    record.edited = true;
  }
  const revision = await retire(ctx, true);
  await ctx.db.query(`update report_heads set active=true where member_id=$1`, [
    ctx.owner,
  ]);
  await ctx.db.query(
    `
    with edited as (
      insert into report_runs(member_id,report_revision,attempt,origin,source_digest,source_changed,state,started_at,deadline,ready_at,schema_version)
      values($1,$2,1,'member_edit',$3,false,'ready',$4,$4,$4,$10) returning id
    )
    insert into report_sections(member_id,run_id,evidence,observation,question,edited,passages)
      select $1,id,$5,$6,$7,$8,$9 from edited`,
    [
      ctx.owner,
      revision,
      run.source_digest,
      ctx.now,
      record.evidence,
      record.observation,
      record.question,
      record.edited,
      record.passages ? JSON.stringify(record.passages) : null,
      run.schema_version,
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
  if (method === "GET" && path === "me/report/status")
    return getReport(ctx, true);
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
    if (path === "me/report/sections/remove") {
      const { section_key, expected_report_revision } = expectedReport
        .extend({ section_key: sectionKey })
        .parse(body);
      if (ctx.replay) return getReport(ctx);
      return replace(
        ctx,
        await editable(ctx, expected_report_revision),
        null,
        section_key,
      );
    }
    if (path === "me/report/retry") return retry(ctx, body);
    if (path === "me/report/edits/preview") return preview(ctx, body);
    const match = path.match(/^me\/report\/edits\/([^/]+)\/confirm$/);
    if (match) return confirm(ctx, z.uuid().parse(match[1]), body);
  }
  return fail("NOT_FOUND", 404);
}
