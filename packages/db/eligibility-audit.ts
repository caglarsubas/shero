import { type Ctx, fail } from "./core";

// These are the successful gates on the v3 release path. A reviewer can
// hold a pair before all checks run. Never attribute any passes to a hold.
// Keep raw preferences, member identifiers and staff notes out of outcomes.
export const releaseOutcomes = [
  "BOTH_READY",
  "RECIPROCAL",
  "REQUIREMENTS_MET",
  "TRAVEL_FITS",
  "WINDOW_OVERLAPS",
  "DISCLOSURES_BOTH",
  "INTENT_BOTH",
  "STAFFED",
  "SLOTS_RESERVED",
] as const;

// Both receipt insertion and subsequent reads join pair_reviews r to
// proposals p. Verify against the actual release time, so a confirmation
// written later cannot legitimize an earlier offer.
export const validIntentAtRelease = `
  p.released_at<r.valid_until
  AND (SELECT count(*) FROM pair_intents i WHERE i.review_id=r.id
    AND NOT i.invalidated AND i.confirmed_at BETWEEN r.created_at AND p.released_at)=2`;

// Called only after the corresponding state transition, on the same
// connection. A failed insert rolls back the entire decision and outbox.
export async function recordDecision(
  { db, owner }: Ctx,
  review: string,
  proposal?: string,
) {
  const { rowCount } = await db.query(
    `INSERT INTO pair_review_decisions
      (review_id,proposal_id,reviewer_id,policy,rev_a,rev_b,review_version,
       action,decided_at,released_at,outcomes)
     SELECT r.id,p.id,r.reviewer_id,r.policy,r.rev_a,r.rev_b,r.version,
       CASE WHEN p.id IS NULL THEN 'hold' ELSE 'release' END,
       r.decided_at,p.released_at,$4
     FROM pair_reviews r
     JOIN members m ON m.id=r.reviewer_id
     LEFT JOIN proposals p ON p.review_id=r.id
     WHERE r.id=$1 AND m.id=$2 AND m.role='reviewer'
       AND NOT m.suspended AND m.deleted_at IS NULL
       AND ((r.state='held' AND p.id IS NULL AND $3::uuid IS NULL)
         OR (r.state='released' AND p.id=$3 AND ${validIntentAtRelease}))`,
    [review, owner, proposal ?? null, proposal ? releaseOutcomes : []],
  );
  if (rowCount !== 1) fail("STALE_REVIEW", 409);
}
