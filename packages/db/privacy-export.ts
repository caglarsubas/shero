import {
  exportAuthentication,
  exportConfirmation,
  type ExportChallenge,
  type ExportStatus,
  type PersonalExport,
} from "../contracts/privacy-export";
import { projectMatching, projectPortrait } from "../domain/interview";
import { digest, syntheticProviders } from "../providers/local";
import { getSetup } from "./account";
import { clock, context, type Ctx, fail, transaction } from "./core";
import { getProfile } from "./interview";

// The worker prepares references only. Download intersects them with the
// current owner projection so a later grant cannot add new material.
type Reference = {
  id: string;
  revision: number;
  matching: boolean;
  sharing: boolean;
};
type Job = {
  id: string;
  expires_at: Date;
  state: Exclude<ExportStatus["state"], "idle">;
  manifest: Reference[] | null;
};
const base = "me/privacy/export";
const unavailable = () => fail("EXPORT_UNAVAILABLE", 409);
const denied = () => fail("EXPORT_AUTH_REQUIRED", 403);
const provider = syntheticProviders();

async function current({ db, owner }: Ctx, login: string) {
  const {
    rows: [job],
  } = await db.query<Job>(
    `SELECT id,expires_at,manifest,
       CASE WHEN downloaded_at IS NOT NULL THEN 'downloaded'
            WHEN expires_at<=ops_now() THEN 'expired'
            WHEN ready_at IS NULL THEN 'queued' ELSE 'ready' END AS state
     FROM privacy_exports WHERE session_id=$1 AND member_id=$2`,
    [login, owner],
  );
  return job;
}
function status(job?: Job): ExportStatus {
  return {
    state: job?.state ?? "idle",
    expires_at: job?.expires_at.toISOString() ?? null,
  };
}

async function authorize(
  ctx: Ctx,
  login: string,
  actor: string,
  body: unknown,
  job?: Job,
): Promise<ExportChallenge> {
  const { owner, db, replay } = ctx;
  const auth = exportAuthentication.parse(body);
  if (auth.actor !== actor || provider.auth(auth.actor) !== "member")
    return denied();
  const download = auth.purpose === "download";
  if (download && job?.state !== "ready") return unavailable();
  type Proof = { id: string; expires_at: Date };
  const {
    rows: [proof],
  } = replay
    ? await db.query<Proof>(
        `SELECT id,expires_at FROM privacy_export_challenges
        WHERE session_id=$1 AND member_id=$2 AND purpose=$3 AND expires_at>ops_now()`,
        [login, owner, auth.purpose],
      )
    : await db.query<Proof>(
        `INSERT INTO privacy_export_challenges(session_id,member_id,purpose,export_id,expires_at)
         VALUES($1,$2,$3,$4,least(ops_now()+interval '2 minutes',$5::timestamptz))
       ON CONFLICT(session_id) DO UPDATE SET id=excluded.id,purpose=excluded.purpose,
         export_id=excluded.export_id,expires_at=excluded.expires_at
       RETURNING id,expires_at`,
        [
          login,
          owner,
          auth.purpose,
          download ? job?.id : null,
          download ? job?.expires_at : null,
        ],
      );
  // A receipt identifies the proof without storing a redeemable challenge.
  if (!proof || (replay && digest(proof.id) !== replay.reference))
    return denied();
  ctx.reference = digest(proof.id);
  return { challenge: proof.id, expires_at: proof.expires_at.toISOString() };
}

async function queue(ctx: Ctx, login: string): Promise<ExportStatus> {
  const { db, owner } = ctx;
  await db.query(
    "DELETE FROM privacy_exports WHERE session_id=$1 AND member_id=$2",
    [login, owner],
  );
  const {
    rows: [event],
  } = await db.query<{ aggregate_id: string }>(
    `WITH job AS (
       INSERT INTO privacy_exports(member_id,session_id) VALUES($1,$2) RETURNING id,requested_at
     ) INSERT INTO outbox(event_type,schema_version,aggregate_id,aggregate_version,occurred_at)
       SELECT 'export.requested',1,id,1,requested_at FROM job RETURNING aggregate_id`,
    [owner, login],
  );
  ctx.reference = event.aggregate_id;
  return status(await current(ctx, login));
}

async function download(
  ctx: Ctx,
  job: Job,
  deadline: Date,
): Promise<PersonalExport> {
  const { db, owner } = ctx;
  if (!job.manifest) return unavailable();
  const setup = await getSetup(ctx);
  ctx.now = await clock(db);
  const facts = setup.can_interview ? (await getProfile(ctx)).review.facts : [];
  const refs = new Map(job.manifest.map((r) => [r.id, r]));
  // This consumes the grant atomically. Retrying a lost download requires
  // a new request, never a second copy from a receipt or a cached file.
  const {
    rows: [receipt],
  } = await db.query<{ downloaded_at: Date }>(
    `UPDATE privacy_exports SET downloaded_at=ops_now(),manifest=NULL
     WHERE id=$1 AND member_id=$2 AND downloaded_at IS NULL AND ready_at IS NOT NULL
       AND expires_at>ops_now() AND $3::timestamptz>ops_now() RETURNING downloaded_at`,
    [job.id, owner, deadline],
  );
  if (!receipt) return unavailable();
  const generated_at = receipt.downloaded_at.toISOString();
  const selected = facts.filter(
    (f) =>
      refs.get(f.fact_id)?.revision === f.revision &&
      f.source_expires_at > generated_at,
  );
  return {
    generated_at,
    account: { paused: setup.paused },
    permissions: {
      processing: setup.processing,
      report: setup.report,
      voice: setup.voice,
      research: setup.research,
      reminders: setup.alerts,
    },
    matching: projectMatching(
      selected.filter(
        (f) =>
          refs.get(f.fact_id)?.matching &&
          (!f.matching_until || f.matching_until > generated_at),
      ),
    ),
    portrait: projectPortrait(
      selected.filter(
        (f) =>
          refs.get(f.fact_id)?.sharing &&
          (!f.sharing_until || f.sharing_until > generated_at),
      ),
    ),
  };
}

export async function exportRoute(
  ctx: Ctx,
  method: string,
  path: string,
  body: unknown,
  sessionHash?: string,
): Promise<ExportStatus | ExportChallenge | PersonalExport> {
  const { db, owner, replay } = ctx;
  // Even integration calls need a real, current synthetic login.
  const {
    rows: [client],
  } = await db.query<{ id: string; actor: string }>(
    `SELECT s.id,m.actor FROM sessions s JOIN members m ON m.id=s.member_id
     JOIN account_contacts c ON c.member_id=m.id
     WHERE s.member_id=$1 AND s.token_hash=$2 AND s.expires_at>clock_timestamp()
       AND s.auth_provider='local-fixture-v1' AND s.verified_role='member'
       AND m.role='member' AND NOT m.suspended AND m.deleted_at IS NULL FOR SHARE OF s`,
    [owner, sessionHash],
  );
  if (!client) fail("LOGIN_REQUIRED", 401);
  const job = await current(ctx, client.id);
  if (method === "GET" && path === base) return status(job);
  if (method !== "POST") fail("NOT_FOUND", 404);
  if (path === `${base}/challenge`)
    return authorize(ctx, client.id, client.actor, body, job);
  const redeem = path === `${base}/download`;
  if (!redeem && path !== base) fail("NOT_FOUND", 404);
  const { challenge } = exportConfirmation.parse(body);
  if (replay) {
    if (redeem || !job || job.id !== replay.reference) return unavailable();
    return status(job);
  }
  if (redeem && job?.state !== "ready") return unavailable();
  const {
    rows: [proof],
  } = await db.query<{ expires_at: Date }>(
    `DELETE FROM privacy_export_challenges WHERE session_id=$1 AND member_id=$2
       AND id=$3 AND purpose=$4 AND export_id IS NOT DISTINCT FROM $5::uuid
       AND expires_at>ops_now() RETURNING expires_at`,
    [
      client.id,
      owner,
      challenge,
      redeem ? "download" : "request",
      redeem ? job.id : null,
    ],
  );
  if (!proof) return denied();
  if (!redeem) return queue(ctx, client.id);
  ctx.reference = job.id;
  return download(ctx, job, proof.expires_at);
}

// No external calls or long-lived lease. The owner lock and event effect
// commit with the manifest. A crash rolls all three back together.
export async function dispatchExport(): Promise<boolean> {
  return transaction(async (db) => {
    const {
      rows: [event],
    } = await db.query<{ event_id: string; member_id: string; id: string }>(
      `SELECT o.event_id,e.member_id,e.id
       FROM outbox o JOIN privacy_exports e ON e.id=o.aggregate_id
       JOIN members m ON m.id=e.member_id JOIN sessions s ON s.id=e.session_id AND s.member_id=m.id
       WHERE o.event_type='export.requested' AND o.schema_version=1 AND o.aggregate_version=1
         AND e.ready_at IS NULL AND e.expires_at>ops_now()
         AND NOT EXISTS (SELECT 1 FROM job_effects j WHERE j.event_id=o.event_id)
         AND s.expires_at>clock_timestamp() AND s.auth_provider='local-fixture-v1' AND s.verified_role='member'
         AND m.role='member' AND NOT m.suspended AND m.deleted_at IS NULL
       ORDER BY e.requested_at,e.id LIMIT 1 FOR UPDATE OF m,e SKIP LOCKED FOR SHARE OF s SKIP LOCKED`,
    );
    if (!event) return false;
    const ctx = await context(db, event.member_id);
    const facts = (await getSetup(ctx)).can_interview
      ? (await getProfile(ctx)).review.facts
      : [];
    const refs: Reference[] = facts
      .filter((f) => f.confirmed && (f.use_for_matching || f.share_allowed))
      .map((f) => ({
        id: f.fact_id,
        revision: f.revision,
        matching: f.use_for_matching,
        sharing: f.share_allowed,
      }));
    await db.query(
      `WITH published AS (
         UPDATE privacy_exports SET ready_at=ops_now(),manifest=$2
         WHERE id=$1 AND expires_at>ops_now() AND ready_at IS NULL RETURNING ready_at
       ) INSERT INTO job_effects(event_id,effect_type,completed_at)
         SELECT $3,'export.prepared',ready_at FROM published`,
      [event.id, JSON.stringify(refs), event.event_id],
    );
    return true;
  });
}
