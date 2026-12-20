import {
  type Alignment,
  type Checks,
  type Community,
  type Photo,
  type PhotoSetup,
  communityCommand,
  photoCommand,
  valuesCommand,
  verificationCommand,
  verificationReceipt,
} from "../contracts/setup";
import { approvedWording, checksFor, groupName } from "../domain/setup";
import { simulatedChecks } from "../providers/setup";
import { type Ctx, fail, grant } from "./core";

const group = "dc-walks";

type State = {
  revision: number;
  community_revision: number;
  community_skipped: boolean;
};
async function state({ db, owner }: Ctx): Promise<State> {
  const { rows } = await db.query<State>(
    "SELECT revision,community_revision,community_skipped FROM setup_state WHERE member_id=$1",
    [owner],
  );
  return (
    rows[0] ?? { revision: 0, community_revision: 0, community_skipped: false }
  );
}

// Owner serialization is provided by execute(). Presentation changes also
// invalidate typed previews and any future proposal pinned to this profile.
async function changed(
  { db, owner }: Ctx,
  surface: "photos" | "community" | "values",
  skipped = false,
) {
  await db.query(
    `INSERT INTO setup_state(member_id,revision,community_revision,community_skipped)
   VALUES($1,$2,$3,$4) ON CONFLICT(member_id) DO UPDATE SET
     revision=setup_state.revision+excluded.revision,
     community_revision=setup_state.community_revision+excluded.community_revision,
     community_skipped=CASE WHEN excluded.community_revision>0 THEN excluded.community_skipped ELSE setup_state.community_skipped END`,
    [
      owner,
      Number(surface !== "community"),
      Number(surface === "community"),
      skipped,
    ],
  );
  if (surface !== "values" && !skipped) {
    await db.query(
      "UPDATE profiles SET profile_revision=profile_revision+1 WHERE member_id=$1",
      [owner],
    );
    await db.query("DELETE FROM edit_previews WHERE member_id=$1", [owner]);
  }
}

async function photos({ db, owner, now }: Ctx) {
  const { rows } = await db.query<Photo>(
    `SELECT f.id,f.fixture,f.position=0 AS lead,coalesce(p.allowed,false) AS share_allowed
    FROM member_photos f LEFT JOIN permissions p ON p.member_id=f.member_id AND p.purpose='photo_sharing' AND p.subject=f.id::text
      AND p.decided_at BETWEEN f.added_at AND $2
    WHERE f.member_id=$1 ORDER BY f.position`,
    [owner, now],
  );
  return rows.map(({ id, fixture, lead, share_allowed }) => ({
    id,
    fixture,
    lead,
    share_allowed,
  }));
}

async function currentChecks(ctx: Ctx, owned: Photo[]): Promise<Checks> {
  const { rows } = await ctx.db.query<{ kind: string }>(
    `SELECT kind FROM verification_checks v JOIN permissions p USING(member_id)
   WHERE v.member_id=$1 AND simulated AND p.purpose='verification' AND p.subject='' AND p.allowed AND p.decided_at<=$2`,
    [ctx.owner, ctx.now],
  );
  return checksFor(
    owned,
    rows.map((r) => r.kind),
  );
}

export async function setupChecks(ctx: Ctx): Promise<Checks> {
  return currentChecks(ctx, await photos(ctx));
}

export async function verificationStage(
  { db, owner }: Ctx,
  checks: Checks,
): Promise<PhotoSetup["verification"]> {
  if (checks.photo) return "approved";
  const {
    rows: [attempt],
  } = await db.query(
    "SELECT state,appealed_at FROM verification_attempts WHERE member_id=$1 AND superseded_at IS NULL",
    [owner],
  );
  if (attempt?.state !== "failed_capture") return "not_started";
  return attempt.appealed_at ? "appeal_pending" : "failed_capture";
}

export async function getPhotos(ctx: Ctx): Promise<PhotoSetup> {
  const { db, owner } = ctx;
  if (
    !(
      await db.query(
        "SELECT 1 FROM interviews WHERE member_id=$1 AND status='finished'",
        [owner],
      )
    ).rowCount
  )
    fail("REVIEW_FIRST", 409);
  const owned = await photos(ctx);
  const checks = await currentChecks(ctx, owned);
  const {
    rows: [current],
  } = await db.query<{
    alignment: Alignment;
  }>(
    "SELECT (SELECT alignment FROM private_values WHERE member_id=$1) AS alignment",
    [owner],
  );
  return {
    revision: (await state(ctx)).revision,
    photos: owned,
    checks,
    simulated: true,
    alignment: current.alignment,
    verification: await verificationStage(ctx, checks),
  };
}

async function supersede({ db, owner, now }: Ctx) {
  await db.query(
    "UPDATE verification_attempts SET superseded_at=$2 WHERE member_id=$1 AND superseded_at IS NULL",
    [owner, now],
  );
}

async function mutatePhotos(ctx: Ctx, before: PhotoSetup, input: unknown) {
  const { db, owner, now } = ctx;
  const cmd = photoCommand.parse(input);
  if (cmd.expected_revision !== before.revision) fail("STALE", 409);
  const ids = before.photos.map((p) => p.id);
  if (cmd.action === "add") {
    if (before.photos.some((photo) => photo.fixture === cmd.fixture))
      fail("ALREADY_ADDED", 409);
    // Adding a portrait supersedes the current check. Require a decision
    // about that exact revision. Never gate withdrawal or removal on it.
    if (
      (before.verification === "appeal_pending" ||
        before.verification === "approved") &&
      !cmd.acknowledge_reset
    )
      fail("PHOTO_RESET_REQUIRED", 409);
    await db.query(
      "INSERT INTO member_photos(member_id,fixture,position,added_at) VALUES ($1,$2,$3,$4)",
      [owner, cmd.fixture, ids.length, now],
    );
  } else {
    const index = ids.indexOf(cmd.photo_id);
    if (index < 0) fail("NOT_FOUND", 404);
    if (cmd.action === "share") {
      await grant(ctx, "photo_sharing", cmd.allowed, cmd.photo_id);
    } else {
      ids.splice(index, 1);
      if (cmd.action === "remove") {
        await grant(ctx, "photo_sharing", false, cmd.photo_id);
        await db.query(
          "DELETE FROM member_photos WHERE member_id=$1 AND id=$2",
          [owner, cmd.photo_id],
        );
      } else {
        if (cmd.position > ids.length) fail("INVALID_POSITION");
        ids.splice(cmd.position, 0, cmd.photo_id);
      }
      // A deferred unique constraint allows atomic swaps while preserving
      // exactly one lead, the image at position zero.
      await db.query(
        "UPDATE member_photos SET position=array_position($2::uuid[],id)-1 WHERE member_id=$1",
        [owner, ids],
      );
    }
  }
  if (cmd.action === "add" || cmd.action === "remove") {
    await supersede(ctx);
    await db.query(
      "DELETE FROM verification_checks WHERE member_id=$1 AND kind='photo'",
      [owner],
    );
  }
  if (!(await setupChecks(ctx)).complete)
    await db.query(
      "UPDATE readiness SET reconfirmed_at=NULL WHERE member_id=$1",
      [owner],
    );
  await changed(ctx, "photos");
}

// Server-only callback. It has no corresponding browser endpoint. A duplicate
// or an observation of an obsolete photo set can never change the decision.
export async function acceptVerification(ctx: Ctx, raw: unknown) {
  const { db, owner, now } = ctx;
  const receipt = verificationReceipt.parse(raw);
  const result = await db.query(
    `UPDATE verification_attempts a SET state=$3,decided_at=$4
    WHERE a.member_id=$1 AND a.id=$2 AND a.superseded_at IS NULL AND a.state='pending'
    AND EXISTS(SELECT 1 FROM permissions WHERE member_id=$1 AND purpose='verification' AND subject='' AND allowed)
    AND EXISTS(SELECT 1 FROM member_photos WHERE member_id=$1)`,
    [owner, receipt.receipt_id, receipt.photo, now],
  );
  if (!result.rowCount) return false;
  const kinds = ["account", "adult"];
  if (receipt.photo === "pass") kinds.push("photo");
  await db.query(
    `INSERT INTO verification_checks(member_id,kind) SELECT $1,unnest($2::text[])
   ON CONFLICT(member_id,kind) DO NOTHING`,
    [owner, kinds],
  );
  return true;
}

async function revokeChecks(ctx: Ctx) {
  await grant(ctx, "verification", false);
  await supersede(ctx);
  await ctx.db.query("DELETE FROM verification_checks WHERE member_id=$1", [
    ctx.owner,
  ]);
  await ctx.db.query(
    "UPDATE readiness SET reconfirmed_at=NULL WHERE member_id=$1",
    [ctx.owner],
  );
}

async function verify(ctx: Ctx, before: PhotoSetup, input: unknown) {
  const { db, owner, now } = ctx;
  const cmd = verificationCommand.parse(input);
  if (cmd.expected_revision !== before.revision) fail("STALE", 409);
  if (cmd.action === "withdraw") {
    await revokeChecks(ctx);
  } else if (cmd.action === "appeal") {
    if (before.verification !== "failed_capture")
      fail("APPEAL_UNAVAILABLE", 409);
    await db.query(
      `UPDATE verification_attempts SET appealed_at=$2
      WHERE member_id=$1 AND state='failed_capture' AND superseded_at IS NULL`,
      [owner, now],
    );
  } else {
    if (!before.checks.has_photo) fail("PHOTO_REQUIRED", 409);
    const retry =
      before.verification === "failed_capture" ||
      before.verification === "appeal_pending";
    if (
      before.verification === "approved" ||
      retry !== (cmd.action === "retry")
    )
      fail("STALE", 409);
    await grant(ctx, "verification", true);
    await supersede(ctx);
    const {
      rows: [{ id, attempt }],
    } = await db.query<{ id: string; attempt: number }>(
      `
      INSERT INTO verification_attempts(member_id,attempt,state,requested_at)
        SELECT $1,coalesce(max(attempt),0)+1,'pending',$2 FROM verification_attempts WHERE member_id=$1
        RETURNING id,attempt`,
      [owner, now],
    );
    const {
      rows: [{ actor }],
    } = await db.query<{ actor: string }>(
      "SELECT actor FROM members WHERE id=$1",
      [owner],
    );
    // The in-process adapter creates no document or media object and performs
    // no I/O. A network adapter would require separate dispatch and callback.
    if (!(await acceptVerification(ctx, simulatedChecks(id, actor, attempt))))
      fail("CHECK_UNAVAILABLE", 409);
  }
  await changed(ctx, "photos");
}

async function values(ctx: Ctx, before: PhotoSetup, input: unknown) {
  const { alignment, expected_revision } = valuesCommand.parse(input);
  if (before.revision !== expected_revision) fail("STALE", 409);
  await grant(ctx, "values", alignment !== null);
  if (alignment === null)
    await ctx.db.query("DELETE FROM private_values WHERE member_id=$1", [
      ctx.owner,
    ]);
  else
    await ctx.db.query(
      `INSERT INTO private_values(member_id,alignment,updated_at) VALUES ($1,$2,$3)
  ON CONFLICT(member_id) DO UPDATE SET alignment=excluded.alignment,updated_at=excluded.updated_at`,
      [ctx.owner, alignment, ctx.now],
    );
  await changed(ctx, "values");
}

export async function getCommunity(ctx: Ctx): Promise<Community> {
  const s = await state(ctx);
  const {
    rows: [row],
  } = await ctx.db.query<{ active: boolean; grants: string[] }>(
    `
   SELECT c.revoked_at IS NULL AS active,ARRAY(SELECT purpose FROM permissions
     WHERE member_id=$1 AND subject=$2 AND allowed AND decided_at BETWEEN c.joined_at AND $3) AS grants
     FROM community_claims c WHERE member_id=$1 AND community_id=$2 AND c.joined_at<=$3`,
    [ctx.owner, group, ctx.now],
  );
  const joined =
    row?.active === true && row.grants.includes("community_membership");
  const sharing = joined && row.grants.includes("community_sharing");
  return {
    revision: s.community_revision,
    name: groupName,
    status: joined
      ? "joined"
      : s.community_skipped
        ? "skipped"
        : row
          ? "left"
          : "invited",
    matching: joined && row.grants.includes("community_matching"),
    sharing,
    wording: sharing ? approvedWording : null,
  };
}

async function membership(ctx: Ctx, join: boolean) {
  if (join)
    await ctx.db.query(
      `INSERT INTO community_claims(member_id,community_id,joined_at)
   VALUES($1,$2,$3) ON CONFLICT(member_id,community_id) DO UPDATE SET joined_at=excluded.joined_at,revoked_at=NULL`,
      [ctx.owner, group, ctx.now],
    );
  else
    await ctx.db.query(
      "UPDATE community_claims SET revoked_at=$3 WHERE member_id=$1 AND community_id=$2",
      [ctx.owner, group, ctx.now],
    );
  await grant(ctx, "community_membership", join, group);
  await grant(ctx, "community_matching", false, group);
  await grant(ctx, "community_sharing", false, group);
}

async function community(ctx: Ctx, raw: unknown) {
  const before = await getCommunity(ctx);
  const input = communityCommand.parse(raw);
  if (input.expected_revision !== before.revision) fail("STALE", 409);
  const active = before.status === "joined";
  if (input.action === "join" || input.action === "skip") {
    if (active) fail("ALREADY_JOINED", 409);
    if (input.action === "join") await membership(ctx, true);
  } else {
    if (!active) fail("JOIN_REQUIRED", 409);
    if (input.action === "leave") await membership(ctx, false);
    else if ("allowed" in input)
      await grant(ctx, `community_${input.action}`, input.allowed, group);
  }
  await changed(ctx, "community", input.action === "skip");
  return getCommunity(ctx);
}

export async function setupRoute(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
) {
  // execute() has checked member role, invitation, capacity, DC eligibility
  // and processing. A community action does not require an interview.
  if (path === "me/communities") {
    if (method === "GET" || ctx.replay) return getCommunity(ctx);
    if (method === "POST") return community(ctx, body);
  }
  if (path === "me/photos" && method === "GET") return getPhotos(ctx);
  if (method !== "POST") fail("NOT_FOUND", 404);
  const before = await getPhotos(ctx);
  if (ctx.replay) return before;
  if (path === "me/photos") await mutatePhotos(ctx, before, body);
  else if (path === "me/verification") await verify(ctx, before, body);
  else if (path === "me/values") await values(ctx, before, body);
  else fail("NOT_FOUND", 404);
  return getPhotos(ctx);
}

export async function revokeSetup(ctx: Ctx) {
  await revokeChecks(ctx);
  await ctx.db.query("DELETE FROM private_values WHERE member_id=$1", [
    ctx.owner,
  ]);
  await grant(ctx, "values", false);
  for (const photo of await photos(ctx))
    if (photo.share_allowed) await grant(ctx, "photo_sharing", false, photo.id);
  if ((await getCommunity(ctx)).status === "joined")
    await membership(ctx, false);
  // Processing withdrawal increments the profile revision in accountRoute.
  // Invalidate both sets of setup commands without touching it again.
  await ctx.db.query(
    `INSERT INTO setup_state(member_id,revision,community_revision) VALUES($1,1,1)
     ON CONFLICT(member_id) DO UPDATE SET revision=setup_state.revision+1,
       community_revision=setup_state.community_revision+1`,
    [ctx.owner],
  );
  await ctx.db.query("DELETE FROM edit_previews WHERE member_id=$1", [
    ctx.owner,
  ]);
}

export async function seedWaitingPhoto(ctx: Ctx) {
  const {
    rows: [photo],
  } = await ctx.db.query<{ id: string }>(
    "INSERT INTO member_photos(member_id,fixture,position,added_at) VALUES ($1,'park',0,$2) RETURNING id",
    [ctx.owner, ctx.now],
  );
  await grant(ctx, "photo_sharing", true, photo.id);
  await grant(ctx, "verification", true);
}
