import type { PoolClient } from "pg";
import type { Card } from "../contracts/candidates";
import type { Candidate } from "../domain/candidates";
import { labels } from "../domain/interview";
import { digest } from "../providers/local";
import type { Pair } from "./pair-locks";

type Policy = {
  incognito: boolean;
  version: number;
  approvals: Map<string, string>;
};

// Call after locking the participants and before checking the clock.
// A policy or audience change updates that row under lock. Read the
// approvals only after acquiring the corresponding policy locks.
export async function visibilityPolicies(db: PoolClient, owners: string[]) {
  const { rows } = await db.query<{
    member_id: string;
    incognito: boolean;
    version: number;
  }>(
    "SELECT member_id,incognito,version FROM privacy_visibility WHERE member_id=ANY($1::uuid[]) ORDER BY member_id FOR SHARE",
    [owners],
  );
  const policies = new Map<string, Policy>(
    rows.map(({ member_id, ...p }) => [
      member_id,
      { ...p, approvals: new Map() },
    ]),
  );
  const hidden = rows
    .filter((row) => row.incognito)
    .map((row) => row.member_id);
  if (hidden.length) {
    const approvals = await db.query<{
      member_id: string;
      review_id: string;
      cards_digest: string;
    }>(
      `SELECT p.member_id,p.review_id,p.cards_digest FROM privacy_approvals p
      JOIN pair_reviews r ON p.review_id=r.id AND r.cards_digest=p.cards_digest
      WHERE p.member_id=ANY($1::uuid[]) AND r.state IN('waiting','released')`,
      [hidden],
    );
    for (const p of approvals.rows)
      policies.get(p.member_id)?.approvals.set(p.review_id, p.cards_digest);
  }
  return policies;
}

// Even a pair reason can reveal information about the other person.
// Hold both presentations if either audience has not been authorized.
export function visiblePair(
  policies: Map<string, Policy>,
  pair: Pair,
  reviewId?: string,
  cardsDigest?: string,
) {
  return [pair.a, pair.b].every((id) => {
    const policy = policies.get(id);
    return (
      !!policy &&
      (!policy.incognito ||
        (!!reviewId &&
          !!cardsDigest &&
          policy.approvals.get(reviewId) === cardsDigest))
    );
  });
}

// Record the first service delivery, never a read receipt. A worker and
// a direct card response can deliver the same offer in either order.
// Coalesce the review team's repeated previews without logging the peer.
export type Delivery = {
  subject: Candidate;
  card: Card;
  scope: string;
};
export async function recordDisclosures(
  db: PoolClient,
  now: Date,
  audience: "reviewer" | "member",
  deliveries: Delivery[],
) {
  if (!deliveries.length) return;
  const rows = deliveries.map(({ subject, card, scope }) => {
    const items = subject.presentation.approved.map(
      ({ field }) => labels[field],
    );
    if (card.portrait.length > items.length) items.push("Community");
    if (card.reasons.length) items.push("Shared reasons");
    if (card.difference) items.push("Difference");
    const receipt = digest(JSON.stringify([subject.id, audience, scope]));
    return {
      member_id: subject.id,
      receipt,
      photos: card.photos.length,
      items,
    };
  });
  // Avoid an insert or sequence increment on every poll. Only sanitized
  // receipt fields enter SQL. The unique index protects competing readers.
  await db.query(
    `INSERT INTO privacy_disclosures(member_id,audience,receipt,delivered_at,photos,items)
     SELECT DISTINCT r.member_id,$1,r.receipt,$2::timestamptz,r.photos,r.items
     FROM jsonb_to_recordset($3::jsonb) r(member_id uuid,receipt text,photos int,items text[])
     WHERE NOT EXISTS (
       SELECT FROM privacy_disclosures d
       WHERE d.member_id=r.member_id AND d.audience=$1 AND d.receipt=r.receipt
     ) ORDER BY r.member_id,r.receipt ON CONFLICT DO NOTHING`,
    [audience, now, JSON.stringify(rows)],
  );
}
