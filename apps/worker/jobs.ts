import { dispatchExport } from "../../packages/db/privacy-export";
import { dispatchImages } from "../../packages/db/image-screening";
import { reserve } from "../../packages/db/costs";
import { serviceOpen, operationLock } from "../../packages/db/operations";
import { dispatchDeletion } from "../../packages/db/deletion";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import {
  reportEvent,
  type Evidence,
  type ReportEvent,
} from "../../packages/contracts/report";
import { publishReadyAlert } from "../../packages/db/controls";
import { getSetup } from "../../packages/db/account";
import { dispatchContact } from "../../packages/db/contact";
import { dispatchProposal, sweepProposals } from "../../packages/db/proposals";
import { clock, context, transaction } from "../../packages/db/core";
import { pruneInterviews } from "../../packages/db/interview";
import {
  applyPassageChoices,
  expireReports,
  invalidateReport,
  sources,
} from "../../packages/db/report";
import { leaseMs, validateDraft } from "../../packages/domain/report";
import {
  draftReflection,
  type ReportProvider,
} from "../../packages/providers/report";

type Lease = { event: ReportEvent; owner: string; token: string };
type Progress = "assembling" | "drafting" | "checking";
type Step = Progress | "ready" | "failed";

export type WorkerOptions = {
  provider?: ReportProvider;
  delayMs?: number;
  signal?: AbortSignal;
  onStage?: (state: Progress) => void | Promise<void>;
};

export async function sweep() {
  await sweepProposals();
  await transaction(async (db) => {
    const now = await clock(db);
    await pruneInterviews(db, now);
    await db.query(
      "DELETE FROM privacy_export_challenges WHERE expires_at<=$1",
      [now],
    );
    await db.query(
      "UPDATE privacy_exports SET manifest=NULL WHERE expires_at<=$1 AND manifest IS NOT NULL",
      [now],
    );
    await db.query("delete from report_previews where expires_at <= $1", [now]);
  });
  await transaction(async (db) => expireReports(db, await clock(db)));
}

export async function claim(): Promise<Lease | null> {
  return transaction(async (db) => {
    const now = await clock(db);
    await expireReports(db, now);
    const {
      rows: [row],
    } = await db.query<ReportEvent & { member_id: string }>(
      `
      select o.event_id,o.event_type,o.schema_version,o.aggregate_id,o.aggregate_version,
             o.occurred_at,o.correlation_id,r.member_id
      from outbox o join report_runs r on r.id=o.aggregate_id
      join report_heads h using(member_id,report_revision,attempt)
      left join job_leases l on l.event_id=o.event_id
      where o.event_type='report.requested' and r.state in ('queued','assembling','drafting','checking')
        and h.active and r.deadline>$1 and (l.event_id is null or l.expires_at<=$1)
        and not exists (select 1 from job_effects e where e.event_id=o.event_id and e.effect_type='report.completed')
      order by o.occurred_at,o.event_id limit 1 for update of o skip locked`,
      [now],
    );
    if (!row) return null;
    const { member_id, ...meta } = row;
    const event = reportEvent.parse(meta);
    const token = randomUUID();
    const result = await db.query(
      `
      insert into job_leases(event_id,token,expires_at) values ($1,$2,$3)
      on conflict(event_id) do update set token=excluded.token,expires_at=excluded.expires_at
      where job_leases.expires_at<=$4`,
      [event.event_id, token, new Date(now.getTime() + leaseMs), now],
    );
    return result.rowCount ? { event, owner: member_id, token } : null;
  });
}

const prior = {
  assembling: ["queued", "assembling", "drafting", "checking"], // recover a crashed attempt
  drafting: ["assembling"],
  checking: ["drafting"],
  ready: ["checking"],
  failed: ["drafting"],
};

// Each stage gets its own short transaction. No provider has a DB handle or a
// lock. Check token and deadline *after* acquiring locks, including publication.
async function transition(
  job: Lease,
  step: Step,
  raw?: unknown,
): Promise<Evidence[] | null> {
  const { owner, event, token } = job;
  return transaction(async (db) => {
    await operationLock(db, "POST", "worker/report");
    const ctx = await context(db, owner);
    const {
      rows: [row],
    } = await db.query<{
      origin: string;
      schema_version: 1 | 2;
      source_digest: string;
      expires_at: Date;
      deadline: Date;
      state: string;
    }>(
      `
      select r.origin,r.schema_version,r.source_digest,r.deadline,r.state,l.expires_at
      from report_runs r join report_heads h using(member_id,report_revision,attempt)
      join job_leases l on l.event_id=$4 and l.token=$5
      where h.active and r.id=$1 and r.member_id=$2 and r.report_revision=$3
      for update of r,l`,
      [
        event.aggregate_id,
        owner,
        event.aggregate_version,
        event.event_id,
        token,
      ],
    );
    if (!row || !prior[step].includes(row.state)) return null;
    const now = await clock(db);
    // A lock wait can cross a source expiry as well as the job deadline.
    ctx.now = now;
    if (now >= row.deadline) {
      await expireReports(db, now, owner);
      return null;
    }
    if (now >= row.expires_at) return null;
    if (!ctx.reportAllowed || !(await getSetup(ctx)).can_interview) {
      await invalidateReport(ctx, false);
      return null;
    }
    const { evidence, digest } = await sources(ctx, row.schema_version);
    if (digest !== row.source_digest) {
      await invalidateReport(ctx, false);
      return null;
    }
    if (row.schema_version === 1) {
      // Upgrade an in-flight legacy lease only after its old digest passed.
      const updated = await sources(ctx);
      await db.query(
        "UPDATE report_runs SET source_digest=$2,schema_version=2 WHERE id=$1",
        [event.aggregate_id, updated.digest],
      );
    }
    const capped =
      step === "drafting" &&
      !(await reserve(ctx, {
        kind: "model",
        purpose: row.origin === "retry" ? "retry" : "session",
        simulated_cents: 1,
      }));
    const draft = step === "ready" ? validateDraft(raw, evidence) : null;
    const outcome = capped || (step === "ready" && !draft) ? "failed" : step;
    if (outcome === "ready" || outcome === "failed") {
      const effect = await db.query(
        `insert into job_effects(event_id,effect_type,completed_at)
          values ($1,'report.completed',$2) on conflict do nothing`,
        [event.event_id, now],
      );
      if (!effect.rowCount) return null;
      if (draft) {
        await db.query(
          `insert into report_sections(run_id,member_id,evidence,observation,question,passages)
          values ($1,$2,$3,$4,$5,$6)`,
          [
            event.aggregate_id,
            owner,
            draft.evidence,
            draft.observation,
            draft.question,
            JSON.stringify(await applyPassageChoices(ctx, draft.sections)),
          ],
        );
      }
    } else {
      await db.query("update job_leases set expires_at=$2 where event_id=$1", [
        event.event_id,
        new Date(now.getTime() + leaseMs),
      ]);
    }
    // The column name is chosen only by this worker's finite state machine.
    await db.query(
      `update report_runs set state=$1,${outcome}_at=$2 where id=$3`,
      [outcome, now, event.aggregate_id],
    );
    if (
      outcome === "ready" &&
      (await serviceOpen(db)) &&
      !(
        await db.query(
          "SELECT 1 FROM job_effects WHERE event_id=$1 AND effect_type='alert.suppressed'",
          [event.event_id],
        )
      ).rowCount
    )
      await publishReadyAlert(ctx, event.event_id, event.aggregate_id);
    return capped ? null : evidence;
  });
}

async function stageDelay(job: Lease, { delayMs = 0, signal }: WorkerOptions) {
  let left = delayMs;
  while (left > 0) {
    const ms = Math.min(left, leaseMs / 3);
    try {
      await wait(ms, undefined, { signal });
    } catch (error) {
      if (signal?.aborted) return false;
      throw error;
    }
    left -= ms;
    if (left > 0) {
      const held = await transaction(async (db) => {
        const now = await clock(db);
        const result = await db.query(
          `update job_leases l set expires_at=$1
          where l.event_id=$2 and token=$3 and expires_at>$4 and exists(
            select 1 from report_runs r where r.id=$5 and r.deadline>$4 and r.state in ('assembling','drafting','checking')
          )`,
          [
            new Date(now.getTime() + leaseMs),
            job.event.event_id,
            job.token,
            now,
            job.event.aggregate_id,
          ],
        );
        return result.rowCount;
      });
      if (!held) return false;
    }
  }
  return !signal?.aborted;
}

export async function deliver(job: Lease, options: WorkerOptions = {}) {
  let raw: unknown;
  for (const step of ["assembling", "drafting", "checking"] as const) {
    if (options.signal?.aborted) return;
    const input = await transition(job, step);
    if (!input) return;
    if (step === "drafting") {
      // Dispatch directly after authorization. No delay or hook may retain
      // provider inputs for later dispatch after consent has been revoked.
      try {
        raw = await (options.provider ?? draftReflection)(input);
      } catch {
        await transition(job, "failed");
        return;
      }
    }
    await options.onStage?.(step);
    if (!(await stageDelay(job, options))) return;
  }
  await transition(job, "ready", raw);
}

export async function tick(options: WorkerOptions = {}) {
  if (await dispatchDeletion()) return true;
  if (await dispatchImages()) return true;
  if (await dispatchExport()) return true;
  if (await dispatchProposal()) return true;
  if (await dispatchContact()) return true;
  const job = await claim();
  if (!job) return false;
  await deliver(job, options);
  // A graceful stop hands off immediately. A crash requires lease expiry.
  if (options.signal?.aborted)
    await transaction(async (db) => {
      await db.query(
        "update job_leases set expires_at=$1 where event_id=$2 and token=$3",
        [await clock(db), job.event.event_id, job.token],
      );
    });
  return true;
}
