import { beforeEach, expect, test } from "vitest";
import { setTimeout as wait } from "node:timers/promises";
import { apiFor, reset } from "./helpers";
import { connect, offered } from "./connect";
import { context, pool, transaction } from "../packages/db/core";
import { execute } from "../packages/db/commands";
import { dispatchContact } from "../packages/db/contact";
import { requestReport, sources } from "../packages/db/report";
import { draftReflection } from "../packages/providers/report";
import { tick } from "../apps/worker/jobs";

beforeEach(async () => reset());
const chat = (id: string) => `connections/${id}/messages` as const;
const marker = "CHAT ONLY: Thursday at six? 🫖";
const payload = { text: marker };
const denied = { code: "CONNECTION_CLOSED", status: 409 };
const total = async (table: "messages" | "member_slots") =>
  (await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

test("M4-01 neither a proposal nor one yes grants a message channel", async () => {
  const { a, proposal } = await offered();
  await expect(a.post(chat(proposal.id), payload)).rejects.toMatchObject({
    status: 404,
  });
  await a.post(`proposals/${proposal.id}/decisions`, { decision: "accept" });
  await expect(a.get(chat(proposal.id))).rejects.toMatchObject({ status: 404 });
  await expect(a.post(chat(proposal.id), payload)).rejects.toMatchObject({
    status: 404,
  });
  expect((await a.get("me/connections")).connections).toEqual([]);
  expect(await total("messages")).toBe(0);
});

test("M4-01 only the two active participants can exchange plain text, with one effect per send and no read receipts", async () => {
  const { id, a, d } = await connect(),
    path = chat(id);
  for (const actor of ["B", "reviewer", "safety", "support", "organizer"]) {
    const api = apiFor(actor);
    await expect(api.get(path)).rejects.toMatchObject({
      status: actor === "B" ? 404 : 403,
    });
    await expect(api.post(path, payload)).rejects.toMatchObject({
      status: actor === "B" ? 404 : 403,
    });
  }
  for (const body of [
    { text: " " },
    { text: "x".repeat(1001) },
    { text: "\0" },
    { text: "\uD800" },
    { ...payload, sender_id: d.owner },
  ]) {
    await expect(a.post(path, body)).rejects.toMatchObject({
      code: "INVALID_FIELDS",
    });
  }
  await d.post("me/consents", { alerts: true });
  const results = await Promise.all([
    a.post(path, payload, "same-send"),
    a.post(path, payload, "same-send"),
  ]);
  expect(results[0]).toEqual(results[1]);
  expect(results[0].messages).toMatchObject([
    { mine: true, pending: true, text: marker },
  ]);
  await expect(
    a.post(path, { text: "Other" }, "same-send"),
  ).rejects.toMatchObject({ code: "KEY_REUSED" });
  expect((await d.get(path)).messages).toEqual([]);
  await Promise.all([dispatchContact(), dispatchContact()]);
  expect(await dispatchContact()).toBe(false);
  expect(await total("messages")).toBe(1);
  const before = await a.get(path);
  expect((await d.get(path)).messages).toEqual([
    { ...before.messages[0], mine: false },
  ]);
  expect(await a.get(path)).toEqual(before);
  expect((await d.get("me/controls")).inbox).toEqual([
    "You have an update from Shero.",
  ]);
  await d.post(path, { text: "Let's talk first." });
  await dispatchContact();
  expect((await a.get(path)).messages.map((m) => m.mine)).toEqual([
    true,
    false,
  ]);
  expect((await a.get("me/controls")).inbox).toEqual([]);
  expect(
    (
      await pool.query(
        "SELECT 1 FROM job_effects WHERE effect_type='message.delivered'",
      )
    ).rowCount,
  ).toBe(2);
});

test("M4-01 chat never enters reviewer, profile, report evidence, provider or outbox payloads", async () => {
  const { a, id } = await connect();
  await a.post("me/consents", { report: true });
  const before = await transaction(async (db) =>
    sources(await context(db, a.owner)),
  );
  await a.post(chat(id), payload);
  await transaction(async (db) => requestReport(await context(db, a.owner)));
  const calls: unknown[] = [];
  while (
    await tick({
      delayMs: 0,
      provider: async (e) => {
        calls.push(e);
        return draftReflection(e);
      },
    })
  ) {}
  expect(calls).toHaveLength(1);
  expect(calls[0]).toEqual(before.evidence);
  expect(
    JSON.stringify([
      calls,
      await apiFor("reviewer").get("reviews"),
      await a.get("me/profile"),
      await a.get("me/report"),
      await a.get("me/home"),
      await a.get("me/connections"),
      (await pool.query("SELECT * FROM outbox")).rows,
      (await pool.query("SELECT * FROM command_receipts")).rows,
    ]),
  ).not.toContain(marker);
});

test("M4-02 MK-10 a block committed while both messages are queued suppresses contact and alerts, even after unblock", async () => {
  const { a, d, id } = await connect(),
    path = chat(id);
  for (const api of [a, d]) {
    await api.post("me/consents", { alerts: true });
  }
  await a.post(path, payload, "before-block");
  await d.post(path, { text: "Pending" });
  await d.post("blocks", { actor: "A", blocked: true });
  while (await dispatchContact()) {}
  expect(
    (
      await pool.query(
        "SELECT 1 FROM messages WHERE delivered_at IS NULL AND suppressed_at IS NOT NULL AND NOT alert",
      )
    ).rowCount,
  ).toBe(2);
  expect(await total("member_slots")).toBe(0);
  for (const api of [a, d]) {
    expect((await api.get("me/controls")).inbox).toEqual([]);
    expect(
      (await api.get(`connections/${id}/evidence`)).messages.every(
        (m) => m.mine,
      ),
    ).toBe(true);
    await expect(api.get(path)).rejects.toMatchObject(denied);
    await expect(api.post(path, payload)).rejects.toMatchObject(denied);
  }
  await d.post("blocks", { actor: "A", blocked: false });
  await expect(a.post(path, payload, "before-block")).rejects.toMatchObject(
    denied,
  );
  expect((await a.get("me/connections")).connections).toMatchObject([
    { id, closed: true },
  ]);
  expect(
    (
      await pool.query(
        "SELECT 1 FROM job_effects WHERE effect_type='message.suppressed'",
      )
    ).rowCount,
  ).toBe(2);
});

// Force an in-flight worker to see the new block only after locking both
// participants. The worker has already found its opaque pending reference.
test("M4-02 a worker waiting behind an independent block transaction must recheck delivery", async () => {
  const { a, d, id } = await connect();
  await d.post("me/consents", { alerts: true });
  await a.post(chat(id), payload);
  const barrier = await pool.connect();
  try {
    await barrier.query("BEGIN");
    await barrier.query(
      "SELECT id FROM members WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE",
      [[a.owner, d.owner]],
    );
    await barrier.query(
      "INSERT INTO blocks(member_id,blocked_id,created_at) VALUES($1,$2,clock_timestamp())",
      [d.owner, a.owner],
    );
    const dispatch = dispatchContact();
    let blocked = false;
    for (let i = 0; i < 150 && !blocked; i++) {
      await wait(10);
      blocked = !!(
        await barrier.query(
          "SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND pg_backend_pid()=ANY(pg_blocking_pids(pid))",
        )
      ).rowCount;
    }
    await barrier.query("COMMIT");
    expect(await dispatch).toBe(true);
    expect(blocked).toBe(true);
    expect((await d.get("me/controls")).inbox).toEqual([]);
    expect(
      (
        await pool.query(
          "SELECT 1 FROM messages WHERE delivered_at IS NOT NULL",
        )
      ).rowCount,
    ).toBe(0);
    expect(await total("member_slots")).toBe(0);
  } finally {
    await barrier.query("ROLLBACK");
    barrier.release();
  }
});

test("M4-05 pause preserves chat, silences alerts through return, and closure needs a fresh search decision", async () => {
  const { a, d, id } = await connect(),
    path = chat(id);
  await d.post("me/consents", { alerts: true });
  await a.post(path, payload);
  await d.post("me/pause", {});
  await dispatchContact();
  expect((await d.get(path)).messages[0].text).toBe(marker);
  await d.post(path, { text: "I'll be away for a bit." });
  await dispatchContact();
  expect((await a.get(path)).messages).toHaveLength(2);
  expect((await d.get("me/controls")).inbox).toEqual([]);
  expect(await total("member_slots")).toBe(2);
  await a.post(`connections/${id}/close`, {});
  expect(await total("member_slots")).toBe(0);
  expect((await d.post("me/resume", {})).search).toBe("reconfirm");
  expect((await d.get("me/controls")).inbox).toEqual([]);
  expect(
    (await d.post("me/readiness", { can_meet: true, intent_current: true }))
      .search,
  ).toBe("looking");
  await expect(d.get(path)).rejects.toMatchObject(denied);
});

test("M4-02 switching alerts off and back on never revives delivered or queued alerts", async () => {
  const { id, a, d } = await connect();
  await d.post("me/consents", { alerts: true });
  await a.post(chat(id), payload);
  await dispatchContact();
  await a.post(chat(id), payload);
  await d.post("me/consents", { alerts: false });
  await d.post("me/consents", { alerts: true });
  await dispatchContact();
  expect((await d.get("me/controls")).inbox).toEqual([]);
  expect((await d.get(chat(id))).messages).toHaveLength(2);
});

test("M4-02 revoked sessions and deleted accounts cannot message, replay or receive a waiting message", async () => {
  const { a, d, id } = await connect(),
    path = chat(id);
  await expect(
    execute(a.owner, "POST", path, payload, "stale-key", "expired-session"),
  ).rejects.toMatchObject({ code: "LOGIN_REQUIRED" });
  expect(await total("messages")).toBe(0);
  await a.post(path, payload);
  await d.delete("me", { confirm: true });
  expect(await dispatchContact()).toBe(false);
  expect(await total("messages")).toBe(0);
  expect(await total("member_slots")).toBe(0);
  await expect(d.post(path, payload)).rejects.toMatchObject({
    code: "ACCOUNT_CLOSED",
  });
  await expect(a.get(path)).rejects.toMatchObject({ status: 404 });
  expect(
    (await pool.query("SELECT 1 FROM outbox WHERE event_type='message.queued'"))
      .rowCount,
  ).toBe(0);
});

test("M4-04 an approved venue choice belongs to its owner even after the other account is deleted", async () => {
  const { id, a, d } = await connect();
  const path = `connections/${id}/outcomes` as const;
  const settings = "me/venue-preference";
  await expect(
    a.post(settings, { expected_revision: 0, quiet: "require" }),
  ).rejects.toMatchObject({ code: "STALE" });
  const attendance = await a.post(path, {
    action: "attendance",
    attendance: "yes",
    met_on: "2027-02-08",
    expected_revision: 0,
  });
  const feedback = await a.post(path, {
    action: "feedback",
    again: "unsure",
    impression: "The place was loud.",
    expected_revision: attendance.revision,
  });
  await a.post(path, {
    action: "approve",
    quiet: "prefer",
    expected_revision: feedback.revision,
  });
  const before = await a.get(settings);
  expect(before.quiet).toBe("prefer");
  expect((await d.get(settings)).quiet).toBeNull();
  await d.delete("me", { confirm: true });
  expect((await pool.query("SELECT * FROM outcomes")).rowCount).toBe(0);
  expect(
    (await pool.query("SELECT source_id FROM venue_preferences")).rows,
  ).toEqual([{ source_id: null }]);
  expect(await a.get(settings)).toEqual(before);
  const edited = await a.post(settings, {
    expected_revision: before.revision,
    quiet: "require",
  });
  expect(edited.quiet).toBe("require");
  await expect(
    a.post(settings, { expected_revision: before.revision, quiet: null }),
  ).rejects.toMatchObject({ code: "STALE" });
  expect(
    (
      await a.post(settings, {
        expected_revision: edited.revision,
        quiet: null,
      })
    ).quiet,
  ).toBeNull();
});
