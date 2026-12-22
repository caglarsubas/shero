import type { PoolClient } from "pg";
import {
  type ImageMode,
  type ImageRequest,
  imageReceipt,
  simulateImageCheck,
  simulatedDesk,
} from "../providers/image-screening";
import { config } from "./config";
import { type Ctx, context, fail, transaction } from "./core";

// Only a current request can be completed. Read the grant again even for
// queued work. A missing response never acts as either positive decision.
const authorized = `
 EXISTS (SELECT FROM members m JOIN permissions g ON g.member_id=m.id
   WHERE m.id=s.member_id AND m.role='member' AND NOT m.suspended AND m.deleted_at IS NULL
    AND g.purpose='processing' AND g.subject='' AND g.allowed AND g.decided_at<=ops_now())`;

// Server adapter boundary only, under the same owner lock as removal.
// Callers cannot submit a receipt through a member command.
export async function acceptImageCheck({ db, owner }: Ctx, raw: unknown) {
  const result = imageReceipt.safeParse(raw);
  if (!result.success) return false;
  const r = result.data;
  if (r.surface !== "profile" && !config.test) return false;
  const saved = await db.query(
    `UPDATE image_screenings s SET state='complete',decided_at=ops_now(),
       provider=$5,moderation=$6,comparison=$7
     WHERE s.member_id=$1 AND s.revision=$2 AND s.attempt=$3 AND s.surface=$4
       AND s.state='pending' AND s.requested_at<=ops_now() AND ${authorized}
       AND (s.surface<>'profile' OR EXISTS (
         SELECT FROM member_photos f WHERE f.id=s.photo_id AND f.member_id=s.member_id
           AND f.screening_revision=s.revision))`,
    [
      owner,
      r.revision,
      r.attempt,
      r.surface,
      r.provider,
      r.moderation,
      r.comparison,
    ],
  );
  if (!saved.rowCount) return false;
  if (r.comparison === "match") {
    // Preservation and escalation commit with the block. Delivery survives
    // withdrawal and account deletion without retaining the member record.
    await db.query(
      `INSERT INTO image_incidents(revision,attempt,surface,provider,preserved_at,escalated_to,retry_at)
       VALUES($1,$2,$3,$4,ops_now(),on_call_responder(),ops_now())
       ON CONFLICT (revision) DO NOTHING`,
      [r.revision, r.attempt, r.surface, r.provider],
    );
  }
  return true;
}

async function runCheck(ctx: Ctx, request: ImageRequest, mode: ImageMode) {
  const result = simulateImageCheck(request, mode);
  if (result) return acceptImageCheck(ctx, result);
  if (mode === "timeout")
    await ctx.db.query(
      "UPDATE image_screenings SET state='timeout' WHERE revision=$1 AND attempt=$2 AND state='pending'",
      [request.revision, request.attempt],
    );
  return true;
}

async function submit(
  ctx: Ctx,
  photo: string,
  mode: ImageMode,
  retry: boolean,
) {
  const {
    rows: [request],
  } = await ctx.db.query<ImageRequest>(
    `UPDATE image_screenings s SET state='pending',attempt=gen_random_uuid(),requested_at=ops_now()
     FROM member_photos f WHERE s.member_id=$1 AND f.id=$2 AND f.member_id=s.member_id
       AND f.id=s.photo_id AND s.revision=f.screening_revision AND s.state=$3 AND ${authorized}
     RETURNING s.revision,s.attempt,s.surface`,
    [ctx.owner, photo, retry ? "timeout" : "held"],
  );
  if (!request || !(await runCheck(ctx, request, mode)))
    fail("IMAGE_UNAVAILABLE", 409);
}

export function screenPhoto(
  ctx: Ctx,
  photo: string,
  mode: ImageMode = "clean",
) {
  return submit(ctx, photo, mode, false);
}

export function retryPhoto(ctx: Ctx, photo: string) {
  return submit(ctx, photo, "clean", true);
}

// Never infer clearance from old identity checks or grants. Only synthetic
// illustrations that pre-date migration 050 and still have consent qualify.
export async function screenLegacyPhotos(db: PoolClient) {
  const { rows } = await db.query<{ member_id: string; photo_id: string }>(
    `SELECT s.member_id,s.photo_id FROM image_screenings s JOIN member_photos f ON f.id=s.photo_id
      WHERE s.state='held' AND f.fixture IN ('park','studio','coast') AND ${authorized}
      ORDER BY s.member_id,s.photo_id`,
  );
  for (const row of rows)
    await screenPhoto(await context(db, row.member_id), row.photo_id);
}

// Chat and coaching uploads remain disabled. Rehearse the same two checks
// on an opaque fixture in a test database only. Nothing can be displayed
// or dispatched on either surface, even with two simulated passes.
export async function rehearseDisabledImage(
  ctx: Ctx,
  surface: "chat" | "coaching",
  mode: ImageMode,
) {
  if (!config.test || (surface !== "chat" && surface !== "coaching"))
    fail("NOT_FOUND", 404);
  const {
    rows: [request],
  } = await ctx.db.query<ImageRequest>(
    `INSERT INTO image_screenings(revision,member_id,surface,state)
     VALUES(gen_random_uuid(),$1,$2,'pending') RETURNING revision,attempt,surface`,
    [ctx.owner, surface],
  );
  await runCheck(ctx, request, mode);
  return request;
}

export async function imageSafetyReceipts({ db, owner }: Ctx) {
  // This separate inbox follows the current on-call role, including
  // emergency failover. The authenticated staff route checks step-up.
  if (
    !(await db.query("SELECT 1 WHERE $1=on_call_responder()", [owner])).rowCount
  )
    fail("ACCESS_DENIED", 403);
  const { rows } = await db.query<{
    id: string;
    status: "queued" | "reported";
    recorded_at: Date;
  }>(
    `SELECT i.id,CASE WHEN d.id IS NULL THEN 'queued' ELSE 'reported' END AS status,
      coalesce(d.recorded_at,i.preserved_at) AS recorded_at
     FROM image_incidents i LEFT JOIN image_dispositions d
       ON d.incident_id=i.id AND d.disposition='reported'
     WHERE $1=on_call_responder() ORDER BY i.preserved_at,i.id`,
    [owner],
  );
  await db.query(
    "INSERT INTO image_receipt_access(responder_id,accessed_at) VALUES($1,ops_now())",
    [owner],
  );
  return {
    simulated: true as const,
    receipts: rows.map((r) => ({
      ...r,
      recorded_at: r.recorded_at.toISOString(),
    })),
  };
}

async function deliver(db: PoolClient, desk: typeof simulatedDesk) {
  const {
    rows: [ticket],
  } = await db.query<{ id: string }>(
    `SELECT id FROM image_incidents i WHERE retry_at<=ops_now()
      AND NOT EXISTS(SELECT FROM image_dispositions d WHERE d.incident_id=i.id AND d.disposition='reported')
      ORDER BY retry_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`,
  );
  if (!ticket) return false;
  let delivered = false;
  try {
    const receipt = desk(ticket.id);
    delivered =
      receipt.id === ticket.id && receipt.destination === "synthetic-desk";
  } catch {
    // Record only a retry disposition, never adapter text or payloads.
  }
  await db.query(
    `INSERT INTO image_dispositions(incident_id,destination,disposition,recorded_at)
     VALUES($1,'synthetic-desk',$2,ops_now())`,
    [ticket.id, delivered ? "reported" : "retry"],
  );
  // Advance the locked queue row on success too. A competing transaction
  // with an older snapshot must recheck its predicate after acquiring it.
  await db.query(
    "UPDATE image_incidents SET retry_at=CASE WHEN $2 THEN NULL ELSE ops_now()+interval '1 minute' END WHERE id=$1",
    [ticket.id, delivered],
  );
  return true;
}

// Transactional local queues. No network or external provider call occurs
// with these locks held. A crash rolls back both the result and its receipt.
export async function dispatchImages(desk = simulatedDesk) {
  return transaction(async (db) => {
    if (await deliver(db, desk)) return true;
    const {
      rows: [job],
    } = await db.query<ImageRequest & { member_id: string }>(
      `SELECT s.revision,s.attempt,s.surface,m.id AS member_id
       FROM image_screenings s JOIN members m ON m.id=s.member_id
       WHERE s.state='pending' AND s.surface='profile' AND ${authorized}
       ORDER BY s.requested_at,s.revision LIMIT 1 FOR UPDATE OF m SKIP LOCKED`,
    );
    if (!job) return false;
    const { member_id, ...request } = job;
    const ctx = await context(db, member_id);
    if (!(await runCheck(ctx, request, "clean"))) return false;
    await db.query(
      `INSERT INTO setup_state(member_id,revision) VALUES($1,1)
       ON CONFLICT(member_id) DO UPDATE SET revision=setup_state.revision+1`,
      [member_id],
    );
    return true;
  });
}
