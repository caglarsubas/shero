import { type Chat, type History, sendMessage } from "../contracts/contact";
import { type Ctx, fail, transaction } from "./core";
import { lockMembers } from "./pair-locks";
import { inspectProposal, reconcile } from "./proposals";
import { meetingRoute } from "./meetings";
import { operationLock, serviceOpen } from "./operations";

// This path never reads chat bodies, plan choices or private outcomes.
export async function history(ctx: Ctx): Promise<History> {
  await reconcile(ctx);
  const { rows } = await ctx.db.query(
    `SELECT c.id,m.actor AS partner,c.opened_at,c.closed_at IS NOT NULL AS closed
     FROM connections c JOIN proposals p ON c.proposal_id=p.id
     JOIN members m ON m.id=CASE WHEN p.a=$1 THEN p.b ELSE p.a END
     WHERE $1 IN(p.a,p.b) ORDER BY c.opened_at DESC,c.id`,
    [ctx.owner],
  );
  return {
    connections: rows.map((r) => ({
      ...r,
      opened_at: r.opened_at.toISOString(),
    })),
  };
}

export async function contactRoute(
  ctx: Ctx,
  id: string,
  method: string,
  action: string,
  body: unknown,
) {
  const { db, owner } = ctx;
  if (!["POST", "GET"].includes(method)) fail("NOT_FOUND", 404);
  const {
    rows: [row],
  } = await db.query(
    `SELECT c.proposal_id,c.opened_at FROM connections c JOIN proposals p ON c.proposal_id=p.id
     WHERE c.id=$1 AND $2 IN(p.a,p.b)`,
    [id, owner],
  );
  if (!row) fail("NOT_FOUND", 404);
  const current = await inspectProposal(db, row.proposal_id, owner);
  if (!current) fail("NOT_FOUND", 404);
  ctx.now = current.now;
  const p = current.offer;
  const other = p.a === owner ? p.b : p.a;
  const closed = p.state !== "connected" || p.connection_id !== id;
  // A newly detected withdrawal must commit the closure even if this
  // request was a write that can no longer be fulfilled.
  if (closed && action !== "outcomes") {
    ctx.conflict = "CONNECTION_CLOSED";
    return;
  }
  if (
    method === "POST" &&
    action !== "outcomes" &&
    !ctx.replay &&
    !(await serviceOpen(db))
  )
    fail("SERVICE_PAUSED", 409);
  if (action === "plans" || action === "outcomes")
    return meetingRoute(
      ctx,
      { id, other, closed, opened_at: row.opened_at },
      method,
      action,
      body,
    );
  if (action !== "messages") fail("NOT_FOUND", 404);

  if (method === "POST" && !ctx.replay) {
    const { text } = sendMessage.parse(body);
    const {
      rows: [message],
    } = await db.query(
      `WITH sent AS (
       INSERT INTO messages(proposal_id,connection_id,sender_id,recipient_id,body,sent_at,alert)
       SELECT $1,$2,$3,$4,$5,$6,EXISTS(
         SELECT 1 FROM permissions g JOIN members m ON g.member_id=m.id
         WHERE m.id=$4 AND NOT m.paused AND g.purpose='reminders' AND g.subject='' AND g.allowed)
       RETURNING id)
       INSERT INTO outbox(event_type,schema_version,aggregate_id,aggregate_version,occurred_at)
       SELECT 'message.queued',1,id,1,$6 FROM sent RETURNING aggregate_id`,
      [p.id, id, owner, other, text, ctx.now],
    );
    ctx.reference = message.aggregate_id;
  }
  const {
    rows: [partner],
  } = await db.query("SELECT actor FROM members WHERE id=$1", [other]);
  const { rows } = await db.query(
    `SELECT id,sender_id=$2 AS mine,body AS text,sent_at,delivered_at IS NULL AS pending
     FROM messages WHERE connection_id=$1 AND suppressed_at IS NULL AND
       (sender_id=$2 OR (recipient_id=$2 AND delivered_at IS NOT NULL)) ORDER BY sequence_no`,
    [id, owner],
  );
  return {
    id,
    partner: partner.actor,
    messages: rows.map((r) => ({ ...r, sent_at: r.sent_at.toISOString() })),
  } satisfies Chat;
}

// The worker needs IDs only. Commit the message and its optional generic
// alert as one local effect under both member locks. No read receipt.
export async function dispatchContact() {
  return transaction(async (db) => {
    await operationLock(db);
    const {
      rows: [job],
    } = await db.query(
      `SELECT o.event_id,m.id,m.sender_id,m.recipient_id,m.connection_id,m.proposal_id,m.suppressed_at
       FROM outbox o JOIN messages m ON m.id=o.aggregate_id
       WHERE o.event_type='message.queued' AND o.schema_version=1 AND o.aggregate_version=1
        AND NOT EXISTS(SELECT 1 FROM job_effects e WHERE e.event_id=o.event_id)
       ORDER BY m.sequence_no LIMIT 1`,
    );
    if (!job) return false;
    await lockMembers(db, [job.sender_id, job.recipient_id]);
    const current = await inspectProposal(db, job.proposal_id, job.sender_id);
    if (!current) return true;
    const { now, offer } = current;
    const deliver =
      !job.suppressed_at &&
      offer.state === "connected" &&
      offer.connection_id === job.connection_id &&
      (await serviceOpen(db));
    const effect = await db.query(
      `INSERT INTO job_effects(event_id,effect_type,completed_at)
       SELECT $1,$2,$3 WHERE NOT EXISTS(SELECT 1 FROM job_effects WHERE event_id=$1)
       ON CONFLICT DO NOTHING`,
      [job.event_id, deliver ? "message.delivered" : "message.suppressed", now],
    );
    if (!deliver && effect.rowCount)
      await db.query(
        "UPDATE messages SET suppressed_at=coalesce(suppressed_at,$2),alert=false WHERE id=$1 AND delivered_at IS NULL",
        [job.id, now],
      );
    if (deliver && effect.rowCount) {
      const saved = await db.query(
        `UPDATE messages m SET delivered_at=$2,alert=alert AND EXISTS(
          SELECT 1 FROM members r JOIN permissions g ON g.member_id=r.id
          WHERE r.id=m.recipient_id AND NOT r.paused AND g.purpose='reminders' AND g.subject='' AND g.allowed)
         WHERE id=$1 AND delivered_at IS NULL AND suppressed_at IS NULL`,
        [job.id, now],
      );
      if (!saved.rowCount) fail("CONTACT_CONFLICT", 409);
    }
    return true;
  });
}
