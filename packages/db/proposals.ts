import {
  recordDisclosures,
  visibilityPolicies,
  visiblePair,
} from "./privacy-ledger";
import { isDeepStrictEqual } from "node:util";
import type { PoolClient } from "pg";
import { operationLock, serviceOpen } from "./operations";
import { effectiveStaff } from "./staff";
import { releaseOutcomes, validIntentAtRelease } from "./eligibility-audit";
import { nothing } from "../contracts/account";
import {
  decision,
  type ProposalView,
  type Introduction,
} from "../contracts/proposals";
import {
  explainApprovedCard,
  sharedWindow,
  type Candidate,
} from "../domain/candidates";
import { labels } from "../domain/interview";
import type { Field } from "../contracts/interview";
import type { MatchingCheck } from "../contracts/proposals";
import type { Card } from "../contracts/candidates";
import { digest } from "../providers/local";
import { clock, fail, transaction, type Ctx } from "./core";
import {
  connectionPath,
  intentPath,
  lockMembers,
  occupied,
  proposalPath,
  type Pair,
} from "./pair-locks";
import {
  presentationId,
  evaluateCurrent,
  intent,
  requests,
  samePresentation,
} from "./pairing";

type Closure =
  | "pass"
  | "withdraw"
  | "block"
  | "flag"
  | "report"
  | "stale"
  | "pause"
  | "deleted"
  | "expired"
  | "connection_closed"
  | "stop";
type Offer = Pair & {
  id: string;
  state: ProposalView["state"];
  expires_at: Date;
  connection_id: string | null;
  rev_a: number;
  rev_b: number;
  policy: string;
  cards_digest: string;
  review_id: string;
  enabled: boolean;
  approved: boolean;
  staffed_by: string;
};
type Check = {
  offer: Offer;
  now: Date;
  projection: Awaited<ReturnType<typeof evaluateCurrent>>;
};

async function close(db: PoolClient, p: Offer, now: Date, reason: Closure) {
  if (p.state === "closed") return;
  await db.query(
    `UPDATE proposals SET state='closed',close_reason=$2,closed_at=$3 WHERE id=$1`,
    [p.id, reason, now],
  );
  await db.query(
    "UPDATE connections SET closed_at=$2 WHERE proposal_id=$1 AND closed_at IS NULL",
    [p.id, now],
  );
  if (p.connection_id)
    await db.query(
      `UPDATE messages SET alert=false,
          suppressed_at=CASE WHEN delivered_at IS NULL THEN coalesce(suppressed_at,$2) ELSE NULL END
       WHERE connection_id=$1 AND (alert OR delivered_at IS NULL)`,
      [p.connection_id, now],
    );
  await db.query("DELETE FROM member_slots WHERE proposal_id=$1", [p.id]);
  await db.query(
    "UPDATE readiness SET reconfirmed_at=NULL WHERE member_id=ANY($1::uuid[])",
    [[p.a, p.b]],
  );
  await silence(db, p.id);
  p.state = "closed";
  p.connection_id = null;
}

async function silence(db: PoolClient, id: string) {
  await db.query(
    "UPDATE proposal_deliveries SET alert=false WHERE card_id IN (SELECT id FROM proposal_cards WHERE proposal_id=$1)",
    [id],
  );
}

// Caller holds both participant locks. All paths, including worker sweeps
// and retries, check authorization and time after locking the proposal.
export async function inspectProposal(
  db: PoolClient,
  id: string,
  owner?: string,
  mode: "reconcile" | "inspect" = "reconcile",
): Promise<Check | null> {
  const {
    rows: [offer],
  } = await db.query<Offer>(
    `
   SELECT p.id,p.a,p.b,p.state,p.expires_at,c.id AS connection_id,p.review_id,
    r.rev_a,r.rev_b,r.policy,r.cards_digest,b.enabled,b.staffed_by,
    r.state='released' AND (p.state<>'open' OR EXISTS (
      SELECT FROM pair_review_decisions d JOIN members staff ON staff.id=d.reviewer_id
      WHERE d.review_id=r.id AND d.proposal_id=p.id AND d.action='release'
        AND d.reviewer_id=r.reviewer_id AND d.reviewer_id=b.staffed_by
        AND p.assignment_version=b.assignment_version
        AND staff.role='reviewer' AND NOT staff.suspended AND staff.deleted_at IS NULL
        AND d.policy=r.policy AND d.rev_a=r.rev_a AND d.rev_b=r.rev_b
        AND d.review_version=r.version AND d.decided_at=r.decided_at
        AND d.released_at=p.released_at AND d.outcomes=$3::text[]
        AND ${validIntentAtRelease}
    )) AS approved
   FROM proposals p JOIN pair_reviews r ON r.id=p.review_id JOIN review_batches b ON b.id=p.batch_id
   LEFT JOIN connections c ON c.proposal_id=p.id AND c.closed_at IS NULL
   WHERE p.id=$1 AND ($2::uuid IS NULL OR $2 IN (p.a,p.b)) FOR UPDATE OF p`,
    [id, owner ?? null, releaseOutcomes],
  );
  if (!offer) return null;
  const members = [offer.a, offer.b];
  const policies =
    offer.state === "open" ? await visibilityPolicies(db, members) : null;
  if (offer.state === "open" && offer.approved)
    offer.approved = await effectiveStaff(
      db,
      offer.staffed_by,
      await clock(db),
    );
  const now = await clock(db);
  const result: Check = { offer, now, projection: null };
  if (offer.state === "closed") return result;
  const guard = await db.query(
    `SELECT (SELECT count(*) FROM member_slots WHERE proposal_id=$1 AND connection_id IS NOT DISTINCT FROM $3::uuid)=2 AS slots,
 (SELECT count(*) FROM decisions WHERE proposal_id=$1 AND choice='accept')=2 AS mutual,
 EXISTS(SELECT 1 FROM blocks WHERE member_id=ANY($2::uuid[]) AND blocked_id=ANY($2::uuid[])) AS blocked,
 EXISTS(SELECT 1 FROM members WHERE id=ANY($2::uuid[]) AND paused) AS paused,
 (SELECT count(*) FROM members m JOIN permissions t ON t.member_id=m.id
 WHERE m.id=ANY($2::uuid[]) AND safety_hold(m.id) IS NULL AND NOT m.suspended AND m.deleted_at IS NULL AND t.purpose='processing' AND t.subject='' AND t.allowed)=2 AS permitted`,
    [id, members, offer.connection_id],
  );
  const g = guard.rows[0];
  const reason: Closure | null = g.blocked
    ? "block"
    : !g.slots || !g.permitted || !offer.approved
      ? "stale"
      : offer.state === "connected"
        ? offer.connection_id && g.mutual
          ? null
          : "stale"
        : now >= offer.expires_at
          ? "expired"
          : !offer.enabled || !(await serviceOpen(db))
            ? "stop"
            : g.paused
              ? "pause"
              : null;
  if (reason && mode === "inspect") return null;
  if (reason) await close(db, offer, now, reason);
  else if (offer.state === "open") {
    const live = await evaluateCurrent(db, now, offer, true);
    if (
      live &&
      samePresentation(offer, live.a, live.b, live.cards) &&
      policies &&
      visiblePair(policies, offer, offer.review_id, offer.cards_digest)
    ) {
      const { rows } = await db.query(
        `SELECT member_id,presentation_digest,
          (SELECT jsonb_agg(to_jsonb(r)-'card_id' ORDER BY r.fact_id)
           FROM proposal_fact_refs r WHERE r.card_id=c.id) AS refs
         FROM proposal_cards c WHERE proposal_id=$1 ORDER BY member_id`,
        [id],
      );
      if (
        rows.length === 2 &&
        rows.every(
          (r, i) =>
            r.member_id === members[i] &&
            isDeepStrictEqual(r.refs, live.references[i]) &&
            r.presentation_digest === digest(JSON.stringify(live.cards[i])),
        )
      )
        result.projection = live;
    }
    if (!result.projection && mode === "inspect") return null;
    if (!result.projection) await close(db, offer, now, "stale");
  }
  return result;
}

async function owned(ctx: Ctx, id: string) {
  const result = await inspectProposal(ctx.db, id, ctx.owner);
  if (!result) fail("NOT_FOUND", 404);
  ctx.now = result.now;
  return result;
}
// Reachable only after matching the released references against the current
// claims for both members. Expose the viewer's checks and dates only.
function matchingChecks(member: Candidate, checked: Field[]): MatchingCheck[] {
  return checked.map((field) => {
    const fact = member.facts[field];
    const ref = member.references[field];
    if (!fact || !ref?.permitted_at) fail("STALE_REVIEW", 409);
    const expiry = Math.min(
      Date.parse(ref.source_expires_at),
      ref.matching_until ? Date.parse(ref.matching_until) : Infinity,
    );
    return {
      fact_id: ref.fact_id,
      revision: ref.revision,
      label: labels[field],
      value: fact.value,
      source_saved_at: new Date(ref.source_saved_at).toISOString(),
      confirmed_at: new Date(ref.confirmed_at).toISOString(),
      permitted_at: new Date(ref.permitted_at).toISOString(),
      expires_at: new Date(expiry).toISOString(),
    };
  });
}

// Only signal a need to mask before the next regular poll. Do not return
// another person's source, kind of permission or chosen end date.
export function recheckHint(
  now: Date,
  { a, b, checked }: NonNullable<Check["projection"]>,
) {
  // Keep the interval a client constant. An exact offset plus server_time
  // would expose another person's deadline. Ignore unrelated grants.
  const soon = (stop: string | null) =>
    !!stop && Date.parse(stop) <= now.getTime() + 4000;
  const imminent = [a, b].some((member, i) =>
    Object.entries(member.references).some(([field, ref]) => {
      const disclosure = member.presentation.approved.find(
        (item) => item.field === field,
      );
      const matching =
        checked[i].includes(field as Field) || disclosure?.can_explain;
      return (
        (matching &&
          (soon(ref.source_expires_at) || soon(ref.matching_until))) ||
        (disclosure && (soon(ref.source_expires_at) || soon(ref.sharing_until)))
      );
    }),
  );
  const losingWindow =
    (a.settings.windows_through || b.settings.windows_through) &&
    !sharedWindow(a, b, new Date(+now + 4000));
  return imminent || losingWindow ? { recheck_soon: true as const } : {};
}

async function view(ctx: Ctx, c: Check): Promise<ProposalView> {
  const { offer: p, projection } = c;
  const index = p.a === ctx.owner ? 0 : 1;
  const open = p.state === "open" && !!projection;
  if (open && projection)
    await recordDisclosures(ctx.db, c.now, "member", [
      {
        subject: index === 0 ? projection.b : projection.a,
        card: projection.cards[index],
        scope: p.id,
      },
    ]);
  const checks = open && projection ? projection.used[index] : [];
  const card = (i: number): Card | null =>
    open && projection ? projection.cards[i] : null;
  const accepted =
    open &&
    !!(
      await ctx.db.query(
        "SELECT 1 FROM decisions WHERE proposal_id=$1 AND member_id=$2 AND choice='accept'",
        [p.id, ctx.owner],
      )
    ).rowCount;
  return {
    id: p.id,
    state: p.state,
    ...(p.state === "connected"
      ? { contact_paused: !(await serviceOpen(ctx.db)) }
      : {}),
    expires_at: p.expires_at.toISOString(),
    server_time: c.now.toISOString(),
    accepted,
    card: card(index),
    own_card: card(1 - index),
    connection_id: p.connection_id,
    used_changes: [...new Set(checks.map((check) => check.summary))],
    change_checks: checks,
    ...(open && projection
      ? {
          ...recheckHint(c.now, projection),
          explanation: explainApprovedCard(projection.cards[index]),
          matching_checks: matchingChecks(
            index === 0 ? projection.a : projection.b,
            projection.checked[index],
          ),
        }
      : {}),
  };
}

export async function introduction(ctx: Ctx): Promise<Introduction> {
  const active = await occupied(ctx.db, ctx.owner);
  if (active)
    return {
      requests: [],
      proposal: await view(ctx, await owned(ctx, active.id)),
    };
  const pending = (
    await ctx.db.query("SELECT 1 FROM members WHERE id=$1 AND paused", [
      ctx.owner,
    ])
  ).rowCount
    ? []
    : await requests(ctx);
  const {
    rows: [last],
  } = await ctx.db.query(
    `SELECT p.id FROM proposals p
 WHERE $1 IN(p.a,p.b) AND p.state='closed'
 AND NOT EXISTS(SELECT 1 FROM readiness WHERE member_id=$1 AND reconfirmed_at IS NOT NULL)
 ORDER BY p.closed_at DESC LIMIT 1`,
    [ctx.owner],
  );
  return {
    requests: pending,
    proposal: last ? await view(ctx, await owned(ctx, last.id)) : null,
  };
}

// Called in the same transaction as a material member change. Pausing
// withdraws a pending disclosure, but a mutual connection survives a pause.
export async function reconcile(ctx: Ctx, deleting = false) {
  const slot = await occupied(ctx.db, ctx.owner);
  if (!slot) return;
  const current = await owned(ctx, slot.id);
  if (deleting) await close(ctx.db, current.offer, current.now, "deleted");
}

async function respond(ctx: Ctx, c: Check, body: unknown) {
  const input = decision.parse(body);
  const { offer: p, now } = c;
  const { db, owner } = ctx;
  if (ctx.replay) return;
  const choice = input.decision;
  if (p.state === "closed") {
    // Commit any expiry or withdrawal detected under lock, even though
    // the attempted decision must receive a conflict response.
    ctx.conflict = "CONFLICT";
    return;
  }
  const safety = choice === "report" || choice === "block";
  if (p.state === "connected" && !safety) fail("ALREADY_DECIDED", 409);
  if (p.state === "open") {
    const {
      rows: [prior],
    } = await db.query(
      "SELECT choice FROM decisions WHERE proposal_id=$1 AND member_id=$2",
      [p.id, owner],
    );
    if (prior && !safety && choice !== "withdraw" && choice !== "flag")
      fail("ALREADY_DECIDED", 409);
    await db.query(
      `INSERT INTO decisions(proposal_id,member_id,choice,recorded_at,reason)
    VALUES($1,$2,$3,$4,$5) ON CONFLICT(proposal_id,member_id)
    DO UPDATE SET choice=excluded.choice,recorded_at=excluded.recorded_at,reason=excluded.reason`,
      [
        p.id,
        owner,
        choice,
        now,
        input.decision === "pass" ? (input.reason ?? null) : null,
      ],
    );
  }
  if (choice === "accept") {
    if (
      (
        await db.query(
          "SELECT 1 FROM decisions WHERE proposal_id=$1 AND choice='accept'",
          [p.id],
        )
      ).rowCount === 2
    ) {
      const {
        rows: [link],
      } = await db.query(
        "INSERT INTO connections(proposal_id,opened_at) VALUES($1,$2) RETURNING id",
        [p.id, now],
      );
      await db.query("UPDATE proposals SET state='connected' WHERE id=$1", [
        p.id,
      ]);
      const updated = await db.query(
        "UPDATE member_slots SET connection_id=$2 WHERE proposal_id=$1 AND connection_id IS NULL",
        [p.id, link.id],
      );
      if (updated.rowCount !== 2) fail("CONFLICT", 409);
      await silence(db, p.id);
      p.state = "connected";
      p.connection_id = link.id;
    }
    return;
  }
  if (choice === "block")
    await db.query(
      "INSERT INTO blocks(member_id,blocked_id,created_at) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      [owner, p.a === owner ? p.b : p.a, now],
    );
  if (input.decision === "report")
    await db.query(
      "INSERT INTO safety_reports(reporter_id,category,submitted_at) VALUES($1,$2,$3)",
      [owner, input.category, now],
    );
  // A flag may concern either side of the presentation. Withhold both
  // particular versions until corrected and reviewed, without inferring a pass.
  if (choice === "flag" && c.projection)
    await db.query(
      "INSERT INTO accuracy_holds(member_id,presentation_digest,held_at) VALUES ($1,$2,$5),($3,$4,$5) ON CONFLICT DO NOTHING",
      [
        p.a,
        presentationId(c.projection.a),
        p.b,
        presentationId(c.projection.b),
        now,
      ],
    );
  if (choice === "pass" || choice === "report")
    await db.query(
      "INSERT INTO pair_exclusions(a,b,reason,recorded_at) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
      [p.a, p.b, choice, now],
    );
  await close(db, p, now, choice);
}

export async function proposalRoute(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
) {
  if (method === "GET" && path === "me/introductions") return introduction(ctx);
  const token = intentPath.exec(path)?.[1];
  if (method === "POST" && token) {
    await intent(ctx, token, body);
    return introduction(ctx);
  }
  const proposal = proposalPath.exec(path);
  if (proposal && (proposal[2] ? method === "POST" : method === "GET")) {
    const c = await owned(ctx, proposal[1]);
    if (proposal[2]) await respond(ctx, c, body);
    return view(ctx, c);
  }
  const connection = connectionPath.exec(path)?.[1];
  if (method === "POST" && connection) {
    nothing.parse(body);
    const {
      rows: [row],
    } = await ctx.db.query(
      `SELECT p.id FROM proposals p JOIN connections c ON c.proposal_id=p.id
     WHERE c.id=$1 AND $2 IN(p.a,p.b)`,
      [connection, ctx.owner],
    );
    if (!row) fail("NOT_FOUND", 404);
    const c = await owned(ctx, row.id);
    if (!ctx.replay && c.offer.state === "connected")
      await close(ctx.db, c.offer, c.now, "connection_closed");
    ctx.reference = connection;
    return introduction(ctx);
  }
  fail("NOT_FOUND", 404);
}

// Local dispatch has no external side effect. Claim and deliver under the same
// locks in one short transaction. A crash before commit leaves it retryable.
export async function dispatchProposal() {
  return transaction(async (db) => {
    await operationLock(db);
    const {
      rows: [job],
    } = await db.query(`
    SELECT o.event_id,c.id,c.member_id,c.proposal_id,c.a,c.b
    FROM outbox o JOIN proposal_cards c ON c.id=o.aggregate_id
    WHERE o.event_type='proposal.released' AND o.schema_version=1 AND o.aggregate_version=1
    AND NOT EXISTS(SELECT 1 FROM job_effects e WHERE e.event_id=o.event_id)
    ORDER BY o.occurred_at,o.event_id LIMIT 1`);
    if (!job) return false;
    await lockMembers(db, [job.a, job.b]);
    const current = await inspectProposal(db, job.proposal_id);
    if (!current) return true;
    const send = current.offer.state === "open" && !!current.projection;
    const result = await db.query(
      `INSERT INTO job_effects(event_id,effect_type,completed_at)
   SELECT $1,$2,$3 WHERE NOT EXISTS(SELECT 1 FROM job_effects WHERE event_id=$1) ON CONFLICT DO NOTHING`,
      [
        job.event_id,
        send ? "proposal.delivered" : "proposal.suppressed",
        current.now,
      ],
    );
    if (send && result.rowCount && current.projection) {
      const { a, b, cards } = current.projection;
      const index = job.member_id === a.id ? 0 : 1;
      await recordDisclosures(db, current.now, "member", [
        {
          subject: index === 0 ? b : a,
          card: cards[index],
          scope: job.proposal_id,
        },
      ]);
      await db.query(
        `INSERT INTO proposal_deliveries(event_id,card_id,delivered_at,alert)
    VALUES($1,$2,$3,EXISTS(SELECT 1 FROM permissions WHERE member_id=$4 AND purpose='reminders' AND subject='' AND allowed))`,
        [job.event_id, job.id, current.now, job.member_id],
      );
    }
    return true;
  });
}
export async function sweepProposals() {
  const jobs = await transaction(
    async (db) =>
      (
        await db.query<Pair & { id: string }>(
          "SELECT id,a,b FROM proposals WHERE state='open' ORDER BY expires_at",
        )
      ).rows,
  );
  for (const p of jobs)
    await transaction(async (db) => {
      await operationLock(db);
      await lockMembers(db, [p.a, p.b]);
      await inspectProposal(db, p.id);
    });
}
