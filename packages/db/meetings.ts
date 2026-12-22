import type { PoolClient } from "pg";
import { zones, type Zone } from "../contracts/candidates";
import {
  outcomeCommand,
  planCommand,
  type Planning,
  type CheckIn,
  type Quiet,
} from "../contracts/meetings";
import {
  dcDay,
  meetingLabel,
  meetingWindows,
  suggestsQuiet,
  venuesFor,
} from "../domain/meetings";
import { type Ctx, fail } from "./core";

type Connection = {
  id: string;
  other: string;
  closed: boolean;
  opened_at: Date;
};
type Offer = {
  member_id: string;
  windows: Date[];
  zones: Zone[];
  reminder: boolean;
};
type Plan = {
  revision: number;
  reminder_revision: number;
  suggested_by: string | null;
  starts_at: Date | null;
  venue: string | null;
  agreed_at: Date | null;
};

async function preference({ db, owner }: Ctx) {
  const { rows } = await db.query<{
    revision: number;
    quiet: Quiet | null;
    source_id: string | null;
  }>(
    "SELECT revision,quiet,source_id FROM venue_preferences WHERE member_id=$1",
    [owner],
  );
  return rows[0] ?? { revision: 0, quiet: null, source_id: null };
}

export async function planning(
  ctx: Ctx,
  { id, other }: Pick<Connection, "id" | "other">,
): Promise<Planning> {
  const { db, owner, now } = ctx;
  const windows = meetingWindows(now);
  const {
    rows: [plan],
  } = await db.query<Plan>(
    `SELECT p.revision,coalesce(r.revision,0) AS reminder_revision,suggested_by,starts_at,venue,agreed_at
     FROM plans p LEFT JOIN plan_reminder_revisions r ON r.connection_id=p.connection_id AND r.member_id=$2
     WHERE p.connection_id=$1`,
    [id, owner],
  );
  const { rows } = await db.query<Offer>(
    "SELECT member_id,windows,zones,reminder FROM plan_offers WHERE connection_id=$1 AND member_id IN ($2,$3)",
    [id, owner, other],
  );
  const permitted = !!(
    await db.query(
      `SELECT 1 FROM members m JOIN permissions p ON p.member_id=m.id
    WHERE m.id=$1 AND NOT paused AND NOT suspended AND deleted_at IS NULL
    AND p.purpose='reminders' AND p.subject='' AND p.allowed AND p.decided_at<=$2`,
      [owner, now],
    )
  ).rowCount;
  // Keep an existing agreement visible for its entire two-hour window.
  // The list offered to the time picker always contains future times only.
  const ongoing =
    plan?.agreed_at &&
    plan.starts_at &&
    plan.starts_at <= now &&
    +now < +plan.starts_at + 2 * 3600000
      ? plan.starts_at.toISOString()
      : null;
  function valid(member: string) {
    const o = rows.find((r) => r.member_id === member);
    if (!o) return null;
    const offered = new Set(o.windows.map((start) => start.toISOString()));
    const current = windows.map((w) => w.id).filter((w) => offered.has(w));
    if (ongoing && offered.has(ongoing)) current.unshift(ongoing);
    return current.length ? { windows: current, zones: o.zones } : null;
  }
  const offered = valid(owner);
  const peer = valid(other);
  const times = offered?.windows.filter((w) => peer?.windows.includes(w)) ?? [];
  const areas = zones.filter(
    (z) => offered?.zones.includes(z) && peer?.zones.includes(z),
  );
  const mutual = !!times.length && !!areas.length;
  const selected =
    mutual &&
    plan?.starts_at &&
    plan.venue &&
    times.includes(plan.starts_at.toISOString())
      ? { window: plan.starts_at.toISOString(), venue: plan.venue }
      : null;
  const agreed = plan?.agreed_at ? selected : null;
  const suggestion = agreed ? null : selected;
  const reminder =
    !!agreed &&
    !ongoing &&
    permitted &&
    rows.some((r) => r.member_id === owner && r.reminder);
  const { quiet } = await preference(ctx);
  return {
    // A private reminder decision cannot change the partner's revision.
    revision: plan ? plan.revision * 2 + plan.reminder_revision : 0,
    windows,
    zones: [...zones],
    offered,
    state: agreed
      ? "agreed"
      : !offered
        ? "empty"
        : !peer
          ? "waiting"
          : mutual
            ? "options"
            : "no_overlap",
    shared_windows: mutual ? times : [],
    shared_zones: mutual ? areas : [],
    venues: mutual ? venuesFor(areas[0], quiet, selected) : [],
    suggestion,
    suggested_by_me: !!suggestion && plan?.suggested_by === owner,
    agreed,
    agreed_label: agreed ? meetingLabel(new Date(agreed.window)) : null,
    in_progress: !!agreed && !!ongoing,
    reminder,
    alerts_allowed: permitted && !ongoing,
    quiet_first: quiet !== null,
  };
}

async function plan(ctx: Ctx, c: Connection, method: string, body: unknown) {
  if (c.closed) fail("CONNECTION_CLOSED", 409);
  const current = await planning(ctx, c);
  if (method === "GET" || ctx.replay) return current;
  const input = planCommand.parse(body);
  if (input.expected_revision !== current.revision) fail("STALE", 409);
  const { db, owner, now } = ctx;
  const id = c.id;
  if (input.action === "reminder") {
    if (!current.agreed || current.in_progress) fail("STALE", 409);
    if (input.allowed && !current.alerts_allowed)
      fail("REMINDERS_DISABLED", 403);
    await setReminder(db, owner, id, input.allowed);
    return planning(ctx, c);
  }
  if (input.action === "offer") {
    if (
      !input.windows.every((w) => current.windows.some((row) => row.id === w))
    )
      fail("STALE", 409);
    await db.query(
      "INSERT INTO plans(connection_id) VALUES($1) ON CONFLICT DO NOTHING",
      [id],
    );
    await db.query(
      `INSERT INTO plan_offers(connection_id,member_id,windows,zones) VALUES($1,$2,$3,$4)
       ON CONFLICT(connection_id,member_id) DO UPDATE SET windows=excluded.windows,zones=excluded.zones`,
      [id, owner, input.windows, input.zones],
    );
  }
  if (input.action === "cancel") {
    if (
      !(
        await db.query(
          "DELETE FROM plan_offers WHERE connection_id=$1 AND member_id=$2",
          [id, owner],
        )
      ).rowCount
    )
      fail("STALE", 409);
  }
  if (input.action === "suggest") {
    if (
      current.agreed ||
      current.suggestion ||
      !current.shared_windows.includes(input.window) ||
      !current.venues.some((v) => v.id === input.venue)
    )
      fail("STALE", 409);
  }
  if (input.action === "decline" && !current.suggestion) fail("STALE", 409);
  if (input.action === "agree") {
    if (!current.suggestion || current.suggested_by_me) fail("STALE", 409);
    await db.query(
      "UPDATE plans SET agreed_at=$2,revision=revision+1 WHERE connection_id=$1",
      [id, now],
    );
  } else {
    // Replacement offers and declines always invalidate the exact choice.
    const choice = input.action === "suggest" ? input : null;
    await db.query(
      `UPDATE plans SET suggested_by=$2,starts_at=$3,venue=$4,agreed_at=NULL,revision=revision+1 WHERE connection_id=$1`,
      [
        id,
        choice ? owner : null,
        choice?.window ?? null,
        choice?.venue ?? null,
      ],
    );
  }
  await db.query(
    "UPDATE plan_offers SET reminder=false WHERE connection_id=$1",
    [id],
  );
  return planning(ctx, c);
}

async function setReminder(
  db: PoolClient,
  owner: string,
  id: string | null,
  allowed: boolean,
) {
  await db.query(
    `WITH updated AS (
       UPDATE plan_offers SET reminder=$3 WHERE member_id=$1 AND ($2::uuid IS NULL OR connection_id=$2)
       RETURNING connection_id,member_id
     )
     INSERT INTO plan_reminder_revisions(connection_id,member_id)
     SELECT connection_id,member_id FROM updated
     ON CONFLICT(connection_id,member_id) DO UPDATE SET revision=plan_reminder_revisions.revision+1`,
    [owner, id, allowed],
  );
}
export async function silenceMeetings(db: PoolClient, owner: string) {
  await setReminder(db, owner, null, false);
}

// This is a transient inbox projection, never a push or a queued contact.
export async function meetingAlert({ db, owner, now }: Ctx) {
  return !!(
    await db.query(
      `SELECT 1 FROM plan_offers o JOIN plans p USING(connection_id)
     JOIN connections c ON c.id=p.connection_id JOIN proposals r ON r.id=c.proposal_id
     JOIN members m ON m.id=o.member_id JOIN member_slots s ON s.member_id=m.id AND s.connection_id=c.id
     JOIN permissions g ON g.member_id=m.id AND g.purpose='reminders' AND g.subject=''
     WHERE m.id=$1 AND NOT m.paused AND o.reminder AND g.allowed AND g.decided_at<=$2
       AND c.closed_at IS NULL AND r.state='connected' AND p.agreed_at IS NOT NULL
       AND p.starts_at>$2 AND p.starts_at<=$2::timestamptz+interval '24 hours'
       AND (SELECT count(*) FROM members x JOIN permissions t ON x.id=t.member_id
         WHERE x.id IN (r.a,r.b) AND NOT x.suspended AND x.deleted_at IS NULL
         AND t.purpose='processing' AND t.subject='' AND t.allowed AND t.decided_at<=$2)=2
       AND NOT EXISTS(SELECT 1 FROM blocks WHERE member_id IN(r.a,r.b) AND blocked_id IN(r.a,r.b))`,
      [owner, now],
    )
  ).rowCount;
}

type Answer = Pick<
  CheckIn,
  | "attendance"
  | "met_on"
  | "second_attendance"
  | "second_met_on"
  | "again"
  | "impression"
  | "suggestion"
>;
async function checkIn(ctx: Ctx, c: Connection): Promise<CheckIn> {
  const {
    rows: [row],
  } = await ctx.db.query<Answer & { revision: number }>(
    `SELECT revision,attendance,to_char(met_on,'YYYY-MM-DD') met_on,again,impression,suggestion,
       second_attendance,to_char(second_met_on,'YYYY-MM-DD') second_met_on
    FROM outcomes WHERE connection_id=$1 AND member_id=$2`,
    [c.id, ctx.owner],
  );
  const pref = await preference(ctx);
  return {
    revision: (row?.revision ?? 0) + pref.revision,
    earliest_date: dcDay(c.opened_at),
    today: dcDay(ctx.now),
    attendance: row?.attendance ?? null,
    met_on: row?.met_on ?? null,
    second_attendance: row?.second_attendance ?? null,
    second_met_on: row?.second_met_on ?? null,
    again: row?.again ?? null,
    impression: row?.impression ?? null,
    suggestion: row?.suggestion ?? null,
    quiet: pref.quiet,
  };
}

async function savePreference(
  ctx: Ctx,
  source: string | null,
  quiet: Quiet | null,
) {
  await ctx.db.query(
    `INSERT INTO venue_preferences(member_id,revision,source_id,quiet) VALUES($1,1,$2,$3)
     ON CONFLICT(member_id) DO UPDATE SET revision=venue_preferences.revision+1,
     source_id=excluded.source_id,quiet=excluded.quiet`,
    [ctx.owner, source, quiet],
  );
}

async function outcome(ctx: Ctx, c: Connection, method: string, body: unknown) {
  const current = await checkIn(ctx, c);
  if (method === "GET" || ctx.replay) return current;
  const input = outcomeCommand.parse(body);
  if (input.expected_revision !== current.revision) fail("STALE", 409);
  const { owner, db, now } = ctx;
  const { id } = c;
  const { source_id } = await preference(ctx);
  if (input.action === "attendance") {
    if (
      input.attendance === current.attendance &&
      (input.met_on ?? null) === current.met_on
    )
      return current;
    if (
      input.met_on &&
      (input.met_on < current.earliest_date || input.met_on > current.today)
    )
      fail("INVALID_FIELDS");
    await db.query(
      `INSERT INTO outcomes(connection_id,member_id,revision,attendance,met_on,answered_at)
       VALUES($1,$2,1,$3,$4,$5)
       ON CONFLICT(connection_id,member_id) DO UPDATE SET revision=outcomes.revision+1,
         attendance=excluded.attendance,met_on=excluded.met_on,answered_at=excluded.answered_at,
         again=NULL,impression=NULL,suggestion=NULL,feedback_at=NULL,
         second_attendance=NULL,second_met_on=NULL,second_answered_at=NULL`,
      [id, owner, input.attendance, input.met_on ?? null, now],
    );
    if (source_id === id) await savePreference(ctx, null, null);
  } else if (input.action === "second" || input.action === "forget_second") {
    // Neither interest nor the other participant's answers gate a private check-in.
    if (current.attendance !== "yes" || !current.met_on) fail("STALE", 409);
    const answer = input.action === "second" ? input.second_attendance : null;
    const date =
      input.action === "second" ? (input.second_met_on ?? null) : null;
    if (date && (date <= current.met_on || date > current.today))
      fail("INVALID_FIELDS");
    if (answer === current.second_attendance && date === current.second_met_on)
      return current;
    await db.query(
      `UPDATE outcomes SET revision=revision+1,second_attendance=$3,
       second_met_on=$4,second_answered_at=$5 WHERE connection_id=$1 AND member_id=$2`,
      [id, owner, answer, date, answer ? now : null],
    );
  } else if (input.action === "feedback") {
    if (current.attendance !== "yes") fail("STALE", 409);
    const impression = input.impression || null;
    const sameImpression = impression === current.impression;
    if (sameImpression && input.again === current.again) return current;
    await db.query(
      `UPDATE outcomes SET revision=revision+1,again=$3,impression=$4,suggestion=$5,feedback_at=$6
       WHERE connection_id=$1 AND member_id=$2`,
      [
        id,
        owner,
        input.again,
        impression,
        sameImpression
          ? current.suggestion
          : suggestsQuiet(impression)
            ? "pending"
            : null,
        now,
      ],
    );
    if (source_id === id && !sameImpression)
      await savePreference(ctx, null, null);
  } else if (input.action === "dismiss" || input.action === "approve") {
    if (current.suggestion !== "pending") fail("STALE", 409);
    await db.query(
      "UPDATE outcomes SET revision=revision+1,suggestion=$3 WHERE connection_id=$1 AND member_id=$2",
      [id, owner, input.action === "dismiss" ? "dismissed" : null],
    );
    if (input.action === "approve") await savePreference(ctx, id, input.quiet);
  } else if (input.action === "revise") {
    if (!current.quiet) fail("STALE", 409);
    await savePreference(ctx, source_id, input.quiet);
  } else {
    if (!current.quiet && !current.suggestion) fail("STALE", 409);
    // Forget both the saved evidence and any newer pending preview here.
    // A previous partner deletion can leave an approved value without text.
    await db.query(
      `UPDATE outcomes SET revision=revision+1,suggestion=NULL,impression=NULL
       WHERE member_id=$1 AND (connection_id=$2 OR (connection_id=$3 AND suggestion='pending'))`,
      [owner, current.quiet ? source_id : id, id],
    );
    if (current.quiet) await savePreference(ctx, null, null);
  }
  return checkIn(ctx, c);
}

// The calling connection command has locked both members and checked the
// connection and participant. Closed connections retain private feedback.
export async function meetingRoute(
  ctx: Ctx,
  c: Connection,
  method: string,
  action: "plans" | "outcomes",
  body: unknown,
) {
  if (method !== "GET" && method !== "POST") fail("NOT_FOUND", 404);
  if (method === "POST") ctx.reference = c.id;
  return action === "plans"
    ? plan(ctx, c, method, body)
    : outcome(ctx, c, method, body);
}

export async function eraseMeetings({ db, owner }: Ctx) {
  await db.query("DELETE FROM venue_preferences WHERE member_id=$1", [owner]);
  await db.query("DELETE FROM outcomes WHERE member_id=$1", [owner]);
  await db.query(
    "DELETE FROM plans WHERE connection_id IN (SELECT connection_id FROM plan_offers WHERE member_id=$1)",
    [owner],
  );
}
