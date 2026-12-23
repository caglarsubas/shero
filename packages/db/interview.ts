import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { PoolClient } from "pg";
import { z } from "zod";
import { audience, portraitPreview } from "./portrait";
import { requireAdmission } from "./operations";
import { basicsInput } from "../contracts/basics";
import { reasonChoice } from "../domain/reasons";
import {
  applyInput,
  candidate,
  confirmInput,
  essentialFields,
  matchingInput,
  empty,
  finishInput,
  forgetInput,
  previewInput,
  revokeInput,
  sharingInput,
  turnInput,
  type Change,
  type Fact,
  type Field,
  type Interview,
  type Preview,
  type Profile,
} from "../contracts/interview";
import { projectReportEvidence } from "../domain/report";
import { citationSchema, type Evidence } from "../contracts/report";
import {
  consistentCorrection,
  correctionParts,
  core,
  supportedClaims,
  firstTopic,
  labels,
  legacyScopedAnswer,
  nextQuestion,
  permittedWording,
  privateOnly,
  isCommute,
  isReportExample,
  prohibited,
  projectMatching,
  projectPortrait,
  questions,
  spanText,
  suggestedWording,
  topicFor,
  travelContext,
  uncertain,
  validatedClaim,
  type Topic,
} from "../domain/interview";
import { scriptedExtractor } from "../providers/extraction";
import { scriptedDialogue } from "../providers/dialogue";
import { choosePrompt, currentPrompt } from "../domain/dialogue";
import { clock, context, fail, grant, type Ctx } from "./core";
import { getReport, invalidateReport, requestReport } from "./report";

import { receiveVoice, voiceDraft, type VoiceRecord } from "./voice";
import { timing, recovery } from "../domain/voice";

interface InterviewRecord extends VoiceRecord {
  id: string;
  revision: number;
  status: Interview["status"];
  topic: Topic;
  prompt: string;
  covered: Topic[];
  skipped: Topic[];
  clarified: Field[];
  extended: boolean;
  active_ms: string;
  touched_at: Date;
  report_requested: boolean | null;
}

async function latest({ db, owner }: Ctx) {
  return (
    await db.query<InterviewRecord>(
      "SELECT * FROM interviews WHERE member_id=$1",
      [owner],
    )
  ).rows[0];
}

async function viewInterview(
  ctx: Ctx,
  row: InterviewRecord,
): Promise<Interview> {
  const { rows } = await ctx.db.query<{
    text: string | null;
    real_time: boolean;
    turn_count: number;
    tried_travel: boolean;
  }>(
    `SELECT (SELECT text FROM turns WHERE member_id=$1 AND origin='answer'
              AND expires_at>$2 ORDER BY ordinal DESC LIMIT 1) AS text,
            (SELECT count(*)::int FROM turn_events WHERE interview_id=$3) AS turn_count,
            NOT EXISTS (SELECT 1 FROM local_clock) AS real_time,
            EXISTS (SELECT 1 FROM turns WHERE member_id=$1 AND origin='answer'
                    AND topic='Travel' AND expires_at>$2) AS tried_travel`,
    [ctx.owner, ctx.now, row.id],
  );
  const time = timing(row, ctx.now);
  const review = row.topic === "Review" || time.due;
  // Derive the cue on read so retained prompts never duplicate personal
  // details, and a changed or expired answer cannot supply stale context.
  const contextual =
    !review &&
    row.status !== "finished" &&
    row.topic === "Travel" &&
    row.prompt === questions.Travel &&
    !rows[0].tried_travel &&
    !row.skipped.includes("Making plans");
  const facts =
    !review && (contextual || row.prompt !== questions[row.topic])
      ? await currentFacts(ctx)
      : [];
  return {
    id: row.id,
    revision: row.revision,
    turn_count: rows[0].turn_count,
    status: row.status,
    mode: row.mode,
    voice_state: row.voice_state,
    misses: row.misses,
    voice_seconds: Math.floor(time.voice / 1000),
    elapsed_seconds: Math.floor(time.elapsed / 1000),
    voice_remaining_seconds: Math.ceil(time.remaining / 1000),
    caption: null,
    capture_id: row.capture_id,
    topic: review ? "Review" : row.topic,
    prompt: review
      ? questions.Review
      : currentPrompt(row.topic, row.prompt, facts),
    prompt_context: contextual ? travelContext(facts) : null,
    progress: core.map((topic) => ({
      topic,
      status: row.skipped.includes(topic)
        ? "skipped"
        : row.covered.includes(topic)
          ? "answered"
          : "open",
    })),
    last_answer: rows[0].text,
    skipped: row.skipped,
    core_complete: review,
    extended: row.extended,
    active_seconds: Math.floor(time.active / 1000),
    active_clock_running: time.running && rows[0].real_time,
    notice:
      recovery(row.voice_state, row.misses) ??
      (row.clarified.length
        ? "Check any uncertain details in your review."
        : null),
  };
}

export async function getInterview(ctx: Ctx): Promise<Interview | null> {
  const row = await latest(ctx);
  return row ? viewInterview(ctx, row) : null;
}

async function createInterview(ctx: Ctx) {
  await ctx.db.query(
    "INSERT INTO profiles (member_id) VALUES ($1) ON CONFLICT DO NOTHING",
    [ctx.owner],
  );
  const { rows } = await ctx.db.query<InterviewRecord>(
    `INSERT INTO interviews (member_id,status,topic,prompt,started_at,touched_at)
     VALUES ($1,'active',$2,$3,$4,$4) RETURNING *`,
    [ctx.owner, firstTopic, questions[firstTopic], ctx.now],
  );
  return rows[0];
}

interface FactRow {
  occasion_id: string;
  id: string;
  source_saved_at: Date;
  source_expires_at: Date;
  topic: Topic | null;
  field: Field;
  value: string;
  source_turn_id: string;
  text: string;
  start_pos: number;
  end_pos: number;
  revision: number;
  confirmed_at: Date | null;
  strength: Fact["strength"];
  use_for_matching: boolean;
  approved_wording: string | null;
  private_only: boolean;
  conflict: boolean;
  matching_current: boolean;
  sharing_current: boolean;
  matching_until: Date | null;
  sharing_until: Date | null;
}

function asOwnerFact(row: FactRow): Fact {
  const quote = spanText(row.text, row.start_pos, row.end_pos);
  const stored = {
    field: row.field,
    value: row.value,
    source_turn_id: row.source_turn_id,
    quote,
    evidence_span: { start: row.start_pos, end: row.end_pos },
  };
  const exact = validatedClaim(
    stored,
    row.text,
    row.source_turn_id,
    row.topic ?? undefined,
  );
  const current =
    exact ?? legacyScopedAnswer(stored, row.text, row.topic ?? undefined);
  if (!current) fail("INVALID_SOURCE", 409);
  const held = row.conflict || uncertain(current.value);
  const restricted = row.private_only || privateOnly(current);
  const approved = row.sharing_current ? row.approved_wording : null;
  const wording =
    held || restricted
      ? null
      : permittedWording(current, approved)
        ? approved
        : suggestedWording(current);
  return {
    ...current,
    fact_id: row.id,
    occasion_id: row.occasion_id,
    source_saved_at: row.source_saved_at.toISOString(),
    source_expires_at: row.source_expires_at.toISOString(),
    matching_until: exact ? (row.matching_until?.toISOString() ?? null) : null,
    sharing_until: row.sharing_until?.toISOString() ?? null,
    matching_expired: !!exact && !!row.matching_until && !row.matching_current,
    sharing_expired: !!row.sharing_until && !row.sharing_current,
    label: labels[row.field],
    revision: row.revision,
    value: row.conflict ? "Needs clarification" : current.value,
    confirmed: !!exact && !!row.confirmed_at,
    confirmed_at: exact ? (row.confirmed_at?.toISOString() ?? null) : null,
    strength: row.strength,
    use_for_matching:
      row.matching_current && row.use_for_matching && !held && !restricted,
    share_allowed: !!wording && approved === wording,
    approved_wording: wording === approved ? wording : null,
    suggested_wording: wording,
    can_match: !held && !restricted,
    private_only: restricted,
    uncertain: held,
  };
}

async function currentFacts({ db, owner, now }: Ctx) {
  const { rows } = await db.query<FactRow>(
    // The editable owner view and introductions must agree. Stored flags alone
    // do not establish permission for the current confirmation.
    `SELECT f.*,t.text,t.topic,t.occasion_id,t.created_at AS source_saved_at,t.expires_at AS source_expires_at,
       mg.valid_until AS matching_until,sg.valid_until AS sharing_until,
       mg.id IS NOT NULL AND (mg.valid_until IS NULL OR mg.valid_until>$2) AS matching_current,
       sg.id IS NOT NULL AND (sg.valid_until IS NULL OR sg.valid_until>$2) AS sharing_current
     FROM facts f JOIN turns t ON t.member_id=f.member_id AND t.id=f.source_turn_id
     LEFT JOIN permissions mg ON mg.member_id=f.member_id AND mg.subject=f.id::text
       AND mg.purpose='matching' AND mg.allowed AND mg.decided_at BETWEEN f.confirmed_at AND $2
     LEFT JOIN permissions sg ON sg.member_id=f.member_id AND sg.subject=f.id::text
       AND sg.purpose='sharing' AND sg.allowed AND sg.decided_at BETWEEN f.confirmed_at AND $2
     WHERE f.member_id=$1 AND t.created_at<=$2 AND t.expires_at>$2 ORDER BY t.ordinal,f.start_pos,f.field`,
    [owner, now],
  );
  return rows.map(asOwnerFact);
}

export async function getProfile(ctx: Ctx): Promise<Profile> {
  const { rows } = await ctx.db.query<{
    profile_revision: number;
    skipped: string[];
    today_dc: string;
  }>(
    `SELECT p.profile_revision,i.skipped,
       ($2::timestamptz AT TIME ZONE 'America/New_York')::date::text AS today_dc
     FROM profiles p JOIN interviews i USING(member_id)
     WHERE p.member_id=$1`,
    [ctx.owner, ctx.now],
  );
  const facts = await currentFacts(ctx);
  const review = {
    facts,
    confirmed_fact_ids: facts.filter((f) => f.confirmed).map((f) => f.fact_id),
    pending_fact_ids: facts.filter((f) => !f.confirmed).map((f) => f.fact_id),
    missing_required: essentialFields.filter(
      (field) => !facts.some((f) => f.field === field && !f.uncertain),
    ),
    portrait: projectPortrait(facts),
    matching: projectMatching(facts).map(
      (f) => `${labels[f.field]} · ${f.value}`,
    ),
    skipped: rows[0]?.skipped ?? [],
    uncertain: facts.filter((f) => f.uncertain).map((f) => f.field),
  };
  return {
    profile_revision: rows[0]?.profile_revision ?? 0,
    today_dc: rows[0]?.today_dc,
    review,
  };
}

export async function reportEvidence(ctx: Ctx): Promise<Evidence[]> {
  if (!ctx.reportAllowed) return [];
  return projectReportEvidence(await currentFacts(ctx));
}

async function bump(ctx: Ctx) {
  await ctx.db.query(
    "UPDATE profiles SET profile_revision=profile_revision+1 WHERE member_id=$1",
    [ctx.owner],
  );
  await ctx.db.query("DELETE FROM edit_previews WHERE member_id=$1", [
    ctx.owner,
  ]);
}

function extract(text: string, turnId: string, topic?: Topic) {
  // Validate the entire output, not just the first plausible suggestion. A
  // provider dropping one of two conflicting values must never resolve it.
  const permitted = supportedClaims(text, turnId, topic);
  if (!permitted.length) fail("REPHRASE_PRIVATELY");
  const suggestions = candidate
    .array()
    .safeParse(scriptedExtractor.extract(text, turnId, topic));
  if (!suggestions.success || !isDeepStrictEqual(suggestions.data, permitted))
    fail("INVALID_EVIDENCE");
  return permitted;
}

async function addTurn(
  ctx: Ctx,
  interviewId: string,
  text: string,
  origin: "answer" | "correction" | "retained",
  retained?: { created_at: Date; expires_at: Date; occasion_id: string },
  topic?: Topic,
  mode: Interview["mode"] = "text",
  occasion = retained?.occasion_id ?? randomUUID(),
) {
  const id = randomUUID();
  const claims =
    origin === "answer"
      ? extract(text, id, topic)
      : supportedClaims(text, id, topic);
  await ctx.db.query(
    `INSERT INTO turns(id,member_id,interview_id,text,origin,fields,created_at,expires_at,topic,mode,occasion_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,coalesce($8,$7::timestamptz+interval '90 days'),$9,$10,$11)`,
    [
      id,
      ctx.owner,
      interviewId,
      text,
      origin,
      claims.map((c) => c.field),
      retained?.created_at ?? ctx.now,
      retained?.expires_at,
      topic,
      mode,
      occasion,
    ],
  );
  return claims;
}

async function recordAnswer(
  ctx: Ctx,
  row: InterviewRecord,
  text: string,
  mode: Interview["mode"] = "text",
) {
  // Resume may beat the worker to expired evidence. Remove it before an
  // upsert can inherit a stale conflict. This write bumps the revision below.
  await expireSources(ctx, ctx.now);
  const claims = await addTurn(
    ctx,
    row.id,
    text.normalize("NFC"),
    "answer",
    undefined,
    row.topic,
    mode,
  );
  for (const c of claims) {
    const resolve =
      row.clarified.includes(c.field) &&
      row.topic === topicFor(c.field) &&
      claims.filter((item) => item.field === c.field).length === 1;
    await ctx.db.query(
      `INSERT INTO facts (member_id,field,value,source_turn_id,start_pos,end_pos,private_only)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (member_id,field) DO UPDATE SET
         conflict=NOT $8 AND (facts.conflict OR (facts.value<>excluded.value AND facts.field NOT IN ('example','route'))),
         source_turn_id=excluded.source_turn_id,start_pos=excluded.start_pos,end_pos=excluded.end_pos,
         private_only=excluded.private_only, value=excluded.value,revision=facts.revision+1`,
      [
        ctx.owner,
        c.field,
        c.value,
        c.source_turn_id,
        c.evidence_span.start,
        c.evidence_span.end,
        privateOnly(c),
        resolve,
      ],
    );
  }
  await bump(ctx);
  return claims.map((c) => c.field);
}

async function submit(
  ctx: Ctx,
  row: InterviewRecord,
  body: unknown,
  spoken = false,
) {
  const input = turnInput.parse(body);
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex");
  const prior = await ctx.db.query(
    "SELECT fingerprint FROM turn_events WHERE interview_id=$1 AND client_turn_id=$2",
    [row.id, input.client_turn_id],
  );
  if (prior.rowCount) {
    if (prior.rows[0].fingerprint !== fingerprint) fail("CONFLICT", 409);
    return viewInterview(ctx, row);
  }
  if (
    row.status !== "active" ||
    (input.expected_interview_revision !== undefined &&
      input.expected_interview_revision !== row.revision)
  )
    fail("STALE", 409);
  const time = timing(row, ctx.now);
  const covered = new Set(row.covered);
  const skipped = new Set(row.skipped);
  let { topic, prompt, extended, clarified } = row;
  if ("extend" in input) {
    if (extended || (topic !== "Review" && !time.due))
      fail("REVIEW_FIRST", 409);
    topic = "Optional depth";
    prompt = questions[topic];
    extended = true;
  } else if ("revisit" in input) {
    if (time.due) fail("REVIEW_FIRST", 409);
    const target = row.skipped.find((t) => t === input.revisit);
    if (!target || target === "Optional depth") fail("UNKNOWN_TOPIC");
    skipped.delete(target);
    // An incidental mention while this topic was deferred is not an
    // answer to the question the member has just asked to revisit.
    covered.delete(target);
    topic = target;
    prompt = questions[target];
  } else {
    if (topic === "Review") fail("REVIEW_FIRST", 409);
    let answers: Field[] = [];
    if ("skip" in input) skipped.add(topic);
    else {
      answers = await recordAnswer(
        ctx,
        row,
        input.text,
        spoken ? "voice" : "text",
      );
      for (const field of answers) {
        const answered = topicFor(field);
        if (answered) covered.add(answered);
      }
      if (answers.includes("example")) covered.add(topic);
      if (topic === "Optional depth") covered.add(topic);
    }
    // Close at the voice boundary, never in the middle of an answer.
    if (time.due || row.topic === "Optional depth") {
      topic = "Review";
      prompt = questions.Review;
    } else {
      const facts = await currentFacts(ctx);
      ({ topic, prompt, clarified } = nextQuestion(
        [...covered],
        [...skipped],
        facts,
        clarified,
        answers,
      ));
      if (answers.length && topic !== "Review")
        prompt = choosePrompt(topic, prompt, facts, scriptedDialogue);
    }
  }
  await ctx.db.query(
    "INSERT INTO turn_events(interview_id,client_turn_id,fingerprint) VALUES ($1,$2,$3)",
    [row.id, input.client_turn_id, fingerprint],
  );
  const { rows } = await ctx.db.query<InterviewRecord>(
    `UPDATE interviews SET revision=revision+1,topic=$2,prompt=$3,covered=$4,skipped=$5,extended=$6,
      clarified=$7,active_ms=$8,touched_at=$9,mode=$10,voice_ms=$11,extension_start_ms=$12,
      capture_id=NULL, voice_state=$13,
      recovered_by_text=recovered_by_text+CASE WHEN misses>0 AND $14 AND $10='text' THEN 1 ELSE 0 END,
      misses=0 WHERE id=$1 RETURNING *`,
    [
      row.id,
      topic,
      prompt,
      [...covered],
      [...skipped],
      extended,
      clarified,
      time.active,
      ctx.now,
      spoken ? "voice" : "text",
      time.voice,
      "extend" in input ? time.voice : row.extension_start_ms,
      spoken ? "accepted" : "idle",
      "text" in input,
    ],
  );
  return viewInterview(ctx, rows[0]);
}

async function finish(ctx: Ctx, row: InterviewRecord, body: unknown) {
  const {
    request_private_report: requested,
    expected_interview_revision: expected,
  } = finishInput.parse(body);
  const already = row.status === "finished";
  if (
    (already && requested !== row.report_requested) ||
    expected !== row.revision - Number(already)
  )
    fail("STALE", 409);
  if (!already) {
    if (requested && !ctx.reportAllowed) fail("REPORT_PERMISSION", 403);
    const time = timing(row, ctx.now);
    await ctx.db.query(
      `UPDATE interviews SET status='finished',revision=revision+1,report_requested=$2,active_ms=$3,touched_at=$4,
       finished_at=$4,voice_ms=$5,voice_state='idle',capture_id=NULL WHERE id=$1`,
      [row.id, requested, time.active, ctx.now, time.voice],
    );
  }
  const report = !requested
    ? null
    : already
      ? await getReport(ctx, true)
      : await requestReport(ctx);
  return {
    interview_state: "finished",
    ...(await getProfile(ctx)),
    report,
    next_action: "review",
  };
}

function ensureRevision(profile: Profile, expected: number) {
  if (profile.profile_revision !== expected) fail("STALE", 409);
}
function factById(profile: Profile, id: string) {
  return (
    profile.review.facts.find((f) => f.fact_id === id) ?? fail("NOT_FOUND", 404)
  );
}
function previewedFact(
  profile: Profile,
  input: {
    fact_id: string;
    expected_uses?: { matching: boolean; sharing: boolean };
  },
) {
  const fact = factById(profile, input.fact_id);
  const expected = input.expected_uses;
  if (
    expected &&
    (expected.matching !== fact.use_for_matching ||
      expected.sharing !== fact.share_allowed)
  )
    fail("STALE", 409);
  return fact;
}

// An in-flight command can wait on a database lock after loading the
// previewed detail. Reject the whole write if any relevant use ended then.
function previewEnd(fact: Fact, ...newEnds: (Date | null)[]) {
  return Math.min(
    Date.parse(fact.source_expires_at),
    fact.use_for_matching && fact.matching_until
      ? Date.parse(fact.matching_until)
      : Infinity,
    fact.share_allowed && fact.sharing_until
      ? Date.parse(fact.sharing_until)
      : Infinity,
    ...newEnds.map((end) => (end ? +end : Infinity)),
  );
}
async function checkPreview(ctx: Ctx, deadline: number) {
  ctx.now = await clock(ctx.db);
  if (+ctx.now >= deadline) fail("STALE", 409);
}
async function revoke(ctx: Ctx, f: Fact, purpose: "matching" | "sharing") {
  await grant(ctx, purpose, false, f.fact_id);
  await ctx.db.query(
    purpose === "matching"
      ? "UPDATE facts SET use_for_matching=false WHERE id=$1 AND member_id=$2"
      : "UPDATE facts SET approved_wording=NULL WHERE id=$1 AND member_id=$2",
    [f.fact_id, ctx.owner],
  );
}

// A matching decision never reauthorizes disclosure or changes strength.
// Confirm a suggestion only on its first explicit approval. Retain existing
// confirmation times because other permissions depend on them.
async function saveMatching(ctx: Ctx, profile: Profile, body: unknown) {
  const input = matchingInput.parse(body);
  const before = ctx.reportAllowed
    ? projectReportEvidence(profile.review.facts)
    : [];
  ensureRevision(profile, input.expected_profile_revision);
  const seen = new Set<string>();
  let deadline = Infinity;
  for (const choice of input.changes) {
    const { fact_id, allowed } = choice;
    const fact = previewedFact(profile, choice);
    deadline = Math.min(deadline, previewEnd(fact));
    if (seen.has(fact_id)) fail("DUPLICATE_FACT");
    seen.add(fact_id);
    if (
      !essentialFields.some((field) => field === fact.field) ||
      !fact.can_match
    )
      fail("UNRESOLVED");
    if (fact.use_for_matching === allowed) fail("STALE", 409);
    await ctx.db.query(
      `UPDATE facts SET use_for_matching=$3, confirmed_at=COALESCE(confirmed_at,$4)
       WHERE member_id=$1 AND id=$2`,
      [ctx.owner, fact_id, allowed, ctx.now],
    );
    await grant(ctx, "matching", allowed, fact_id);
  }
  return refreshAfterConfirmation(ctx, before, deadline);
}

// A disclosure of existing matching evidence must not confirm the fact
// again or renew its matching grant. The server reads fresh owner facts.
async function allowSharing(ctx: Ctx, profile: Profile, body: unknown) {
  const input = sharingInput.parse(body);
  ensureRevision(profile, input.expected_profile_revision);
  const fact = previewedFact(profile, input);
  if (fact.share_allowed) fail("STALE", 409);
  const choice = reasonChoice(fact);
  if (!choice || choice.wording !== input.approved_wording)
    fail("UNAPPROVED_WORDING");
  await ctx.db.query(
    "UPDATE facts SET approved_wording=$3 WHERE member_id=$1 AND id=$2",
    [ctx.owner, fact.fact_id, choice.wording],
  );
  const until = await useDeadline(
    ctx,
    true,
    input.sharing_end,
    fact.sharing_until,
  );
  await grant(ctx, "sharing", true, fact.fact_id, until);
  await bump(ctx);
  await checkPreview(ctx, previewEnd(fact, until));
  return getProfile(ctx);
}

// Convert the next local midnight, not a fixed 24-hour duration. The
// independent retention check in currentFacts still wins if it is earlier.
async function useDeadline(
  ctx: Ctx,
  allowed: boolean,
  end: string | null | undefined,
  prior: string | null,
) {
  if (!allowed) {
    if (end != null) fail("INVALID_FIELDS");
    return null;
  }
  if (end === null) return null;
  if (end === undefined) {
    if (prior && Date.parse(prior) <= +ctx.now) fail("STALE", 409);
    return prior ? new Date(prior) : null;
  }
  if (end.startsWith("0000-")) fail("INVALID_FIELDS");
  const {
    rows: [row],
  } = await ctx.db.query<{ deadline: Date }>(
    "SELECT ($1::date + 1)::timestamp AT TIME ZONE 'America/New_York' AS deadline",
    [end],
  );
  if (row.deadline <= ctx.now) fail("STALE", 409);
  return row.deadline;
}

async function confirm(ctx: Ctx, profile: Profile, body: unknown) {
  const input = confirmInput.parse(body);
  const before = ctx.reportAllowed
    ? projectReportEvidence(profile.review.facts)
    : [];
  ensureRevision(profile, input.expected_profile_revision);
  if (new Set(input.facts.map((f) => f.fact_id)).size !== input.facts.length)
    fail("DUPLICATE_FACT");
  let deadline = Infinity;
  for (const choice of input.facts) {
    const f = previewedFact(profile, choice);
    if (/clarification/i.test(f.value)) fail("UNRESOLVED");
    if (
      (choice.use_for_matching || choice.strength === "requirement") &&
      !f.can_match
    )
      fail("UNRESOLVED");
    if (
      choice.share_allowed &&
      (!f.suggested_wording || !permittedWording(f, choice.approved_wording))
    )
      fail("UNAPPROVED_WORDING");
    const matchingEnd = await useDeadline(
      ctx,
      choice.use_for_matching,
      choice.matching_end,
      f.matching_until,
    );
    const sharingEnd = await useDeadline(
      ctx,
      choice.share_allowed,
      choice.sharing_end,
      f.sharing_until,
    );
    deadline = Math.min(deadline, previewEnd(f, matchingEnd, sharingEnd));
    const wording = choice.share_allowed ? choice.approved_wording : null;
    await ctx.db.query(
      `UPDATE facts SET confirmed_at=coalesce(confirmed_at,$3),strength=$4,use_for_matching=$5,approved_wording=$6 WHERE member_id=$1 AND id=$2`,
      [
        ctx.owner,
        f.fact_id,
        ctx.now,
        choice.strength,
        choice.use_for_matching,
        wording,
      ],
    );
    // Do not advance an unchanged grant's timestamp or remove its deadline
    // just because the member edited the other use of the same fact.
    if (
      !f.confirmed ||
      choice.use_for_matching !== f.use_for_matching ||
      (choice.use_for_matching &&
        (choice.strength !== f.strength ||
          (matchingEnd?.toISOString() ?? null) !== f.matching_until))
    )
      await grant(
        ctx,
        "matching",
        choice.use_for_matching,
        f.fact_id,
        matchingEnd,
      );
    if (
      !f.confirmed ||
      wording !== f.approved_wording ||
      (choice.share_allowed &&
        (sharingEnd?.toISOString() ?? null) !== f.sharing_until)
    )
      await grant(ctx, "sharing", choice.share_allowed, f.fact_id, sharingEnd);
  }
  return refreshAfterConfirmation(ctx, before, deadline);
}

async function refreshAfterConfirmation(
  ctx: Ctx,
  before: Evidence[],
  deadline: number,
) {
  await bump(ctx);
  await checkPreview(ctx, deadline);
  const updated = await getProfile(ctx);
  if (
    ctx.reportAllowed &&
    !isDeepStrictEqual(before, projectReportEvidence(updated.review.facts))
  )
    await invalidateReport(ctx, true);
  return updated;
}

export async function seedWaiting(ctx: Ctx) {
  const row = await createInterview(ctx);
  await recordAnswer(
    ctx,
    row,
    "I want commitment. I can meet on weeknights. I can travel 20 minutes.",
  );
  await finish(ctx, row, {
    expected_interview_revision: row.revision,
    request_private_report: false,
  });
  const profile = await getProfile(ctx);
  await confirm(ctx, profile, {
    expected_profile_revision: profile.profile_revision,
    facts: profile.review.facts.map((f) => ({
      fact_id: f.fact_id,
      use_for_matching: true,
      share_allowed: false,
      strength: "preference",
    })),
  });
}

// Reads exclude expired evidence. The sweeper removes the stored evidence
// and dependent report sections even if the owner never returns.
export async function pruneInterviews(db: PoolClient, now: Date) {
  await db.query("DELETE FROM edit_previews WHERE expires_at<=$1", [now]);
  const { rows } = await db.query<{ id: string }>(
    `SELECT id FROM members WHERE id IN (SELECT member_id FROM turns WHERE expires_at<=$1)
     ORDER BY id LIMIT 30 FOR UPDATE SKIP LOCKED`,
    [now],
  );
  for (const { id } of rows) {
    const ctx = await context(db, id);
    if (await expireSources(ctx, now)) await bump(ctx);
  }
}

async function expireSources(ctx: Ctx, now: Date) {
  const { db, owner: id } = ctx;
  const { rows: expired } = await db.query<{
    id: string;
    field: Field;
    private_only: boolean;
    strength: string;
  }>(
    "SELECT f.id,f.field,f.private_only,f.strength FROM facts f JOIN turns t ON f.source_turn_id=t.id WHERE t.member_id=$1 AND t.expires_at<=$2",
    [id, now],
  );
  for (const fact of expired) {
    await grant(ctx, "matching", false, fact.id);
    await grant(ctx, "sharing", false, fact.id);
  }
  if (expired.some((f) => f.strength === "requirement")) {
    await db.query("DELETE FROM readiness WHERE member_id=$1", [id]);
    await db.query(
      "UPDATE profiles SET needs_requirement_review=true WHERE member_id=$1",
      [id],
    );
  }
  await db.query("DELETE FROM turns WHERE member_id=$1 AND expires_at<=$2", [
    id,
    now,
  ]);
  if (expired.some((fact) => !fact.private_only || isReportExample(fact.field)))
    await invalidateReport(ctx, false);
  return expired.length > 0;
}

export async function interviewRoute(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
) {
  let row = await latest(ctx);
  if (path === "interviews") {
    // Check both typed basics and the ordinary start at the command boundary.
    // Resuming existing work or asking to Finish stays available during a stop.
    if (method === "POST" && !row) await requireAdmission(ctx);
    if (
      method === "POST" &&
      body &&
      typeof body === "object" &&
      "basics" in body
    ) {
      // Start and save the first answer under the same member lock. A stale
      // form must never overwrite an interview opened in another tab.
      const { basics, client_turn_id } = basicsInput.parse(body);
      if (row && ctx.replay) return viewInterview(ctx, row);
      if (row || ctx.replay) fail("STALE", 409);
      const first = await createInterview(ctx);
      return submit(ctx, first, {
        mode: "text",
        client_turn_id,
        expected_interview_revision: first.revision,
        text: Object.values(basics).join(" "),
      });
    }
    if (method === "GET") return row ? viewInterview(ctx, row) : null;
    if (method === "POST") {
      empty.parse(body);
      if (!row) row = await createInterview(ctx);
      if (!ctx.replay && row.status === "paused") {
        const { rows } = await ctx.db.query<InterviewRecord>(
          "UPDATE interviews SET status='active',revision=revision+1,touched_at=$2 WHERE id=$1 RETURNING *",
          [row.id, ctx.now],
        );
        row = rows[0];
      }
      return viewInterview(ctx, row);
    }
  }
  if (!row) fail("NOT_FOUND", 404);
  if (method === "GET" && path === `interviews/${row.id}`)
    return viewInterview(ctx, row);
  if (method === "POST" && path === `interviews/${row.id}/finish`)
    return finish(ctx, row, body);
  if (method === "POST" && path === `interviews/${row.id}/turns`) {
    const result = await submit(ctx, row, body);
    return { ...result, candidate_facts: await currentFacts(ctx) };
  }
  if (method === "POST" && path === `interviews/${row.id}/voice`) {
    return receiveVoice(ctx, row, body, viewInterview, (text, capture) =>
      submit(
        ctx,
        row,
        {
          mode: "text",
          text,
          client_turn_id: capture,
          expected_interview_revision: row.revision,
        },
        true,
      ),
    );
  }
  if (method === "POST" && path === `interviews/${row.id}/pause`) {
    empty.parse(body);
    if (ctx.replay || row.status === "paused") return viewInterview(ctx, row);
    if (row.status !== "active") fail("STALE", 409);
    const time = timing(row, ctx.now);
    const { rows } = await ctx.db.query<InterviewRecord>(
      "UPDATE interviews SET status='paused',revision=revision+1,active_ms=$2,touched_at=$3,voice_ms=$4,mode='text',capture_id=NULL,voice_state='idle' WHERE id=$1 RETURNING *",
      [row.id, time.active, ctx.now, time.voice],
    );
    return viewInterview(ctx, rows[0]);
  }
  if (path.startsWith("interviews/")) fail("NOT_FOUND", 404);
  const profile = await getProfile(ctx);
  if (method === "GET" && path === "me/profile") return profile;
  if (method === "GET" && path === "me/profile/audience") {
    if (row.status !== "finished") fail("REVIEW_FIRST", 409);
    return audience(ctx, profile);
  }
  if (method === "GET" && path === "me/profile/portrait") {
    if (row.status !== "finished") fail("REVIEW_FIRST", 409);
    return portraitPreview(ctx, profile.review.facts);
  }
  if (method !== "POST") fail("NOT_FOUND", 404);
  if (row.status !== "finished") fail("REVIEW_FIRST", 409);
  if (path === "me/edits/voice") return voiceDraft(ctx, body);
  if (path === "me/edits/preview") return preview(ctx, profile, body);
  if (ctx.replay) return profile;
  if (path === "me/profile/confirm") return confirm(ctx, profile, body);
  if (path === "me/profile/matching") return saveMatching(ctx, profile, body);
  if (path === "me/profile/sharing") return allowSharing(ctx, profile, body);
  if (path === "me/permissions/revoke") {
    const input = revokeInput.parse(body);
    if (input.expected_profile_revision !== undefined)
      ensureRevision(profile, input.expected_profile_revision);
    const fact = previewedFact(profile, input);
    await revoke(ctx, fact, input.purpose);
    await bump(ctx);
    if (input.expected_uses) await checkPreview(ctx, previewEnd(fact));
    else ctx.now = await clock(ctx.db);
    return getProfile(ctx);
  }
  if (path === "me/profile/forget") return forget(ctx, profile, row.id, body);
  const editId = path.match(/^me\/edits\/([^/]+)\/confirm$/)?.[1];
  if (editId) return apply(ctx, profile, row.id, z.uuid().parse(editId), body);
  fail("NOT_FOUND", 404);
}

type Proposed = Change & {
  evidence: string | null;
  reset_uses: boolean;
  forget?: boolean;
};

function makePreview(
  id: string,
  revision: number,
  proposals: Proposed[],
): Preview {
  const changes = proposals.map((p) => ({
    fact_id: p.fact_id,
    field: p.field,
    before: p.before,
    after: p.after,
    source_turn_id: p.source_turn_id,
    affected_outputs: p.affected_outputs,
  }));
  return {
    edit_id: id,
    base_profile_revision: revision,
    changes,
    affected_outputs: [...new Set(changes.flatMap((c) => c.affected_outputs))],
    permissions_changed: proposals.some((p) => p.reset_uses),
  };
}

// A duration restatement is not new evidence. Check both newly parsed
// corrections and stored previews from older builds, before any side effects.
function sameTrip({ field, before, after }: Change) {
  if (field === "travel_limit") return before === after;
  if (
    !before ||
    !isCommute({ field, value: before }) ||
    !isCommute({ field, value: after })
  )
    return false;
  return Number(before.match(/\d+/)?.[0]) === Number(after.match(/\d+/)?.[0]);
}

async function proposals(ctx: Ctx, profile: Profile, id: string) {
  const result = await ctx.db.query<{ changes: Proposed[] }>(
    `SELECT changes FROM edit_previews WHERE member_id=$1 AND id=$2 AND base_revision=$3 AND expires_at>$4`,
    [ctx.owner, id, profile.profile_revision, ctx.now],
  );
  const changes = result.rows[0]?.changes;
  if (!changes) fail("STALE", 409);
  for (const proposal of changes) {
    const f = profile.review.facts.find(
      (fact) => fact.field === proposal.field,
    );
    if (
      sameTrip(proposal) ||
      (f?.source_turn_id ?? null) !== proposal.source_turn_id ||
      (f?.value ?? null) !== proposal.before
    )
      fail("STALE", 409);
  }
  return changes;
}

async function preview(ctx: Ctx, profile: Profile, body: unknown) {
  const input = previewInput.parse(body);
  const pendingOffer = !!(
    await ctx.db.query(
      "SELECT 1 FROM member_slots WHERE member_id=$1 AND connection_id IS NULL",
      [ctx.owner],
    )
  ).rowCount;
  ensureRevision(profile, input.expected_profile_revision);
  if (ctx.replay?.reference) {
    return makePreview(
      ctx.replay.reference,
      profile.profile_revision,
      await proposals(ctx, profile, ctx.replay.reference),
    );
  }
  const facts = profile.review.facts;
  const text = input.text.normalize("NFC");
  if (prohibited(text)) fail("REPHRASE_PRIVATELY");
  const wantsRemoval = /remove (?:my )?(?:running )?route/i.test(text);
  if (wantsRemoval && !input.route_action) fail("CLARIFY_ROUTE");
  if (input.route_action && !wantsRemoval) fail("CLARIFY_ROUTE");
  const proposed: Proposed[] = [];
  const activeReport =
    ctx.reportAllowed &&
    !!(
      await ctx.db.query(
        "SELECT 1 FROM report_heads WHERE member_id=$1 AND active",
        [ctx.owner],
      )
    ).rowCount;
  const citations = activeReport ? projectReportEvidence(facts) : [];
  for (const part of correctionParts(text)) {
    if (
      /^remove (?:my )?(?:running )?route(?: but keep the weekend activity)?$/i.test(
        part,
      )
    ) {
      const route =
        facts.find((f) => f.field === "route") ?? fail("CLARIFY_ROUTE");
      const erase = input.route_action === "forget";
      const effects = erase
        ? ["private_source_removed", "weekend_activity_unchanged"]
        : ["private_only"];
      if (
        erase &&
        activeReport &&
        citations.some((e) => e.source_turn_id === route.source_turn_id)
      )
        effects.push("private_report");
      proposed.push({
        field: "route",
        fact_id: route.fact_id,
        before: route.value,
        after: erase ? "Forget route and erase its source" : "Keep private",
        source_turn_id: route.source_turn_id,
        affected_outputs: effects,
        evidence: null,
        reset_uses: false,
        forget: erase,
      });
      continue;
    }
    if (
      /^(?:keep (?:my |the )?(?:running )?route private|hide (?:my |the )?(?:running )?route)$/i.test(
        part,
      )
    ) {
      const f = facts.find((f) => f.field === "route") ?? fail("CLARIFY_ROUTE");
      proposed.push({
        field: "route",
        fact_id: f.fact_id,
        before: f.value,
        after: "Keep private",
        source_turn_id: f.source_turn_id,
        reset_uses: false,
        evidence: null,
        affected_outputs: ["private_only"],
      });
      continue;
    }
    if (!consistentCorrection(part, facts)) fail("CLARIFY_CHANGE");
    const claims = supportedClaims(part, randomUUID(), "Review");
    if (!claims.length) fail("CLARIFY_CHANGE");
    for (const c of claims) {
      if (/clarification/i.test(c.value)) fail("CLARIFY_CHANGE");
      const f = facts.find((fact) => fact.field === c.field);
      // A trip to work and an unrelated private activity share the example
      // slot. A correction must never silently replace one with the other.
      if (f && isCommute(f) !== isCommute(c)) fail("CLARIFY_CHANGE");
      const effects = ["profile"];
      if (pendingOffer) effects.push("pending_proposal");
      if (f?.use_for_matching) effects.push("matching_withdrawn");
      if (f?.share_allowed) effects.push("portrait_withdrawn");
      if (
        activeReport &&
        (citations.some((source) => source.field === c.field) ||
          ((!privateOnly(c) || isReportExample(c.field)) &&
            c.field !== "boundary" &&
            citationSchema.safeParse({
              field: c.field,
              quote: c.quote,
              source_turn_id: c.source_turn_id,
              evidence_span: c.evidence_span,
            }).success))
      )
        effects.push("private_report");
      if (privateOnly(c)) effects.push("private_only");
      proposed.push({
        field: c.field,
        fact_id: f?.fact_id ?? randomUUID(),
        before: f?.value ?? null,
        after: c.value,
        source_turn_id: f?.source_turn_id ?? null,
        evidence: c.quote,
        affected_outputs: effects,
        reset_uses: !!(f?.use_for_matching || f?.share_allowed),
      });
    }
  }
  if (
    !proposed.length ||
    new Set(proposed.map((c) => c.field)).size !== proposed.length
  )
    fail("CLARIFY_CHANGE");
  const changes = proposed.filter((change) => !sameTrip(change));
  if (!changes.length)
    fail(
      proposed.some((c) => c.field === "travel_limit")
        ? "TRAVEL_UNCHANGED"
        : "COMMUTE_UNCHANGED",
    );
  // An edit preview describes which uses will stop. A grant can end
  // without a profile revision, so expire the preview at the first such change.
  const expires = changes.reduce((limit, change) => {
    const fact = facts.find((f) => f.fact_id === change.fact_id);
    return fact ? Math.min(limit, previewEnd(fact)) : limit;
  }, +ctx.now + 600_000);
  const { rows } = await ctx.db.query<{ id: string }>(
    `INSERT INTO edit_previews(member_id,base_revision,changes,expires_at) VALUES ($1,$2,$3,$4) RETURNING id`,
    [
      ctx.owner,
      profile.profile_revision,
      JSON.stringify(changes),
      new Date(expires),
    ],
  );
  return makePreview(rows[0].id, profile.profile_revision, changes);
}

async function apply(
  ctx: Ctx,
  profile: Profile,
  interviewId: string,
  id: string,
  body: unknown,
) {
  const input = applyInput.parse(body);
  ensureRevision(profile, input.expected_profile_revision);
  const changes = await proposals(ctx, profile, id);
  const selected = changes.filter((change) =>
    input.fact_ids.includes(change.fact_id),
  );
  if (selected.length !== input.fact_ids.length) fail("INVALID_SELECTION");
  // A fresh answer must not reuse the identity, grants or strength of a
  // lapsed source before cleanup. The member lock covers cleanup and apply.
  await expireSources(ctx, ctx.now);
  const before = await reportEvidence(ctx);
  for (const change of selected) {
    if (change.forget)
      await eraseSources(
        ctx,
        profile,
        interviewId,
        factById(profile, change.fact_id),
      );
  }
  // Revising an example is not a new occasion. Corrections submitted
  // together also cannot create two independent observations.
  const occasion =
    profile.review.facts.find(
      (f) =>
        (f.field === "planned_example" || f.field === "spontaneous_example") &&
        selected.some((c) => c.fact_id === f.fact_id),
    )?.occasion_id ?? randomUUID();
  for (const change of selected) {
    if (!change.evidence) continue; // Route is private by policy. Never replace the original route.
    const assertions = await addTurn(
      ctx,
      interviewId,
      change.evidence,
      "correction",
      undefined,
      "Review",
      "text",
      occasion,
    );
    const c =
      assertions.find(
        (a) => a.field === change.field && a.value === change.after,
      ) ?? fail("INVALID_EVIDENCE");
    // Keep an existing search hold until the member explicitly confirms the
    // revised requirement in Review or the firm matching preview.
    const firm = profile.review.facts.some(
      (f) => f.fact_id === change.fact_id && f.strength === "requirement",
    );
    await ctx.db.query(
      `INSERT INTO facts(id,member_id,field,value,source_turn_id,start_pos,end_pos,private_only,confirmed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (member_id,field) DO UPDATE SET value=excluded.value,source_turn_id=excluded.source_turn_id,
         start_pos=excluded.start_pos,end_pos=excluded.end_pos,private_only=excluded.private_only,
         confirmed_at=excluded.confirmed_at,revision=facts.revision+1,approved_wording=NULL,use_for_matching=false,
         conflict=false`,
      [
        change.fact_id,
        ctx.owner,
        c.field,
        c.value,
        c.source_turn_id,
        c.evidence_span.start,
        c.evidence_span.end,
        privateOnly(c),
        firm ? null : ctx.now,
      ],
    );
    await grant(ctx, "matching", false, change.fact_id);
    await grant(ctx, "sharing", false, change.fact_id);
  }
  await bump(ctx);
  if (!isDeepStrictEqual(before, await reportEvidence(ctx)))
    await invalidateReport(ctx, true);
  return getProfile(ctx);
}

async function forget(
  ctx: Ctx,
  profile: Profile,
  interviewId: string,
  body: unknown,
) {
  const input = forgetInput.parse(body);
  ensureRevision(profile, input.expected_profile_revision);
  const target = factById(profile, input.fact_id);
  // Erasing an older mixed answer can cascade to expired facts. Retire their
  // grants and readiness first, while the original evidence is still present.
  await expireSources(ctx, ctx.now);
  const before = await reportEvidence(ctx);
  await eraseSources(ctx, profile, interviewId, target);
  await bump(ctx);
  if (!isDeepStrictEqual(before, await reportEvidence(ctx)))
    await invalidateReport(ctx, true);
  return getProfile(ctx);
}

async function eraseSources(
  ctx: Ctx,
  profile: Profile,
  interviewId: string,
  target: Fact,
) {
  const { rows } = await ctx.db.query<{
    id: string;
    occasion_id: string;
    created_at: Date;
    expires_at: Date;
    topic: Topic | null;
    mode: Interview["mode"];
  }>(
    "SELECT id,occasion_id,created_at,expires_at,topic,mode FROM turns WHERE member_id=$1 AND $2=ANY(fields)",
    [ctx.owner, target.field],
  );
  // Erase all historical occurrences. Any still-current independent evidence
  // from a mixed turn gets its own immutable source with the original expiry.
  for (const fact of profile.review.facts) {
    const current = rows.find((row) => row.id === fact.source_turn_id);
    if (!current || fact.field === target.field) continue;
    const kept = await addTurn(
      ctx,
      interviewId,
      fact.quote,
      "retained",
      current,
      current.topic ?? undefined,
      current.mode,
    );
    const source = kept.find((c) => c.field === fact.field);
    if (!source || kept.some((c) => c.field === target.field))
      fail("MIXED_EVIDENCE", 409);
    await ctx.db.query(
      "UPDATE facts SET source_turn_id=$3,start_pos=$4,end_pos=$5,revision=revision+1 WHERE member_id=$1 AND id=$2",
      [
        ctx.owner,
        fact.fact_id,
        source.source_turn_id,
        source.evidence_span.start,
        source.evidence_span.end,
      ],
    );
  }
  await grant(ctx, "matching", false, target.fact_id);
  await grant(ctx, "sharing", false, target.fact_id);
  await ctx.db.query(
    "DELETE FROM turns WHERE member_id=$1 AND id=ANY($2::uuid[])",
    [ctx.owner, rows.map((r) => r.id)],
  );
}
