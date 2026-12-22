import type { PoolClient } from "pg";
import type { Deletions } from "../contracts/deletion";
import { clock, fail, transaction, type Ctx } from "./core";

export type DeletionRecord = {
  id: string;
  member_id: string;
  requested_at: Date;
};

// Commit all processor requests with the tombstone. Request IDs stay stable
// across retries, independent of a session or a surviving copy of the source data.
export async function enqueueDeletion(
  { db, owner, now }: Ctx,
  receipt?: string,
) {
  await db.query(
    `WITH ticket AS (
      INSERT INTO deletion_receipts(id,member_id,requested_at,next_attempt_at)
        VALUES(coalesce($3::uuid,gen_random_uuid()),$1,$2,$2)
      ON CONFLICT(member_id) DO NOTHING RETURNING id,requested_at
    ) INSERT INTO processor_deletions(receipt_id,processor,requested_at)
       SELECT id,unnest(enum_range(NULL::deletion_processor)),requested_at FROM ticket`,
    [owner, now, receipt ?? null],
  );
}

// Safety reports, selected copies, safety-only login and anonymous first
// readiness are intentional exceptions. None authorizes ordinary contact.
const personalTables = [
  "admissions",
  "invitations",
  "profiles",
  "interviews",
  "turns",
  "facts",
  "edit_previews",
  "candidate_settings",
  "setup_state",
  "member_photos",
  "image_screenings",
  "verification_checks",
  "verification_attempts",
  "private_values",
  "community_claims",
  "permissions",
  "consent_events",
  "help_tickets",
  "waitlist",
  "readiness",
  "private_pauses",
  "first_ready",
  "report_heads",
  "report_runs",
  "report_previews",
  "report_sections",
  "local_inbox",
  "accuracy_holds",
  "member_slots",
  "proposal_cards",
  "decisions",
  "pair_intents",
  "batch_members",
  "plan_offers",
  "plan_reminder_revisions",
  "outcomes",
  "venue_preferences",
  "account_contacts",
  "access_attempts",
  "sign_in_history",
  "account_notices",
  "device_tokens",
  "recovery_reviews",
  "privacy_requests",
  "privacy_visibility",
  "privacy_approvals",
  "privacy_disclosures",
  "privacy_exports",
  "privacy_export_challenges",
];
const verifyLocal = `SELECT 1 FROM members m WHERE m.id=$1 AND m.role='member' AND m.deleted_at IS NOT NULL AND m.suspended
  ${personalTables.map((table) => `AND NOT EXISTS(SELECT 1 FROM ${table} WHERE member_id=$1)`).join("\n  ")}
  AND NOT EXISTS(SELECT 1 FROM messages WHERE $1 IN(sender_id,recipient_id))
  AND NOT EXISTS(SELECT 1 FROM pending_number_exchanges WHERE $1 IN(member_id,peer_id))
  AND NOT EXISTS(SELECT 1 FROM blocks WHERE $1 IN(member_id,blocked_id))
  AND NOT EXISTS(SELECT 1 FROM pair_reviews WHERE $1 IN(a,b))
  AND NOT EXISTS(SELECT 1 FROM pair_exclusions WHERE $1 IN(a,b))
  AND NOT EXISTS(SELECT 1 FROM command_receipts WHERE member_id=$1 AND path NOT IN ('me','safety/reports'))`;

export async function localDeletionVerified(db: PoolClient, member: string) {
  return !!(await db.query(verifyLocal, [member])).rowCount;
}

// This adapter is local only. An acknowledgement is written after deleting
// the matching synthetic handles. A retry can neither remove another owner's
// objects nor overwrite an earlier acknowledgement.
async function processRequests(
  db: PoolClient,
  ticket: DeletionRecord,
  now: Date,
) {
  await db.query(
    `WITH targets AS (
       SELECT id,processor FROM processor_deletions WHERE receipt_id=$1 AND acknowledged_at IS NULL
     ), erased AS (
       DELETE FROM simulated_processor_handles h USING targets t
         WHERE h.member_id=$2 AND h.processor=t.processor RETURNING t.id
     )
     UPDATE processor_deletions p SET acknowledged_at=$3,removed=(SELECT count(*) FROM erased WHERE id=p.id)
       WHERE p.id IN (SELECT id FROM targets)`,
    [ticket.id, ticket.member_id, now],
  );
  const result = await db.query(
    `SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM simulated_processor_handles WHERE member_id=$2)
       AND (SELECT count(*) FROM processor_deletions WHERE receipt_id=$1 AND acknowledged_at IS NOT NULL)
         =cardinality(enum_range(NULL::deletion_processor))`,
    [ticket.id, ticket.member_id],
  );
  return !!result.rowCount;
}

// Also used on the isolated recovery copy before it can be queried. The
// transaction holds the receipt lock through the final verification.
export async function reconcileDeletion(db: PoolClient, receipt: string) {
  const {
    rows: [ticket],
  } = await db.query<DeletionRecord>(
    "SELECT id,member_id,requested_at FROM deletion_receipts WHERE id=$1 AND reconciled_at IS NULL FOR UPDATE",
    [receipt],
  );
  if (!ticket) return false;
  const now = await clock(db);
  const local = await localDeletionVerified(db, ticket.member_id);
  const cleared = await processRequests(db, ticket, now);
  if (!local || !cleared) {
    await db.query(
      `UPDATE deletion_receipts SET attempts=attempts+1,last_code=$2,
      next_attempt_at=$3::timestamptz+interval '1 minute' WHERE id=$1`,
      [receipt, !local ? "LOCAL_REVIEW" : "PROCESSOR_RETRY", now],
    );
    return false;
  }
  await db.query(
    `WITH finished AS (
       UPDATE deletion_receipts SET attempts=attempts+1,last_code=NULL,reconciled_at=$2
       WHERE id=$1 RETURNING id
     ) INSERT INTO outbox(event_type,schema_version,aggregate_id,aggregate_version,occurred_at)
       SELECT 'deletion.reconciled',1,id,1,$2 FROM finished ON CONFLICT DO NOTHING`,
    [receipt, now],
  );
  return true;
}

export async function dispatchDeletion(): Promise<boolean> {
  return transaction(async (db) => {
    const {
      rows: [next],
    } = await db.query<{ id: string }>(
      `SELECT id FROM deletion_receipts WHERE reconciled_at IS NULL AND next_attempt_at<=$1
       ORDER BY next_attempt_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`,
      [await clock(db)],
    );
    if (!next) return false;
    await reconcileDeletion(db, next.id);
    return true;
  });
}

export async function deletionRoute(
  { db, owner }: Ctx,
  method: string,
  path: string,
  _body: unknown,
): Promise<Deletions> {
  if (path !== "operations/deletions" || method !== "GET")
    fail("NOT_FOUND", 404);
  if (
    !(
      await db.query(
        "SELECT id FROM members WHERE id=$1 AND role='support' AND NOT suspended AND deleted_at IS NULL",
        [owner],
      )
    ).rowCount
  )
    fail("ACCESS_DENIED", 403);
  const {
    rows: [result],
  } = await db.query<Deletions>(
    `WITH recent AS (
       SELECT r.id::text AS receipt,r.requested_at,r.reconciled_at,r.last_code AS code,
         count(p.acknowledged_at)::int AS confirmed,count(p.id)::int AS total
       FROM deletion_receipts r LEFT JOIN processor_deletions p ON p.receipt_id=r.id
       GROUP BY r.id ORDER BY (r.reconciled_at IS NULL) DESC,r.requested_at DESC,r.id LIMIT 20
     )
     SELECT count(*) FILTER(WHERE reconciled_at IS NULL)::int AS pending,
       count(reconciled_at)::int AS reconciled,
       coalesce((SELECT jsonb_agg(recent) FROM recent),'[]'::jsonb) AS recent
       FROM deletion_receipts`,
  );
  return result;
}
