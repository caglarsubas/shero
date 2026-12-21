import { z } from "zod";
import { type Ctx, fail } from "./core";

export type RecoveryQueue = {
  requests: { id: string; requested_at: string }[];
};
const review = z.strictObject({ id: z.uuid() });

// The queue is a local rehearsal of human intake only. A reviewer never
// gets an identity, delivery address, login link or a grant command.
export async function recoveryReview(
  { db, owner, now, replay }: Ctx,
  method: string,
  body: unknown,
): Promise<RecoveryQueue> {
  if (method === "POST") {
    const { id } = review.parse(body);
    if (!replay) {
      const marked = await db.query(
        "UPDATE recovery_reviews SET reviewed_at=$2, reviewer_id=$3 WHERE id=$1 AND reviewed_at IS NULL",
        [id, now, owner],
      );
      if (!marked.rowCount) fail("STALE", 409);
    }
  } else if (method !== "GET") fail("NOT_FOUND", 404);
  const { rows } = await db.query<{ id: string; requested_at: Date }>(
    "SELECT id,requested_at FROM recovery_reviews WHERE reviewed_at IS NULL ORDER BY requested_at,id LIMIT 25",
  );
  return {
    requests: rows.map(({ id, requested_at }) => ({
      id,
      requested_at: requested_at.toISOString(),
    })),
  };
}
