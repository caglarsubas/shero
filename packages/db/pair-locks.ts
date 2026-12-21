import type { PoolClient } from "pg";
import { clock, type Ctx, fail } from "./core";

export type Pair = { a: string; b: string };
export const uuidPattern =
  "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
export const intentPath = new RegExp(`^reviews/(${uuidPattern})/intent$`);
export const actionPath = new RegExp(
  `^reviews/(${uuidPattern})/(approve|hold|resolve)$`,
);
export const proposalPath = new RegExp(
  `^proposals/(${uuidPattern})(/decisions)?$`,
);
export const contactPath = new RegExp(
  `^connections/(${uuidPattern})/(messages|plans|outcomes|evidence)$`,
);
export const connectionPath = new RegExp(
  `^connections/(${uuidPattern})/close$`,
);

export async function lockMembers(db: PoolClient, ids: string[]) {
  const r = await db.query<{ id: string }>(
    "SELECT id FROM members WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE",
    [ids],
  );
  return r.rows.map((r) => r.id);
}
export async function occupied(db: PoolClient, owner: string) {
  const { rows } = await db.query<Pair & { id: string }>(
    `SELECT p.id,p.a,p.b FROM member_slots s JOIN proposals p ON p.id=s.proposal_id WHERE s.member_id=$1`,
    [owner],
  );
  return rows[0] ?? null;
}

// Discover first, lock participants in a single global order, then verify the
// discovery. A concurrent reservation may otherwise leave us locking B then A.
export async function lockMemberCommand(
  db: PoolClient,
  owner: string,
  path: string,
  body: unknown,
) {
  const previous = await occupied(db, owner);
  const ids = new Set([owner]);
  if (previous) {
    ids.add(previous.a);
    ids.add(previous.b);
  }
  // Historical check-ins and reports can concern a different partner from
  // the current one. Acquire everyone in the same order before validating.
  const connection =
    path === "safety/reports" &&
    body &&
    typeof body === "object" &&
    "connection_id" in body &&
    typeof body.connection_id === "string" &&
    new RegExp(`^${uuidPattern}$`).test(body.connection_id)
      ? body.connection_id
      : (contactPath.exec(path)?.[1] ?? connectionPath.exec(path)?.[1]);
  if (connection) {
    const {
      rows: [pair],
    } = await db.query<Pair>(
      "SELECT p.a,p.b FROM proposals p JOIN connections c ON c.proposal_id=p.id WHERE c.id=$1 AND $2 IN (p.a,p.b)",
      [connection, owner],
    );
    if (pair) {
      ids.add(pair.a);
      ids.add(pair.b);
    }
  }
  const token =
    path === "me/privacy/approve" &&
    body &&
    typeof body === "object" &&
    "id" in body &&
    typeof body.id === "string" &&
    new RegExp(`^${uuidPattern}$`, "i").test(body.id)
      ? body.id
      : intentPath.exec(path)?.[1];
  if (token) {
    const {
      rows: [pair],
    } = await db.query<Pair>(
      "SELECT a,b FROM pair_intents WHERE id=$1 AND member_id=$2",
      [token, owner],
    );
    if (pair) {
      ids.add(pair.a);
      ids.add(pair.b);
    }
  }
  if (
    path === "blocks" &&
    body &&
    typeof body === "object" &&
    "actor" in body &&
    typeof body.actor === "string"
  ) {
    const {
      rows: [target],
    } = await db.query(
      "SELECT id FROM members WHERE actor=$1 AND role='member'",
      [body.actor],
    );
    if (target) ids.add(target.id);
  }
  await lockMembers(db, [...ids]);
  if ((await occupied(db, owner))?.id !== previous?.id)
    throw Object.assign(new Error("RESERVATION_CHANGED"), { code: "40001" });
}

export async function lockReviewerPair(ctx: Ctx, pair: Pair) {
  if ((await lockMembers(ctx.db, [pair.a, pair.b])).length !== 2)
    fail("UNAVAILABLE_PAIR", 409);
  ctx.now = await clock(ctx.db);
}
