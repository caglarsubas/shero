import { beforeEach, expect, test } from "vitest";
import { advance, apiFor, reset } from "./helpers";
import { pool } from "../packages/db/core";
import { offered, connect } from "./connect";
import { dispatchProposal } from "../packages/db/proposals";
import { dispatchContact } from "../packages/db/contact";
const support = apiFor("support"),
  primary = apiFor("safety"),
  backup = apiFor("backup");
const admin = "operations/admin";
const settings = {
  action: "settings",
  expected_revision: 0,
  batch_limit: 3,
  reviewer: "reviewer",
  opens: 0,
  closes: 24,
  releases: true,
};
beforeEach(async () => reset());

test("FG-18 concurrent settings use the same version once and never override the hard cap", async () => {
  for (const actor of ["A", "safety", "backup", "organizer", "reviewer"]) {
    await expect(apiFor(actor).get(admin)).rejects.toMatchObject({
      status: 403,
    });
    await expect(apiFor(actor).post(admin, settings)).rejects.toMatchObject({
      status: 403,
    });
  }
  await expect(
    support.post(admin, { ...settings, batch_limit: 6 }),
  ).rejects.toMatchObject({ status: 422 });
  await expect(
    support.post(admin, { ...settings, waive: true }),
  ).rejects.toMatchObject({ status: 422 });
  const changes = await Promise.allSettled(
    [3, 4].map((batch_limit) =>
      support.post(admin, { ...settings, batch_limit }),
    ),
  );
  expect(changes.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  expect(changes.find((x) => x.status === "rejected")?.reason).toMatchObject({
    code: "STALE",
  });
  const state = await support.get(admin);
  expect(state.revision).toBe(1);
  expect(state.history).toHaveLength(2);
  expect(state.history[0]).toMatchObject({
    action: "settings",
    changed_by: "support",
    settings: state.settings,
  });
});
test("FG-18 case access changes only on acknowledgement and neither action extends the deadline", async () => {
  const { id } = await apiFor("A").post("safety/reports", { category: "scam" });
  const path = `operations/cases/${id}` as const,
    detail = `safety/cases/${id}` as const;
  const due = (await primary.get("operations")).tasks?.[0].due_at;
  const offer = { action: "handoff", expected_revision: 0 };
  await primary.post(path, offer, "offer-case-1");
  await primary.post(path, offer, "offer-case-1");
  expect(await primary.get(detail)).toMatchObject({ category: "scam" });
  await expect(backup.get(detail)).rejects.toMatchObject({ status: 404 });
  expect((await backup.get("operations")).incoming).toEqual([
    { id, revision: 1, due_at: due },
  ]);
  await advance(3600 * 25);
  await expect(
    primary.post(path, { action: "accept", expected_revision: 1 }),
  ).rejects.toMatchObject({ status: 404 });
  const accepted = await backup.post(
    path,
    { action: "accept", expected_revision: 1 },
    "accept-transfer",
  );
  expect(accepted.tasks).toMatchObject([
    { id, state: "open", revision: 2, overdue: true, due_at: due },
  ]);
  expect(accepted.incoming).toEqual([]);
  await expect(primary.get(detail)).rejects.toMatchObject({ status: 404 });
  expect(await backup.get(detail)).toMatchObject({ category: "scam" });
  await expect(
    primary.post(path, { action: "resolve", expected_revision: 2 }),
  ).rejects.toMatchObject({ status: 404 });
  expect(
    (
      await backup.post(
        path,
        { action: "accept", expected_revision: 1 },
        "accept-transfer",
      )
    ).tasks,
  ).toEqual(accepted.tasks);
  expect(
    (
      await pool.query(
        "SELECT * FROM safety_assignments_log WHERE case_id=$1",
        [id],
      )
    ).rowCount,
  ).toBe(2);
});
test("FG-18 role expiry and rollback do not restore obsolete access or resume a stop", async () => {
  const change = await support.post(admin, settings);
  const a = await support.post(admin, {
    action: "access",
    expected_revision: change.revision,
    actor: "safety",
    hours: 1,
  });
  await advance(3600);
  await expect(primary.get("operations")).rejects.toMatchObject({
    status: 403,
  });
  const b = await support.post(admin, {
    action: "rollback",
    version: 0,
    expected_revision: a.revision,
  });
  expect(b.settings.batch_limit).toBe(5);
  expect(b.staff.find((s) => s.actor === "safety")?.active).toBe(false);
  expect(b.service_open).toBe(false);
  await expect(
    support.post("operations", {
      action: "resume",
      expected_revision: (await support.get("operations")).revision,
    }),
  ).rejects.toMatchObject({ code: "COVERAGE_REQUIRED" });
});
test("FG-18 a shift deadline blocks existing queued offers and new intake, but reporting stays available", async () => {
  const { a, d } = await offered();
  const { now } = await support.get(admin);
  await support.post(admin, {
    action: "shift",
    actor: "backup",
    starts_at: now,
    ends_at: new Date(Date.parse(now) + 3600000).toISOString(),
    expected_revision: 0,
  });
  await advance(3600);
  await dispatchProposal();
  expect((await pool.query("SELECT FROM proposal_deliveries")).rowCount).toBe(
    0,
  );
  for (const m of [a, d])
    expect((await m.get("me/introductions")).proposal?.state).toBe("closed");
  await expect(
    apiFor("H").post("invitations/redeem", { code: "DC-LOCAL" }),
  ).rejects.toMatchObject({ code: "SERVICE_PAUSED" });
  await a.post("safety/reports", { category: "scam" });
  expect((await primary.get("operations")).tasks).toHaveLength(1);
});
test("FG-18 published hours use DC time and cannot revive queued messages or bypass an incident", async () => {
  const { a, d, id } = await connect();
  const path = `connections/${id}/messages` as const;
  await a.post(path, { text: "Before closing" });
  await support.post(admin, { ...settings, opens: 9, closes: 11 });
  expect(await a.get("operations/hours")).toEqual({
    opens: 9,
    closes: 11,
    service_open: true,
  });
  await advance(3600);
  expect((await a.get("operations/hours")).service_open).toBe(false);
  await dispatchContact();
  expect((await d.get(path)).messages).toEqual([]);
  await support.post("operations", {
    action: "stop",
    expected_revision: (await support.get("operations")).revision,
  });
  expect(
    (
      await support.post(admin, {
        action: "rollback",
        expected_revision: 1,
        version: 0,
      })
    ).service_open,
  ).toBe(false);
  await expect(a.post(path, { text: "Blocked" })).rejects.toMatchObject({
    code: "SERVICE_PAUSED",
  });
});
