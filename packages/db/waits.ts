import type { PoolClient } from "pg";
import { loadCandidates, hasMeetingChoices } from "./candidates";
import { recordWait, type WaitReview } from "../contracts/proposals";
import { digest } from "../providers/local";
import { clock, fail, type Ctx } from "./core";
import { requireAdmission } from "./operations";

type Wait = {
  actor: string;
  days: number;
  wait_revision: string;
  profile_revision: number;
  wait_reviewed_at: Date | null;
  expires_at: Date;
};

// A review with no committed date returns to the internal queue in a week.
// That internal cadence is never presented as an appointment to the member.
async function due(db: PoolClient, now: Date, actor?: string) {
  await db.query("SET LOCAL ROLE shero_wait_reader");
  const { rows } = await db.query<Wait>(
    `
  SELECT actor,wait_revision,profile_revision,wait_reviewed_at,
    reconfirmed_at+interval '168 hours' AS expires_at,
    floor(extract(epoch FROM ($1::timestamptz-waiting_since))/86400)::int AS days
  FROM wait_checks
  WHERE waiting_since <= $1::timestamptz - interval '336 hours'
    AND reconfirmed_at <= $1 AND reconfirmed_at > $1::timestamptz - interval '168 hours'
    AND (wait_reviewed_at IS NULL OR coalesce(next_review_at,wait_reviewed_at+interval '168 hours') <= $1)
    AND ($2::text IS NULL OR actor=$2)
  ORDER BY waiting_since,actor`,
    [now, actor ?? null],
  );
  await db.query("RESET ROLE");
  // The restricted wait view filters expired grants. Reuse the same
  // weekly intersections as Home, including the last usable DC window.
  // J is the dedicated wait-only fixture, with no candidate settings.
  const actors = rows.filter((r) => r.actor !== "J").map((r) => r.actor);
  if (!actors.length) return rows;
  const members = await db.query<{ id: string }>(
    "SELECT id FROM members WHERE actor=ANY($1)",
    [actors],
  );
  const current = await loadCandidates(
    db,
    now,
    members.rows.map((m) => m.id),
  );
  const active = new Set(
    current.filter((m) => hasMeetingChoices(m, now)).map((m) => m.actor),
  );
  return rows.filter((r) => r.actor === "J" || active.has(r.actor));
}

export async function currentWaits(db: PoolClient, now: Date) {
  return (await due(db, now)).map(({ actor, days }) => ({ actor, days }));
}

// The reviewer personally commits to a DC date. Only whole local days before
// the member's readiness or reviewer access expires may be offered. Use
// local calendar math so daylight-saving changes do not shift appointments.
export async function waitDetail(
  ctx: Ctx,
  actor: string,
  writing = false,
): Promise<WaitReview> {
  const { db, owner } = ctx;
  if (writing) {
    const result = await db.query(
      "SELECT id FROM members WHERE actor=$1 AND role='member' FOR UPDATE",
      [actor],
    );
    if (!result.rowCount) fail("STALE", 409);
  }
  const {
    rows: [batch],
  } = await db.query(
    `SELECT b.id,b.assignment_version,t.expires_at FROM review_batches b
     JOIN staff_terms t ON t.staff_id=b.staffed_by
     WHERE b.current_batch AND b.enabled AND b.staffed_by=$1 AND t.expires_at>ops_now()` +
      (writing ? " FOR UPDATE OF b" : ""),
    [owner],
  );
  await requireAdmission(ctx);
  if (!batch) fail("SERVICE_PAUSED", 409);
  ctx.now = await clock(db);
  const [row] = await due(db, ctx.now, actor);
  if (!row) fail("STALE", 409);
  const { rows } = await db.query<{ day: string }>(
    `
    SELECT to_char(today+i,'YYYY-MM-DD') AS day
    FROM (SELECT ($1::timestamptz AT TIME ZONE 'America/New_York')::date AS today) local_day,
      generate_series(1,7) i
    WHERE (today+i+1)::timestamp AT TIME ZONE 'America/New_York' <= least($2::timestamptz,$3::timestamptz)
    ORDER BY i`,
    [ctx.now, row.expires_at, batch.expires_at],
  );
  return {
    actor,
    revision: digest(
      JSON.stringify([
        row.wait_revision,
        row.profile_revision,
        batch.id,
        batch.assignment_version,
      ]),
    ),
    previous_review_at: row.wait_reviewed_at?.toISOString() ?? null,
    expires_at: row.expires_at.toISOString(),
    days_available: rows.map((r) => r.day),
  };
}

export async function checkWait(ctx: Ctx, body: unknown) {
  const input = recordWait.parse(body);
  const review = await waitDetail(ctx, input.actor, true);
  if (
    input.revision !== review.revision ||
    (input.next_day !== null && !review.days_available.includes(input.next_day))
  )
    fail("STALE", 409);
  await ctx.db.query(
    `UPDATE readiness SET wait_reviewed_at=$2,wait_reviewer=$3,
    next_review_at=$4::date::timestamp AT TIME ZONE 'America/New_York'
    WHERE member_id=(SELECT id FROM members WHERE actor=$1)`,
    [input.actor, ctx.now, ctx.owner, input.next_day],
  );
}
