import {
  consentInput,
  invitationInput,
  waitInput,
  ticketInput,
  readinessInput,
  nothing,
} from "../contracts/account";
import { access, searchState } from "../domain/account";
import { digest } from "../providers/local";
import { type Ctx, fail, grant } from "./core";
import { getInterview } from "./interview";
import { getReport, invalidateReport } from "./report";

export async function getSetup({ owner, db }: Ctx) {
  const {
    rows: [row],
  } = await db.query(
    `SELECT m.actor,m.paused,m.suspended,a.account_control,a.adult,a.area,
    i.redeemed_at IS NOT NULL AS invited,coalesce(i.capacity,false) AS capacity,
    EXISTS(SELECT 1 FROM waitlist w WHERE w.member_id=m.id) AS waitlisted,
    ARRAY(SELECT purpose FROM permissions p WHERE p.member_id=m.id AND allowed AND subject='') AS grants
    FROM members m JOIN admissions a ON a.member_id=m.id LEFT JOIN invitations i ON i.member_id=m.id WHERE m.id=$1`,
    [owner],
  );
  if (!row) fail("NOT_MEMBER", 403);
  const processing: boolean = row.grants.includes("processing");
  return {
    actor: row.actor as string,
    paused: row.paused as boolean,
    account_control: row.account_control as boolean,
    adult: row.adult as boolean | null,
    area: row.area as string | null,
    invited: row.invited as boolean,
    processing,
    waitlisted: row.waitlisted as boolean,
    research: row.grants.includes("research") as boolean,
    report: row.grants.includes("report") as boolean,
    ...access({ ...row, processing }),
  };
}

export async function home(ctx: Ctx) {
  const setup = await getSetup(ctx);
  const {
    rows: [waiting],
  } = await ctx.db.query(
    `SELECT reconfirmed_at,waiting_since,next_review_at FROM readiness
    WHERE member_id=$1 AND (SELECT count(*) FROM verification_checks WHERE member_id=$1 AND simulated)=3`,
    [ctx.owner],
  );
  return {
    setup,
    ...searchState(ctx.now, setup.paused, setup.can_interview, waiting),
    interview: setup.can_interview ? await getInterview(ctx) : null,
    report:
      setup.can_interview && ctx.reportAllowed ? await getReport(ctx) : null,
  };
}

export async function accountRoute(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
) {
  const { db, owner, replay, now } = ctx;
  const before = await getSetup(ctx);
  switch (`${method} ${path}`) {
    case "GET me/setup":
      return before;
    case "GET me/home":
      return home(ctx);
    case "POST invitations/redeem": {
      const { code } = invitationInput.parse(body);
      if (
        !replay &&
        !(
          await db.query(
            `UPDATE invitations SET redeemed_at=$3
        WHERE member_id=$1 AND code_hash=$2 AND redeemed_at IS NULL`,
            [owner, digest(code), now],
          )
        ).rowCount
      )
        fail("INVITE_UNAVAILABLE", 409);
      break;
    }
    case "POST me/consents": {
      const input = consentInput.parse(body);
      if (replay) return before;
      // An underage decision may not be reversed by editing the client.
      if (before.adult === false && input.adult === true)
        fail("AGE_REVIEW_REQUIRED", 403);
      await db.query(
        `UPDATE admissions SET account_control=coalesce($2,account_control),
        area=coalesce($3,area),adult=coalesce($4,adult) WHERE member_id=$1`,
        [owner, input.account_control, input.area, input.adult],
      );
      const eligible =
        (input.adult ?? before.adult) &&
        (input.area ?? before.area) === "dc" &&
        (input.account_control ?? before.account_control) &&
        before.admitted;
      const processing = !!eligible && (input.processing ?? before.processing);
      if (input.processing !== undefined || processing !== before.processing)
        await grant(ctx, "processing", processing);
      if (input.research !== undefined || (!processing && before.research))
        await grant(ctx, "research", processing && !!input.research);
      if (input.report === true && !processing)
        fail("PROCESSING_REQUIRED", 403);
      const report = processing && (input.report ?? before.report);
      if (input.report !== undefined || report !== before.report)
        await grant(ctx, "report", report);
      if (!report && before.report) await invalidateReport(ctx, false);
      if (!processing && before.processing)
        await db.query(
          "UPDATE readiness SET reconfirmed_at=NULL WHERE member_id=$1",
          [owner],
        );
      if (input.adult === false || processing)
        await db.query("DELETE FROM waitlist WHERE member_id=$1", [owner]);
      break;
    }
    case "POST waitlist":
      waitInput.parse(body);
      if (!before.can_waitlist) fail("WAITLIST_UNAVAILABLE", 403);
      if (!replay)
        await db.query(
          "INSERT INTO waitlist (member_id,requested_at) VALUES ($1,$2) ON CONFLICT DO NOTHING",
          [owner, now],
        );
      break;
    case "POST help": {
      const { category } = ticketInput.parse(body);
      if (replay) return { ticket_id: replay.reference };
      const result = await db.query(
        "INSERT INTO help_tickets(member_id,category,created_at) VALUES ($1,$2,$3) RETURNING id",
        [owner, category, now],
      );
      return { ticket_id: result.rows[0].id };
    }
    case "POST me/pause":
    case "POST me/resume":
      nothing.parse(body);
      if (!replay) {
        await db.query("UPDATE members SET paused=$2 WHERE id=$1", [
          owner,
          path === "me/pause",
        ]);
        if (path === "me/pause")
          await db.query(
            "UPDATE readiness SET reconfirmed_at=NULL WHERE member_id=$1",
            [owner],
          );
      }
      return home(ctx);
    case "POST me/readiness":
      readinessInput.parse(body);
      if (before.paused || !before.can_interview || before.actor !== "J")
        fail("FIXTURE_ONLY", 403);
      if (!replay)
        await db.query(
          "UPDATE readiness SET reconfirmed_at=$2 WHERE member_id=$1",
          [owner, now],
        );
      return home(ctx);
    default:
      fail("NOT_FOUND", 404);
  }
  return getSetup(ctx);
}
