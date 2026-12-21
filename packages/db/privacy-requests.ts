import { z } from "zod";
import type {
  PrivacyQueue,
  PrivacyRequest,
} from "../contracts/privacy-requests";
import { type Ctx, fail } from "./core";

const create = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("access"), topic: z.literal("records") }),
  z.strictObject({
    kind: z.literal("correction"),
    topic: z.enum(["profile", "contact"]),
  }),
]);
const update = z.strictObject({
  id: z.uuid(),
  expected_revision: z.int().positive(),
  action: z.enum(["review", "resolve"]),
});

// All receipts are re-projected for the caller. A lost reply cannot reopen
// a resolved request or give an existing case a later response target.
export async function privacyRequests(
  ctx: Ctx,
  method: string,
  body: unknown,
  staff: boolean,
): Promise<PrivacyQueue> {
  const { db, owner, now, replay } = ctx;
  if (method === "POST") {
    if (staff) {
      const { id, expected_revision, action } = update.parse(body);
      if (!replay) {
        const review = action === "review";
        if (expected_revision !== (review ? 1 : 2)) fail("STALE", 409);
        const result = await db.query(
          `UPDATE privacy_requests SET revision=revision+1,
       ${
         review
           ? "reviewed_at=$3, reviewed_by=$4"
           : `resolved_at=$3, resolved_by=$4,
       resolution=CASE topic WHEN 'records' THEN 'download_copy'
        WHEN 'profile' THEN 'review_details' ELSE 'verify_contact' END`
       }
       WHERE id=$1 AND revision=$2`,
          [id, expected_revision, now, owner],
        );
        if (!result.rowCount) fail("STALE", 409);
      }
    } else {
      const { kind, topic } = create.parse(body);
      if (!replay) {
        // Seven days is a rehearsal target, independent of staffing or locale.
        await db.query(
          `INSERT INTO privacy_requests(member_id,kind,topic,requested_at,due_at)
      VALUES($1,$2,$3,$4,$4::timestamptz+interval '168 hours')
      ON CONFLICT(member_id,topic) WHERE resolved_at IS NULL DO NOTHING`,
          [owner, kind, topic, now],
        );
      }
    }
  } else if (method !== "GET") fail("NOT_FOUND", 404);

  const { rows } = await db.query<PrivacyRequest>(
    `SELECT id,kind,topic,revision,
  CASE revision WHEN 1 THEN 'received' WHEN 2 THEN 'reviewing' ELSE 'resolved' END AS status,
  requested_at,due_at,resolved_at,resolution,(resolved_at IS NULL AND due_at<=$1) AS overdue
  FROM privacy_requests ${staff ? "WHERE resolved_at IS NULL ORDER BY due_at,id LIMIT 25" : "WHERE member_id=$2 ORDER BY resolved_at IS NULL DESC,requested_at DESC,id LIMIT 50"}`,
    staff ? [now] : [now, owner],
  );
  return {
    requests: rows.map((row) => ({
      ...row,
      requested_at: new Date(row.requested_at).toISOString(),
      due_at: new Date(row.due_at).toISOString(),
      resolved_at: row.resolved_at && new Date(row.resolved_at).toISOString(),
    })),
  };
}
