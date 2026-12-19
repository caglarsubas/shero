import {
  serviceExpense,
  type Metrics,
  type PoolCoverage,
  type WeeklyService,
  type Economics,
} from "../contracts/metrics";
import {
  reportLatency,
  proposalCounts,
  scorecard,
  supportPairWindow,
  serviceEconomics,
  minimumGroup,
  type Entrant,
  type Exposure,
  type Meeting,
  type Run,
  type Observation,
  type Release,
} from "../domain/metrics";
import { type Ctx, fail } from "./core";
import { servicePool } from "./pairing";
import { activeReservations } from "./candidates";
import { accruedCostsByDay } from "./costs";

// Only first-ready keys are used for linkage here. No member identity,
// message, profile, report section, safety category or free text is selected.
async function participation({ db, now }: Ctx) {
  const { rows: entries } = await db.query<Entrant>(
    `SELECT e.id,e.first_at,e.member_id IS NULL AS erased,
      CASE WHEN i.id IS NULL THEN NULL WHEN i.voice_ms>0 OR i.missed_total>0 OR
          EXISTS(SELECT FROM turns t WHERE t.member_id=e.member_id AND t.mode='voice' AND t.origin='answer')
        THEN CASE WHEN EXISTS(SELECT FROM turns t WHERE t.member_id=e.member_id AND t.mode='text' AND t.origin='answer')
          THEN 'mixed' ELSE 'voice' END ELSE 'text' END AS mode,
      CASE WHEN (SELECT count(*) FROM permissions g WHERE g.member_id=e.member_id AND g.purpose IN ('processing','research')
        AND g.subject='' AND g.allowed AND g.decided_at <= $1)=2 THEN
        CASE WHEN EXISTS (SELECT FROM community_claims c JOIN permissions p ON p.member_id=c.member_id
          AND p.subject=c.community_id AND p.purpose='community_membership' AND p.allowed AND p.decided_at<=$1
          WHERE c.member_id=e.member_id AND c.revoked_at IS NULL AND c.joined_at<=$1)
          THEN 'joined'
        WHEN EXISTS (SELECT FROM setup_state s WHERE s.member_id=e.member_id AND s.community_skipped) THEN 'skipped'
        END END voluntary,
      (SELECT count(*)::int FROM command_receipts r WHERE r.member_id=e.member_id AND r.path LIKE 'me/edits/%/confirm') corrections,
      (SELECT count(*)::int FROM verification_attempts a WHERE a.member_id=e.member_id AND a.attempt>1) retries,
      (SELECT count(*)::int FROM verification_attempts a WHERE a.member_id=e.member_id AND a.appealed_at IS NOT NULL) appeals
    FROM first_ready e LEFT JOIN interviews i USING(member_id) WHERE e.first_at<=$1`,
    [now],
  );
  const { rows: exposures } = await db.query<Exposure>(
    `SELECT d.event_id AS id,e.id AS entrant,d.delivered_at AS at
    FROM proposal_deliveries d JOIN proposal_cards c ON c.id=d.card_id JOIN first_ready e USING(member_id)
    WHERE d.delivered_at<=$1`,
    [now],
  );
  // Build each observation from a fixed set of columns. Never serialize
  // outcomes.*: the adjacent private impression belongs only to the owner.
  type Paired = Omit<Meeting, "left" | "right"> & {
    side: string | null;
  } & Observation;
  const { rows } = await db.query<Paired>(
    `SELECT c.id,c.opened_at,x.id AS a,y.id AS b,
      CASE WHEN o.member_id=p.a THEN 'left' WHEN o.member_id=p.b THEN 'right' END AS side,
      o.attendance,to_char(o.met_on,'YYYY-MM-DD') met_on,o.answered_at,o.again,o.feedback_at,
      o.second_attendance,to_char(o.second_met_on,'YYYY-MM-DD') second_met_on,o.second_answered_at
     FROM connections c JOIN proposals p ON c.proposal_id=p.id
     JOIN first_ready x ON x.member_id=p.a JOIN first_ready y ON y.member_id=p.b
     LEFT JOIN outcomes o ON o.connection_id=c.id AND o.member_id IN(p.a,p.b)
     WHERE c.opened_at<=$1`,
    [now],
  );
  const meetings = new Map<string, Meeting>();
  for (const { id, a, b, opened_at, side, ...observation } of rows) {
    const m: Meeting = meetings.get(id) ?? {
      id,
      a,
      b,
      opened_at,
      left: null,
      right: null,
    };
    if (side === "left" || side === "right") m[side] = observation;
    meetings.set(id, m);
  }
  return scorecard(entries, exposures, [...meetings.values()], now);
}

async function latency({ db, now }: Ctx) {
  const { rows } = await db.query<Run>(
    `SELECT r.id,CASE
    WHEN origin='retry' THEN 'retry'
    WHEN state IN ('failed','timed_out') THEN state
    WHEN state='superseded' THEN CASE WHEN EXISTS (
      SELECT 1 FROM consent_events g WHERE g.member_id=r.member_id AND g.subject='' AND g.purpose='report'
      AND NOT g.allowed AND g.decided_at BETWEEN r.started_at AND r.superseded_at)
      THEN 'withdrawn' ELSE 'superseded' END
    WHEN state='ready' THEN 'success'
    WHEN deadline<=$1 THEN 'timed_out' ELSE 'pending' END AS status,
    (extract(epoch FROM (ready_at-started_at))*1000)::double precision AS ms
   FROM report_runs r WHERE origin IN ('finish','retry') AND started_at<=$1`,
    [now],
  );
  return reportLatency(rows);
}

async function activity({ db, now }: Ctx) {
  // Never expose individual decisions or the reason a member closed an offer.
  const { rows: releases } = await db.query<Release>(
    `SELECT p.id,p.batch_id,p.released_at,p.expires_at,p.closed_at,c.opened_at AS accepted_at,
        coalesce(p.close_reason IN ('pass','withdraw','flag','block','report'),false) AS member_decision,
        coalesce(p.close_reason='expired',false) AS expired
      FROM proposals p LEFT JOIN connections c ON c.proposal_id=p.id
      WHERE p.released_at<=$1`,
    [now],
  );
  const counts = proposalCounts(releases, now);
  const {
    rows: [summary],
  } = await db.query<Omit<Metrics["activity"], keyof typeof counts>>(
    `WITH replies AS (
        SELECT r.id,extract(epoch FROM min(s.acted_at)-r.submitted_at)/3600 AS hours
        FROM safety_reports r JOIN safety_actions s ON s.case_id=r.id
        WHERE s.acted_at<=$1 AND s.responder_id IS NOT NULL GROUP BY r.id
      )
      SELECT
        (SELECT count(*)::int FROM interviews) interviews,
        (SELECT count(*)::int FROM interviews WHERE status='finished') finished,
        (SELECT coalesce(sum(missed_total),0)::int FROM interviews) misses,
        (SELECT coalesce(sum(recovered_by_text),0)::int FROM interviews) recoveries,
        (SELECT count(*)::int FROM command_receipts WHERE path LIKE 'me/edits/%/confirm') corrections,
        (SELECT count(*)::int FROM verification_attempts WHERE attempt>1) verification_retries,
        (SELECT count(*)::int FROM verification_attempts WHERE appealed_at IS NOT NULL) appeals,
        (SELECT count(*)::int FROM (
          SELECT c.proposal_id FROM proposal_deliveries d JOIN proposal_cards c ON c.id=d.card_id
          WHERE d.delivered_at<=$1
          GROUP BY c.proposal_id HAVING count(DISTINCT c.member_id)=2
        ) delivered) delivered_pairs,
        (SELECT count(DISTINCT (p.a,p.b))::int FROM connections c JOIN proposals p ON p.id=c.proposal_id WHERE c.opened_at<=$1) accepted,
        (SELECT count(*)::int FROM plans WHERE agreed_at<=$1) agreed_plans,
        (SELECT count(*)::int FROM members WHERE paused AND role='member') paused,
        (SELECT count(*)::int FROM safety_reports) reports,
        (SELECT count(*)::int FROM replies) cases_opened,
        (SELECT CASE WHEN count(*)>=$2 THEN percentile_cont(0.5) WITHIN GROUP (ORDER BY hours) END FROM replies) response_median_hours,
        (SELECT count(*)::int FROM help_tickets) tickets,
        (SELECT count(*)::int FROM pair_reviews WHERE state='held') held`,
    [now, minimumGroup],
  );
  return { ...counts, ...summary };
}

// The weekly comparison and reviewer both use the same grants, exclusions
// and reciprocal checks. Neither actor lists nor per-person degrees leave here.
function aggregatePool(
  stats: Awaited<ReturnType<typeof servicePool>>["full"],
): PoolCoverage | null {
  if (stats.ready < minimumGroup) return null;
  const { ready, median, zero_share, coverage, max_pairs } = stats;
  return {
    ready,
    median,
    zero_share,
    coverage,
    max_pairs,
    one_or_two: stats.degrees.filter((d) => d === 1 || d === 2).length,
    three_or_more: stats.degrees.filter((d) => d >= 3).length,
  };
}

async function coverage(ctx: Ctx, newly_ready: number) {
  // Leads require the adult and DC gates. Keep capacity holds out of both
  // backlogs. Subsequent pauses and missed renewals never re-enter intake.
  const {
    rows: [leads],
  } = await ctx.db.query<
    Pick<
      WeeklyService,
      | "eligible_leads"
      | "awaiting_capacity"
      | "intake_backlog"
      | "review_backlog"
    >
  >(
    `SELECT count(*)::int eligible_leads,
        count(*) FILTER (WHERE NOT v.capacity)::int awaiting_capacity,
        count(*) FILTER (WHERE v.capacity AND f.id IS NULL AND NOT m.paused
          AND i.finished_at IS NULL)::int intake_backlog,
        count(*) FILTER (WHERE v.capacity AND f.id IS NULL AND NOT m.paused
          AND i.finished_at IS NOT NULL)::int review_backlog
     FROM members m JOIN admissions a ON a.member_id=m.id
       JOIN invitations v ON v.member_id=m.id AND v.redeemed_at<=$1
       LEFT JOIN interviews i ON i.member_id=m.id AND i.finished_at<=$1
       LEFT JOIN first_ready f ON f.member_id=m.id AND f.first_at<=$1
     WHERE m.role='member' AND m.deleted_at IS NULL AND NOT m.suspended
       AND a.account_control AND a.adult AND a.area='dc'`,
    [ctx.now],
  );
  const { full, admitted, staffed_seats, unreserved, escalations } =
    await servicePool(ctx);
  const busy = await activeReservations(ctx.db, ctx.now);
  const weekly: WeeklyService = {
    ...leads,
    ...busy,
    newly_ready,
    active: unreserved + busy.pending_offer + busy.connected,
    ready: full.ready,
    staffed_seats,
    admitted: admitted.ready,
    admitted_pool: aggregatePool(admitted),
  };
  return { weekly, escalations, pool: aggregatePool(full) };
}

async function economics(
  ctx: Ctx,
  entrants: number,
  accepted: number,
  confirmed: number | null,
) {
  const { rows } = await ctx.db.query<Economics["days"][number]>(
    `SELECT to_char(recorded_at AT TIME ZONE 'America/New_York','YYYY-MM-DD') AS day,
        sum(acquisition_cents)::int acquisition_cents,
        sum(labor_minutes)::int labor_minutes,0 provider_cents
     FROM service_expenses WHERE recorded_at<=$1 GROUP BY 1`,
    [ctx.now],
  );
  return serviceEconomics(
    rows,
    await accruedCostsByDay(ctx),
    entrants,
    accepted,
    confirmed,
  );
}

async function holdReasons({ db }: Ctx): Promise<Metrics["holds"]> {
  const result = { clarify: 0, fit: 0, safety: 0, intent: 0 };
  const { rows } = await db.query<{
    reason: keyof typeof result | null;
    people: number;
    total: number;
  }>(`
    SELECT reason,count(DISTINCT m.person)::int people,count(DISTINCT r.id)::int total
      FROM pair_reviews r CROSS JOIN LATERAL unnest(ARRAY[r.a,r.b]) m(person)
      WHERE state='held' GROUP BY reason`);
  for (const row of rows) {
    if (!row.reason || row.people < minimumGroup) return null;
    result[row.reason] = row.total;
  }
  return rows.length ? result : null;
}

export async function metricsRoute(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
): Promise<Metrics> {
  if (
    !["GET", "POST"].includes(method) ||
    path !== "operations/metrics" ||
    !(
      await ctx.db.query(
        "SELECT 1 FROM members WHERE id=$1 AND role='support' AND NOT suspended AND deleted_at IS NULL",
        [ctx.owner],
      )
    ).rowCount
  )
    fail("ACCESS_DENIED", 403);
  if (method === "POST" && !ctx.replay) {
    const entry = serviceExpense.parse(body);
    await ctx.db.query(
      "INSERT INTO service_expenses(recorded_by,recorded_at,acquisition_cents,labor_minutes) VALUES($1,$2,$3,$4)",
      [ctx.owner, ctx.now, entry.acquisition_cents, entry.labor_minutes],
    );
  }
  const data = await participation(ctx);
  const allowOutcomes = data.participants >= minimumGroup;
  return {
    synthetic: true,
    as_of: ctx.now.toISOString(),
    minimum_group: minimumGroup,
    entrants: data.entrants,
    mature: data.mature,
    pending: data.pending,
    // A wholly unserved cohort is an observed zero even without any
    // connection records. No private answers can be exposed in that case.
    reach:
      (allowOutcomes || data.participants === 0) && data.mature >= minimumGroup
        ? data.reach
        : null,
    pairs: allowOutcomes ? data.pairs : null,
    access: data.access,
    modes: data.modes,
    voluntary: data.voluntary,
    accepted_pairs: data.accepted_pairs,
    ...supportPairWindow(data),
    second_dates: data.second_dates,
    ...(await coverage(ctx, data.newly_ready)),
    economics: await economics(
      ctx,
      data.entrants,
      data.accepted_pairs,
      allowOutcomes ? data.pairs.confirmed : null,
    ),
    holds: await holdReasons(ctx),
    activity: await activity(ctx),
    reports: await latency(ctx),
  };
}
