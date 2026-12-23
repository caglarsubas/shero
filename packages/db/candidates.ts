import { isDeepStrictEqual } from "node:util";
import type { PoolClient } from "pg";
import {
  candidateInput,
  genders,
  searchSettings,
  type MeetingChecks,
  type SearchSettings,
  type WindowKey,
} from "../contracts/candidates";
import type { Field, Interview, Preview } from "../contracts/interview";
import { fixtures, type Fixture, type PhotoSetup } from "../contracts/setup";
import type { Candidate, FactReference } from "../domain/candidates";
import {
  permittedWording,
  privateOnly,
  projectMatching,
  uncertain,
  validatedClaim,
  type Topic,
} from "../domain/interview";
import { dcCalendarDay, searchConflicts } from "../domain/candidates";
import { digest } from "../providers/local";
import { accountRoute, ownSettings, readiness } from "./account";
import { config } from "./config";
import { fail, grant, type Ctx } from "./core";
import { getProfile, interviewRoute } from "./interview";
import { setupRoute } from "./setup";

// These three lists are sets of acceptable choices, never priority rankings.
function choices(settings: SearchSettings | null) {
  return (
    settings && {
      ...settings,
      windows_through: settings.windows_through ?? null,
      partners: new Set(settings.partners),
      zones: new Set(settings.zones),
      windows: new Set(settings.windows),
    }
  );
}

// A preview only needs the owner's two active matching grants. Keep the
// unsaved form on device. A source can expire without a profile revision.
async function meetingChecks(ctx: Ctx): Promise<MeetingChecks> {
  const { profile_revision, review } = await getProfile(ctx);
  const matching = projectMatching(review.facts);
  const approved = {
    availability: matching.find((f) => f.field === "availability")?.value,
    travel_limit: matching.find((f) => f.field === "travel_limit")?.value,
  };
  return {
    profile_revision,
    // All available DC windows start and stop on the hour. Never accept
    // a preview from before a possible change of available times.
    revision: digest(
      JSON.stringify([
        ctx.owner,
        profile_revision,
        approved,
        Math.floor(+ctx.now / 3600000),
      ]),
    ),
    checked_at: ctx.now.toISOString(),
    approved,
  };
}

export async function candidateRoute(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
) {
  if (path === "me/candidates/checks" && method === "GET") {
    await ownSettings(ctx);
    return meetingChecks(ctx);
  }
  if (path !== "me/candidates" || !["GET", "POST"].includes(method))
    fail("NOT_FOUND", 404);
  const current = await ownSettings(ctx);
  if (method === "GET" || ctx.replay) return current;
  const input = candidateInput.parse(body);
  if (input.expected_profile_revision !== current.profile_revision)
    fail("STALE", 409);
  if (
    input.expected_checks_revision &&
    input.expected_checks_revision !== (await meetingChecks(ctx)).revision
  )
    fail("STALE", 409);
  const { db, owner, now } = ctx;
  const s = input.settings;
  if (s && current.settings?.windows_through && s.windows_through === undefined)
    fail("STALE", 409);
  if (s?.windows_through && s.windows_through < dcCalendarDay(now))
    fail("INVALID_FIELDS");
  if (isDeepStrictEqual(choices(current.settings), choices(s))) return current;
  if (s) {
    await db.query(
      `INSERT INTO candidate_settings(member_id,gender,partners,age,min_age,max_age,smokes,home_zone,zones,windows,time_zone,confirmed_at,windows_through)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT(member_id) DO UPDATE SET
         gender=excluded.gender,partners=excluded.partners,age=excluded.age,min_age=excluded.min_age,
         max_age=excluded.max_age,smokes=excluded.smokes,home_zone=excluded.home_zone,zones=excluded.zones,
         windows=excluded.windows,time_zone=excluded.time_zone,confirmed_at=excluded.confirmed_at,windows_through=excluded.windows_through`,
      [
        owner,
        s.gender,
        s.partners,
        s.age,
        s.min_age,
        s.max_age,
        s.smokes,
        s.home_zone,
        s.zones,
        s.windows,
        s.time_zone,
        now,
        s.windows_through ?? null,
      ],
    );
  } else {
    await db.query("DELETE FROM candidate_settings WHERE member_id=$1", [
      owner,
    ]);
    await db.query("DELETE FROM readiness WHERE member_id=$1", [owner]);
  }
  await grant(ctx, "candidate_matching", !!s);
  await db.query(
    "UPDATE profiles SET profile_revision=profile_revision+1 WHERE member_id=$1",
    [owner],
  );
  await db.query("DELETE FROM edit_previews WHERE member_id=$1", [owner]);
  return ownSettings(ctx);
}

type ClaimRow = {
  reference: FactReference;
  field: Field;
  value: string;
  source_turn_id: string;
  topic: Topic | null;
  quote: string;
  required: boolean;
  correction_id: string | null;
  matching: boolean;
  wording: string | null;
};
type Row = Pick<
  Candidate,
  "id" | "actor" | "revision" | "waiting_since" | "reconfirmed_at"
> & {
  settings: SearchSettings;
  photos: Fixture[];
  groups: string[];
  claims: ClaimRow[];
  requirements: number;
};

function project(row: Row): Candidate | null {
  const settings = searchSettings.safeParse(row.settings);
  if (!settings.success) return null;
  const joined = row.groups.includes("community_membership");
  const result: Candidate = {
    id: row.id,
    actor: row.actor,
    revision: row.revision,
    waiting_since: row.waiting_since,
    reconfirmed_at: row.reconfirmed_at,
    settings: settings.data,
    facts: {},
    references: {},
    presentation: {
      actor: row.actor,
      photos: row.photos,
      approved: [],
      community_allowed: joined && row.groups.includes("community_sharing"),
    },
    community_matching: joined && row.groups.includes("community_matching"),
  };
  let required = 0;
  for (const item of row.claims) {
    // Check only the permitted span. Sibling clauses (including private ones)
    // are never selected, passed to the pair evaluator or persisted in cards.
    const { field, value, quote, source_turn_id, wording } = item;
    const claim = validatedClaim(
      {
        field,
        value,
        quote,
        source_turn_id,
        evidence_span: { start: 0, end: Array.from(quote).length },
      },
      quote,
      source_turn_id,
      item.topic ?? undefined,
    );
    if (!claim || uncertain(value) || privateOnly(claim)) continue;
    result.references[field] = item.reference;
    if (item.matching) {
      result.facts[field] = {
        value,
        required: item.required,
        ...(item.correction_id
          ? { corrected: true, fact_id: item.correction_id }
          : { corrected: false }),
      };
      if (item.required) required++;
    }
    if (permittedWording(claim, wording))
      result.presentation.approved.push({
        field,
        wording,
        can_explain: item.matching,
      });
  }
  // A revoked, unsupported or expired firm filter cannot silently disappear
  // from the list of requirements checked for this owner.
  const { availability, relationship_intent, travel_limit } = result.facts;
  return required === row.requirements &&
    availability &&
    relationship_intent &&
    travel_limit
    ? result
    : null;
}

// A ready person needs at least one individually usable time and area.
// A lack of reciprocal partners alone never removes them from the pool.
export function hasMeetingChoices(person: Candidate, now: Date) {
  return (
    searchConflicts(
      person.settings,
      {
        availability: person.facts.availability?.value,
        travel_limit: person.facts.travel_limit?.value,
      },
      now,
    ).length === 0
  );
}

// One statement gives both directions the same read snapshot. The transaction
// that reserves or delivers an introduction also locks its two member rows.
export async function loadCandidates(
  db: PoolClient,
  now: Date,
  ids?: string[],
): Promise<Candidate[]> {
  return qualified(db, now, ids ?? null, []);
}

// Count only the member's own recent action on their current introduction.
// Opening a page, receiving a message or an activity on an earlier connection
// does not qualify. This exception to weekly renewal never feeds a new offer.
export async function activeReservations(db: PoolClient, now: Date) {
  const { rows } = await db.query<{
    member_id: string;
    connected: boolean;
    engaged: boolean;
  }>(
    `SELECT s.member_id,s.connection_id IS NOT NULL AS connected,
       EXISTS(SELECT FROM command_receipts r WHERE r.member_id=s.member_id
         AND r.method='POST' AND r.occurred_at > $1::timestamptz - interval '168 hours'
         AND r.occurred_at <= $1 AND r.path IN (
           'proposals/' || s.proposal_id || '/decisions',
           'connections/' || s.connection_id || '/messages',
           'connections/' || s.connection_id || '/plans',
           'connections/' || s.connection_id || '/outcomes')) AS engaged
     FROM member_slots s JOIN proposals p ON p.id=s.proposal_id
     WHERE p.released_at <= $1 AND (p.state='connected' OR
         (p.state='open' AND p.expires_at > $1))`,
    [now],
  );
  if (!rows.length) return { pending_offer: 0, connected: 0 };
  const current = await qualified(
    db,
    now,
    rows.map((r) => r.member_id),
    rows.filter((r) => r.engaged).map((r) => r.member_id),
  );
  const ids = new Set(current.map((c) => c.id));
  const connected = rows.filter(
    (r) => r.connected && ids.has(r.member_id),
  ).length;
  return { pending_offer: ids.size - connected, connected };
}

async function qualified(
  db: PoolClient,
  now: Date,
  ids: string[] | null,
  engaged: string[],
): Promise<Candidate[]> {
  const { rows } = await db.query<Row>(
    `SELECT m.id,m.actor,p.profile_revision AS revision,r.waiting_since,r.reconfirmed_at,
       jsonb_strip_nulls(to_jsonb(c)-'member_id'-'confirmed_at') AS settings,
       photos.fixtures AS photos,
       ARRAY(SELECT g.purpose FROM community_claims cc JOIN permissions g
          ON g.member_id=cc.member_id AND g.subject=cc.community_id
          WHERE cc.member_id=m.id AND cc.community_id='dc-walks' AND cc.revoked_at IS NULL
            AND cc.joined_at<=$1 AND g.allowed AND (g.valid_until IS NULL OR g.valid_until>$1) AND g.decided_at BETWEEN cc.joined_at AND $1
            AND g.purpose IN ('community_membership','community_matching','community_sharing')) AS groups,
       (SELECT count(*)::int FROM facts WHERE member_id=m.id AND strength='requirement') AS requirements,
       coalesce((SELECT jsonb_agg(jsonb_build_object(
            'field',f.field,'value',f.value,'required',f.strength='requirement',
            'correction_id',CASE WHEN t.origin='correction' THEN f.id END,'source_turn_id',t.id,
            'quote',substring(t.text FROM f.start_pos+1 FOR f.end_pos-f.start_pos),'topic',t.topic,
            'reference',jsonb_build_object(
              'fact_id',f.id,'revision',f.revision,'source_saved_at',t.created_at,
              'source_expires_at',t.expires_at,'confirmed_at',f.confirmed_at,
              'matching_id',mg.id,'permitted_at',mg.decided_at,'matching_until',mg.valid_until,
              'sharing_id',sg.id,'sharing_until',sg.valid_until
            ),
            'matching',f.use_for_matching AND mg.id IS NOT NULL,
            'wording',CASE WHEN sg.id IS NOT NULL THEN f.approved_wording END
          ) ORDER BY f.field)
          FROM facts f JOIN turns t ON t.member_id=f.member_id AND t.id=f.source_turn_id
          LEFT JOIN permissions mg ON mg.member_id=f.member_id AND mg.subject=f.id::text
             AND mg.purpose='matching' AND mg.allowed AND (mg.valid_until IS NULL OR mg.valid_until>$1)
             AND mg.decided_at BETWEEN f.confirmed_at AND $1
          LEFT JOIN permissions sg ON sg.member_id=f.member_id AND sg.subject=f.id::text
             AND sg.purpose='sharing' AND sg.allowed AND (sg.valid_until IS NULL OR sg.valid_until>$1)
             AND sg.decided_at BETWEEN f.confirmed_at AND $1
          WHERE f.member_id=m.id AND f.subject='self' AND NOT f.private_only AND NOT f.conflict
            AND f.field IN ('availability','travel_limit','relationship_intent','running_day','planning',
                            'boundary','marriage','children','exclusivity')
            AND f.confirmed_at<=$1 AND t.created_at<=$1 AND t.expires_at>$1 AND f.end_pos<=length(t.text)
            AND ((f.use_for_matching AND mg.id IS NOT NULL) OR (sg.id IS NOT NULL AND f.approved_wording IS NOT NULL))
       ),'[]'::jsonb) AS claims
     FROM members m JOIN candidate_settings c ON c.member_id=m.id
       JOIN profiles p ON p.member_id=m.id JOIN interviews i ON i.member_id=m.id
       JOIN readiness r ON r.member_id=m.id JOIN admissions a ON a.member_id=m.id
       JOIN invitations v ON v.member_id=m.id
       JOIN LATERAL (
         SELECT array_agg(f.fixture ORDER BY f.position) AS fixtures
           FROM member_photos f JOIN permissions g ON g.member_id=f.member_id
             AND g.purpose='photo_sharing' AND g.subject=f.id::text AND g.allowed AND (g.valid_until IS NULL OR g.valid_until>$1)
           WHERE f.member_id=m.id AND photo_cleared(f) AND g.decided_at BETWEEN f.added_at AND $1
           HAVING bool_or(f.position=0)
       ) photos ON true
     WHERE m.role='member' AND safety_hold(m.id) IS NULL AND NOT m.paused AND NOT m.suspended AND m.deleted_at IS NULL
       AND ($2::uuid[] IS NULL OR m.id=ANY($2))
       AND a.adult AND a.account_control AND a.area='dc'
       AND v.capacity AND v.redeemed_at<=$1 AND c.confirmed_at<=$1 AND i.status='finished' AND i.finished_at<=$1
       AND r.waiting_since<=$1 AND r.reconfirmed_at<=$1
       AND (r.reconfirmed_at>$1::timestamptz-interval '168 hours' OR m.id=ANY($3::uuid[]))
       AND (SELECT count(*) FROM permissions g WHERE g.member_id=m.id AND g.subject=''
              AND g.purpose IN ('processing','verification','candidate_matching') AND g.allowed AND (g.valid_until IS NULL OR g.valid_until>$1) AND g.decided_at<=$1
              AND (g.purpose<>'candidate_matching' OR g.decided_at>=c.confirmed_at))=3
       AND (SELECT count(*) FROM verification_checks k WHERE k.member_id=m.id AND k.simulated)=3
     ORDER BY m.id`,
    [now, ids, engaged],
  );
  return rows.map(project).filter((m): m is Candidate => m !== null);
}

// The acceptance pool is generated by ordinary synthetic member decisions.
// Weekly availability and reciprocal filters, never a hand-authored edge list,
// determine which pairs are possible.
const schedules: WindowKey[][] = [
  ["mon_evening", "tue_evening", "thu_evening"],
  ["mon_evening", "wed_evening"],
  ["tue_evening", "wed_evening"],
  ["thu_evening"],
  ["fri_evening"],
  ["fri_evening"],
  ["fri_late"],
  ["fri_late"],
];

async function seedOne(ctx: Ctx, index: number) {
  await accountRoute(ctx, "POST", "invitations/redeem", { code: "DC-LOCAL" });
  await accountRoute(ctx, "POST", "me/consents", {
    adult: true,
    area: "dc",
    account_control: true,
    processing: true,
    report: false,
  });
  const interview = (await interviewRoute(
    ctx,
    "POST",
    "interviews",
    {},
  )) as Interview;
  const response = (await interviewRoute(
    ctx,
    "POST",
    `interviews/${interview.id}/turns`,
    {
      client_turn_id: crypto.randomUUID(),
      mode: "text",
      text:
        "I want commitment. I can meet on weeknights. I can travel 20 minutes." +
        (index < 2 ? " I run on Saturdays." : "") +
        (index === 0 ? " Keep ROUTE-X private." : ""),
    },
  )) as Interview;
  await interviewRoute(ctx, "POST", `interviews/${interview.id}/finish`, {
    expected_interview_revision: response.revision,
    request_private_report: false,
  });
  let profile = await getProfile(ctx);
  if (index === 0) {
    const edit = (await interviewRoute(ctx, "POST", "me/edits/preview", {
      expected_profile_revision: profile.profile_revision,
      text: "I can travel 30 minutes.",
    })) as Preview;
    await interviewRoute(ctx, "POST", `me/edits/${edit.edit_id}/confirm`, {
      expected_profile_revision: profile.profile_revision,
      fact_ids: [edit.changes[0].fact_id],
    });
    profile = await getProfile(ctx);
  }
  await interviewRoute(ctx, "POST", "me/profile/confirm", {
    expected_profile_revision: profile.profile_revision,
    facts: profile.review.facts.map((f) => ({
      fact_id: f.fact_id,
      use_for_matching: f.can_match,
      strength: "preference",
      share_allowed: !!f.suggested_wording,
      approved_wording: f.suggested_wording ? `${f.suggested_wording}.` : null,
    })),
  });
  const photo = (await setupRoute(ctx, "POST", "me/photos", {
    action: "add",
    expected_revision: 0,
    fixture: index === 3 ? "coast" : fixtures[index % fixtures.length],
  })) as PhotoSetup;
  await setupRoute(ctx, "POST", "me/photos", {
    action: "share",
    expected_revision: photo.revision,
    photo_id: photo.photos[0].id,
    allowed: true,
  });
  const result = (await setupRoute(ctx, "POST", "me/verification", {
    action: "start",
    consent: true,
    expected_revision: photo.revision + 1,
  })) as PhotoSetup;
  if (result.verification === "failed_capture")
    await setupRoute(ctx, "POST", "me/verification", {
      action: "retry",
      consent: true,
      expected_revision: result.revision,
    });
  const settings: SearchSettings = {
    gender: genders[index % genders.length],
    partners: [...genders],
    age: 29 + index,
    min_age: 25,
    max_age: 45,
    smokes: "no",
    home_zone: "central",
    zones: ["central"],
    windows: schedules[index],
    time_zone: "America/New_York",
  };
  await candidateRoute(ctx, "POST", "me/candidates", {
    expected_profile_revision: (await getProfile(ctx)).profile_revision,
    settings,
  });
  await accountRoute(ctx, "POST", "me/readiness", {
    expected_revision: (await readiness(ctx)).confirmation?.revision,
    intent_current: true,
    can_meet: true,
  });
}

export async function seedCandidates(
  db: PoolClient,
  now: Date,
  includeH = false,
) {
  if (!config.test && !config.poolDemo)
    throw new Error("DISPOSABLE_POOL_REQUIRED");
  const actors = Array.from(includeH ? "ABCDEFGH" : "ABCDEFG");
  const { rows } = await db.query<{ id: string; actor: string }>(
    `SELECT m.id,m.actor FROM members m JOIN invitations i ON i.member_id=m.id
      WHERE m.actor=ANY($1) AND m.role='member' AND m.deleted_at IS NULL AND NOT m.paused AND NOT m.suspended
      AND i.redeemed_at IS NULL AND NOT EXISTS (SELECT FROM interviews WHERE member_id=m.id)
      AND NOT EXISTS (SELECT FROM consent_events WHERE member_id=m.id)
      ORDER BY m.id FOR UPDATE OF m`,
    [actors],
  );
  if (rows.length !== actors.length) throw new Error("FRESH_POOL_REQUIRED");
  for (const { id, actor } of rows)
    await seedOne(
      { db, owner: id, now, reportAllowed: false },
      actors.indexOf(actor),
    );
}
