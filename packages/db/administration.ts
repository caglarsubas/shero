import {
  administrationInput,
  settingsInput,
  type Administration,
  type AdminCommand,
  type ServiceSettings,
  type StaffActor,
} from "../contracts/administration";
import { type Ctx, fail } from "./core";
import {
  assignReviewer,
  reviewerAssignment,
  invalidateReviewerAccess,
} from "./review-staffing";

const initial: ServiceSettings = {
  opens: 0,
  closes: 24,
  batch_limit: 5,
  reviewer: "reviewer",
  releases: true,
};
function fields(row: ServiceSettings) {
  const { opens, closes, batch_limit, reviewer, releases } = row;
  return settingsInput.parse({
    opens,
    closes,
    batch_limit,
    reviewer,
    releases,
  });
}

async function change(ctx: Ctx, cmd: AdminCommand, previous: ServiceSettings) {
  const { db, owner, now } = ctx;
  const settings = { ...previous };
  let actor: StaffActor | null = null;
  let detail = "";
  switch (cmd.action) {
    case "settings": {
      if (cmd.opens >= cmd.closes) fail("INVALID_FIELDS");
      Object.assign(settings, fields(cmd));
      if (cmd.reviewer !== previous.reviewer)
        await assignReviewer(ctx, cmd.reviewer);
      detail = `DC hours ${cmd.opens}–${cmd.closes} · Pair limit ${cmd.batch_limit} · ${cmd.releases ? "Enabled" : "Paused"} · ${cmd.reviewer === "reviewer" ? "Reviewer 1" : "Reviewer 2"}`;
      break;
    }
    case "rollback": {
      if (cmd.version >= cmd.expected_revision) fail("STALE", 409);
      const row =
        cmd.version === 0
          ? initial
          : (
              await db.query(
                "SELECT * FROM administration_log WHERE version=$1 AND action IN ('settings','rollback')",
                [cmd.version],
              )
            ).rows[0];
      if (!row) fail("NOT_FOUND", 404);
      Object.assign(settings, fields(row), { reviewer: previous.reviewer });
      detail = `Restored hours, limit and feature setting from version ${cmd.version}`;
      break;
    }
    case "access":
    case "shift": {
      actor = cmd.actor;
      const responder = actor === "safety" || actor === "backup";
      const {
        rows: [target],
      } = await db.query(
        `SELECT m.id,t.expires_at FROM members m JOIN staff_terms t ON m.id=t.staff_id
      WHERE m.actor=$1 AND m.role=$2 AND m.role=t.assigned_role AND m.deleted_at IS NULL AND NOT m.suspended
      FOR UPDATE OF m,t`,
        [actor, responder ? "safety" : "reviewer"],
      );
      if (!target) fail("ACCESS_DENIED", 403);
      if (cmd.action === "access") {
        await db.query(
          "UPDATE staff_terms SET expires_at=$2 WHERE staff_id=$1",
          [target.id, new Date(+now + cmd.hours * 3600000)],
        );
        // Removing old sign-in material prevents a later grant from restoring
        // a stale browser or a second-factor approval used on a previous shift.
        await db.query("DELETE FROM session_challenges WHERE member_id=$1", [
          target.id,
        ]);
        await db.query("DELETE FROM sessions WHERE member_id=$1", [target.id]);
        if (!responder) await invalidateReviewerAccess(ctx, actor);
        detail = cmd.hours ? `Access for ${cmd.hours} hours` : "Access revoked";
      } else {
        const from = new Date(cmd.starts_at),
          until = new Date(cmd.ends_at);
        if (
          +from < +now - 300000 ||
          until <= now ||
          until <= from ||
          +until - +from > 86400000 ||
          until > target.expires_at
        )
          fail("INVALID_FIELDS");
        await db.query(
          "UPDATE staff_terms SET starts_at=$2,ends_at=$3 WHERE staff_id=$1",
          [target.id, from, until],
        );
        detail = `${from.toISOString()} – ${until.toISOString()}`;
      }
      if (responder) await db.query("SELECT route_uncovered_cases()");
      break;
    }
  }
  await db.query(
    `INSERT INTO administration_log(version,changed_by,at,action,actor,detail,batch_limit,opens,closes,releases,reviewer)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      cmd.expected_revision + 1,
      owner,
      now,
      cmd.action,
      actor,
      detail,
      settings.batch_limit,
      settings.opens,
      settings.closes,
      settings.releases,
      settings.reviewer,
    ],
  );
}

export async function administration(
  ctx: Ctx,
  method: string,
  body: unknown,
  refresh: () => Promise<boolean>,
): Promise<Administration> {
  const { db, now } = ctx;
  if (method !== "POST" && method !== "GET") fail("NOT_FOUND", 404);
  if (method === "POST" && !ctx.replay) {
    const cmd = administrationInput.parse(body);
    const {
      rows: [current],
    } = await db.query("SELECT * FROM current_settings");
    if (cmd.expected_revision !== current.revision) fail("STALE", 409);
    await change(ctx, cmd, fields(current));
  }
  const service_open = await refresh();
  const {
    rows: [current],
  } = await db.query("SELECT * FROM current_settings");
  const { rows: staff } = await db.query(`SELECT m.actor,
   m.role=t.assigned_role AND NOT m.suspended AND m.deleted_at IS NULL AND t.expires_at>ops_now() AS active,
   t.expires_at,t.starts_at,t.ends_at,EXISTS(SELECT FROM on_duty_responders r WHERE r.id=m.id) AS on_duty,
   (SELECT max(occurred_at) FROM staff_access_log a WHERE a.staff_id=m.id) AS last_access
   FROM staff_terms t JOIN members m ON m.id=t.staff_id
   WHERE m.actor IN ('safety','backup','reviewer','reviewer2') ORDER BY m.id`);
  const { rows: history } =
    await db.query(`SELECT l.*,m.actor AS operator FROM administration_log l
 JOIN members m ON l.changed_by=m.id ORDER BY version DESC LIMIT 50`);
  const {
    rows: [batch],
  } = await db.query("SELECT released FROM review_batches WHERE current_batch");
  return {
    revision: current.revision,
    now: now.toISOString(),
    settings: fields(current),
    service_open,
    released: batch?.released ?? 0,
    assigned: (await reviewerAssignment(db, now)) === current.reviewer,
    staff: staff.map((s) => ({
      ...s,
      expires_at: s.expires_at.toISOString(),
      starts_at: s.starts_at?.toISOString() ?? null,
      ends_at: s.ends_at?.toISOString() ?? null,
      last_access: s.last_access?.toISOString() ?? null,
    })),
    history: [
      ...history.map((s) => ({
        version: s.version,
        at: s.at.toISOString(),
        changed_by: s.operator,
        action: s.action,
        actor: s.actor,
        detail: s.detail,
        settings: fields(s),
      })),
      {
        version: 0,
        at: "",
        changed_by: "System",
        action: "initial",
        actor: null,
        detail: "Initial local settings",
        settings: initial,
      },
    ],
  };
}
