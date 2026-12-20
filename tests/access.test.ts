import { beforeEach, expect, test } from "vitest";
import { execute } from "../packages/db/commands";
import { pool } from "../packages/db/core";
import { session } from "../packages/db/session";
import { digest } from "../packages/providers/local";
import { apiFor, reset } from "./helpers";

beforeEach(async () => reset());

async function browser() {
  const start = await session(undefined, "GET", "session", {}, null, undefined);
  if (!start.cookie || !("csrf" in start.data)) throw Error("Missing session");
  const token = start.cookie;
  const csrf = start.data.csrf;
  const post = (
    path: string,
    body: unknown,
    key: string = crypto.randomUUID(),
  ) => session(token, "POST", path, body, csrf, key);
  const begin = async (actor: string, key?: string) => {
    const { data } = await post("session/challenge", { actor }, key);
    if (!("challenge" in data)) throw Error("Missing challenge");
    return data;
  };
  const approve = async (challenge: string) => {
    const { data } = await post("session/approval", { challenge });
    if (!("approval" in data)) throw Error("Missing approval");
    return data.approval;
  };
  return { token, post, begin, approve };
}

test("P0-03 no actor-only sign-in, self-assigned role or approval reuse across sessions", async () => {
  const a = await browser();
  const b = await browser();
  await expect(a.post("session", { actor: "reviewer" })).rejects.toBeDefined();
  await expect(
    a.post("session/challenge", { actor: "A", role: "reviewer" }),
  ).rejects.toBeDefined();
  const { challenge, staff } = await a.begin("reviewer");
  expect(staff).toBe(true);
  await expect(b.approve(challenge)).rejects.toMatchObject({ status: 403 });
  await expect(a.post("session", { challenge })).rejects.toMatchObject({
    code: "SECOND_FACTOR_REQUIRED",
  });
  const approval = await a.approve(challenge);
  await expect(
    b.post("session", { challenge, approval }),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    a.post("session", { challenge, approval: crypto.randomUUID() }),
  ).rejects.toMatchObject({ code: "SECOND_FACTOR_REQUIRED" });
  const newer = await a.begin("support");
  await expect(
    a.post("session", { challenge, approval }),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    a.post("session", { challenge: newer.challenge, approval }),
  ).rejects.toMatchObject({ code: "SECOND_FACTOR_REQUIRED" });
  await expect(
    session(a.token, "GET", "operations", {}, null, undefined),
  ).rejects.toMatchObject({ status: 401 });
});

test.each(["safety", "reviewer", "organizer", "support"])(
  "P0-03 %s requires a second factor and the session stays bound to its role",
  async (actor) => {
    const a = await browser();
    const { challenge, staff } = await a.begin(actor);
    expect(staff).toBe(true);
    await expect(a.post("session", { challenge })).rejects.toMatchObject({
      status: 403,
    });
    const approval = await a.approve(challenge);
    const { cookie, owner, data } = await a.post("session", {
      challenge,
      approval,
    });
    expect(data).toMatchObject({ actor, role: actor });
    if (!cookie || !owner) throw Error("Missing login");
    expect(cookie).not.toBe(a.token);
    await expect(
      a.post("session", { challenge, approval }),
    ).rejects.toMatchObject({ status: 401 });
    const hash = digest(cookie);
    await expect(
      execute(owner, "GET", "me/setup", {}, undefined, hash),
    ).rejects.toMatchObject({ status: 403 });
    if (actor === "reviewer") {
      await execute(owner, "GET", "reviews", {}, undefined, hash);
      const log = await pool.query(
        "SELECT event,scope FROM staff_access_log WHERE staff_id=$1 ORDER BY id",
        [owner],
      );
      expect(log.rows).toEqual([
        { event: "factor_denied", scope: "session" },
        { event: "signed_in", scope: "session" },
        { event: "denied", scope: "other" },
        { event: "read", scope: "reviews" },
      ]);
    }
    await pool.query("UPDATE members SET role='member' WHERE id=$1", [owner]);
    await expect(
      execute(owner, "GET", "me/setup", {}, undefined, hash),
    ).rejects.toMatchObject({ status: 401 });
  },
);

test("P0-03 a proof expires or becomes invalid when access changes", async () => {
  const a = await browser();
  const first = await a.begin("safety", "start");
  expect(await a.begin("safety", "start")).toEqual(first);
  await expect(a.begin("support", "start")).rejects.toMatchObject({
    code: "KEY_REUSED",
  });
  await pool.query(
    "UPDATE session_challenges SET expires_at=clock_timestamp()",
  );
  await expect(a.approve(first.challenge)).rejects.toMatchObject({
    status: 403,
  });
  const { challenge } = await a.begin("safety");
  const approval = await a.approve(challenge);
  await pool.query("UPDATE members SET suspended=true WHERE actor='safety'");
  await expect(
    a.post("session", { challenge, approval }),
  ).rejects.toMatchObject({ status: 403 });
  await pool.query("UPDATE members SET suspended=false WHERE actor='safety'");
  await expect(
    a.post("session", { challenge, approval }),
  ).rejects.toMatchObject({ status: 403 });
});

test("P0-03 revocation blocks a pending member read, write and command replay without ending another device", async () => {
  const left = await browser(),
    right = await browser();
  const { challenge, staff } = await left.begin("A");
  expect(staff).toBe(false);
  await expect(left.approve(challenge)).rejects.toMatchObject({ status: 403 });
  const { cookie } = await left.post("session", { challenge });
  const other = await right.post("session", {
    challenge: (await right.begin("A")).challenge,
  });
  if (!cookie || !other.cookie) throw Error("Missing login");
  const checked = await session(cookie, "GET", "me/setup", {}, null, undefined);
  const owner = apiFor("A").owner;
  const path = "me/consents";
  const write = (key: string) =>
    execute(owner, "POST", path, { area: "dc" }, key, checked.hash);
  await write("first");
  await pool.query("DELETE FROM sessions WHERE token_hash=$1", [checked.hash]);
  await expect(
    session(cookie, "GET", "me/setup", {}, null, undefined),
  ).rejects.toMatchObject({ status: 401 });
  await expect(
    execute(owner, "GET", "me/setup", {}, undefined, checked.hash),
  ).rejects.toMatchObject({ status: 401 });
  await expect(write("first")).rejects.toMatchObject({ status: 401 });
  await expect(write("another")).rejects.toMatchObject({ status: 401 });
  expect(
    (await session(cookie, "GET", "session", {}, null, undefined)).owner,
  ).toBeNull();
  expect(
    (await session(other.cookie, "GET", "me/setup", {}, null, undefined)).owner,
  ).toBe(owner);
});

test("P0-03 legacy sessions without verified claims cannot be upgraded by reading or replaying", async () => {
  const owner = apiFor("reviewer").owner;
  const cookie = crypto.randomUUID();
  const hash = digest(cookie);
  await pool.query(
    "INSERT INTO sessions(member_id,token_hash,expires_at) VALUES ($1,$2,clock_timestamp()+interval '1 hour')",
    [owner, hash],
  );
  await expect(
    session(cookie, "GET", "reviews", {}, null, undefined),
  ).rejects.toMatchObject({ status: 401 });
  await expect(
    execute(owner, "GET", "reviews", {}, undefined, hash),
  ).rejects.toMatchObject({ status: 401 });
});
