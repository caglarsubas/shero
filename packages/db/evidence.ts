import {
  connectionReport,
  type Evidence,
  type Cases,
  type CaseDetail,
} from "../contracts/evidence";
import { type Ctx, fail } from "./core";
import { reportSafety } from "./controls";
import { uuidPattern } from "./pair-locks";
import { reconcile } from "./proposals";

const evidencePath = new RegExp(`^connections/(${uuidPattern})/evidence$`);
const casesPath = new RegExp(`^safety/cases(?:/(${uuidPattern}))?$`);

// A prior participant can still report after closure or a block. Never use a
// caller-supplied sender, counterpart, attribution or copy of a message.
async function counterpart({ db, owner }: Ctx, id: string) {
  const {
    rows: [pair],
  } = await db.query<{ other: string }>(
    `SELECT CASE WHEN p.a=$2 THEN p.b ELSE p.a END AS other
     FROM connections c JOIN proposals p ON p.id=c.proposal_id
     WHERE c.id=$1 AND $2 IN (p.a,p.b)`,
    [id, owner],
  );
  return pair?.other ?? fail("NOT_FOUND", 404);
}

// For incoming messages both delivery and lack of suppression are necessary.
// The sender can include their own copy even if delivery was stopped.
const visible = `m.connection_id=$1 AND (m.sender_id=$2 OR
    (m.sender_id=$3 AND m.recipient_id=$2 AND m.delivered_at IS NOT NULL AND m.suppressed_at IS NULL))`;

async function choices(ctx: Ctx, id: string): Promise<Evidence> {
  const other = await counterpart(ctx, id);
  const { rows } = await ctx.db.query<{
    id: string;
    mine: boolean;
    text: string;
    sent_at: Date;
  }>(
    `SELECT m.id,m.sender_id=$2 AS mine,m.body AS text,m.sent_at FROM messages m
     WHERE ${visible} ORDER BY m.sequence_no`,
    [id, ctx.owner, other],
  );
  return {
    connection_id: id,
    messages: rows.map((m) => ({ ...m, sent_at: m.sent_at.toISOString() })),
  };
}

async function submit(ctx: Ctx, body: unknown) {
  const { connection_id, category, message_ids, block_now } =
    connectionReport.parse(body);
  const { db, owner, now } = ctx;
  const other = await counterpart(ctx, connection_id);
  if (ctx.replay) return { id: ctx.replay.reference };
  // The pair locks acquired by execute cover selection, snapshot and optional
  // block, so a failed check cannot save a partial case or release contact.
  const { id } = await reportSafety(ctx, { category });
  await db.query(
    `INSERT INTO safety_cases(id,connection_id,reported_id,assigned_to)
     VALUES($1,$2,$3,(SELECT id FROM members WHERE role='safety' AND deleted_at IS NULL
                       ORDER BY suspended,id LIMIT 1))`,
    [id, connection_id, other],
  );
  if (message_ids.length) {
    const saved = await db.query(
      `INSERT INTO case_evidence(case_id,source_id,source_sequence,reporter,body,sent_at)
       SELECT $4,m.id,m.sequence_no,m.sender_id=$2,m.body,m.sent_at FROM messages m
       WHERE ${visible} AND m.id=ANY($5::uuid[])`,
      [connection_id, owner, other, id, message_ids],
    );
    if (saved.rowCount !== message_ids.length) fail("INVALID_SELECTION");
  }
  if (block_now) {
    await db.query(
      "INSERT INTO blocks(member_id,blocked_id,created_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
      [owner, other, now],
    );
    await db.query(
      "UPDATE pair_intents SET invalidated=true WHERE member_id=$1 AND $2 IN (a,b)",
      [owner, other],
    );
    await reconcile(ctx);
  }
  return { id };
}

async function assigned(
  { db, owner, now }: Ctx,
  id?: string,
): Promise<Cases | CaseDetail> {
  // Recheck assignment on every open. A previous list is never authority.
  if (
    id &&
    !(
      await db.query(
        "SELECT id FROM safety_cases WHERE id=$1 AND assigned_to=$2 FOR SHARE",
        [id, owner],
      )
    ).rowCount
  )
    fail("NOT_FOUND", 404);
  await db.query("SELECT set_config('shero.responder',$1,true)", [owner]);
  await db.query("SET LOCAL ROLE shero_safety_reader");
  const { rows } = await db.query<{
    id: string;
    category: CaseDetail["category"];
    submitted_at: Date;
  }>(
    `SELECT id,category,submitted_at FROM assigned_safety_cases
     WHERE $1::uuid IS NULL OR id=$1 ORDER BY submitted_at DESC,id`,
    [id ?? null],
  );
  const cases = rows.map((r) => ({
    ...r,
    submitted_at: r.submitted_at.toISOString(),
  }));
  let response: Cases | CaseDetail = { cases };
  if (id) {
    if (cases.length !== 1) fail("NOT_FOUND", 404);
    const selected = await db.query<{
      position: number;
      reporter: boolean;
      text: string;
      sent_at: Date;
    }>(
      "SELECT position::int,reporter,text,sent_at FROM assigned_safety_evidence WHERE case_id=$1 ORDER BY position",
      [id],
    );
    response = {
      ...cases[0],
      messages: selected.rows.map((r) => ({
        ...r,
        sent_at: r.sent_at.toISOString(),
      })),
    };
  }
  await db.query("RESET ROLE");
  // An audit failure aborts the transaction before any content can be returned.
  await db.query(
    "INSERT INTO safety_case_access(responder_id,case_id,action,accessed_at) VALUES ($1,$2,$3,$4)",
    [owner, id ?? null, id ? "open" : "list", now],
  );
  return response;
}

export async function evidenceRoute(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
) {
  const {
    rows: [actor],
  } = await ctx.db.query<{ role: string; suspended: boolean }>(
    "SELECT role,suspended FROM members WHERE id=$1 AND deleted_at IS NULL",
    [ctx.owner],
  );
  const cases = casesPath.exec(path);
  if (cases && method === "GET") {
    if (actor?.role !== "safety" || actor.suspended) fail("ACCESS_DENIED", 403);
    return assigned(ctx, cases[1]);
  }
  if (actor?.role !== "member") fail("ACCESS_DENIED", 403);
  if (method === "POST" && path === "safety/reports") return submit(ctx, body);
  const connection = evidencePath.exec(path)?.[1];
  if (method === "GET" && connection) return choices(ctx, connection);
  fail("NOT_FOUND", 404);
}
