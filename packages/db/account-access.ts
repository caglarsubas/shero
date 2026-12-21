import type { PoolClient } from "pg";
import {
  type AccessReply,
  type AccessView,
  type ContactChannel,
  contactCommand,
  recoveryCommand,
  revokeSession,
} from "../contracts/account-access";
import { digest } from "../providers/local";
import { clock, context, fail } from "./core";
import { stopVoice } from "./voice";

export function accessPath(path: string) {
  return (
    path === "me/recovery" || path === "me/sessions" || path === "me/contact"
  );
}

// Never persist a user agent, IP address, model, fingerprint or inferred location.
export function deviceClass(agent: string | null) {
  return (
    ["iPhone", "iPad", "Android", "Mac", "Windows", "Linux"].find((label) =>
      agent?.includes(label),
    ) ?? "Browser"
  );
}

type Client = {
  id: string;
  member_id: string | null;
  role: string | null;
  device: string;
};
type Owner = {
  member_id: string;
  actor: string;
  email_version: number;
  phone_version: number;
};
type Attempt = Owner & {
  id: string;
  expires_at: Date;
  purpose: ContactChannel | "recovery";
  current_verified: boolean;
  inbox_nonce: string | null;
};
type Recovered = {
  recovered: { member_id: string; actor: string; role: "member" };
};
const expired = (): never => fail("PROOF_EXPIRED", 409);
const ownerFields = `SELECT m.actor,c.* FROM account_contacts c JOIN members m ON m.id=c.member_id
  WHERE m.role='member' AND NOT m.suspended AND m.deleted_at IS NULL`;

// A–J have two fixed fictional destinations each. The contact version always
// advances, even if a member eventually switches back to the original fixture.
function mask(owner: Owner, channel: ContactChannel, replacement = false) {
  const version =
    channel === "phone" ? owner.phone_version : owner.email_version;
  const slot = (version - 1 + Number(replacement)) % 2;
  const suffix = String(owner.actor.charCodeAt(0) - 64 + slot * 10).padStart(
    2,
    "0",
  );
  return channel === "phone"
    ? `••• ••• 01${suffix}`
    : `m•••${suffix}@example.invalid`;
}

const events = {
  sign_in: "Signed in",
  recovered: "Account recovered",
  revoked: "Remote sign-out",
  change_email: "Email changed",
  change_phone: "Phone changed",
} as const;

export async function accessEvent(
  db: PoolClient,
  owner: string,
  event: keyof typeof events,
  device: string,
) {
  // A deleted, safety-only identity may still sign in to report a concern.
  // Never recreate its access profile, history or contacts.
  const contact = await db.query(
    "SELECT FROM account_contacts WHERE member_id=$1 FOR UPDATE",
    [owner],
  );
  if (!contact.rowCount) return;
  await db.query(
    "INSERT INTO sign_in_history(member_id,event,device,at) VALUES($1,$2,$3,ops_now())",
    [owner, event, device],
  );
  await db.query(
    `DELETE FROM sign_in_history WHERE member_id=$1 AND id IN (
    SELECT id FROM sign_in_history WHERE member_id=$1 ORDER BY id DESC OFFSET 10)`,
    [owner],
  );
}

async function view(
  db: PoolClient,
  owner: Owner,
  client: Client,
): Promise<AccessView> {
  const { member_id } = owner;
  const { rows: sessions } = await db.query(
    `SELECT device_id AS id,id=$2 AS current,device,started_at FROM sessions
     WHERE member_id=$1 AND auth_provider='local-fixture-v1' AND verified_role='member'
       AND expires_at>clock_timestamp() ORDER BY current DESC,started_at DESC,device_id`,
    [member_id, client.id],
  );
  const { rows: history } = await db.query<{
    event: keyof typeof events;
    device: string;
    at: Date;
  }>(
    "SELECT event,device,at FROM sign_in_history WHERE member_id=$1 ORDER BY id DESC LIMIT 10",
    [member_id],
  );
  const { rows: notices } = await db.query(
    "SELECT channel,event,at FROM account_notices WHERE member_id=$1 ORDER BY id DESC LIMIT 10",
    [member_id],
  );
  return {
    contacts: { email: mask(owner, "email"), phone: mask(owner, "phone") },
    sessions: sessions.map((s) => ({
      ...s,
      started_at: s.started_at.toISOString(),
    })),
    history: history.map((h) => ({
      event: `${events[h.event]} · ${h.device}`,
      at: h.at.toISOString(),
    })),
    notices: notices.map((n) => ({
      channel: n.channel,
      event:
        n.event === "recovered"
          ? "Account access was recovered."
          : "Your sign-in details changed.",
      at: n.at.toISOString(),
    })),
  };
}

async function clearExchanges(db: PoolClient, owner: string) {
  await db.query(
    "DELETE FROM pending_number_exchanges WHERE $1 IN (member_id,peer_id)",
    [owner],
  );
}

// The member is locked for this entire authority change. Revoke in-flight
// attempts and old device authorizations, including the current device token.
// Only a verified contact change keeps its originating login.
async function secureAccount(
  db: PoolClient,
  owner: Owner,
  keep: string | null,
) {
  const { member_id } = owner;
  await stopVoice(await context(db, member_id));
  await db.query("DELETE FROM session_challenges WHERE member_id=$1", [
    member_id,
  ]);
  await db.query("DELETE FROM access_attempts WHERE member_id=$1", [member_id]);
  await db.query("DELETE FROM device_tokens WHERE member_id=$1", [member_id]);
  await db.query(
    "DELETE FROM sessions WHERE member_id=$1 AND id IS DISTINCT FROM $2",
    [member_id, keep],
  );
  await clearExchanges(db, member_id);
  await db.query(
    `INSERT INTO account_notices(member_id,channel,contact_version,event,at)
    VALUES ($1,'email',$2,$4,ops_now()),($1,'phone',$3,$4,ops_now())`,
    [
      member_id,
      owner.email_version,
      owner.phone_version,
      keep ? "contact_changed" : "recovered",
    ],
  );
  await db.query(
    `DELETE FROM account_notices WHERE member_id=$1 AND id IN (
    SELECT id FROM account_notices WHERE member_id=$1 ORDER BY id DESC OFFSET 10)`,
    [member_id],
  );
}

async function issue(
  db: PoolClient,
  client: Client,
  owner: Owner | undefined,
  purpose: Attempt["purpose"],
) {
  await db.query("DELETE FROM access_attempts WHERE session_id=$1", [
    client.id,
  ]);
  const {
    rows: [request],
  } = await db.query<{ id: string }>(
    `INSERT INTO access_attempts(session_id,member_id,purpose,email_version,phone_version,expires_at)
      VALUES($1,$2,$3,$4,$5,ops_now()+interval '10 minutes') RETURNING id`,
    [
      client.id,
      owner?.member_id,
      purpose,
      owner?.email_version,
      owner?.phone_version,
    ],
  );
  return request.id;
}

async function active(db: PoolClient, client: Client, id: string) {
  // Recheck both versions and time after the member lock, never just when
  // issuing the request. No requester-supplied owner ID is accepted.
  if (!client.member_id)
    await db.query(
      `SELECT FROM members m JOIN access_attempts a ON m.id=a.member_id
     WHERE a.session_id=$1 AND a.id=$2 FOR UPDATE OF m`,
      [client.id, id],
    );
  const {
    rows: [attempt],
  } = await db.query<Attempt>(
    `SELECT a.*,m.actor FROM access_attempts a JOIN account_contacts c USING (member_id)
     JOIN members m ON m.id=c.member_id
     WHERE a.session_id=$1 AND a.id=$2 AND m.role='member' AND NOT m.suspended
       AND m.deleted_at IS NULL AND a.email_version=c.email_version AND a.phone_version=c.phone_version
       AND CASE WHEN a.purpose='recovery' THEN $3::uuid IS NULL ELSE a.member_id=$3 END
     FOR UPDATE OF m,c,a`,
    [client.id, id, client.member_id],
  );
  if (attempt && attempt.expires_at > (await clock(db))) return attempt;
}

// Only the fictional inbox can issue a proof. Start responses have an opaque
// attempt ID only. Each stage uses an independent nonce and the original TTL.
async function inbox(db: PoolClient, attempt: Attempt) {
  const {
    rows: [letter],
  } = await db.query<{ inbox_nonce: string }>(
    "UPDATE access_attempts SET inbox_nonce=coalesce(inbox_nonce,gen_random_uuid()) WHERE id=$1 RETURNING inbox_nonce",
    [attempt.id],
  );
  return { proof: digest(letter.inbox_nonce) };
}
function verify(attempt: Attempt, proof: string) {
  if (!attempt.inbox_nonce || proof !== digest(attempt.inbox_nonce)) expired();
}

export async function accountAccess(
  db: PoolClient,
  client: Client,
  method: string,
  path: string,
  body: unknown,
  key?: string,
): Promise<AccessReply | Recovered> {
  if (method !== "POST" && !(path === "me/sessions" && method === "GET"))
    fail("INVALID_PATH", 404);
  const fp = digest(JSON.stringify(body));
  const prior =
    method === "POST"
      ? (
          await db.query<{ fingerprint: string; challenge_id: string }>(
            "SELECT fingerprint,challenge_id FROM session_receipts WHERE session_id=$1 AND method=$2 AND key=$3",
            [client.id, path, key],
          )
        ).rows[0]
      : undefined;
  if (prior && prior.fingerprint !== fp) fail("KEY_REUSED", 409);
  async function record(id?: string) {
    if (!prior)
      await db.query(
        "INSERT INTO session_receipts(session_id,method,key,fingerprint,challenge_id) VALUES($1,$2,$3,$4,$5)",
        [client.id, path, key, fp, id ?? null],
      );
  }
  if (path === "me/recovery") {
    const command = recoveryCommand.parse(body);
    if (client.member_id) {
      if (command.action === "redeem") return expired();
      fail("ACCESS_DENIED", 403);
    }
    if (command.action === "request") {
      if (prior) return { attempt: prior.challenge_id };
      const {
        rows: [recipient],
      } = await db.query<Owner>(
        `${ownerFields} AND m.actor=$1 FOR SHARE OF m,c`,
        [command.actor],
      );
      const attempt = await issue(db, client, recipient, "recovery");
      await record(attempt);
      return { attempt };
    }
    const request = await active(db, client, command.attempt);
    if (command.action === "review") {
      if (request && !prior) {
        await db.query(
          "INSERT INTO recovery_reviews(member_id) VALUES($1) ON CONFLICT DO NOTHING",
          [request.member_id],
        );
        await db.query("DELETE FROM access_attempts WHERE id=$1", [request.id]);
      }
      await record(command.attempt);
      return { requested: true };
    }
    if (!request) return expired();
    if (command.action === "inbox") {
      if (command.actor !== request.actor) return expired();
      await record(request.id);
      return inbox(db, request);
    }
    verify(request, command.proof);
    await secureAccount(db, request, null);
    // The rotated login destroys this anonymous requester's authority. No
    // replay, even with the same key, should hand out another session.
    return {
      recovered: {
        member_id: request.member_id,
        actor: request.actor,
        role: "member",
      },
    };
  }

  if (!client.member_id) fail("LOGIN_REQUIRED", 401);
  if (client.role !== "member") fail("ACCESS_DENIED", 403);
  const {
    rows: [owner],
  } = await db.query<Owner>(`${ownerFields} AND m.id=$1 FOR UPDATE OF m,c`, [
    client.member_id,
  ]);
  if (!owner) fail("ACCESS_DENIED", 403);

  if (path === "me/sessions") {
    if (method === "POST" && !prior) {
      const command = revokeSession.parse(body);
      const id = command.action === "revoke" ? command.id : null;
      const removed = await db.query(
        `DELETE FROM sessions WHERE member_id=$1 AND id<>$2 AND ($3::uuid IS NULL OR device_id=$3)
        AND expires_at>clock_timestamp() RETURNING device`,
        [owner.member_id, client.id, id],
      );
      if (id && !removed.rowCount) fail("STALE", 409);
      if (removed.rowCount) {
        await stopVoice(await context(db, owner.member_id));
        await clearExchanges(db, owner.member_id);
        await accessEvent(
          db,
          owner.member_id,
          "revoked",
          removed.rowCount === 1 ? removed.rows[0].device : "Browser",
        );
      }
      await record();
    }
    return view(db, owner, client);
  }
  const cmd = contactCommand.parse(body);
  if (cmd.action === "start") {
    const attempt =
      prior?.challenge_id ?? (await issue(db, client, owner, cmd.channel));
    if (prior && !(await active(db, client, attempt))) return expired();
    await record(attempt);
    return { attempt, replacement: mask(owner, cmd.channel, true) };
  }
  if (prior && cmd.action === "confirm") return view(db, owner, client);
  const pending = await active(db, client, cmd.attempt);
  if (!pending || pending.purpose === "recovery") return expired();
  await record(pending.id);
  if (cmd.action === "inbox") {
    if (pending.current_verified !== (cmd.step === "replacement"))
      return expired();
    return inbox(db, pending);
  }
  if (cmd.action === "verify") {
    if (!prior) {
      if (pending.current_verified) return expired();
      verify(pending, cmd.proof);
      await db.query(
        "UPDATE access_attempts SET current_verified=true,inbox_nonce=NULL WHERE id=$1",
        [pending.id],
      );
    }
    return { verified: true };
  }
  if (!pending.current_verified) return expired();
  verify(pending, cmd.proof);
  await secureAccount(db, owner, client.id);
  const email = pending.purpose === "email";
  const {
    rows: [updated],
  } = await db.query<Owner>(
    `UPDATE account_contacts SET email_version=email_version+$2,phone_version=phone_version+$3
     WHERE member_id=$1 RETURNING *`,
    [owner.member_id, email ? 1 : 0, email ? 0 : 1],
  );
  await accessEvent(
    db,
    owner.member_id,
    email ? "change_email" : "change_phone",
    client.device,
  );
  return view(db, { ...owner, ...updated }, client);
}
