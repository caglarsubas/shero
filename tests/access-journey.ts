import { expect } from "@playwright/test";
import { pool } from "../packages/db/core";
import { session } from "../packages/db/session";
import { member, reset, apiFor } from "./helpers";

export const accessStages = {
  recover: ["request", "inbox", "recover", "account"],
  revoke: ["devices", "signout", "revoked"],
  change: ["current", "replacement", "changed", "history", "reported"],
} as const;
export type AccessStage = keyof typeof accessStages;

// A separate synthetic browser is a real server session with a revocable
// device link. Do not serialize its cookie, proof or session handle.
async function otherDevice(owner: string) {
  const anon = await session(undefined, "GET", "session", {}, null, undefined);
  if (!anon.cookie || !("csrf" in anon.data))
    throw Error("NO_ANONYMOUS_SESSION");
  const { csrf } = anon.data;
  const result = await session(
    anon.cookie,
    "POST",
    "session/challenge",
    { actor: "A" },
    csrf,
    crypto.randomUUID(),
  );
  if (!("challenge" in result.data)) throw Error("NO_CHALLENGE");
  const signed = await session(
    anon.cookie,
    "POST",
    "session",
    { challenge: result.data.challenge },
    csrf,
    crypto.randomUUID(),
  );
  if (!signed.cookie || signed.owner !== owner)
    throw Error("FIXTURE_SIGN_IN_FAILED");
  const token = await pool.query(
    "INSERT INTO device_tokens(member_id,session_id) SELECT member_id,id FROM sessions WHERE token_hash=$1 AND member_id=$2",
    [signed.hash, owner],
  );
  expect(token.rowCount).toBe(1);
  return async () => {
    await expect(
      session(signed.cookie, "GET", "me/sessions", {}, null, undefined),
    ).rejects.toMatchObject({ status: 401 });
    expect(
      (
        await pool.query("SELECT FROM device_tokens WHERE member_id=$1", [
          owner,
        ])
      ).rowCount,
    ).toBe(0);
    expect(
      (await pool.query("SELECT FROM sessions WHERE member_id=$1", [owner]))
        .rowCount,
    ).toBe(1);
  };
}
export async function accessJourney(
  display: (stage: AccessStage) => Promise<void>,
) {
  const checks: string[] = [];
  const pass = (description: string) => {
    checks.push(description);
    console.log("PASS", description);
  };
  await reset();
  const a = await member("A", true);
  await a.post("me/consents", { report: false });
  const snapshot = await a.get("me/setup");
  const former = await otherDevice(a.owner);
  await display("recover");
  await former();
  pass(
    "The recovery link replaced the old session and invalidated its device token.",
  );
  expect(await a.get("me/setup")).toEqual(snapshot);
  expect(snapshot.report).toBe(false);
  pass(
    "Recovery preserved the withdrawal of private report permission and the original setup.",
  );
  const notices = async (event: string) =>
    (
      await pool.query(
        "SELECT channel,contact_version FROM account_notices WHERE member_id=$1 AND event=$2 ORDER BY channel",
        [a.owner, event],
      )
    ).rows;
  expect((await notices("recovered")).map((n) => n.channel)).toEqual([
    "email",
    "phone",
  ]);
  pass("Local recovery notices targeted the two prior verified channels.");
  const another = await otherDevice(a.owner);
  await display("revoke");
  await another();
  pass(
    "Remote sign-out ended the selected device and kept this device signed in.",
  );
  const last = await otherDevice(a.owner);
  await pool.query(
    "INSERT INTO pending_number_exchanges(member_id,peer_id) VALUES ($1,$2),($2,$1)",
    [a.owner, apiFor("B").owner],
  );
  await display("change");
  await last();
  const {
    rows: [contacts],
  } = await pool.query(
    "SELECT email_version,phone_version FROM account_contacts WHERE member_id=$1",
    [a.owner],
  );
  expect(contacts).toEqual({ email_version: 1, phone_version: 2 });
  expect(await notices("contact_changed")).toContainEqual({
    channel: "phone",
    contact_version: 1,
  });
  pass(
    "After both proofs the phone changed once. A private notice referenced its earlier version.",
  );
  expect(
    (
      await pool.query(
        "SELECT FROM pending_number_exchanges WHERE $1 IN (member_id,peer_id)",
        [a.owner],
      )
    ).rowCount,
  ).toBe(0);
  pass(
    "Other sessions, device tokens and pending number exchanges on either side were retired.",
  );
  const { rows } = await pool.query(
    "SELECT event FROM sign_in_history WHERE member_id=$1",
    [a.owner],
  );
  expect(rows.map((r) => r.event)).toEqual(
    expect.arrayContaining(["recovered", "revoked", "change_phone"]),
  );
  const safety = apiFor("safety");
  const { tasks } = await safety.get("operations");
  expect(tasks).toHaveLength(1);
  const detail = `safety/cases/${tasks?.[0].id}` as const;
  expect(await safety.get(detail)).toMatchObject({
    category: "unfamiliar_sign_in",
    messages: [],
  });
  await expect(apiFor("support").get(detail)).rejects.toMatchObject({
    status: 403,
  });
  pass(
    "History recorded access changes. Only the assigned responder could read the sign-in concern.",
  );
  return checks;
}
