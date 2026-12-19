import { changeVenue, type VenuePreference } from "../contracts/venue";
import { type Ctx, fail } from "./core";

// Manage a previously approved preference independently of a past partner.
// This endpoint cannot create a preference from an unreviewed impression.
export async function venueRoute(
  ctx: Ctx,
  method: string,
  body: unknown,
): Promise<VenuePreference> {
  if (method !== "GET" && method !== "POST") fail("NOT_FOUND", 404);
  const { db, owner } = ctx;
  const {
    rows: [current],
  } = await db.query<VenuePreference>(
    "SELECT quiet,revision FROM venue_preferences WHERE member_id=$1 FOR UPDATE",
    [owner],
  );
  if (method === "GET" || ctx.replay)
    return current ?? { revision: 0, quiet: null };
  const input = changeVenue.parse(body);
  if (!current?.quiet || current.revision !== input.expected_revision)
    fail("STALE", 409);
  if (current.quiet === input.quiet) return current;
  if (input.quiet === null) {
    await db.query(
      `UPDATE outcomes SET revision=revision+1,impression=NULL,suggestion=NULL
      WHERE member_id=$1 AND connection_id=(SELECT source_id FROM venue_preferences WHERE member_id=$1)`,
      [owner],
    );
  }
  const {
    rows: [updated],
  } = await db.query<VenuePreference>(
    `UPDATE venue_preferences SET revision=revision+1,quiet=$2,
       source_id=CASE WHEN $2::text IS NULL THEN NULL ELSE source_id END
     WHERE member_id=$1 RETURNING quiet,revision`,
    [owner, input.quiet],
  );
  return updated;
}
