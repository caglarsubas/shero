import type { PoolClient } from "pg";
export async function effectiveStaff(db: PoolClient, owner: string, at: Date) {
  const { rowCount } = await db.query(
    `SELECT FROM members m JOIN staff_terms t ON t.staff_id=m.id
 WHERE m.id=$1 AND m.role=t.assigned_role AND NOT m.suspended AND m.deleted_at IS NULL
 AND t.expires_at>greatest($2::timestamptz,ops_now()) FOR SHARE OF t`,
    [owner, at],
  );
  return rowCount === 1;
}
export async function getBatchLimit(db: PoolClient): Promise<number> {
  return (await db.query("SELECT batch_limit FROM current_settings")).rows[0]
    .batch_limit;
}
