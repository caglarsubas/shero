import { beforeEach, expect, test } from "vitest";
import { sweep, tick } from "../apps/worker/jobs";
import type {
  ExportChallenge,
  ExportStatus,
  PersonalExport,
} from "../packages/contracts/privacy-export";
import { execute } from "../packages/db/commands";
import { pool } from "../packages/db/core";
import { dispatchExport } from "../packages/db/privacy-export";
import { session } from "../packages/db/session";
import { advance, apiFor, reset } from "./helpers";

beforeEach(async () => reset());
const base = "me/privacy/export";
const verify = "me/privacy/export/challenge";
const download = "me/privacy/export/download";
const denied = { code: "EXPORT_AUTH_REQUIRED", status: 403 };
const unavailable = { code: "EXPORT_UNAVAILABLE", status: 409 };
const j = apiFor("J");

async function browser(actor = "J") {
  const anon = await session(undefined, "GET", "session", {}, null, undefined);
  if (!anon.cookie || !("csrf" in anon.data)) throw Error("No browser");
  const response = await session(
    anon.cookie,
    "POST",
    "session/challenge",
    { actor },
    anon.data.csrf,
    "begin",
  );
  if (!("challenge" in response.data)) throw Error("No challenge");
  const signed = await session(
    anon.cookie,
    "POST",
    "session",
    { challenge: response.data.challenge },
    anon.data.csrf,
    "login",
  );
  const { cookie, owner, hash, data } = signed;
  if (!cookie || !owner || !("csrf" in data)) throw Error("No login");
  const post = async <T>(
    path: string,
    body: unknown,
    key: string = crypto.randomUUID(),
  ) => (await execute(owner, "POST", path, body, key, hash)).data as T;
  const prove = async (purpose: "request" | "download", key?: string) =>
    (await post<ExportChallenge>(verify, { purpose, actor }, key)).challenge;
  return {
    post,
    prove,
    hash,
    cookie,
    csrf: data.csrf,
    status: async () =>
      (await execute(owner, "GET", base, {}, undefined, hash))
        .data as ExportStatus,
    request: async () =>
      post<ExportStatus>(base, { challenge: await prove("request") }),
    redeem: async () =>
      post<PersonalExport>(download, { challenge: await prove("download") }),
  };
}

test("FG-03 each action requires fresh proof from the same login and owner", async () => {
  const user = await browser(),
    second = await browser(),
    other = await browser("A");
  await expect(j.get(base)).rejects.toMatchObject({ code: "LOGIN_REQUIRED" });
  await expect(
    user.post(verify, { actor: "A", purpose: "request" }),
  ).rejects.toMatchObject(denied);
  await expect(
    user.post(verify, { actor: "J", purpose: "request", owner: j.owner }),
  ).rejects.toMatchObject({ status: 422 });
  await expect(user.post(base, {})).rejects.toMatchObject({ status: 422 });
  const challenge = await user.prove("request", "auth");
  expect(await user.prove("request", "auth")).toEqual(challenge);
  for (const client of [second, other])
    await expect(client.post(base, { challenge })).rejects.toMatchObject(
      denied,
    );
  const job = await user.post(base, { challenge }, "queue");
  expect(job).toMatchObject({ state: "queued" });
  expect(await user.post(base, { challenge }, "queue")).toEqual(job);
  await expect(user.prove("request", "auth")).rejects.toMatchObject(denied);
  await expect(user.prove("download")).rejects.toMatchObject(unavailable);
  expect(await tick()).toBe(true);
  expect(await user.status()).toMatchObject({ state: "ready" });
  expect(await second.status()).toEqual({ state: "idle", expires_at: null });
  await expect(user.post(download, { challenge })).rejects.toMatchObject(
    denied,
  );
  const fresh = await user.prove("download");
  await expect(user.post(base, { challenge: fresh })).rejects.toMatchObject(
    denied,
  );
  await expect(
    second.post(download, { challenge: fresh }),
  ).rejects.toMatchObject(unavailable);
  await expect(
    other.post(download, { challenge: fresh }),
  ).rejects.toMatchObject(unavailable);
  await user.post(download, { challenge: fresh }, "one");
  await expect(
    user.post(download, { challenge: fresh }, "one"),
  ).rejects.toMatchObject(unavailable);
  expect(await user.status()).toMatchObject({ state: "downloaded" });
});

test("FG-03 independent authority and export deadlines hold during worker outages", async () => {
  const user = await browser();
  const challenge = await user.prove("request");
  await advance(120);
  await expect(user.post(base, { challenge })).rejects.toMatchObject(denied);
  await user.request();
  await advance(600);
  expect(await dispatchExport()).toBe(false);
  expect(await user.status()).toMatchObject({ state: "expired" });
  await user.request();
  expect(await dispatchExport()).toBe(true);
  const stale = await user.prove("download");
  await advance(120);
  await expect(user.post(download, { challenge: stale })).rejects.toMatchObject(
    denied,
  );
  await advance(470);
  const newer = await user.prove("download");
  await advance(10);
  await expect(user.post(download, { challenge: newer })).rejects.toMatchObject(
    unavailable,
  );
  await sweep();
  expect(
    (await pool.query("SELECT manifest FROM privacy_exports")).rows,
  ).toEqual([{ manifest: null }]);
  expect(
    (await pool.query("SELECT FROM privacy_export_challenges")).rowCount,
  ).toBe(0);
});

test("FG-03 authorized file contains only current owner choices and permitted projections", async () => {
  const user = await browser();
  const report = await j.post("safety/reports", { category: "other" });
  await pool.query(
    "INSERT INTO case_evidence(case_id,source_id,source_sequence,reporter,body,sent_at) VALUES($1,gen_random_uuid(),1,false,'restricted-peer-text',ops_now())",
    [report.id],
  );
  await user.request();
  expect(await dispatchExport()).toBe(true);
  const profile = await j.get("me/profile");
  const travel = profile.review.facts.find((f) => f.field === "travel_limit");
  if (!travel) throw Error("No travel fixture");
  const updated = await j.post("me/permissions/revoke", {
    fact_id: travel.fact_id,
    purpose: "matching",
  });
  const file = await user.redeem();
  expect(file).toEqual({
    generated_at: expect.any(String),
    account: { paused: false },
    permissions: {
      processing: true,
      report: false,
      research: false,
      reminders: false,
      voice: false,
    },
    matching: updated.review.facts
      .filter((f) => f.use_for_matching)
      .map(({ field, value, strength }) => ({ field, value, strength })),
    portrait: [],
  });
  expect(file.matching.length).toBeGreaterThan(0);
  for (const forbidden of [
    report.id,
    "restricted-peer-text",
    j.owner,
    user.hash,
    user.cookie,
    user.csrf,
    travel.fact_id,
    travel.field,
    travel.quote,
  ])
    expect(JSON.stringify(file)).not.toContain(forbidden);
  await user.request();
  await dispatchExport();
  await j.post("me/consents", { processing: false });
  expect(await user.redeem()).toMatchObject({
    permissions: { processing: false },
    matching: [],
    portrait: [],
  });
});

test("FG-03 two workers prepare once and two concurrent downloads yield one copy", async () => {
  const user = await browser();
  await user.request();
  const workers = await Promise.all([dispatchExport(), dispatchExport()]);
  expect(workers.filter(Boolean)).toHaveLength(1);
  expect(
    (
      await pool.query(
        "SELECT FROM job_effects WHERE effect_type='export.prepared'",
      )
    ).rowCount,
  ).toBe(1);
  const challenge = await user.prove("download");
  const results = await Promise.allSettled([
    user.post(download, { challenge }),
    user.post(download, { challenge }),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.find((r) => r.status === "rejected")).toMatchObject({
    reason: unavailable,
  });
});

test("FG-03 fresh requests supersede earlier proofs, grants and receipts", async () => {
  const user = await browser();
  const a = await user.prove("request"),
    b = await user.prove("request");
  await expect(user.post(base, { challenge: a })).rejects.toMatchObject(denied);
  await user.post(base, { challenge: b }, "old");
  await dispatchExport();
  const original = await user.prove("download");
  await user.request();
  await dispatchExport();
  await expect(user.post(base, { challenge: b }, "old")).rejects.toMatchObject(
    unavailable,
  );
  await expect(
    user.post(download, { challenge: original }),
  ).rejects.toMatchObject(denied);
  expect(
    (await pool.query("SELECT FROM outbox WHERE event_type='export.requested'"))
      .rowCount,
  ).toBe(1);
  expect((await user.redeem()).matching.length).toBeGreaterThan(0);
});

test.each(["sign out", "contact", "delete"])(
  "FG-03 %s cancels prepared data, pending proofs and worker events",
  async (action) => {
    const user = await browser();
    await user.request();
    await dispatchExport();
    await user.prove("download");
    if (action === "sign out")
      await session(user.cookie, "DELETE", "session", {}, user.csrf, "logout");
    else if (action === "contact")
      await pool.query(
        "UPDATE account_contacts SET email_version=email_version+1 WHERE member_id=$1",
        [j.owner],
      );
    else await j.delete("me", { confirm: true });
    for (const sql of [
      "SELECT FROM privacy_exports",
      "SELECT FROM privacy_export_challenges",
      "SELECT FROM outbox WHERE event_type='export.requested'",
      "SELECT FROM job_effects WHERE effect_type='export.prepared'",
    ])
      expect((await pool.query(sql)).rowCount).toBe(0);
    expect(await dispatchExport()).toBe(false);
  },
);
