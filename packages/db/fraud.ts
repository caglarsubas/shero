import {
  challenge,
  judgment,
  type Finding,
  type SafetyRecord,
} from "../contracts/fraud";
import { type Ctx, fail } from "./core";
import { stopVoice } from "./voice";
import { silenceMeetings } from "./meetings";
import { lockMemberCommand, uuidPattern } from "./pair-locks";
import { reconcile } from "./proposals";
import { advance } from "./operations";
import { randomUUID } from "node:crypto";
import { simulatedChecks } from "../providers/setup";
import { digest } from "../providers/local";
import { currentAttempt } from "./setup";

const route = new RegExp(`^safety/findings/(${uuidPattern})$`);
const instant = (d: Date | null) => d?.toISOString() ?? null;

export async function ownSafety(
  ctx: Ctx,
  method: string,
  body: unknown,
): Promise<SafetyRecord> {
  const { db, owner, now } = ctx;
  if (method === "POST") {
    const input = challenge.parse(body);
    const {
      rows: [row],
    } = await db.query(
      `SELECT c.id,f.reviewer FROM safety_findings f JOIN safety_cases c ON c.id=f.case_id
   WHERE f.id=$1 AND c.reported_id=$2 FOR UPDATE OF c`,
      [input.id, owner],
    );
    if (!row) fail("NOT_FOUND", 404);
    if (!ctx.replay) {
      const inserted = await db.query(
        `INSERT INTO safety_challenges(finding_id,reason,raised_at,due_at)
     VALUES($1,$2,$3,$3::timestamptz+interval '24 hours') ON CONFLICT DO NOTHING`,
        [input.id, input.reason, now],
      );
      if (!inserted.rowCount) fail("STALE", 409);
      // Route to the independent seat even during a coverage gap. The restricted
      // views do not let it open evidence until it is actually on duty.
      await db.query(
        `UPDATE safety_cases SET assigned_to=(SELECT id FROM members WHERE role='safety'
      AND actor IN ('safety','backup') AND id<>$2 LIMIT 1), offered_to=NULL,revision=revision+1 WHERE id=$1`,
        [row.id, row.reviewer],
      );
      ctx.reference = input.id;
    }
  } else if (method !== "GET") fail("NOT_FOUND", 404);
  const { rows } = await db.query(
    `SELECT f.id,f.action,f.reason,f.started_at,f.ends_at,d.outcome,h.due_at
 FROM safety_cases c JOIN safety_findings f ON f.case_id=c.id
 LEFT JOIN safety_challenges h ON h.finding_id=f.id LEFT JOIN safety_reconsiderations d ON d.finding_id=f.id
 WHERE c.reported_id=$1 ORDER BY f.started_at DESC,f.id`,
    [owner],
  );
  const receipts = await db.query(
    `SELECT c.id,c.due_at,c.urgent_reason IS NOT NULL AS urgent FROM safety_cases c JOIN safety_reports r USING(id)
 WHERE r.reporter_id=$1 AND c.state IN ('open','appealed') ORDER BY c.due_at,c.id`,
    [owner],
  );
  return {
    actions: rows.map((r) => ({
      id: r.id,
      action: r.action,
      reason: r.reason,
      starts_at: r.started_at.toISOString(),
      ends_at: instant(r.ends_at),
      state:
        r.outcome && r.outcome !== "supported"
          ? "reinstated"
          : r.ends_at && r.ends_at <= now
            ? "expired"
            : "active",
      appealed: !!r.due_at,
      outcome: r.outcome,
      due_at: !r.outcome ? instant(r.due_at) : null,
    })),
    receipts: receipts.rows.map((r) => ({
      ...r,
      due_at: r.due_at.toISOString(),
    })),
  };
}

async function stopContact(ctx: Ctx, subject: string, revoke: boolean) {
  const { db, now } = ctx;
  await db.query(
    "UPDATE members SET readiness_revision=gen_random_uuid() WHERE id=$1",
    [subject],
  );
  await db.query("DELETE FROM readiness WHERE member_id=$1", [subject]);
  await db.query(
    "UPDATE pair_intents SET invalidated=true WHERE $1 IN (a,b) AND NOT invalidated",
    [subject],
  );
  await db.query(
    "UPDATE pair_reviews SET state='stale',version=version+1 WHERE $1 IN (a,b) AND state='waiting'",
    [subject],
  );
  await reconcile({ ...ctx, owner: subject });
  await silenceMeetings(db, subject);
  await db.query("DELETE FROM local_inbox WHERE member_id=$1", [subject]);
  await db.query(
    `INSERT INTO job_effects(event_id,effect_type,completed_at)
 SELECT o.event_id,'alert.suppressed',$2 FROM outbox o JOIN report_runs r ON r.id=o.aggregate_id
 WHERE o.event_type='report.requested' AND r.member_id=$1 AND r.state IN ('queued','assembling','drafting','checking')
 ON CONFLICT DO NOTHING`,
    [subject, now],
  );
  if (revoke) {
    await stopVoice({ ...ctx, owner: subject });
    await db.query("DELETE FROM sessions WHERE member_id=$1", [subject]);
  }
}

export async function reviewFinding(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
): Promise<Finding> {
  const { owner, db, now } = ctx;
  const id = route.exec(path)?.[1];
  if (!id || !["GET", "POST"].includes(method)) fail("NOT_FOUND", 404);
  const {
    rows: [c],
  } = await db.query(
    `SELECT c.revision,c.state,c.reported_id,c.offered_to,r.category,f.id AS finding,f.reviewer,
 f.reason,f.action,f.ends_at,h.reason AS appeal,h.due_at,d.outcome,
 (SELECT count(*)::int FROM case_evidence e WHERE e.case_id=c.id AND e.source_sequence<=src.source_sequence) AS position,
 EXISTS (SELECT FROM safety_case_access x WHERE x.case_id=c.id AND x.responder_id=$2
 AND x.action='open' AND x.case_revision=c.revision) AS reviewed
 FROM safety_cases c JOIN safety_reports r USING(id) JOIN on_duty_responders m ON m.id=c.assigned_to
 LEFT JOIN safety_findings f ON f.case_id=c.id LEFT JOIN case_evidence src ON src.case_id=c.id AND src.source_id=f.source_id
 LEFT JOIN safety_challenges h ON h.finding_id=f.id LEFT JOIN safety_reconsiderations d ON d.finding_id=f.id
 WHERE c.id=$1 AND c.assigned_to=$2 AND c.reported_id IS NOT NULL AND r.category IN ('scam','impersonation')
 FOR SHARE OF c`,
    [id, owner],
  );
  if (!c) fail("NOT_FOUND", 404);
  const cmd = method === "POST" ? judgment.parse(body) : null;
  if (cmd && !ctx.replay && cmd.expected_revision !== c.revision)
    fail("STALE", 409);
  if (!c.reviewed && !ctx.replay) fail("REVIEW_REQUIRED", 409);
  const target: string = c.reported_id;
  if (cmd && !ctx.replay) await lockMemberCommand(db, target, path, body);
  // A current, permissioned synthetic receipt is context only. Never expose
  // the member, photos, identity fields or the original verification record.
  const attempt =
    c.category === "impersonation" && !c.finding
      ? ((
          await db.query(
            `SELECT a.id,a.attempt,a.media_version,(SELECT actor FROM members WHERE id=a.member_id) AS actor FROM verification_attempts a WHERE a.member_id=$1 AND a.state='pass' AND ${currentAttempt}`,
            [target, now],
          )
        ).rows[0] ?? null)
      : null;
  if (cmd?.action === "recheck" && !ctx.replay) {
    if (!attempt || c.state !== "acknowledged" || c.offered_to)
      fail("REVIEW_REQUIRED", 409);
    const fresh = simulatedChecks(
      randomUUID(),
      attempt.actor,
      attempt.attempt,
      attempt.media_version,
    );
    if (fresh.photo !== "pass") fail("CHECK_UNAVAILABLE", 409);
    await db.query(
      `INSERT INTO safety_identity_checks(case_id,reviewer,revision,attempt_id,checked_at)
     VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
      [id, owner, c.revision, attempt.id, now],
    );
    ctx.reference = id;
  }
  const receipt = attempt
    ? (
        await db.query(
          `SELECT id FROM safety_identity_checks WHERE case_id=$1 AND reviewer=$2 AND revision=$3 AND attempt_id=$4`,
          [id, owner, c.revision, attempt.id],
        )
      ).rows[0]
    : null;
  const check = receipt ? digest(receipt.id) : null;
  if (!cmd || cmd.action === "recheck" || ctx.replay)
    return {
      revision: c.revision,
      action: c.action,
      reason: c.reason,
      position: c.finding ? c.position : null,
      check,
      appeal: c.appeal,
      outcome: c.outcome,
      ends_at: instant(c.ends_at),
      due_at: instant(c.due_at),
    };
  if (c.offered_to) fail("STALE", 409);
  if ("position" in cmd) {
    if (c.finding || c.state !== "acknowledged") fail("STALE", 409);
    if (
      (cmd.reason === "impersonation") !== (c.category === "impersonation") ||
      (c.category === "impersonation"
        ? !check || cmd.check !== check
        : !!cmd.check)
    )
      fail("REVIEW_REQUIRED", 409);
    const {
      rows: [source],
    } = await db.query(
      `SELECT e.source_id,e.reporter FROM case_evidence e
   JOIN members m ON m.id=$3 AND m.deleted_at IS NULL WHERE e.case_id=$1 ORDER BY e.source_sequence LIMIT 1 OFFSET $2`,
      [id, cmd.position - 1, target],
    );
    if (!source || source.reporter) fail("REVIEW_REQUIRED", 409);
    await advance(ctx, id, {
      action: "resolve",
      expected_revision: c.revision,
    });
    await db.query(
      `INSERT INTO safety_findings(case_id,source_id,reviewer,revision,action,reason,checked_attempt,started_at,ends_at)
   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,CASE $5 WHEN 'restrict' THEN $8::timestamptz+interval '24 hours'
    WHEN 'suspend' THEN $8::timestamptz+interval '168 hours' END)`,
      [
        id,
        source.source_id,
        owner,
        c.revision + 1,
        cmd.action,
        cmd.reason,
        attempt?.id ?? null,
        now,
      ],
    );
    if (cmd.action !== "warn")
      await stopContact(ctx, target, cmd.action !== "restrict");
  } else {
    if (!c.appeal || c.outcome || c.reviewer === owner) fail("STALE", 409);
    await db.query(
      `INSERT INTO safety_reconsiderations(finding_id,reviewer,revision,outcome,decided_at)
   VALUES($1,$2,$3,$4,$5)`,
      [c.finding, owner, c.revision + 1, cmd.reason, now],
    );
    await db.query("UPDATE safety_cases SET revision=revision+1 WHERE id=$1", [
      id,
    ]);
    ctx.reference = id;
  }
  // Only the newly assigned reader may reload an outcome. Never replay an
  // old response containing data from an earlier assignment.
  return reviewFinding({ ...ctx, replay: { reference: id } }, "GET", path, {});
}
