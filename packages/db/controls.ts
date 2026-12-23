import {
  blockInput,
  deleteAccount,
  safetyInput,
  signInConcern,
} from "../contracts/account";
import { syntheticProviders } from "../providers/local";
import { type Ctx, fail } from "./core";
import { enqueueDeletion } from "./deletion";
import { eraseMeetings, meetingAlert } from "./meetings";
import { reconcile } from "./proposals";
import { invalidateReport } from "./report";

export type Controls = { blocked: string[]; inbox: string[] };

export async function controls(ctx: Ctx): Promise<Controls> {
  await reconcile(ctx);
  const { db, owner, now } = ctx;
  const {
    rows: [result],
  } = await db.query<Controls>(
    `
    SELECT ARRAY(SELECT actor FROM blocks b JOIN members m ON b.blocked_id=m.id
                 WHERE b.member_id=$1 ORDER BY actor) AS blocked,
           ARRAY(SELECT body FROM (
             SELECT body,delivered_at FROM local_inbox WHERE member_id=$1 UNION ALL
             SELECT 'You have an update from Shero.',d.delivered_at FROM proposal_deliveries d
             JOIN proposal_cards c ON c.id=d.card_id JOIN proposals p ON p.id=c.proposal_id
             WHERE c.member_id=$1 AND d.alert AND p.state='open' AND p.expires_at>$2
             UNION ALL
             SELECT 'You have an update from Shero.',m.delivered_at FROM messages m
             JOIN connections c ON c.id=m.connection_id
             JOIN members r ON r.id=m.recipient_id
             JOIN permissions g ON g.member_id=r.id AND g.purpose='reminders' AND g.subject='' AND g.allowed
             WHERE r.id=$1 AND NOT r.paused AND m.alert AND c.closed_at IS NULL AND m.delivered_at IS NOT NULL
           ) notices ORDER BY delivered_at DESC) AS inbox
    `,
    [owner, now],
  );
  if (await meetingAlert(ctx))
    result.inbox.unshift("You have an update from Shero.");
  return result;
}

export async function block(ctx: Ctx, body: unknown) {
  const { actor, blocked } = blockInput.parse(body);
  const { db, owner, now } = ctx;
  if (!ctx.replay) {
    const {
      rows: [target],
    } = await db.query(
      "SELECT id FROM members WHERE actor=$1 AND role='member' AND id<>$2 AND deleted_at IS NULL",
      [actor, owner],
    );
    if (!target) fail("UNKNOWN_FIXTURE", 404);
    if (blocked)
      await db.query(
        "INSERT INTO blocks(member_id,blocked_id,created_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
        [owner, target.id, now],
      );
    else
      await db.query(
        "DELETE FROM blocks WHERE member_id=$1 AND blocked_id=$2",
        [owner, target.id],
      );
  }
  return controls(ctx);
}

export async function reportSafety(ctx: Ctx, body: unknown) {
  const { category } = safetyInput.or(signInConcern).parse(body);
  if (ctx.replay) return { id: ctx.replay.reference };
  const {
    rows: [receipt],
  } = await ctx.db.query(
    "INSERT INTO safety_reports(reporter_id,category,submitted_at) VALUES($1,$2,$3) RETURNING id",
    [ctx.owner, category, ctx.now],
  );
  return receipt;
}

// Only the local inbox participates in this transaction. Serialize permission,
// current run, publication and the deduplicated effect under the owner lock.
export async function publishReadyAlert(
  ctx: Ctx,
  eventId: string,
  runId: string,
) {
  const { owner, db, now } = ctx;
  const allowed = await db.query(
    `
    SELECT 1 FROM members m
    JOIN report_runs r ON r.member_id=m.id
    JOIN report_heads h USING(member_id,report_revision,attempt)
    JOIN permissions p ON p.member_id=m.id AND p.purpose='reminders' AND p.subject=''
    WHERE m.id=$1 AND r.id=$2 AND h.active AND r.state='ready' AND p.allowed
      AND NOT m.paused AND NOT m.suspended AND m.deleted_at IS NULL AND safety_hold(m.id) IS NULL`,
    [owner, runId],
  );
  if (!allowed.rowCount || !ctx.reportAllowed) return;
  const adapter = syntheticProviders();
  adapter.notify(eventId, true);
  await db.query(
    `
    WITH sent AS (
      INSERT INTO job_effects(event_id,effect_type,completed_at)
      VALUES($1,'alert.local',$2) ON CONFLICT DO NOTHING RETURNING event_id
    )
    INSERT INTO local_inbox(event_id,run_id,member_id,delivered_at,body)
    SELECT event_id,$3,$4,$2,$5 FROM sent`,
    [eventId, now, runId, owner, adapter.inbox.get(eventId)],
  );
}

export async function closeAccount(
  ctx: Ctx,
  body: unknown,
  actor: string,
  deleted: boolean,
  restoredReceipt?: string,
) {
  deleteAccount.parse(body);
  if (ctx.replay || deleted) return { deleted: true };
  const { db, owner, now } = ctx;
  await invalidateReport(ctx, false);
  await eraseMeetings(ctx);
  // Before the cascade, erase both sides' queued contact and card work,
  // including completed effects. Selected safety copies live separately.
  const jobs = `SELECT event_id FROM outbox WHERE
    (event_type='message.queued' AND aggregate_id IN (
       SELECT id FROM messages WHERE $1 IN(sender_id,recipient_id))) OR
    (event_type='proposal.released' AND aggregate_id IN (
       SELECT id FROM proposal_cards WHERE $1 IN(a,b))) OR
    (event_type='report.requested' AND aggregate_id IN (
       SELECT id FROM report_runs WHERE member_id=$1))`;
  await db.query("DELETE FROM local_inbox WHERE member_id=$1", [owner]);
  // Serialize with a concurrent report lease claim.
  await db.query(`${jobs} ORDER BY event_id FOR UPDATE`, [owner]);
  await db.query(`DELETE FROM job_leases WHERE event_id IN (${jobs})`, [owner]);
  await db.query(`DELETE FROM job_effects WHERE event_id IN (${jobs})`, [
    owner,
  ]);
  await db.query(
    `DELETE FROM proposal_deliveries WHERE event_id IN (${jobs})`,
    [owner],
  );
  await db.query(`DELETE FROM outbox WHERE event_id IN (${jobs})`, [owner]);
  await db.query("DELETE FROM report_runs WHERE member_id=$1", [owner]);
  await db.query("DELETE FROM report_heads WHERE member_id=$1", [owner]);
  // Cascade personal records and all sessions. A safety-only identity keeps
  // the synthetic login usable for reporting without recreating a profile.
  await db.query("DELETE FROM members WHERE id=$1", [owner]);
  await db.query(
    "INSERT INTO members(id,actor,role,deleted_at,suspended) VALUES ($1,$2,'member',$3,true)",
    [owner, actor, now],
  );
  await enqueueDeletion(ctx, restoredReceipt);
  return { deleted: true };
}
