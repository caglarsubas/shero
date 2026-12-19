import type { Fact } from "../contracts/interview";
import type { Fixture } from "../contracts/setup";
import { projectPortrait } from "../domain/interview";
import type { Ctx } from "./core";

// Owner-only preview before a pair exists. Check grants against the current
// revision even if the saved fact still has wording. Never return raw facts,
// matching criteria, or community claims that require another member's consent.
export async function portraitPreview({ db, owner, now }: Ctx, facts: Fact[]) {
  const { rows } = await db.query<{ id: string }>(
    `SELECT f.id FROM facts f JOIN permissions p
       ON p.member_id=f.member_id AND p.subject=f.id::text
       AND p.purpose='sharing' AND p.allowed
     WHERE f.member_id=$1 AND f.subject='self'
       AND p.decided_at BETWEEN f.confirmed_at AND $2 AND f.confirmed_at<=$2`,
    [owner, now],
  );
  const permitted = new Set(rows.map((row) => row.id));
  const photos = await db.query<{ fixture: Fixture }>(
    `SELECT f.fixture FROM member_photos f JOIN permissions p
       ON p.member_id=f.member_id AND p.subject=f.id::text
       AND p.purpose='photo_sharing' AND p.allowed
     WHERE f.member_id=$1 AND p.decided_at BETWEEN f.added_at AND $2
     ORDER BY f.position`,
    [owner, now],
  );
  return {
    wording: projectPortrait(facts.filter((f) => permitted.has(f.fact_id))),
    photos: photos.rows.map((row) => row.fixture),
  };
}
