import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { beforeEach, expect, test } from "vitest";
import { actors, assertTest, migrate, seed } from "../packages/db/bootstrap";
import { pool, transaction } from "../packages/db/core";
import { settings } from "../packages/db/config";
import { syntheticProviders } from "../packages/providers/local";
import { apiFor, advance, member, reset } from "./helpers";

beforeEach(async () => reset());
const setup = {
  area: "dc",
  adult: true,
  processing: true,
  account_control: true,
  research: false,
};
const invited = { code: "DC-LOCAL" };

test("M0-01 repeat migrations & seed, restart the worker, verify stable actors and isolated fixtures", async () => {
  const before = await pool.query(
    "SELECT id,actor FROM members ORDER BY actor",
  );
  await migrate();
  await seed();
  expect(
    (await pool.query("SELECT id,actor FROM members ORDER BY actor")).rows,
  ).toEqual(before.rows);
  expect(before.rowCount).toBe(actors.length);
  expect(
    (await pool.query("SELECT 1 FROM verification_checks WHERE simulated"))
      .rowCount,
  ).toBe(3);
  expect((await pool.query("SELECT 1 FROM outbox")).rowCount).toBe(0);
  for (let i = 0; i < 2; i++) {
    const result = await promisify(execFile)(process.execPath, [
      "--import",
      "tsx",
      "apps/worker/index.ts",
      "--health",
    ]);
    expect(result.stdout).toContain("healthy");
  }
});

test("M0-02 missing test marker blocks cleanup, deployment and live providers are refused", async () => {
  await pool.query("DELETE FROM test_marker");
  try {
    await expect(reset()).rejects.toThrow("TEST_MARKER_REQUIRED");
    expect((await pool.query("SELECT 1 FROM members")).rowCount).toBe(14);
  } finally {
    await pool.query(
      "INSERT INTO test_marker VALUES ('shero-synthetic-only-v1')",
    );
  }
  await transaction(assertTest);
  for (const env of [
    { SHERO_RUNTIME: "production" },
    { VERCEL: "1", SHERO_RUNTIME: "test" },
    { NODE_ENV: "production", SHERO_RUNTIME: "local" },
    { SHERO_DEMO_AUTH: "1" },
    { SHERO_PROVIDER: "external" },
    { OPENAI_API_KEY: "fixture" },
    { SHERO_DATABASE_URL: "postgres://example.invalid/shero_dev" },
    {
      SHERO_DATABASE_URL: "postgres://localhost/shero_dev?host=example.invalid",
    },
  ]) {
    expect(() => settings(env)).toThrow();
  }
  const fake = syntheticProviders();
  expect(() => fake.outbound()).toThrow("OUTBOUND_DISABLED");
  expect(fake.payment().charged_cents).toBe(0);
  expect(fake.verify("retry").simulated).toBe(true);
  expect(fake.photo("sample")).toBe("synthetic-silhouette");
  expect(fake.transcribe("noise")).toBeNull();
  expect(fake.speak("hello").simulated).toBe(true);
  fake.notify("1", false);
  expect(fake.inbox.size).toBe(0);
  fake.notify("2", true);
  expect([...fake.inbox.values()]).toEqual(["You have an update from Shero."]);
});

test("M1-01 all prerequisites are checked at intake and on later requests", async () => {
  for (const [actor, changes, canWait] of [
    ["A", {}, true],
    ["B", { adult: false }, false],
    ["C", { area: "outside" }, true],
    ["D", { processing: false }, false],
    ["E", { account_control: false }, false],
    ["I", {}, true],
  ] as const) {
    const api = apiFor(actor);
    if (actor !== "A")
      await api.post(
        "invitations/redeem",
        actor === "I" ? { code: "WAIT-LOCAL" } : invited,
      );
    const state = await api.post("me/consents", { ...setup, ...changes });
    expect(state.can_interview).toBe(false);
    expect(state.can_waitlist).toBe(canWait);
    await expect(api.post("interviews", {})).rejects.toMatchObject({
      status: 403,
    });
    await expect(api.get("me/report")).rejects.toMatchObject({ status: 403 });
    if (canWait)
      expect((await api.post("waitlist", { opt_in: true })).waitlisted).toBe(
        true,
      );
    else
      await expect(
        api.post("waitlist", { opt_in: true }),
      ).rejects.toMatchObject({ status: 403 });
    if (actor === "B")
      await expect(api.post("me/consents", setup)).rejects.toMatchObject({
        code: "AGE_REVIEW_REQUIRED",
      });
  }
  expect((await pool.query("SELECT 1 FROM interviews")).rowCount).toBe(1); // waiting seed
  expect((await pool.query("SELECT 1 FROM outbox")).rowCount).toBe(0);
  expect((await pool.query("SELECT 1 FROM waitlist")).rowCount).toBe(3);
  const api = await member("F", false);
  const { id } = await api.post("interviews", {});
  await expect(
    api.post(`interviews/${id}/finish`, {
      expected_interview_revision: 1,
      request_private_report: true,
    }),
  ).rejects.toMatchObject({ status: 403 });
  await api.post("me/consents", { processing: false });
  await expect(
    api.post(`interviews/${id}/turns`, {
      mode: "text",
      client_turn_id: crypto.randomUUID(),
      text: "I run Saturday.",
    }),
  ).rejects.toMatchObject({ status: 403 });
  expect(await api.countRuns()).toBe(0);
});

test("M1-01 strict input, receipts, isolated help topics and no membership on redemption", async () => {
  const a = apiFor("A");
  await expect(
    a.post("invitations/redeem", { code: "invalid" }),
  ).rejects.toMatchObject({ status: 409 });
  const state = await a.post("invitations/redeem", invited, "one");
  expect(await a.post("invitations/redeem", invited, "one")).toEqual(state);
  expect(state).not.toHaveProperty("community");
  await expect(
    a.post("invitations/redeem", { code: "invalid" }, "one"),
  ).rejects.toMatchObject({ code: "KEY_REUSED" });
  await expect(
    a.post("me/consents", { ...setup, role: "reviewer" }),
  ).rejects.toMatchObject({ status: 422 });
  await expect(
    a.post("me/consents", { ...setup, member_id: apiFor("J").owner }),
  ).rejects.toMatchObject({ status: 422 });
  await a.post("help", { category: "safety" }, "safe");
  await a.post("help", { category: "safety" }, "safe");
  await a.post("help", { category: "bug" });
  expect(
    (await pool.query("SELECT category FROM help_tickets ORDER BY category"))
      .rows,
  ).toEqual([{ category: "bug" }, { category: "safety" }]);
  expect(
    JSON.stringify((await pool.query("SELECT * FROM command_receipts")).rows),
  ).not.toContain(invited.code);
});

test("M1-09 weekly refresh preserves wait age and 14-day review, pause requires a new decision", async () => {
  const j = apiFor("J"),
    reviewer = apiFor("reviewer");
  const home = await j.get("me/home");
  expect(home).toMatchObject({
    search: "looking",
    waiting_fixture: true,
    report: null,
    time_zone: "America/New_York",
  });
  expect(home.next_review_at).toEqual(
    new Date("2027-02-11T15:00:00Z").toISOString(),
  );
  expect(await reviewer.get("reviews")).toEqual({ waits: [] });
  for (const actor of ["safety", "support", "organizer", "A"])
    await expect(apiFor(actor).get("reviews")).rejects.toMatchObject({
      status: 403,
    });
  await expect(
    apiFor("A").post("me/readiness", { intent_current: true, can_meet: true }),
  ).rejects.toMatchObject({ status: 403 });
  for (let week = 1; week <= 2; week++) {
    await advance(7 * 86400);
    expect(await j.get("me/home")).toMatchObject({
      search: "reconfirm",
      next_review_at: null,
    });
    const updated = await j.post("me/readiness", {
      intent_current: true,
      can_meet: true,
    });
    expect(updated).toMatchObject({ search: "looking", escalated: week === 2 });
  }
  expect(await reviewer.get("reviews")).toEqual({
    waits: [{ actor: "J", days: 14 }],
  });
  await j.post("me/pause", {});
  expect((await j.get("me/home")).search).toBe("paused");
  expect((await j.post("me/resume", {})).search).toBe("reconfirm");
  await expect(
    transaction(async (db) => {
      await db.query("SET LOCAL ROLE shero_wait_reader");
      await db.query("SELECT 1 FROM report_sections");
    }),
  ).rejects.toMatchObject({ code: "42501" });
});
