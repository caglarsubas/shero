import { projectPortrait } from "../domain/interview";
import { essentialFields as required } from "../contracts/interview";
import { fittingChoices, searchConflicts } from "../domain/candidates";
import type { CandidateSettings } from "../contracts/candidates";
import { requireBudget } from "./costs";
import { serviceOpen, requireAdmission } from "./operations";
import {
  consentInput,
  invitationInput,
  waitInput,
  ticketInput,
  readinessInput,
  pauseChoicesInput,
  resumeInput,
  nothing,
} from "../contracts/account";
import { access, searchState } from "../domain/account";
import { digest } from "../providers/local";
import { micEnabled } from "../providers/mic-mode";
import { offlineAvailable } from "../providers/fixture-speech";
import { type Ctx, fail, grant } from "./core";
import { controls, block, reportSafety, closeAccount } from "./controls";
import { setupChecks, revokeSetup, verificationStage } from "./setup";
import { stopVoice } from "./voice";
import { silenceMeetings } from "./meetings";
import { introduction, reconcile } from "./proposals";
import { getInterview, getProfile } from "./interview";
import { getReport, invalidateReport } from "./report";

export async function getSetup({ owner, db }: Ctx) {
  const {
    rows: [row],
  } = await db.query(
    `SELECT m.actor,m.paused,m.suspended,safety_hold(m.id) AS safety_hold,
    EXISTS(SELECT FROM safety_cases c JOIN safety_findings f ON f.case_id=c.id WHERE c.reported_id=m.id) AS has_actions,
    m.deleted_at IS NOT NULL AS deleted,i.via_link,a.account_control,a.adult,a.area,
    i.redeemed_at IS NOT NULL AS invited,coalesce(i.capacity,false) AS capacity,
    EXISTS(SELECT 1 FROM waitlist w WHERE w.member_id=m.id) AS waitlisted,
    EXISTS(SELECT 1 FROM permissions p WHERE p.member_id=m.id AND p.purpose='reminders' AND p.subject='') AS alerts_decided,
    ARRAY(SELECT purpose FROM permissions p WHERE p.member_id=m.id AND allowed AND subject='') AS grants
    FROM members m LEFT JOIN admissions a ON a.member_id=m.id LEFT JOIN invitations i ON i.member_id=m.id WHERE m.id=$1`,
    [owner],
  );
  if (!row) fail("NOT_MEMBER", 403);
  const processing: boolean = row.grants.includes("processing");
  return {
    actor: row.actor as string,
    ...(row.has_actions && !row.deleted
      ? {
          has_actions: true,
          safety_hold: row.safety_hold as
            null | "restrict" | "suspend" | "close",
        }
      : {}),
    paused: row.paused as boolean,
    account_control: Boolean(row.account_control),
    from_link: Boolean(row.via_link),
    deleted: Boolean(row.deleted),
    voice: row.grants.includes("voice") as boolean,
    alerts: row.grants.includes("reminders") as boolean,
    alerts_decided: Boolean(row.alerts_decided),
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

export async function ownSettings({
  db,
  owner,
  now,
}: Ctx): Promise<CandidateSettings> {
  const { rows } = await db.query<CandidateSettings>(
    `SELECT p.profile_revision,CASE WHEN g.allowed AND g.decided_at BETWEEN c.confirmed_at AND $2
       THEN jsonb_strip_nulls(to_jsonb(c)-'member_id'-'confirmed_at') END AS settings
     FROM profiles p JOIN interviews i USING(member_id)
     LEFT JOIN candidate_settings c USING(member_id)
     LEFT JOIN permissions g ON g.member_id=p.member_id AND g.subject='' AND g.purpose='candidate_matching'
     WHERE p.member_id=$1 AND i.status='finished'`,
    [owner, now],
  );
  return rows[0] ?? fail("REVIEW_FIRST", 409);
}

export async function readiness(ctx: Ctx) {
  const checks = await setupChecks(ctx);
  const { review, profile_revision } = await getProfile(ctx);
  const fact = (field: (typeof required)[number]) =>
    review.facts.find((f) => f.field === field);
  function status(
    field: (typeof required)[number],
  ): "needed" | "clarify" | "restricted" | "confirm" | "approved" | "private" {
    const entry = fact(field);
    if (!entry) return "needed";
    if (entry.uncertain) return "clarify";
    if (!entry.can_match) return "restricted";
    if (!entry.confirmed) return "confirm";
    return entry.use_for_matching ? "approved" : "private";
  }
  const essentials = {
    relationship_intent: status("relationship_intent"),
    availability: status("availability"),
    travel_limit: status("travel_limit"),
  };
  const missing = required.filter((field) => essentials[field] !== "approved");
  const approved = {
    availability:
      essentials.availability === "approved"
        ? fact("availability")?.value
        : undefined,
    travel_limit:
      essentials.travel_limit === "approved"
        ? fact("travel_limit")?.value
        : undefined,
  };
  const { settings } = await ownSettings(ctx);
  const conflicts = searchConflicts(settings, approved, ctx.now);
  // The owner projection already hides expired sources. Like the candidate
  // pool, account for every stored firm answer until cleanup ends the wait.
  const approvedRequirements = review.facts
    .filter(
      (f) =>
        f.strength === "requirement" &&
        f.confirmed &&
        f.can_match &&
        f.use_for_matching,
    )
    .map((f) => f.fact_id);
  const heldRequirement = Boolean(
    (
      await ctx.db.query(
        `SELECT FROM facts WHERE member_id=$1 AND strength='requirement'
         AND id<>ALL($2::uuid[]) LIMIT 1`,
        [ctx.owner, approvedRequirements],
      )
    ).rowCount,
  );
  const eligible =
    checks.complete && !missing.length && !conflicts.length && !heldRequirement;
  const intent =
    essentials.relationship_intent === "approved"
      ? (fact("relationship_intent")?.value ?? null)
      : null;
  // Bind Home to this owner, search cycle and DC day. The profile revision
  // covers photos, grants and preferences. Include current evidence too, as
  // sources may expire before the worker has bumped the profile revision.
  const cycle =
    eligible &&
    (
      await ctx.db.query<{
        readiness_revision: string;
        needs_requirement_review: boolean;
        day: string;
        current: Date | null;
      }>(
        `SELECT readiness_revision, (SELECT reconfirmed_at FROM readiness WHERE member_id=$1) AS current,
      (SELECT needs_requirement_review FROM profiles WHERE member_id=$1) AS needs_requirement_review,
      ($2::timestamptz AT TIME ZONE 'America/New_York')::date::text AS day
     FROM members WHERE id=$1 AND NOT paused AND safety_hold(id) IS NULL
     AND NOT EXISTS (SELECT FROM member_slots WHERE member_id=$1)
     AND ($3 OR (actor='J' AND EXISTS (SELECT FROM readiness WHERE member_id=$1)))`,
        [ctx.owner, ctx.now, !!settings],
      )
    ).rows[0];
  const fit = settings ? fittingChoices(settings, approved, ctx.now) : null;
  const confirmation = cycle
    ? {
        revision: digest(
          JSON.stringify([
            ctx.owner,
            cycle.readiness_revision,
            cycle.needs_requirement_review,
            cycle.day,
            cycle.current,
            profile_revision,
            settings,
            fit,
            review.facts
              .filter((f) => f.use_for_matching || f.share_allowed)
              .map((f) => f.fact_id)
              .sort(),
          ]),
        ),
        // A common reason requires the same fact to have both grants.
        // Search never implies permission to explain an introduction.
        needs_requirement_review: cycle.needs_requirement_review,
        has_reason_wording:
          projectPortrait(
            review.facts.filter((f) => f.can_match && f.use_for_matching),
          ).length > 0,
        travel_limit: approved.travel_limit,
        fit,
        windows_through: settings?.windows_through,
      }
    : null;
  return {
    checks,
    verification: await verificationStage(ctx, checks),
    essentials,
    has_settings: !!settings,
    conflicts,
    held_requirement: heldRequirement,
    missing,
    intent,
    availability: approved.availability ?? null,
    eligible,
    confirmation,
  };
}

// Only the member's private Home can show this optional note. A check-in
// stays on that page for one DC calendar week. No outbox job, alert or
// inferred outcome. Revoking access or reaching the boundary hides it.
async function pauseChoices({ db, owner, now }: Ctx) {
  const {
    rows: [row],
  } = await db.query<{
    revision: string;
    seeing_someone: boolean;
    day: string | null;
    due: boolean;
  }>(
    `
    WITH pause_window AS (
      SELECT p.revision,p.seeing_someone,
        ($2::timestamptz AT TIME ZONE 'America/New_York')::date AS today,
        ((g.decided_at AT TIME ZONE 'America/New_York')+interval '3 months')::date AS first_day
      FROM private_pauses p LEFT JOIN permissions g ON g.member_id=p.member_id
        AND g.purpose='pause_check_in' AND g.subject='' AND g.allowed
        AND g.decided_at=p.requested_at AND g.decided_at<=$2
      WHERE p.member_id=$1
    )
    SELECT revision,seeing_someone,
      CASE WHEN today<first_day+7 THEN to_char(first_day,'YYYY-MM-DD') END AS day,
      today>=first_day AS due FROM pause_window`,
    [owner, now],
  );
  if (!row) return null;
  const check_in = row.day ? { day: row.day, due: row.due } : null;
  return {
    revision: digest(JSON.stringify([row.revision, check_in])),
    seeing_someone: row.seeing_someone,
    check_in,
  };
}

async function clearPause(ctx: Ctx, returning: boolean) {
  const { db, owner } = ctx;
  if (
    (
      await db.query(
        "SELECT FROM permissions WHERE member_id=$1 AND purpose='pause_check_in' AND subject='' AND allowed",
        [owner],
      )
    ).rowCount
  )
    await grant(ctx, "pause_check_in", false);
  await db.query(
    returning
      ? "DELETE FROM private_pauses WHERE member_id=$1"
      : "UPDATE private_pauses SET seeing_someone=false,requested_at=NULL,revision=gen_random_uuid() WHERE member_id=$1",
    [owner],
  );
}

export async function home(ctx: Ctx) {
  const setup = await getSetup(ctx);
  const current = setup.can_interview
    ? await introduction(ctx)
    : { requests: [], proposal: null };
  const interview = setup.can_interview ? await getInterview(ctx) : null;
  const gate = interview?.status === "finished" ? await readiness(ctx) : null;
  return {
    setup,
    gate,
    pause_choices: setup.paused && gate ? await pauseChoices(ctx) : null,
    interview,
    introduction: current,
    candidate_settings: !!gate?.has_settings,
    ...(await searchProjection(ctx, setup, gate, !!current.proposal)),
    report:
      setup.can_interview && ctx.reportAllowed
        ? await getReport(ctx, true)
        : null,
  };
}

// Shared with Ask. Reading search status must not open a proposal,
// create a delivery receipt, or load a private report.
export async function searchProjection(
  ctx: Ctx,
  setup: Awaited<ReturnType<typeof getSetup>>,
  gate: Awaited<ReturnType<typeof readiness>> | null,
  hasProposal: boolean,
) {
  const hasSettings = !!gate?.has_settings;
  const {
    rows: [waiting],
  } = await ctx.db.query<{
    reconfirmed_at: Date | null;
    waiting_since: Date;
    next_review_at: Date | null;
    wait_reviewed_at: Date | null;
    expires_at: Date | null;
    due_at: Date | null;
    staffed: boolean;
  }>(
    `SELECT reconfirmed_at,waiting_since,next_review_at,wait_reviewed_at,
       reconfirmed_at+interval '168 hours' AS expires_at,
       coalesce(next_review_at, wait_reviewed_at + interval '168 hours') AS due_at,
       EXISTS(SELECT FROM review_batches b JOIN members m ON m.id=b.staffed_by
         JOIN staff_terms t ON t.staff_id=m.id AND t.assigned_role=m.role
         WHERE b.current_batch AND b.enabled AND NOT m.suspended AND m.deleted_at IS NULL
          AND m.role='reviewer' AND t.expires_at>ops_now()
          AND (next_review_at IS NULL OR
            ((next_review_at AT TIME ZONE 'America/New_York')::date+1)::timestamp AT TIME ZONE 'America/New_York' <= t.expires_at)
          AND (wait_reviewer IS NULL OR wait_reviewer=b.staffed_by)) AS staffed
     FROM readiness WHERE member_id=$1`,
    [ctx.owner],
  );
  const service_open = await serviceOpen(ctx.db);
  const search = searchState(
    ctx.now,
    setup.paused,
    !!gate?.eligible,
    gate?.eligible && (hasSettings || setup.actor === "J")
      ? waiting
      : undefined,
  );
  const looking = search.search === "looking" && !hasProposal;
  return {
    service_open,
    ...search,
    next_review_at:
      looking && service_open && waiting?.staffed
        ? search.next_review_at
        : null,
    pending_review_at:
      looking &&
      waiting.wait_reviewed_at &&
      waiting.next_review_at &&
      waiting.next_review_at <= ctx.now
        ? waiting.next_review_at.toISOString()
        : null,
    wait_reviewed_at:
      search.waiting_fixture && !setup.paused
        ? (waiting.wait_reviewed_at?.toISOString() ?? null)
        : null,
    readiness_expires_at: looking
      ? (waiting.expires_at?.toISOString() ?? null)
      : null,
    escalated:
      looking &&
      search.escalated &&
      (!waiting.wait_reviewed_at ||
        (!!waiting.due_at && waiting.due_at <= ctx.now)),
  };
}

// Permanently clear a pending reminder too. Restoring consent or returning
// from a pause must never release an old notification.
async function silenceContact(ctx: Ctx) {
  await ctx.db.query(
    "UPDATE messages SET alert=false WHERE recipient_id=$1 AND alert",
    [ctx.owner],
  );
  await silenceMeetings(ctx.db, ctx.owner);
}

// Bind a capture to this exact permission version, including across revoke and renew.
export async function voiceGrant({ owner, db }: Ctx) {
  const grant = await db.query(
    "SELECT p.xmin::text AS version FROM permissions p JOIN members m ON m.id=p.member_id WHERE p.member_id=$1 AND m.role='member' AND NOT m.suspended AND m.deleted_at IS NULL AND p.purpose='voice' AND p.subject='' AND p.allowed",
    [owner],
  );
  if (!grant.rowCount) fail("VOICE_PERMISSION_REQUIRED", 403);
  return digest(owner + " voice " + grant.rows[0].version);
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
    case "GET me/controls":
      return controls(ctx);
    case "POST safety/reports":
      return reportSafety(ctx, body);
    case "POST blocks":
      if (!before.can_interview) fail("SETUP_REQUIRED", 403);
      return block(ctx, body);
    case "DELETE me":
      if (!ctx.replay) await reconcile(ctx, true);
      return closeAccount(ctx, body, before.actor, before.deleted);
    case "GET me/setup":
      return {
        ...before,
        service_open: await serviceOpen(db),
        ...(micEnabled() && { mic_rehearsal: true }),
        ...(offlineAvailable() &&
          before.voice &&
          before.can_interview &&
          !before.safety_hold &&
          (micEnabled()
            ? { mic_grant: await voiceGrant(ctx) }
            : { offline_clips: true })),
      };
    case "GET me/home":
      return home(ctx);
    case "POST invitations/redeem": {
      const { code, via_link } = invitationInput.parse(body);
      if (!replay) {
        await requireAdmission(ctx);
        await requireBudget(ctx);
      }
      if (
        !replay &&
        !(
          await db.query(
            `UPDATE invitations SET redeemed_at=$3,via_link=$4
        WHERE member_id=$1 AND code_hash=$2 AND redeemed_at IS NULL`,
            [owner, digest(code), now, !!via_link],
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
      // Coverage may have changed since the invitation was redeemed.
      // Existing members keep control of their data during a stop.
      if (processing && !before.processing) await requireAdmission(ctx);
      if (input.processing !== undefined || processing !== before.processing)
        await grant(ctx, "processing", processing);
      if (input.research !== undefined || (!processing && before.research))
        await grant(ctx, "research", processing && !!input.research);
      if ((input.voice || input.alerts) && !processing)
        fail("PROCESSING_REQUIRED", 403);
      for (const [field, purpose] of [
        ["voice", "voice"],
        ["alerts", "reminders"],
      ] as const) {
        const allowed = processing && (input[field] ?? before[field]);
        if (input[field] !== undefined || allowed !== before[field])
          await grant(ctx, purpose, allowed);
        if (before[field] && !allowed) {
          if (field === "voice") await stopVoice(ctx);
          else {
            await silenceContact(ctx);
            await db.query("DELETE FROM local_inbox WHERE member_id=$1", [
              owner,
            ]);
            await db.query(
              "UPDATE proposal_deliveries SET alert=false WHERE card_id IN (SELECT id FROM proposal_cards WHERE member_id=$1)",
              [owner],
            );
          }
        }
      }
      if (input.report === true && !processing)
        fail("PROCESSING_REQUIRED", 403);
      const report = processing && (input.report ?? before.report);
      if (input.report !== undefined || report !== before.report)
        await grant(ctx, "report", report);
      if (!report && before.report) await invalidateReport(ctx, false);
      if (!processing && before.processing) {
        if (!before.alerts) await silenceContact(ctx);
        if (before.paused) await clearPause(ctx, false);
        await db.query(
          `UPDATE outcomes SET revision=revision+1,second_attendance=NULL,
           second_met_on=NULL,second_answered_at=NULL
           WHERE member_id=$1 AND second_attendance IS NOT NULL`,
          [owner],
        );
        if (
          (
            await db.query(
              "DELETE FROM candidate_settings WHERE member_id=$1",
              [owner],
            )
          ).rowCount
        )
          await grant(ctx, "candidate_matching", false);
        await revokeSetup(ctx);
        const { rows } = await db.query(
          "SELECT subject,purpose FROM permissions WHERE member_id=$1 AND purpose IN ('matching','sharing') AND allowed",
          [owner],
        );
        for (const row of rows)
          await grant(ctx, row.purpose, false, row.subject);
        await db.query(
          "UPDATE facts SET use_for_matching=false,approved_wording=NULL WHERE member_id=$1",
          [owner],
        );
        await db.query(
          "UPDATE profiles SET profile_revision=profile_revision+1 WHERE member_id=$1",
          [owner],
        );
        await db.query("DELETE FROM readiness WHERE member_id=$1", [owner]);
      }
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
      nothing.parse(body);
      if (!replay && !before.paused) {
        await db.query(
          "UPDATE members SET paused=true,readiness_revision=gen_random_uuid() WHERE id=$1",
          [owner],
        );
        await db.query("INSERT INTO private_pauses(member_id) VALUES ($1)", [
          owner,
        ]);
        await stopVoice(ctx);
        await silenceContact(ctx);
        await db.query(
          "UPDATE readiness SET reconfirmed_at=NULL WHERE member_id=$1",
          [owner],
        );
      }
      return home(ctx);
    case "POST me/pause/choices": {
      const input = pauseChoicesInput.parse(body);
      if (
        !before.can_interview ||
        (await getInterview(ctx))?.status !== "finished"
      )
        fail("SETUP_REQUIRED", 403);
      if (replay) return home(ctx);
      const current = before.paused && (await pauseChoices(ctx));
      if (!current || current.revision !== input.expected_revision)
        fail("STALE", 409);
      const schedule = input.check_in && !current.check_in;
      if (schedule || (!input.check_in && current.check_in))
        await grant(ctx, "pause_check_in", input.check_in);
      await db.query(
        `UPDATE private_pauses SET revision=gen_random_uuid(),seeing_someone=$2,
           requested_at=CASE WHEN NOT $3 THEN NULL WHEN $4 THEN $5 ELSE requested_at END
         WHERE member_id=$1`,
        [owner, input.seeing_someone, input.check_in, schedule, now],
      );
      return home(ctx);
    }
    case "POST me/resume": {
      const input = resumeInput.parse(body);
      if (!replay) {
        const current = await pauseChoices(ctx);
        // Plain pauses from older clients can still return. A tab which
        // hasn't seen saved choices cannot discard them.
        if (
          (input.expected_revision ||
            current?.seeing_someone ||
            current?.check_in) &&
          input.expected_revision !== current?.revision
        )
          fail("STALE", 409);
        await clearPause(ctx, true);
        await db.query("UPDATE members SET paused=false WHERE id=$1", [owner]);
      }
      return home(ctx);
    }
    case "POST me/readiness": {
      if (
        before.paused ||
        !before.can_interview ||
        (await getInterview(ctx))?.status !== "finished"
      )
        fail("READINESS_REQUIRED", 403);
      const { confirmation } = await readiness(ctx);
      if (!confirmation) fail("READINESS_REQUIRED", 403);
      const input = readinessInput.parse(body);
      if (!replay) {
        if (input.expected_revision !== confirmation.revision)
          fail("STALE", 409);
        if (
          confirmation.needs_requirement_review !==
          !!input.reviewed_expired_requirements
        )
          fail("READINESS_REQUIRED", 403);
        if (confirmation.needs_requirement_review)
          await db.query(
            "UPDATE profiles SET needs_requirement_review=false WHERE member_id=$1",
            [owner],
          );
        await db.query(
          "UPDATE members SET readiness_revision=gen_random_uuid() WHERE id=$1",
          [owner],
        );
        await db.query(
          `INSERT INTO readiness(member_id,waiting_since,reconfirmed_at) VALUES($1,$2,$2)
           ON CONFLICT(member_id) DO UPDATE SET reconfirmed_at=excluded.reconfirmed_at`,
          [owner, now],
        );
      }
      return home(ctx);
    }
    default:
      fail("NOT_FOUND", 404);
  }
  return getSetup(ctx);
}
