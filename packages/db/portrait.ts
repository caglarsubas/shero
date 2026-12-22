import { getCommunity } from "./setup";
import type { Fact, Profile } from "../contracts/interview";
import type { Fixture } from "../contracts/setup";
import { projectPortrait, projectMatching } from "../domain/interview";
import type { Ctx } from "./core";

// Both views receive only current claims from getProfile. Reuse the same
// photo permission check. Never put community or matching data into a portrait.
async function approvedPhotos({ db, owner, now }: Ctx) {
  const photos = await db.query<{ fixture: Fixture }>(
    `SELECT f.fixture FROM member_photos f JOIN permissions p
       ON p.member_id=f.member_id AND p.subject=f.id::text
       AND p.purpose='photo_sharing' AND p.allowed
     WHERE f.member_id=$1 AND photo_cleared(f) AND p.decided_at BETWEEN f.added_at AND $2
       AND (p.valid_until IS NULL OR p.valid_until>$2)
     ORDER BY f.position`,
    [owner, now],
  );
  return photos.rows.map((row) => row.fixture);
}

export async function portraitPreview(ctx: Ctx, facts: Fact[]) {
  return { wording: projectPortrait(facts), photos: await approvedPhotos(ctx) };
}

// This is a private permissions receipt. It is never used as a card. A detail
// may have both permissions and only its approved sentence belongs in wording.
export async function audience(
  ctx: Ctx,
  { review, profile_revision }: Profile,
) {
  const photos = await approvedPhotos(ctx);
  const community = await getCommunity(ctx);
  const matching = [];
  const wording = [];
  const private_details = [];
  for (const f of review.facts) {
    const item = { id: f.fact_id, label: f.label };
    const [allowed] = projectMatching([f]);
    const [text] = projectPortrait([f]);
    if (allowed)
      matching.push({
        ...item,
        value: allowed.value,
        strength: allowed.strength,
      });
    if (text) wording.push({ ...item, text });
    if (!allowed && !text) private_details.push(item);
  }
  return {
    profile_revision,
    matching,
    wording,
    photos,
    private_details,
    community:
      community.status === "joined"
        ? { matching: community.matching, wording: community.wording }
        : null,
  };
}
export type Audience = Awaited<ReturnType<typeof audience>>;
