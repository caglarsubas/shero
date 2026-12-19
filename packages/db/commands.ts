import { ZodError } from "zod";
import { keyInput } from "../contracts/account";
import { digest } from "../providers/local";
import { accountRoute, getSetup, readiness } from "./account";
import { type Ctx, context, fail, transaction } from "./core";
import { interviewRoute } from "./interview";
import { setupRoute } from "./setup";
import { reportRoute } from "./report";

async function project(
  ctx: Ctx,
  role: string,
  method: string,
  path: string,
  body: unknown,
) {
  if (role !== "member") {
    if (role !== "reviewer" || method !== "GET" || path !== "reviews")
      fail("ACCESS_DENIED", 403);
    await ctx.db.query("SET LOCAL ROLE shero_wait_reader");
    const { rows } = await ctx.db.query(
      `SELECT actor,floor(extract(epoch FROM ($1::timestamptz-waiting_since))/86400)::int AS days
        FROM wait_queue WHERE waiting_since <= $1::timestamptz - interval '14 days'`,
      [ctx.now],
    );
    return { waits: rows.map(({ actor, days }) => ({ actor, days })) };
  }
  if (path === "reviews") fail("ACCESS_DENIED", 403);
  const setup = await getSetup(ctx);
  if (
    setup.deleted &&
    !["GET me/setup", "POST safety/reports", "DELETE me"].includes(
      `${method} ${path}`,
    )
  )
    fail("ACCOUNT_CLOSED", 403);
  if (
    ["me/photos", "me/values", "me/verification", "me/communities"].includes(
      path,
    )
  ) {
    if (!setup.can_interview) fail("SETUP_REQUIRED", 403);
    return setupRoute(ctx, method, path, body);
  }
  if (/^(interviews|me\/(profile|permissions|edits|report))(\/|$)/.test(path)) {
    if (!setup.can_interview) fail("SETUP_REQUIRED", 403);
    if (path.startsWith("me/report"))
      return reportRoute(ctx, method, path, body);
    return interviewRoute(ctx, method, path, body);
  }
  return accountRoute(ctx, method, path, body);
}

export async function execute(
  owner: string,
  method: string,
  path: string,
  body: unknown,
  key?: string,
  sessionHash?: string,
) {
  try {
    return await transaction(async (db) => {
      const ctx = await context(db, owner);
      if (
        sessionHash &&
        !(
          await db.query(
            "SELECT 1 FROM sessions WHERE member_id=$1 AND token_hash=$2 AND expires_at>clock_timestamp() FOR SHARE",
            [owner, sessionHash],
          )
        ).rowCount
      )
        fail("LOGIN_REQUIRED", 401);
      const {
        rows: [{ role }],
      } = await db.query("SELECT role FROM members WHERE id=$1", [owner]);
      const write = method !== "GET";
      const identity = [owner, method, path, key];
      const fingerprint = digest(JSON.stringify(body));
      let status = 200;
      if (write) {
        keyInput.parse(key);
        const {
          rows: [prior],
        } = await db.query(
          "SELECT fingerprint,status,reference FROM command_receipts WHERE member_id=$1 AND method=$2 AND path=$3 AND key=$4",
          identity,
        );
        if (prior) {
          if (prior.fingerprint !== fingerprint) fail("KEY_REUSED", 409);
          ctx.replay = { reference: prior.reference };
          status = prior.status;
        } else if (path === "me/report/retry") status = 202;
        else if (
          path === "interviews" ||
          /\/(turns|preview)$/.test(path) ||
          path === "help" ||
          path === "safety/reports" ||
          (path === "me/photos" &&
            body &&
            typeof body === "object" &&
            "action" in body &&
            body.action === "add") ||
          path === "waitlist"
        )
          status = 201;
      }
      const data = await project(ctx, role, method, path, body);
      if (write && !ctx.replay) {
        // A lost requirement or verification ends a wait. Restoring it later
        // must not put someone back in search without a new decision.
        if (
          /^me\/(photos|verification|profile|edits|permissions)(\/|$)/.test(
            path,
          ) &&
          (
            await db.query("SELECT 1 FROM readiness WHERE member_id=$1", [
              owner,
            ])
          ).rowCount &&
          !(await readiness(ctx)).eligible
        )
          await db.query("DELETE FROM readiness WHERE member_id=$1", [owner]);
        const ids = data as {
          id?: string;
          edit_id?: string;
          ticket_id?: string;
        } | null;
        await db.query(
          `INSERT INTO command_receipts(member_id,method,path,key,fingerprint,status,reference,occurred_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            ...identity,
            fingerprint,
            status,
            ids?.edit_id ?? ids?.id ?? ids?.ticket_id ?? null,
            ctx.now,
          ],
        );
      }
      return { status, data };
    });
  } catch (error) {
    if (error instanceof ZodError) fail("INVALID_FIELDS");
    throw error;
  }
}
