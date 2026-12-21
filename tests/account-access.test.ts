import { setTimeout as wait } from "node:timers/promises";
import { beforeEach, expect, test } from "vitest";
import type {
  AccessView,
  ContactChannel,
} from "../packages/contracts/account-access";
import { pool } from "../packages/db/core";
import { execute } from "../packages/db/commands";
import { session } from "../packages/db/session";
import { digest } from "../packages/providers/local";
import { advance, apiFor, member, reset } from "./helpers";

beforeEach(async () => reset());

const recovery = "me/recovery",
  contact = "me/contact",
  devices = "me/sessions";
const expired = { code: "PROOF_EXPIRED", status: 409 };
const request = { action: "request", actor: "A" };
const a = apiFor("A");
async function browser(actor?: string, agent = "Mac") {
  const fresh = await session(undefined, "GET", "session", {}, null, undefined);
  if (!fresh.cookie || !("csrf" in fresh.data))
    throw Error("Missing anonymous session");
  let cookie = fresh.cookie;
  let csrf = fresh.data.csrf;
  const send = async (
    method: string,
    path: string,
    body: unknown,
    key: string = crypto.randomUUID(),
  ) => {
    const reply = await session(cookie, method, path, body, csrf, key, agent);
    if (reply.cookie) cookie = reply.cookie;
    if ("csrf" in reply.data) csrf = reply.data.csrf;
    return reply.data;
  };
  const post = (path: string, body: unknown, key?: string) =>
    send("POST", path, body, key);
  const get = async () => (await send("GET", devices, {})) as AccessView;
  const begin = async (name: string) => {
    const challenge = await post("session/challenge", { actor: name });
    if (!("challenge" in challenge)) throw Error("Missing challenge");
    return challenge;
  };
  const login = async (name: string) => {
    const { challenge, staff } = await begin(name);
    if (staff) {
      const approval = await post("session/approval", { challenge });
      return post("session", { challenge, ...approval });
    }
    return post("session", { challenge });
  };
  if (actor) await login(actor);
  return {
    post,
    get,
    login,
    begin,
    logout: () => send("DELETE", "session", {}),
    cookie: () => cookie,
    csrf: () => csrf,
  };
}
type Browser = Awaited<ReturnType<typeof browser>>;
async function recoveryLink(client: Browser) {
  const result = await client.post(recovery, request);
  if (!("attempt" in result)) throw Error("No recovery receipt");
  const { attempt } = result;
  const message = await client.post(recovery, {
    action: "inbox",
    attempt,
    actor: "A",
  });
  if (!("proof" in message)) throw Error("No fictional recovery proof");
  return { action: "redeem", attempt, proof: message.proof };
}
async function change(client: Browser, channel: ContactChannel) {
  const start = await client.post(contact, { action: "start", channel });
  if (!("replacement" in start)) throw Error("No replacement");
  const { attempt, replacement } = start;
  const inbox = async (step: "current" | "replacement") => {
    const letter = await client.post(contact, {
      action: "inbox",
      step,
      attempt,
    });
    if (!("proof" in letter)) throw Error("Missing contact proof");
    return letter.proof;
  };
  const verify = (proof: string, key?: string) =>
    client.post(contact, { action: "verify", attempt, proof }, key);
  const confirm = (proof: string, key?: string) =>
    client.post(contact, { action: "confirm", attempt, proof }, key);
  return { attempt, replacement, inbox, verify, confirm };
}
async function pending() {
  await pool.query(
    "INSERT INTO device_tokens(member_id,session_id) SELECT member_id,id FROM sessions WHERE member_id=$1",
    [a.owner],
  );
  await pool.query(
    "INSERT INTO pending_number_exchanges(member_id,peer_id) VALUES($1,$2),($3,$1),($2,$3)",
    [a.owner, apiFor("B").owner, apiFor("C").owner],
  );
}
async function guardsCleared() {
  expect((await pool.query("SELECT FROM device_tokens")).rowCount).toBe(0);
  expect(
    (await pool.query("SELECT member_id,peer_id FROM pending_number_exchanges"))
      .rows,
  ).toEqual([{ member_id: apiFor("B").owner, peer_id: apiFor("C").owner }]);
}

test("FG-01 active devices belong to this member and never disclose session secrets", async () => {
  const first = await browser("A", "iPhone secret-browser-text");
  const second = await browser("A", "Android");
  const other = await browser("D");
  const list = await first.get();
  expect("sessions" in list).toBe(true);
  expect(list.sessions).toMatchObject([
    { current: true, device: "iPhone" },
    { current: false, device: "Android" },
  ]);
  expect(list.history).toHaveLength(2);
  const raw = JSON.stringify(list);
  for (const privateData of [
    first.csrf(),
    first.cookie(),
    digest(second.cookie()),
    a.owner,
    "secret-browser-text",
  ])
    expect(raw).not.toContain(privateData);
  for (const id of [list.sessions[0].id, (await other.get()).sessions[0].id])
    await expect(
      first.post(devices, { action: "revoke", id }),
    ).rejects.toMatchObject({ code: "STALE" });
  const sessionHash = digest(second.cookie());
  const payload = { action: "revoke", id: list.sessions[1].id };
  await first.post(devices, payload, "once");
  await first.post(devices, payload, "once");
  await expect(second.get()).rejects.toMatchObject({ status: 401 });
  await expect(
    execute(a.owner, "GET", "me/setup", {}, undefined, sessionHash),
  ).rejects.toMatchObject({ status: 401 });
  expect((await first.get()).history).toHaveLength(3);
  expect((await other.get()).sessions).toHaveLength(1);
  const staff = await browser("support");
  await expect(staff.get()).rejects.toMatchObject({ status: 403 });
  await expect((await browser()).get()).rejects.toMatchObject({ status: 401 });
});

test("FG-01 recovery requests are neutral and human review grants no access", async () => {
  const guest = await browser();
  for (const actor of ["K", "A", "A"]) {
    const result = await guest.post(recovery, { ...request, actor });
    expect(result).toEqual({ attempt: expect.any(String) });
    if (!("attempt" in result)) throw Error();
    const { attempt } = result;
    if (actor === "K")
      await expect(
        guest.post(recovery, { action: "inbox", actor, attempt }),
      ).rejects.toMatchObject(expired);
    expect(await guest.post(recovery, { action: "review", attempt })).toEqual({
      requested: true,
    });
    await expect(guest.get()).rejects.toMatchObject({ status: 401 });
    await expect(
      guest.post(recovery, { action: "inbox", actor, attempt }),
    ).rejects.toMatchObject(expired);
  }
  expect(
    (await pool.query("SELECT member_id,reviewed_at FROM recovery_reviews"))
      .rows,
  ).toEqual([{ member_id: a.owner, reviewed_at: null }]);
});

test("FG-01 inbox proof binds the requester, contact, stage and expiry", async () => {
  const guest = await browser(),
    stranger = await browser();
  const link = await recoveryLink(guest);
  for (const client of [guest, stranger]) {
    await expect(
      client.post(recovery, {
        action: "inbox",
        actor: client === guest ? "D" : "A",
        attempt: link.attempt,
      }),
    ).rejects.toMatchObject(expired);
  }
  await expect(stranger.post(recovery, link)).rejects.toMatchObject(expired);
  await expect(
    guest.post(recovery, { ...link, proof: crypto.randomUUID() }),
  ).rejects.toMatchObject(expired);
  const current = await recoveryLink(guest);
  await expect(guest.post(recovery, link)).rejects.toMatchObject(expired);
  await advance(600);
  await expect(guest.post(recovery, current)).rejects.toMatchObject(expired);
  const attempt = await guest.post(recovery, request, "request");
  expect(await guest.post(recovery, request, "request")).toEqual(attempt);
  await expect(
    guest.post(recovery, { ...request, actor: "B" }, "request"),
  ).rejects.toMatchObject({ code: "KEY_REUSED" });
  await expect(
    session(guest.cookie(), "POST", recovery, request, null, "request"),
  ).rejects.toMatchObject({ code: "CSRF_REQUIRED" });
});

test("FG-01 one recovery destroys earlier proofs and device authority without restoring consent", async () => {
  const old = await browser("A"),
    pendingLogin = await browser(),
    guest = await browser(),
    parallel = await browser();
  const { challenge } = await pendingLogin.begin("A");
  const original = await member("A", false);
  await original.post("me/consents", { voice: false, processing: false });
  const setup = await original.get("me/setup");
  await pending();
  const stale = await recoveryLink(parallel);
  const link = await recoveryLink(guest);
  const cookie = guest.cookie(),
    csrf = guest.csrf();
  expect(await guest.post(recovery, link, "once")).toMatchObject({
    actor: "A",
    role: "member",
  });
  expect(guest.cookie()).not.toBe(cookie);
  expect(guest.csrf()).not.toBe(csrf);
  expect(await original.get("me/setup")).toEqual(setup);
  await expect(
    session(cookie, "POST", recovery, link, csrf, "once"),
  ).rejects.toMatchObject({ status: 401 });
  await expect(old.get()).rejects.toMatchObject({ status: 401 });
  await expect(
    pendingLogin.post("session", { challenge }),
  ).rejects.toMatchObject({ code: "SIGN_IN_EXPIRED" });
  await expect(parallel.post(recovery, stale)).rejects.toMatchObject(expired);
  await expect(guest.post(recovery, link, "once")).rejects.toMatchObject(
    expired,
  );
  expect((await guest.get()).notices).toHaveLength(2);
  await guardsCleared();
  await guest.logout();
  await expect(guest.post(recovery, link, "once")).rejects.toMatchObject(
    expired,
  );
  await expect(guest.get()).rejects.toMatchObject({ status: 401 });
});

test.each(["email", "phone"] as const)(
  "FG-01 changing %s requires fresh, separate proofs and invalidates older authority",
  async (channel) => {
    const first = await browser("A"),
      second = await browser("A"),
      guest = await browser();
    const link = await recoveryLink(guest);
    const before = await first.get();
    await pending();
    const current = await change(first, channel);
    const firstProof = await current.inbox("current");
    await expect(current.inbox("replacement")).rejects.toMatchObject(expired);
    await expect(
      second.post(contact, {
        action: "verify",
        attempt: current.attempt,
        proof: firstProof,
      }),
    ).rejects.toMatchObject(expired);
    await expect(current.confirm(firstProof)).rejects.toMatchObject(expired);
    expect(await current.verify(firstProof, "verified")).toEqual({
      verified: true,
    });
    expect(await current.verify(firstProof, "verified")).toEqual({
      verified: true,
    });
    await expect(current.verify(firstProof)).rejects.toMatchObject(expired);
    await expect(current.inbox("current")).rejects.toMatchObject(expired);
    const secondProof = await current.inbox("replacement");
    expect(secondProof).not.toBe(firstProof);
    await expect(current.confirm(firstProof)).rejects.toMatchObject(expired);
    expect((await first.get()).contacts).toEqual(before.contacts);
    const changed = await current.confirm(secondProof, "confirmed");
    expect(changed).toEqual(await current.confirm(secondProof, "confirmed"));
    await expect(current.confirm(secondProof)).rejects.toMatchObject(expired);
    const after = await first.get();
    expect(after.contacts).toEqual({
      ...before.contacts,
      [channel]: current.replacement,
    });
    expect(after.sessions).toHaveLength(1);
    expect(after.notices).toHaveLength(2);
    expect(JSON.stringify(after.notices)).not.toContain(current.replacement);
    expect(
      (
        await pool.query(
          "SELECT contact_version FROM account_notices WHERE channel=$1",
          [channel],
        )
      ).rows,
    ).toEqual([{ contact_version: 1 }]);
    await expect(guest.post(recovery, link)).rejects.toMatchObject(expired);
    await expect(second.get()).rejects.toMatchObject({ status: 401 });
    await guardsCleared();
  },
);

test("FG-01 proof of the old contact does not extend the deadline or follow the browser to another member", async () => {
  const first = await browser("A");
  await expect(
    first.post(contact, {
      action: "start",
      channel: "email",
      replacement: "other@example.invalid",
    }),
  ).rejects.toBeDefined();
  const current = await change(first, "phone");
  await advance(599);
  await current.verify(await current.inbox("current"));
  const proof = await current.inbox("replacement");
  await advance(1);
  await expect(current.confirm(proof)).rejects.toMatchObject(expired);
  const next = await change(first, "email");
  await next.verify(await next.inbox("current"), "old-stage");
  const replacement = await next.inbox("replacement");
  await first.login("B");
  await expect(next.confirm(replacement)).rejects.toMatchObject(expired);
  await expect(next.verify(proof, "old-stage")).rejects.toMatchObject(expired);
  await first.login("A");
  await expect(next.confirm(replacement)).rejects.toMatchObject(expired);
});

test("FG-01 revoke all others once, keep ten recent events and never sign out a later browser on replay", async () => {
  const first = await browser("A");
  for (let i = 0; i < 11; i++) await browser("A");
  const all = { action: "revoke_others" };
  await first.post(devices, all, "all");
  const later = await browser("A");
  await first.post(devices, all, "all");
  expect((await later.get()).sessions).toHaveLength(2);
  expect((await first.get()).history).toHaveLength(10);
  expect(
    (
      await pool.query("SELECT FROM sign_in_history WHERE member_id=$1", [
        a.owner,
      ])
    ).rowCount,
  ).toBe(10);
});

test("FG-01 suspension and deletion cannot revive recovery or history through a safety-only login", async () => {
  const guest = await browser();
  const stale = await recoveryLink(guest);
  for (const suspended of [true, false])
    await pool.query("UPDATE members SET suspended=$1 WHERE id=$2", [
      suspended,
      a.owner,
    ]);
  await expect(guest.post(recovery, stale)).rejects.toMatchObject(expired);
  await browser("A");
  await pending();
  const current = await recoveryLink(guest);
  await a.delete("me", { confirm: true });
  await expect(guest.post(recovery, current)).rejects.toMatchObject(expired);
  const safetyOnly = await browser("A");
  await expect(safetyOnly.get()).rejects.toMatchObject({ status: 403 });
  expect(
    (
      await pool.query("SELECT FROM sign_in_history WHERE member_id=$1", [
        a.owner,
      ])
    ).rowCount,
  ).toBe(0);
  await guardsCleared();
});

// Force both requests to reach PostgreSQL before either can consume the member lock.
async function race(work: () => Promise<unknown>[]) {
  const lock = await pool.connect();
  try {
    await lock.query("BEGIN");
    await lock.query("SELECT id FROM members WHERE id=$1 FOR UPDATE", [
      a.owner,
    ]);
    const result = Promise.allSettled(work());
    let blocked = 0;
    for (let n = 0; n < 200 && blocked < 2; n++) {
      await wait(10);
      blocked = (
        await pool.query(
          "SELECT count(*)::int n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND cardinality(pg_blocking_pids(pid))>0",
        )
      ).rows[0].n;
    }
    await lock.query("COMMIT");
    expect(blocked).toBeGreaterThanOrEqual(2);
    return await result;
  } finally {
    await lock.query("ROLLBACK");
    lock.release();
  }
}
test("FG-01 competing devices cannot both revoke one another", async () => {
  const left = await browser("A"),
    right = await browser("A");
  const [a, b] = (await left.get()).sessions;
  const results = await race(() => [
    left.post(devices, { action: "revoke", id: b.id }),
    right.post(devices, { action: "revoke", id: a.id }),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.find((r) => r.status === "rejected")).toMatchObject({
    reason: { status: 401 },
  });
  expect(
    (
      await pool.query("SELECT FROM sessions WHERE member_id=$1", [
        apiFor("A").owner,
      ])
    ).rowCount,
  ).toBe(1);
});
test("FG-01 a concurrent read on the revoked device never sees the new contact", async () => {
  const left = await browser("A"),
    right = await browser("A");
  const old = (await right.get()).contacts;
  const step = await change(left, "email");
  await step.verify(await step.inbox("current"));
  const proof = await step.inbox("replacement");
  const [changeResult, read] = await race(() => [
    step.confirm(proof),
    right.get(),
  ]);
  expect(changeResult.status).toBe("fulfilled");
  if (read.status === "fulfilled")
    expect(read.value).toMatchObject({ contacts: old });
  else expect(read.reason).toMatchObject({ status: 401 });
  await expect(right.get()).rejects.toMatchObject({ status: 401 });
});

test("FG-01 competing recovery links can rotate account access only once", async () => {
  const left = await browser();
  const right = await browser();
  const first = await recoveryLink(left);
  const second = await recoveryLink(right);
  const attempts = await race(() => [
    left.post(recovery, first),
    right.post(recovery, second),
  ]);
  expect(attempts.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(attempts.find((r) => r.status === "rejected")).toMatchObject({
    reason: expired,
  });
  const winner = attempts[0].status === "fulfilled" ? left : right;
  const view = await winner.get();
  expect(view.sessions).toHaveLength(1);
  expect(view.history).toHaveLength(1);
  expect(view.notices).toHaveLength(2);
});

test("FG-01 a fresh request cannot reuse a stale contact version or an abandoned browser", async () => {
  const guest = await browser(),
    device = await browser("A");
  const link = await recoveryLink(guest);
  const phone = await change(device, "phone");
  await phone.verify(await phone.inbox("current"));
  const proof = await phone.inbox("replacement");
  await pool.query(
    "UPDATE account_contacts SET phone_version=phone_version+1 WHERE member_id=$1",
    [a.owner],
  );
  await expect(guest.post(recovery, link)).rejects.toMatchObject(expired);
  await expect(phone.confirm(proof)).rejects.toMatchObject(expired);
  const second = await recoveryLink(guest);
  await guest.login("D");
  await guest.logout();
  await expect(guest.post(recovery, second)).rejects.toMatchObject(expired);
  expect((await device.get()).notices).toEqual([]);
});
