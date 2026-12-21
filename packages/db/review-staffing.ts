import type { PoolClient } from "pg";
import { type Ctx, clock, fail } from "./core";
import { effectiveStaff, getBatchLimit } from "./staff";

type Reviewer = "reviewer" | "reviewer2";
type Batch = {
  id: string;
  staffed_by: string;
  assignment_version: number;
  released: number;
  capacity: number;
  enabled: boolean;
};

export async function reviewerAssignment(db: PoolClient, now: Date) {
  const {
    rows: [staff],
  } = await db.query<{ id: string; actor: Reviewer }>(
    `SELECT m.id,m.actor FROM members m JOIN review_batches b ON m.id=b.staffed_by
     WHERE b.current_batch AND m.role='reviewer' AND m.actor IN ('reviewer','reviewer2')`,
  );
  return staff && (await effectiveStaff(db, staff.id, now))
    ? staff.actor
    : null;
}

// Called under the exclusive operations fence. New authority must not revive
// old approvals, outstanding action forms or an existing wait-check token.
async function changeAssignment(
  db: PoolClient,
  target: string,
  previous: string,
) {
  await db.query(
    `UPDATE review_batches SET staffed_by=$1,assignment_version=assignment_version+1
     WHERE current_batch AND staffed_by=$2`,
    [target, previous],
  );
  await db.query(
    "UPDATE pair_reviews SET version=version+1 WHERE state IN ('waiting','held')",
  );
}
export async function invalidateReviewerAccess(ctx: Ctx, actor: string) {
  const {
    rows: [current],
  } = await ctx.db.query<{ id: string }>(
    `SELECT m.id FROM members m JOIN review_batches b ON m.id=b.staffed_by
     WHERE b.current_batch AND m.actor=$1 FOR UPDATE OF b`,
    [actor],
  );
  if (current) await changeAssignment(ctx.db, current.id, current.id);
}
export async function assignReviewer(ctx: Ctx, actor: string) {
  const { db } = ctx;
  const {
    rows: [assignment],
  } = await db.query<{ staffed_by: string; id: string }>(
    `SELECT b.staffed_by,m.id FROM review_batches b JOIN members m ON m.actor=$1
     WHERE b.current_batch AND m.role='reviewer' AND m.actor IN ('reviewer','reviewer2') FOR UPDATE OF b`,
    [actor],
  );
  if (
    !assignment ||
    !(await effectiveStaff(db, assignment.id, await clock(db)))
  )
    fail("ACCESS_DENIED", 403);
  if (assignment.id !== assignment.staffed_by)
    await changeAssignment(db, assignment.id, assignment.staffed_by);
}

// Review-list reads use a repeatable snapshot. Locking the assignment also
// forces a retry if it changed while the reader waited for an admin command.
export async function requireReviewer(ctx: Ctx, reading: boolean) {
  const checked = await ctx.db.query(
    `SELECT 1 FROM review_batches WHERE current_batch AND staffed_by=$1${reading ? " FOR SHARE" : ""}`,
    [ctx.owner],
  );
  if (
    !checked.rowCount ||
    !(await effectiveStaff(ctx.db, ctx.owner, await clock(ctx.db)))
  )
    fail("ACCESS_DENIED", 403);
}

export async function batch(db: PoolClient, lock = false) {
  const {
    rows: [row],
  } = await db.query<Batch>(
    `SELECT id,capacity,released,staffed_by,assignment_version,enabled AND EXISTS(
        SELECT FROM members m WHERE m.id=staffed_by AND m.role='reviewer'
          AND NOT m.suspended AND m.deleted_at IS NULL) AS enabled
       FROM review_batches WHERE current_batch${lock ? " FOR UPDATE" : ""}`,
  );
  if (row) {
    row.capacity = Math.min(5, row.capacity, await getBatchLimit(db));
    row.enabled =
      row.enabled &&
      (await effectiveStaff(db, row.staffed_by, await clock(db)));
  }
  return row;
}
