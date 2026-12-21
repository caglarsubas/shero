import {
  type Delivery,
  recordDisclosures,
  visibilityPolicies,
  visiblePair,
} from "./privacy-ledger";
import { isDeepStrictEqual } from "node:util";
import type { PoolClient } from "pg";
import {
  approval,
  hold,
  resolveHold,
  requestReview,
  checkIntent,
  type ReviewOption,
  type ReviewQueue,
} from "../contracts/proposals";
import type { Field } from "../contracts/interview";
import { admittedMembers, supplyReport } from "../domain/pool";
import { evaluatePair, type Candidate } from "../domain/candidates";
import { graphStats, maximumMatching } from "../domain/graph";
import { digest } from "../providers/local";
import { clock, fail, transaction, type Ctx } from "./core";
import {
  hasMeetingChoices,
  loadCandidates,
  seedCandidates,
} from "./candidates";
import { actionPath, lockReviewerPair, type Pair } from "./pair-locks";
import { checkWait, currentWaits, waitDetail } from "./waits";
import { config } from "./config";
import { serviceOpen, requireAdmission } from "./operations";
import { recordDecision } from "./eligibility-audit";
import { batch, requireReviewer } from "./review-staffing";

const policy = "dc-reciprocal-v3";
const hour = 3600000;
type Edge = [string, string];
type Draft = Pair & {
  id: string;
  rev_a: number;
  rev_b: number;
  cards_digest: string;
  policy: string;
  version: number;
  valid_until: Date;
  state: string;
  reason: string | null;
  confirmed: number;
  invalid: boolean;
};
type Batch = Awaited<ReturnType<typeof batch>>;
const reviewColumns = `r.*,
 (SELECT count(*)::int FROM pair_intents i WHERE i.review_id=r.id AND confirmed_at IS NOT NULL) confirmed,
 EXISTS(SELECT 1 FROM pair_intents i WHERE i.review_id=r.id AND invalidated) invalid`;
const pairKey = (a: string, b: string) => (a < b ? `${a}-${b}` : `${b}-${a}`);

export async function seedPool() {
  if (!config.test && config.connection.database !== "shero_pool_demo")
    throw new Error("POOL_FIXTURE_DATABASE_REQUIRED");
  await transaction(async (db) => {
    await seedCandidates(db, await clock(db));
  });
}

export async function invalidateRequests(db: PoolClient, ids: string[]) {
  await db.query(
    `UPDATE pair_intents SET invalidated=true
 WHERE member_id=ANY($1::uuid[]) AND NOT invalidated AND
 review_id IN (SELECT id FROM pair_reviews WHERE state='waiting')`,
    [ids],
  );
}

async function exclusions(db: PoolClient) {
  const { rows } = await db.query<Pair>(
    `SELECT a,b FROM pair_exclusions UNION ALL SELECT member_id a,blocked_id b FROM blocks`,
  );
  return new Set(rows.map(({ a, b }) => pairKey(a, b)));
}
async function slots(db: PoolClient) {
  const { rows } = await db.query<{ member_id: string }>(
    "SELECT member_id FROM member_slots",
  );
  return new Set(rows.map((r) => r.member_id));
}
export function presentationId(member: Candidate) {
  // A unilateral permission change cannot correct the disputed portrait.
  // Community context depends on both parties and is absent on many cards.
  const { photos, approved } = member.presentation;
  return digest(JSON.stringify([photos, approved.map((a) => a.wording)]));
}
async function disputed(db: PoolClient, people: Candidate[]) {
  const { rows } = await db.query(
    "SELECT member_id,presentation_digest FROM accuracy_holds WHERE member_id=ANY($1::uuid[])",
    [people.map((p) => p.id)],
  );
  return new Set(
    people
      .filter((p) =>
        rows.some(
          (r) =>
            r.member_id === p.id && r.presentation_digest === presentationId(p),
        ),
      )
      .map((p) => p.id),
  );
}
export function samePresentation(
  r: Pick<Draft, "policy" | "rev_a" | "rev_b" | "cards_digest">,
  a: Candidate,
  b: Candidate,
  cards: unknown,
) {
  return (
    r.policy === policy &&
    r.rev_a === a.revision &&
    r.rev_b === b.revision &&
    digest(JSON.stringify(cards)) === r.cards_digest
  );
}

// Bind the private checks made for a viewer to that viewer's card and
// the exact portrait disclosures to the subject on the opposite side.
// References deliberately contain no value, quote or raw text.
function cardReferences(
  viewer: Candidate,
  checked: Field[],
  subject: Candidate,
) {
  const checks = checked.map((field) => {
    const ref = viewer.references[field];
    if (!ref?.matching_id) fail("STALE_REVIEW", 409);
    return {
      purpose: "matching",
      fact_id: ref.fact_id,
      revision: ref.revision,
      grant_id: ref.matching_id,
      wording_digest: null,
    };
  });
  const wording = subject.presentation.approved.map(({ field, wording }) => {
    const ref = subject.references[field];
    if (!ref?.sharing_id) fail("STALE_REVIEW", 409);
    return {
      purpose: "sharing",
      fact_id: ref.fact_id,
      revision: ref.revision,
      grant_id: ref.sharing_id,
      wording_digest: digest(
        JSON.stringify([ref.fact_id, ref.revision, wording]),
      ),
    };
  });
  return [...checks, ...wording].sort((l, r) =>
    l.fact_id.localeCompare(r.fact_id),
  );
}

export async function evaluateCurrent(
  db: PoolClient,
  now: Date,
  pair: Pair,
  reserved = false,
) {
  if (!reserved) {
    const taken = await slots(db);
    if (taken.has(pair.a) || taken.has(pair.b)) return null;
  }
  if ((await exclusions(db)).has(pairKey(pair.a, pair.b))) return null;
  const people = await loadCandidates(db, now, [pair.a, pair.b]);
  const a = people.find((p) => p.id === pair.a),
    b = people.find((p) => p.id === pair.b);
  if (!a || !b) return null;
  if ((await disputed(db, people)).size) return null;
  const result = evaluatePair(a, b, now);
  if (!result.eligible || !result.cards || !result.checked) return null;
  const [left, right] = result.checked;
  return {
    a,
    b,
    cards: result.cards,
    used: result.used,
    checked: result.checked,
    references: [cardReferences(a, left, b), cardReferences(b, right, a)],
  };
}

// Prefer an earlier wait when several edges can fill the same batch.
// Check residual feasibility before selecting an edge so AB never strands
// C and D if AD and BC can both fit. These are reviewer suggestions only.
function shortlist(vertices: string[], edges: Edge[], remaining: number) {
  const rank = new Map(vertices.map((v, i) => [v, i]));
  const indexes = ([a, b]: Edge) =>
    [rank.get(a) ?? Infinity, rank.get(b) ?? Infinity].sort((a, b) => a - b);
  const order = [...edges].sort((x, y) => {
    const [a, b] = indexes(x),
      [c, d] = indexes(y);
    return a - c || b - d;
  });
  const result = new Set<string>();
  let needed = Math.min(remaining, maximumMatching(vertices, edges).length);
  for (const [a, b] of order) {
    if (!needed) break;
    if (!vertices.includes(a) || !vertices.includes(b)) continue;
    const rest = vertices.filter((v) => v !== a && v !== b);
    const possible = edges.filter(
      ([x, y]) => x !== a && y !== a && x !== b && y !== b,
    );
    if (needed > 1 && graphStats(rest, possible).max_pairs < needed - 1)
      continue;
    result.add(pairKey(a, b));
    needed--;
    vertices = rest;
    edges = possible;
  }
  return result;
}

async function batchServed(db: PoolClient, active: Batch | undefined) {
  const { rows } = await db.query<{ member_id: string }>(
    "SELECT member_id FROM batch_members WHERE batch_id=$1",
    [active?.id],
  );
  return new Set(rows.map((row) => row.member_id));
}

function longestWait(a: Candidate, b: Candidate) {
  return (
    a.waiting_since.getTime() - b.waiting_since.getTime() ||
    a.id.localeCompare(b.id)
  );
}

// Model the staffed subset before inspecting any edges, so people with no
// options still take a seat. This is diagnostic only and never reserves a pair.
export async function servicePool({ db, now }: Ctx) {
  const taken = await slots(db);
  const fresh = (await loadCandidates(db, now)).filter((p) => !taken.has(p.id));
  const ready = fresh
    .filter((p) => hasMeetingChoices(p, now))
    .sort(longestWait);
  const active = await batch(db);
  const staffed_seats =
    active?.enabled && (await serviceOpen(db))
      ? 2 * Math.max(0, active.capacity - active.released)
      : 0;
  const served = await batchServed(db, active);
  const admitted = new Set(
    admittedMembers(ready, served, staffed_seats).map((p) => p.id),
  );
  const excluded = await exclusions(db);
  const edges: Edge[] = [];
  for (const [i, a] of ready.entries()) {
    for (const b of ready.slice(i + 1)) {
      if (
        !excluded.has(pairKey(a.id, b.id)) &&
        evaluatePair(a, b, now).eligible
      )
        edges.push([a.id, b.id]);
    }
  }
  return {
    full: graphStats(
      ready.map((p) => p.id),
      edges,
    ),
    admitted: graphStats(
      [...admitted],
      edges.filter(([a, b]) => admitted.has(a) && admitted.has(b)),
    ),
    staffed_seats,
    unreserved: fresh.length,
    escalations: (await currentWaits(db, now)).length,
  };
}

async function reviewQueue(ctx: Ctx): Promise<ReviewQueue> {
  const { db } = ctx;
  // Only people with a search and no active slot can supply a preview.
  // Lock that roster in participant order before locking the assignment.
  // Read committed then sees any changes made while we waited. Never add
  // late arrivals to this response without acquiring their locks too.
  const roster = await db.query<{ id: string }>(`
    SELECT m.id FROM members m
    JOIN candidate_settings c ON m.id=c.member_id
    JOIN readiness r ON m.id=r.member_id
    WHERE m.role='member' AND m.deleted_at IS NULL
      AND NOT EXISTS (SELECT FROM member_slots s WHERE s.member_id=m.id)
    ORDER BY m.id FOR SHARE OF m`);
  const ids = roster.rows.map((row) => row.id);
  await requireReviewer(ctx, true);
  const policies = await visibilityPolicies(db, ids);
  const now = await clock(db);
  const taken = await slots(db);
  const waits = await currentWaits(db, now);
  if (!(await db.query("SELECT 1 FROM candidate_settings LIMIT 1")).rowCount)
    return { waits };
  const people = (await loadCandidates(db, now, ids))
    .filter((p) => !taken.has(p.id) && hasMeetingChoices(p, now))
    .sort((a, b) => a.id.localeCompare(b.id));
  const byWait = [...people].sort(longestWait);
  const vertices = byWait.map((p) => p.actor);
  const flagged = await disputed(db, people);
  const active = await batch(db);
  const served = await batchServed(db, active);
  const excluded = await exclusions(db);
  const { rows: reviews } = await db.query<Draft>(
    `SELECT DISTINCT ON (a,b) ${reviewColumns} FROM pair_reviews r
  WHERE state='held' OR (state='waiting' AND valid_until>$1) ORDER BY a,b,created_at DESC,version DESC`,
    [now],
  );
  const pending = new Map(reviews.map((r) => [pairKey(r.a, r.b), r]));
  const deliveries: Delivery[] = [];
  const options: ReviewOption[] = [];
  const eligible: Edge[] = [],
    explainable: Edge[] = [],
    vetted: Edge[] = [];
  const age = (p: Candidate) =>
    Math.floor((now.getTime() - p.reconfirmed_at.getTime()) / hour);
  for (const [i, a] of people.entries()) {
    for (const b of people.slice(i + 1)) {
      const k = pairKey(a.id, b.id);
      if (excluded.has(k)) continue;
      const { eligible: ok, cards } = evaluatePair(a, b, now);
      if (!ok) continue;
      const members: Edge = [a.actor, b.actor];
      eligible.push(members);
      if (!cards || flagged.has(a.id) || flagged.has(b.id)) continue;
      explainable.push(members);
      if (served.has(a.id) || served.has(b.id)) continue;
      const r = pending.get(k);
      const current =
        r?.state === "waiting" &&
        !r.invalid &&
        samePresentation(r, a, b, cards);
      const shown = visiblePair(
        policies,
        { a: a.id, b: b.id },
        current ? r.id : undefined,
        current ? r.cards_digest : undefined,
      );
      if (shown) {
        for (const [subject, card] of [
          [a, cards[1]],
          [b, cards[0]],
        ] as const) {
          const scope = digest(
            JSON.stringify([
              active?.assignment_version,
              policies.get(subject.id)?.version,
              subject.revision,
              card,
            ]),
          );
          deliveries.push({ subject, card, scope });
        }
      }
      const review: ReviewOption["review"] =
        r && (r.state === "held" || current)
          ? {
              id: r.id,
              review_version: r.version,
              expires_at: r.valid_until.toISOString(),
              ...(r.valid_until <= now && { expired: true }),
              // Keep member responses private, including who asked to pause.
              ...(r.state === "held" &&
                (r.reason === "clarify" ||
                  r.reason === "fit" ||
                  r.reason === "safety") && { hold_reason: r.reason }),
              confirmed: r.state === "held" ? 0 : r.confirmed,
              state:
                r.state === "held"
                  ? "held"
                  : shown && r.confirmed === 2
                    ? "ready"
                    : "waiting",
            }
          : null;
      if (review?.state === "ready") vetted.push(members);
      options.push({
        members,
        expected_revisions: [a.revision, b.revision],
        ready_hours: [age(a), age(b)],
        cards: shown ? cards : [],
        suggested: false,
        review,
      });
    }
  }
  const capacity = active?.capacity ?? 0,
    released = active?.released ?? 0,
    staffed = !!active?.enabled && (await serviceOpen(db)),
    remaining = staffed ? Math.max(0, capacity - released) : 0;
  const viable = options
    .filter((o) => o.review?.state !== "held")
    .map((o) => o.members);
  const suggested = shortlist(vertices, viable, remaining);
  for (const option of options)
    option.suggested = suggested.has(pairKey(...option.members));
  options.sort((x, y) => Number(y.suggested) - Number(x.suggested));
  await recordDisclosures(db, now, "reviewer", deliveries);
  return {
    waits,
    pool: {
      as_of: now.toISOString(),
      ...supplyReport(
        byWait,
        eligible,
        explainable,
        served,
        remaining,
        suggested.size,
        now,
      ),
      vetted: graphStats(vertices, vetted),
      holds: { NO_SHARED_REASON: eligible.length - explainable.length },
      capacity,
      released,
      staffed,
      options,
    },
  };
}

async function newReview(ctx: Ctx, body: unknown) {
  const { members, expected_revisions } = requestReview.parse(body);
  const { db } = ctx;
  const { rows } = await db.query<{ id: string; actor: string }>(
    "SELECT id,actor FROM members WHERE role='member' AND actor=ANY($1) ORDER BY id",
    [members],
  );
  if (rows.length !== 2 || rows[0].actor !== members[0])
    fail("UNAVAILABLE_PAIR", 409);
  const pair = { a: rows[0].id, b: rows[1].id };
  await startReview(ctx, pair, expected_revisions);
}

async function resolveReview(ctx: Ctx, id: string, body: unknown) {
  const command = resolveHold.parse(body);
  const {
    rows: [pair],
  } = await ctx.db.query<Pair>("SELECT a,b FROM pair_reviews WHERE id=$1", [
    id,
  ]);
  if (!pair) fail("NOT_FOUND", 404);
  await startReview(ctx, pair, command.expected_revisions, {
    id,
    version: command.review_version,
    expired: !!command.expired,
  });
}

// Never reinterpret a generic request for intent as permission to clear a
// hold. Recheck this particular review, both people and the staffed batch
// under lock before a resolution can create any new consent requests.
async function startReview(
  ctx: Ctx,
  pair: Pair,
  expected_revisions: [number, number],
  resolution?: { id: string; version: number; expired: boolean },
) {
  const { db } = ctx;
  await lockReviewerPair(ctx, pair);
  const {
    rows: [draft],
  } = await db.query<Draft>(
    `SELECT ${reviewColumns} FROM pair_reviews r
     WHERE a=$1 AND b=$2 AND state IN ('waiting','held')
     ORDER BY created_at DESC, version DESC LIMIT 1 FOR UPDATE`,
    [pair.a, pair.b],
  );
  const active = await batch(db, true);
  await requireAdmission(ctx);
  ctx.now = await clock(db);
  if (
    !active?.enabled ||
    (active.released >= active.capacity && !resolution?.expired)
  )
    fail("BATCH_FULL", 409);
  if (active.staffed_by !== ctx.owner) fail("ACCESS_DENIED", 403);
  if (resolution) {
    if (
      !draft ||
      draft.id !== resolution.id ||
      draft.state !== "held" ||
      draft.version !== resolution.version ||
      draft.valid_until <= ctx.now !== resolution.expired
    )
      fail("STALE_REVIEW", 409);
  } else if (draft?.state === "held") fail("STALE_REVIEW", 409);
  if (
    (
      await db.query(
        "SELECT 1 FROM batch_members WHERE batch_id=$1 AND member_id IN($2,$3)",
        [active.id, pair.a, pair.b],
      )
    ).rowCount
  )
    fail("UNAVAILABLE_PAIR", 409);
  const live = await evaluateCurrent(db, ctx.now, pair);
  if (!live) fail(resolution ? "STALE_REVIEW" : "UNAVAILABLE_PAIR", 409);
  const { a, b, cards } = live;
  if (!isDeepStrictEqual(expected_revisions, [a.revision, b.revision]))
    fail("STALE_REVIEW", 409);
  if (
    draft &&
    !resolution &&
    !draft.invalid &&
    draft.valid_until > ctx.now &&
    samePresentation(draft, a, b, cards)
  )
    fail("CONFLICT", 409);
  await db.query(
    "UPDATE pair_reviews SET state='stale',version=version+1 WHERE a=$1 AND b=$2 AND state IN ('waiting','held')",
    [a.id, b.id],
  );
  async function recordResolution(replacement: string | null) {
    if (!resolution) return;
    await db.query(
      `INSERT INTO review_hold_resolutions(held_review_id,replacement_id,reviewer_id,held_version,rev_a,rev_b,resolved_at)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        resolution.id,
        replacement,
        ctx.owner,
        resolution.version,
        a.revision,
        b.revision,
        ctx.now,
      ],
    );
  }
  if (resolution?.expired) {
    await recordResolution(null);
    ctx.reference = resolution.id;
    return;
  }
  const until = new Date(
    Math.min(
      +ctx.now + 24 * hour,
      ...(resolution ? [+draft.valid_until] : []),
      +a.reconfirmed_at + 168 * hour,
      +b.reconfirmed_at + 168 * hour,
    ),
  );
  const {
    rows: [review],
  } = await db.query(
    `INSERT INTO pair_reviews(a,b,rev_a,rev_b,cards_digest,policy,created_at,valid_until,state,reviewer_id)
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'waiting',$9) RETURNING id`,
    [
      a.id,
      b.id,
      a.revision,
      b.revision,
      digest(JSON.stringify(cards)),
      policy,
      ctx.now,
      until,
      ctx.owner,
    ],
  );
  await db.query(
    `INSERT INTO pair_intents(review_id,a,b,member_id) VALUES($1,$2,$3,$2),($1,$2,$3,$3)`,
    [review.id, a.id, b.id],
  );
  await recordResolution(review.id);
  ctx.reference = review.id;
}

async function lockDraft(ctx: Ctx, id: string) {
  const {
    rows: [r],
  } = await ctx.db.query<Draft>(
    `SELECT ${reviewColumns} FROM pair_reviews r WHERE id=$1 FOR UPDATE`,
    [id],
  );
  ctx.now = await clock(ctx.db);
  if (!r || r.invalid || r.state !== "waiting" || r.valid_until <= ctx.now)
    fail("STALE_REVIEW", 409);
  return r;
}
async function validateDraft(ctx: Ctx, r: Draft) {
  const live = await evaluateCurrent(ctx.db, ctx.now, r);
  if (!live || !samePresentation(r, live.a, live.b, live.cards))
    fail("STALE_REVIEW", 409);
  return live;
}

export async function currentRequests(ctx: Ctx) {
  // Return only this member's opaque request. No review ID, other member,
  // other person's response, or matching conditions enter this projection.
  const { rows } = await ctx.db.query(
    `SELECT i.id,i.review_id,r.valid_until,i.confirmed_at,r.a,r.b,r.policy,r.rev_a,r.rev_b,r.cards_digest FROM pair_intents i
 JOIN pair_reviews r ON i.review_id=r.id
 JOIN profiles x ON x.member_id=r.a JOIN profiles y ON y.member_id=r.b
 WHERE i.member_id=$1 AND r.state='waiting' AND r.valid_until>$2 AND r.rev_a=x.profile_revision AND r.rev_b=y.profile_revision
 AND NOT EXISTS(SELECT 1 FROM pair_intents j WHERE j.review_id=r.id AND invalidated)
 ORDER BY r.created_at,i.id`,
    [ctx.owner, ctx.now],
  );
  const active = [];
  for (const r of rows) {
    // Time can end a grant without incrementing either profile revision.
    const live = await evaluateCurrent(ctx.db, ctx.now, r);
    if (live && samePresentation(r, live.a, live.b, live.cards))
      active.push({
        id: r.id as string,
        expires_at: r.valid_until.toISOString() as string,
        confirmed: !!r.confirmed_at,
        review_id: r.review_id as string,
        cards_digest: r.cards_digest as string,
        owner: live.a.id === ctx.owner ? live.a : live.b,
      });
  }
  return active;
}
export async function requests(ctx: Ctx) {
  return (await currentRequests(ctx)).map(({ id, expires_at, confirmed }) => ({
    id,
    expires_at,
    confirmed,
  }));
}
export async function intent(ctx: Ctx, id: string, body: unknown) {
  const { current } = checkIntent.parse(body);
  const { db, owner } = ctx;
  const {
    rows: [token],
  } = await db.query(
    "SELECT review_id FROM pair_intents WHERE id=$1 AND member_id=$2",
    [id, owner],
  );
  if (!token) fail("NOT_FOUND", 404);
  if (ctx.replay) return;
  const r = await lockDraft(ctx, token.review_id);
  await validateDraft(ctx, r);
  if (current) {
    if (
      !(
        await db.query(
          "UPDATE pair_intents SET confirmed_at=$2 WHERE id=$1 AND confirmed_at IS NULL",
          [id, ctx.now],
        )
      ).rowCount
    )
      fail("CONFLICT", 409);
    await db.query("UPDATE pair_reviews SET version=version+1 WHERE id=$1", [
      r.id,
    ]);
  } else {
    await db.query(
      "UPDATE pair_reviews SET state='held',reason='intent',decided_at=$2,version=version+1 WHERE id=$1",
      [r.id, ctx.now],
    );
  }
  ctx.reference = id;
}

async function decideReview(
  ctx: Ctx,
  id: string,
  approve: boolean,
  body: unknown,
) {
  const command = approve ? approval.parse(body) : hold.parse(body);
  const { db } = ctx;
  const {
    rows: [pair],
  } = await db.query<Pair>("SELECT a,b FROM pair_reviews WHERE id=$1", [id]);
  if (!pair) fail("NOT_FOUND", 404);
  await lockReviewerPair(ctx, pair);
  const r = await lockDraft(ctx, id);
  if (
    r.version !== command.review_version ||
    !isDeepStrictEqual([r.rev_a, r.rev_b], command.expected_revisions)
  )
    fail("STALE_REVIEW", 409);
  if ("reason" in command) {
    await db.query(
      "UPDATE pair_reviews SET state='held',version=version+1,reviewer_id=$2,decided_at=$3,reason=$4 WHERE id=$1",
      [id, ctx.owner, ctx.now, command.reason],
    );
    await recordDecision(ctx, id);
    ctx.reference = id;
    return;
  }
  if (r.confirmed !== 2) fail("INTENT_REQUIRED", 409);
  const active = await batch(db, true);
  const policies = await visibilityPolicies(db, [r.a, r.b]);
  await requireAdmission(ctx);
  ctx.now = await clock(db);
  if (!active?.enabled || r.valid_until <= ctx.now) fail("STALE_REVIEW", 409);
  if (active.staffed_by !== ctx.owner) fail("ACCESS_DENIED", 403);
  if (active.released >= active.capacity) fail("BATCH_FULL", 409);
  const { cards, references } = await validateDraft(ctx, r);
  if (!visiblePair(policies, r, r.id, r.cards_digest))
    fail("STALE_REVIEW", 409);
  if (
    (
      await db.query(
        "INSERT INTO batch_members(batch_id,member_id) VALUES ($1,$2),($1,$3) ON CONFLICT DO NOTHING",
        [active.id, r.a, r.b],
      )
    ).rowCount !== 2
  )
    fail("UNAVAILABLE_PAIR", 409);
  if (
    !(
      await db.query(
        "UPDATE review_batches SET released=released+1 WHERE id=$1 AND released<LEAST(capacity,5,$2) AND enabled",
        [active.id, active.capacity],
      )
    ).rowCount
  )
    fail("BATCH_FULL", 409);
  await db.query(
    "UPDATE pair_reviews SET state='released',reviewer_id=$2,decided_at=$3,version=version+1 WHERE id=$1",
    [id, ctx.owner, ctx.now],
  );
  const {
    rows: [p],
  } = await db.query(
    `INSERT INTO proposals(review_id,batch_id,a,b,released_at,expires_at,assignment_version)
 VALUES($1,$2,$3,$4,$5,$5::timestamptz+interval '48 hours',$6) RETURNING id`,
    [id, active.id, r.a, r.b, ctx.now, active.assignment_version],
  );
  await db.query(
    `WITH cards AS (
 INSERT INTO proposal_cards(proposal_id,a,b,member_id,presentation_digest)
 VALUES($1,$2,$3,$2,$4),($1,$2,$3,$3,$5) RETURNING id,proposal_id,member_id
 ), reserved AS (
 INSERT INTO member_slots(member_id,proposal_id) SELECT member_id,proposal_id FROM cards)
 INSERT INTO outbox(event_type,schema_version,aggregate_id,aggregate_version,occurred_at)
 SELECT 'proposal.released',1,id,1,$6 FROM cards`,
    [p.id, r.a, r.b, ...cards.map((c) => digest(JSON.stringify(c))), ctx.now],
  );
  for (const [index, viewer] of [r.a, r.b].entries()) {
    await db.query(
      `INSERT INTO proposal_fact_refs(card_id,purpose,fact_id,revision,grant_id,wording_digest)
       SELECT c.id,x.purpose,x.fact_id,x.revision,x.grant_id,x.wording_digest
       FROM proposal_cards c CROSS JOIN jsonb_to_recordset($3::jsonb)
         AS x(purpose text,fact_id uuid,revision int,grant_id uuid,wording_digest text)
       WHERE c.proposal_id=$1 AND c.member_id=$2`,
      [p.id, viewer, JSON.stringify(references[index])],
    );
  }
  await recordDecision(ctx, id, p.id);
  await invalidateRequests(db, [r.a, r.b]);
  ctx.reference = p.id;
}

export async function reviewerRoute(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
) {
  await requireReviewer(ctx, method === "GET" && path !== "reviews");
  if (path === "reviews" && method === "GET") return reviewQueue(ctx);
  const wait = /^reviews\/waits\/([a-j])$/.exec(path);
  if (method === "GET" && wait) {
    const wait_review = await waitDetail(ctx, wait[1].toUpperCase());
    return { waits: [], wait_review };
  }
  if (method === "POST" && path === "reviews/waits") {
    if (!ctx.replay) await checkWait(ctx, body);
    return null;
  }
  const action = actionPath.exec(path);
  if (method !== "POST" || (!action && path !== "reviews"))
    fail("ACCESS_DENIED", 403);
  if (!ctx.replay) {
    if (action?.[2] === "resolve") await resolveReview(ctx, action[1], body);
    else if (action)
      await decideReview(ctx, action[1], action[2] === "approve", body);
    else await newReview(ctx, body);
  }
  return null;
}
