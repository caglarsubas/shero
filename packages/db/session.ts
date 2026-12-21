import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import {
  keyInput,
  nothing,
  signIn,
  signInApproval,
  signInStart,
} from "../contracts/account";
import { digest, syntheticProviders } from "../providers/local";
import type { AccessReply } from "../contracts/account-access";
import {
  accessEvent,
  accessPath,
  accountAccess,
  deviceClass,
} from "./account-access";
import { stopVoice } from "./voice";
import { context, fail, transaction } from "./core";
import { config } from "./config";

type SessionRow = {
  id: string;
  member_id: string | null;
  csrf: string;
  actor: string | null;
  role: string | null;
  device: string;
};

const providers = syntheticProviders();
type SessionResult = {
  owner: string | null;
  hash: string;
  cookie?: string;
  data:
    | AccessReply
    | { csrf: string; actor: string | null; role: string | null }
    | { challenge: string; staff: boolean }
    | { approval: string };
};
const verified = `
  s.auth_provider='local-fixture-v1' AND s.verified_role=m.role
  AND (m.role='member' OR (s.second_factor_at IS NOT NULL AND EXISTS
    (SELECT FROM staff_terms t WHERE t.staff_id=m.id AND t.assigned_role=m.role AND t.expires_at>ops_now())))
  AND ((NOT m.suspended AND m.deleted_at IS NULL)
    OR (m.role='member' AND m.deleted_at IS NOT NULL))`;

// The auth handoff and command are separate transactions. Verify again
// after member locks and on return, including when replaying a receipt.
export async function requireSession(
  db: PoolClient,
  owner: string,
  hash: string | undefined,
) {
  // Only the isolated integration fixtures call the domain service directly.
  if (config.test && hash === undefined) return;
  if (
    !hash ||
    !(
      await db.query(
        `SELECT 1 FROM sessions s JOIN members m ON m.id=s.member_id
    WHERE s.member_id=$1 AND s.token_hash=$2 AND s.expires_at>clock_timestamp()
      AND ${verified} FOR SHARE OF s`,
        [owner, hash],
      )
    ).rowCount
  )
    fail("LOGIN_REQUIRED", 401);
}

export async function staffAccess(
  db: PoolClient,
  staff: string,
  event:
    "signed_in" | "signed_out" | "denied" | "read" | "write" | "factor_denied",
  path = "session",
) {
  const scope = path.split("/")[0];
  await db.query(
    "INSERT INTO staff_access_log(staff_id,event,scope) VALUES ($1,$2,$3)",
    [
      staff,
      event,
      ["session", "operations", "reviews", "safety"].includes(scope)
        ? scope
        : "other",
    ],
  );
}

async function challengeFor(db: PoolClient, id: string, challenge: string) {
  const {
    rows: [proof],
  } = await db.query<{
    member_id: string;
    actor: string;
    role: string;
    approval: string | null;
  }>(
    `
    SELECT c.member_id,c.role,m.actor,c.approval
    FROM session_challenges c JOIN members m ON m.id=c.member_id
    WHERE c.session_id=$1 AND c.id=$2 AND c.role=m.role
      AND ((NOT m.suspended AND m.deleted_at IS NULL)
        OR (m.role='member' AND m.deleted_at IS NOT NULL))
      AND (m.role='member' OR EXISTS(SELECT FROM staff_terms t WHERE t.staff_id=m.id AND t.assigned_role=m.role AND t.expires_at>ops_now()))
      AND c.expires_at>clock_timestamp() FOR UPDATE OF c FOR SHARE OF m`,
    [id, challenge],
  );
  if (!proof || providers.auth(proof.actor) !== proof.role)
    fail("SIGN_IN_EXPIRED", 403);
  return proof;
}

export async function session(
  token: string | undefined,
  method: string,
  path: string,
  body: unknown,
  csrf: string | null,
  key: string | undefined,
  agent: string | null = null,
): Promise<SessionResult> {
  const read = method === "GET";
  const sessionRoute = path === "session";
  const cancel = path === "session/challenge" && method === "DELETE";
  const start = path === "session/challenge" && !cancel;
  const approve = path === "session/approval";
  if (!config.runtime) fail("LOCAL_ONLY", 403);
  if ((start || approve) && method !== "POST") fail("INVALID_PATH", 404);
  const result = await transaction(async (db) => {
    let hash = digest(token ?? "");
    const access = accessPath(path);
    if (access) {
      // A remote sign-out may delete another browser's session. Serialize
      // member operations before locking individual rows, in the same order
      // as execute(). Revalidate the cookie after waiting for this lock.
      await db.query(
        `SELECT FROM members m JOIN sessions s ON s.member_id=m.id
         WHERE s.token_hash=$1 AND s.expires_at>clock_timestamp() FOR UPDATE OF m`,
        [hash],
      );
    }
    const {
      rows: [row],
    } = await db.query<SessionRow>(
      `SELECT s.id,s.member_id,s.csrf,m.actor,m.role,s.device
      FROM sessions s LEFT JOIN members m ON s.member_id=m.id
      WHERE s.token_hash=$1 AND s.expires_at>clock_timestamp()
        AND (s.member_id IS NULL OR (${verified})) FOR UPDATE OF s`,
      [hash],
    );
    if (!row) {
      if (!sessionRoute || !read) fail("LOGIN_REQUIRED", 401);
      const secret = randomBytes(32).toString("hex");
      await db.query(
        "DELETE FROM sessions WHERE expires_at<=clock_timestamp()",
      );
      const created = await db.query(
        "INSERT INTO sessions(token_hash,expires_at) VALUES ($1,clock_timestamp()+interval '12 hours') RETURNING csrf",
        [digest(secret)],
      );
      return {
        cookie: secret,
        data: { csrf: created.rows[0].csrf as string, actor: null, role: null },
        owner: null,
        hash: digest(secret),
      };
    }
    if (read && csrf && row.csrf !== csrf) fail("CSRF_REQUIRED", 403);
    if (!read) {
      if (csrf !== row.csrf) fail("CSRF_REQUIRED", 403);
      keyInput.parse(key);
    }
    const current = () => ({
      owner: row.member_id,
      data: { actor: row.actor, role: row.role, csrf: row.csrf },
      hash,
    });
    let recovered:
      { member_id: string; actor: string; role: "member" } | undefined;
    if (access) {
      const response = await accountAccess(db, row, method, path, body, key);
      if (!("recovered" in response))
        return { owner: row.member_id, hash, data: response };
      recovered = response.recovered;
    }
    if (!access && !sessionRoute && !start && !approve && !cancel) {
      if (!row.member_id) fail("LOGIN_REQUIRED", 401);
      return current();
    }
    if (read) return current();

    const action = recovered
      ? "recover"
      : start
        ? "challenge"
        : approve
          ? "approval"
          : cancel
            ? "cancel"
            : method;
    const fp = digest(JSON.stringify(body));
    const {
      rows: [prior],
    } = await db.query(
      "SELECT fingerprint,challenge_id FROM session_receipts WHERE session_id=$1 AND method=$2 AND key=$3",
      [row.id, action, key],
    );
    if (prior && prior.fingerprint !== fp) fail("KEY_REUSED", 409);
    const record = (challenge?: string) =>
      db.query(
        "INSERT INTO session_receipts(session_id,method,key,fingerprint,challenge_id) VALUES ($1,$2,$3,$4,$5)",
        [row.id, action, key, fp, challenge ?? null],
      );
    if (cancel) {
      const { challenge } = signInApproval.parse(body);
      if (!prior) {
        await db.query(
          "DELETE FROM session_challenges WHERE session_id=$1 AND id=$2",
          [row.id, challenge],
        );
        await record(challenge);
      }
      return current();
    }
    if (start) {
      const { actor } = signInStart.parse(body);
      const role = providers.auth(actor);
      if (!role) fail("FIXTURE_ONLY", 403);
      let challenge: string;
      if (prior) {
        challenge = prior.challenge_id;
        await challengeFor(db, row.id, challenge);
      } else {
        const {
          rows: [issued],
        } = await db.query(
          `
          INSERT INTO session_challenges(session_id,member_id,role,expires_at)
          SELECT $1,id,role,clock_timestamp()+interval '2 minutes' FROM members
          WHERE actor=$2 AND role=$3
            AND (role='member' OR EXISTS(SELECT FROM staff_terms t WHERE t.staff_id=members.id AND t.assigned_role=members.role AND t.expires_at>ops_now()))
            AND ((NOT suspended AND deleted_at IS NULL)
            OR (role='member' AND deleted_at IS NOT NULL)) FOR SHARE
          ON CONFLICT(session_id) DO UPDATE SET id=excluded.id,member_id=excluded.member_id,
            role=excluded.role,approval=NULL,expires_at=excluded.expires_at
          RETURNING id`,
          [row.id, actor, role],
        );
        if (!issued) fail("ACCESS_DENIED", 403);
        challenge = issued.id;
        await record(challenge);
      }
      return {
        owner: null,
        hash,
        data: { challenge, staff: role !== "member" },
      };
    }

    if (approve) {
      // The local second-device approval is simulated in the same browser.
      // It never signs the user in and cannot satisfy a different challenge.
      const { challenge } = signInApproval.parse(body);
      const proof = await challengeFor(db, row.id, challenge);
      if (proof.role === "member") fail("ACCESS_DENIED", 403);
      const {
        rows: [approved],
      } = await db.query(
        "UPDATE session_challenges SET approval=coalesce(approval,gen_random_uuid()) WHERE id=$1 RETURNING approval",
        [challenge],
      );
      if (!prior) await record(challenge);
      return {
        owner: null,
        hash,
        data: { approval: approved.approval as string },
      };
    }
    if (prior) return current();
    let target: Awaited<ReturnType<typeof challengeFor>> | undefined;
    if (recovered) {
      target = { ...recovered, approval: null };
    } else if (method === "POST") {
      const { challenge, approval } = signIn.parse(body);
      target = await challengeFor(db, row.id, challenge);
      if (
        target.role !== "member" &&
        (!approval || target.approval !== approval)
      ) {
        await staffAccess(db, target.member_id, "factor_denied");
        return { denied: true };
      }
      if (target.role === "member" && approval) fail("ACCESS_DENIED", 403);
    } else {
      nothing.parse(body);
    }
    if (row.member_id && row.role === "member")
      await stopVoice(await context(db, row.member_id));
    if (row.member_id && row.role !== "member")
      await staffAccess(db, row.member_id, "signed_out");
    if (target && target.role !== "member")
      await staffAccess(db, target.member_id, "signed_in");

    const cookie = randomBytes(32).toString("hex");
    hash = digest(cookie);
    row.actor = target?.actor ?? null;
    row.role = target?.role ?? null;
    row.member_id = target?.member_id ?? null;
    const device = deviceClass(agent);
    // Never transfer a device authorization, an open proof, or an earlier
    // member's idempotency receipt across a browser identity change.
    await db.query("DELETE FROM device_tokens WHERE session_id=$1", [row.id]);
    await db.query("DELETE FROM access_attempts WHERE session_id=$1", [row.id]);
    await db.query(
      "DELETE FROM session_receipts WHERE session_id=$1 AND (method LIKE 'me/%' OR method='recover')",
      [row.id],
    );
    const {
      rows: [rotated],
    } = await db.query(
      `UPDATE sessions SET member_id=$1,csrf=gen_random_uuid(),token_hash=$2,
        auth_provider=CASE WHEN $1::uuid IS NOT NULL THEN 'local-fixture-v1' END,
        verified_role=$3,second_factor_at=CASE WHEN $3<>'member' THEN clock_timestamp() END,
        device_id=gen_random_uuid(),device=$5,started_at=ops_now(),
        expires_at=clock_timestamp()+interval '12 hours' WHERE id=$4 RETURNING csrf`,
      [row.member_id, hash, row.role, row.id, device],
    );
    row.csrf = rotated.csrf;
    if (row.member_id && row.role === "member")
      await accessEvent(
        db,
        row.member_id,
        recovered ? "recovered" : "sign_in",
        device,
      );
    await db.query("DELETE FROM session_challenges WHERE session_id=$1", [
      row.id,
    ]);
    await record();
    return { ...current(), cookie };
  });
  if ("denied" in result) fail("SECOND_FACTOR_REQUIRED", 403);
  return result;
}
