import {
  type Visibility,
  audienceChoice,
  setVisibility,
} from "../contracts/privacy-visibility";
import type { Candidate } from "../domain/candidates";
import { sharedReason, runningDifference } from "../domain/reasons";
import { approvedWording } from "../domain/setup";
import { digest } from "../providers/local";
import { type Ctx, clock, fail } from "./core";
import { currentRequests } from "./pairing";
import { visibilityPolicies } from "./privacy-ledger";
import { reconcile } from "./proposals";

// Before release, showing the precise subset that matched would disclose
// the other person's choices. Preview all and only this owner's allowed
// wording and potential contextual lines. The confirmation is bound to
// the exact pair of presentations, including any selected shared reasons.
function previewContent(owner: Candidate) {
  const { approved, photos, community_allowed } = owner.presentation;
  const conditional: string[] = [];
  for (const f of approved) {
    if (!f.can_explain) continue;
    const line = sharedReason(f.field, f.wording);
    if (line) conditional.push(line);
    if (f.field === "running_day") conditional.push(runningDifference);
  }
  if (community_allowed) {
    conditional.push(approvedWording);
    if (owner.community_matching)
      conditional.push(
        "You both chose to share District Walks as a common interest.",
      );
  }
  return { wording: approved.map((f) => f.wording), photos, conditional };
}

async function policy(ctx: Ctx) {
  const current = (await visibilityPolicies(ctx.db, [ctx.owner])).get(
    ctx.owner,
  );
  if (!current) fail("ACCESS_DENIED", 403);
  ctx.now = await clock(ctx.db);
  return current;
}

async function previews(ctx: Ctx, current: Awaited<ReturnType<typeof policy>>) {
  if (!current.incognito) return [];
  const requests = await currentRequests(ctx);
  return requests.map(({ id, expires_at, review_id, cards_digest, owner }) => {
    const content = previewContent(owner);
    const preview = digest(
      JSON.stringify([
        ctx.owner,
        id,
        review_id,
        current.version,
        cards_digest,
        content,
      ]),
    );
    return {
      review_id,
      cards_digest,
      display: {
        id,
        expires_at,
        preview,
        ...content,
        approved: current.approvals.get(review_id) === cards_digest,
      },
    };
  });
}

async function change(ctx: Ctx, path: string, body: unknown) {
  const { owner, db } = ctx;
  const current = await policy(ctx);
  const input =
    path === "me/privacy/visibility"
      ? setVisibility.parse(body)
      : audienceChoice.parse(body);
  if (current.version !== input.version) fail("CONFLICT", 409);
  let changed: string | null = null;
  if ("incognito" in input) {
    if (input.incognito === current.incognito) fail("CONFLICT", 409);
    await db.query("DELETE FROM privacy_approvals WHERE member_id=$1", [owner]);
  } else {
    const pending = (await previews(ctx, current)).find(
      ({ display }) =>
        display.id === input.id && display.preview === input.preview,
    );
    if (!pending || pending.display.approved === input.approved)
      fail("CONFLICT", 409);
    changed = pending.review_id;
    ctx.reference = input.id;
    if (input.approved)
      await db.query(
        `INSERT INTO privacy_approvals(member_id,review_id,version,cards_digest,approved_at)
          VALUES($1,$2,$3,$4,$5)`,
        [owner, changed, current.version + 1, pending.cards_digest, ctx.now],
      );
    else
      await db.query(
        "DELETE FROM privacy_approvals WHERE member_id=$1 AND review_id=$2",
        [owner, changed],
      );
  }
  await db.query(
    "UPDATE privacy_visibility SET version=version+1,incognito=$2 WHERE member_id=$1",
    [owner, "incognito" in input ? input.incognito : current.incognito],
  );
  // Invalidate release forms that predate the hold or approval. Even
  // fresh disclosure permission is not an intent or a staff decision.
  await db.query(
    `UPDATE pair_reviews SET version=version+1 WHERE $1 IN(a,b)
      AND state='waiting' AND ($2::uuid IS NULL OR id=$2)`,
    [owner, changed],
  );
  await reconcile(ctx);
}

export async function visibilityRoute(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
): Promise<Visibility> {
  if (
    method === "POST" &&
    (path === "me/privacy/visibility" || path === "me/privacy/approve")
  ) {
    if (!ctx.replay) await change(ctx, path, body);
  } else if (method !== "GET" || path !== "me/privacy/visibility")
    fail("NOT_FOUND", 404);
  const current = await policy(ctx);
  const pending = await previews(ctx, current);
  const { rows } = await ctx.db.query<{
    receipt: string;
    delivered_at: Date;
    audience: "member" | "reviewer";
    photos: number;
    items: string[];
  }>(
    `SELECT receipt,delivered_at,audience,photos,items FROM privacy_disclosures
     WHERE member_id=$1 ORDER BY delivered_at DESC,id DESC`,
    [ctx.owner],
  );
  return {
    incognito: current.incognito,
    version: current.version,
    pending: pending.map((p) => p.display),
    history: rows.map((row) => ({
      ...row,
      delivered_at: row.delivered_at.toISOString(),
    })),
  };
}
