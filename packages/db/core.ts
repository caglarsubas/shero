import { Pool, type PoolClient } from "pg";
import { config } from "./config";
const local = globalThis as typeof globalThis & { sheroPool?: Pool };
local.sheroPool ??= new Pool(config.connection);
export const pool = local.sheroPool;
export type Ctx = {
  db: PoolClient;
  owner: string;
  now: Date;
  reportAllowed: boolean;
  replay?: { reference: string | null };
  reference?: string;
  conflict?: string;
};
export class Rejection extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}
export function fail(code: string, status = 422): never {
  throw new Rejection(code, status);
}
export async function transaction<T>(
  fn: (db: PoolClient) => Promise<T>,
): Promise<T> {
  for (let i = 0; ; i++) {
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      const result = await fn(db);
      await db.query("COMMIT");
      return result;
    } catch (error) {
      await db.query("ROLLBACK");
      if (
        i >= 2 ||
        !["40001", "40P01"].includes((error as { code: string }).code)
      )
        throw error;
    } finally {
      db.release();
    }
  }
}
export async function clock(db: PoolClient): Promise<Date> {
  const { rows } = await db.query(
    "SELECT coalesce((select instant from local_clock), clock_timestamp()) AS instant",
  );
  return rows[0].instant;
}
export async function context(
  db: PoolClient,
  owner: string,
  shared = false,
): Promise<Ctx> {
  if (
    !(
      await db.query(
        "SELECT id FROM members WHERE id=$1 FOR " +
          (shared ? "SHARE" : "UPDATE"),
        [owner],
      )
    ).rowCount
  )
    fail("NO_MEMBER", 401);
  const { rows } = await db.query(
    "SELECT count(*)=2 AS allowed FROM permissions WHERE member_id=$1 AND subject='' AND purpose IN ('processing','report') AND allowed",
    [owner],
  );
  return { db, owner, now: await clock(db), reportAllowed: rows[0].allowed };
}
export async function grant(
  { db, owner, now }: Ctx,
  purpose: string,
  allowed: boolean,
  subject = "",
  validUntil: Date | null = null,
) {
  const args = [owner, purpose, subject, allowed, now, validUntil];
  await db.query(
    "INSERT INTO consent_events (member_id,purpose,subject,allowed,decided_at,valid_until) VALUES ($1,$2,$3,$4,$5,$6)",
    args,
  );
  await db.query(
    `INSERT INTO permissions (member_id,purpose,subject,allowed,decided_at,valid_until)
    VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT(member_id,purpose,subject)
    DO UPDATE SET allowed=excluded.allowed,decided_at=excluded.decided_at,
      valid_until=excluded.valid_until`,
    args,
  );
}
