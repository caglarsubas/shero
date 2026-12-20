import { beforeEach, expect, test } from "vitest";
import { context, pool, transaction } from "../packages/db/core";
import { acceptVerification } from "../packages/db/setup";
import { simulatedChecks } from "../packages/providers/setup";
import { apiFor, member, reset } from "./helpers";

beforeEach(async () => reset());
const a = apiFor("A"),
  desk = apiFor("safety");
const owner = a.owner;
const queue = "safety/verification";
async function failed() {
  await member("A", false);
  const interview = await a.post("interviews", {});
  const { revision } = await a.post(`interviews/${interview.id}/turns`, {
    mode: "text",
    client_turn_id: crypto.randomUUID(),
    text: "I want commitment. I can meet on weeknights. I can travel 20 minutes.",
  });
  await a.post(`interviews/${interview.id}/finish`, {
    expected_interview_revision: revision,
    request_private_report: false,
  });
  const added = await a.post("me/photos", {
    action: "add",
    fixture: "park",
    expected_revision: 0,
  });
  await a.post("me/photos", {
    action: "share",
    photo_id: added.photos[0].id,
    allowed: true,
    expected_revision: 1,
  });
  return a.post("me/verification", {
    action: "start",
    consent: true,
    expected_revision: 2,
  });
}
async function appeal() {
  await failed();
  return a.post("me/verification", { action: "appeal", expected_revision: 3 });
}
async function receipt() {
  const {
    rows: [r],
  } = await pool.query(
    "SELECT id,attempt,media_version FROM verification_attempts WHERE member_id=$1 AND superseded_at IS NULL",
    [owner],
  );
  return {
    ...simulatedChecks(r.id, "A", r.attempt, r.media_version),
    photo: "pass" as const,
  };
}
async function callback(value: unknown) {
  return transaction(async (db) =>
    acceptVerification(await context(db, owner), value),
  );
}
async function pending() {
  await failed();
  // Delay the in-process adapter by restoring just its pending fixture.
  await pool.query("DELETE FROM verification_checks WHERE member_id=$1", [
    owner,
  ]);
  await pool.query(
    "UPDATE verification_attempts SET state='pending',decided_at=NULL WHERE member_id=$1",
    [owner],
  );
  return receipt();
}

test("P0-03 only a current trusted receipt for this owner, attempt and media can settle a check", async () => {
  const ok = await pending();
  for (const change of [
    { provider: "external" },
    { attempt: ok.attempt + 1 },
    { receipt_id: crypto.randomUUID() },
    { media_version: ok.media_version + 1 },
    { simulated: false },
    { extra: "unknown" },
  ])
    expect(await callback({ ...ok, ...change })).toBe(false);
  expect(
    await transaction(async (db) =>
      acceptVerification(await context(db, apiFor("B").owner), ok),
    ),
  ).toBe(false);
  expect((await a.get("me/photos")).checks.complete).toBe(false);
  expect(await Promise.all([callback(ok), callback(ok)])).toEqual(
    expect.arrayContaining([true, false]),
  );
  expect((await a.get("me/photos")).checks.complete).toBe(true);
  expect(
    (
      await pool.query(
        "SELECT DISTINCT attempt_id FROM verification_checks WHERE member_id=$1",
        [owner],
      )
    ).rows,
  ).toEqual([{ attempt_id: ok.receipt_id }]);
});

test.each(["account", "adult"] as const)(
  "P0-03 an unresolved %s check holds matching even when the other checks pass",
  async (kind) => {
    const ok = await pending();
    expect(await callback({ ...ok, [kind]: "unresolved" })).toBe(true);
    const result = await a.get("me/photos");
    expect(result.checks).toMatchObject({
      [kind]: false,
      [kind === "adult" ? "account" : "adult"]: true,
      photo: true,
      complete: false,
    });
    expect(result.verification).toBe("not_started");
    expect((await a.get("me/home")).gate?.eligible).toBe(false);
    const next = await a.post("me/verification", {
      action: "start",
      consent: true,
      expected_revision: result.revision,
    });
    expect(next.checks.complete).toBe(true);
    expect(await callback(ok)).toBe(false);
  },
);

test("P0-03 a pending callback cannot survive suspension and reinstatement", async () => {
  const ok = await pending();
  await pool.query("UPDATE members SET suspended=true WHERE id=$1", [owner]);
  expect(await callback(ok)).toBe(false);
  await pool.query("UPDATE members SET suspended=false WHERE id=$1", [owner]);
  expect(await callback(ok)).toBe(false);
  expect((await a.get("me/photos")).checks.photo).toBe(false);
});

test("P0-03 replacing like-for-like media invalidates old attempts and approvals", async () => {
  const ok = await pending();
  const before = await a.get("me/photos");
  const none = await a.post("me/photos", {
    action: "remove",
    photo_id: before.photos[0].id,
    expected_revision: before.revision,
  });
  const next = await a.post("me/photos", {
    action: "add",
    fixture: "park",
    expected_revision: none.revision,
  });
  expect(await callback(ok)).toBe(false);
  const after = await a.post("me/verification", {
    action: "start",
    consent: true,
    expected_revision: next.revision,
  });
  expect(after.checks).toMatchObject({ photo: true, shared_photo: false });
  expect((await receipt()).media_version).toBeGreaterThan(ok.media_version);
  expect(await callback(ok)).toBe(false);
});

test("P0-03 photo appeals disclose only an opaque case and time to assigned safety staff and clear on deletion", async () => {
  const current = await appeal();
  expect(current.verification).toBe("appeal_pending");
  for (const role of ["A", "B", "reviewer", "organizer", "support"]) {
    await expect(apiFor(role).get(queue)).rejects.toMatchObject({
      status: 403,
    });
  }
  const result = await desk.get(queue);
  expect(result.appeals).toHaveLength(1);
  const [item] = result.appeals;
  expect(item).toEqual({
    id: expect.any(String),
    requested_at: expect.any(String),
  });
  const old = await receipt();
  expect(item.id).not.toBe(old.receipt_id);
  expect(JSON.stringify(current)).not.toContain(item.id);
  expect(await callback(old)).toBe(false);
  expect(await a.get("me/photos")).toEqual(current);
  const command = { id: item.id, decision: "approved" };
  await expect(apiFor("support").post(queue, command)).rejects.toMatchObject({
    status: 403,
  });
  await expect(a.post(queue, command)).rejects.toMatchObject({ status: 403 });
  const decided = await desk.post(queue, command, "approve-check");
  expect(decided).toEqual({ appeals: [] });
  expect(await desk.post(queue, command, "approve-check")).toEqual(decided);
  await expect(desk.post(queue, command)).rejects.toMatchObject({
    status: 409,
  });
  const updated = await a.get("me/photos");
  expect(updated).toMatchObject({
    appeal_decision: "approved",
    verification: "approved",
    checks: { account: true, adult: true, photo: true, complete: true },
  });
  expect(await callback(old)).toBe(false);
  expect(await a.get("me/photos")).toEqual(updated);
  await expect(
    a.post("me/verification", {
      action: "retry",
      consent: true,
      expected_revision: current.revision,
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect(
    (
      await pool.query(
        "SELECT action FROM verification_access WHERE responder_id=$1",
        [desk.owner],
      )
    ).rows,
  ).toEqual(
    expect.arrayContaining([{ action: "list" }, { action: "approved" }]),
  );
  await a.delete("me", { confirm: true });
  expect(await callback(old)).toBe(false);
  expect(
    (
      await pool.query("SELECT FROM verification_access WHERE appeal_id=$1", [
        item.id,
      ])
    ).rowCount,
  ).toBe(0);
  expect(
    (
      await pool.query("SELECT FROM verification_attempts WHERE member_id=$1", [
        owner,
      ])
    ).rowCount,
  ).toBe(0);
});

test("P0-03 staff can require another capture without granting a pass or re-opening a decided appeal", async () => {
  await appeal();
  const {
    appeals: [{ id }],
  } = await desk.get(queue);
  const old = await receipt();
  await desk.post(queue, { id, decision: "retry_required" });
  const retry = await a.get("me/photos");
  expect(retry).toMatchObject({
    appeal_decision: "retry_required",
    verification: "failed_capture",
    checks: { account: true, adult: true, photo: false, complete: false },
  });
  expect(await callback(old)).toBe(false);
  await expect(
    a.post("me/verification", {
      action: "appeal",
      expected_revision: retry.revision,
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect(
    await a.post("me/verification", {
      action: "retry",
      consent: true,
      expected_revision: retry.revision,
    }),
  ).toMatchObject({ appeal_decision: null, verification: "approved" });
  expect(await callback(old)).toBe(false);
});

test.each(["retry", "withdraw"] as const)(
  "P0-03 a member's %s ends the appeal before a delayed staff decision",
  async (action) => {
    const wait = await appeal();
    const {
      appeals: [{ id }],
    } = await desk.get(queue);
    const old = await receipt();
    const after = await a.post("me/verification", {
      action,
      expected_revision: wait.revision,
      ...(action === "retry" ? { consent: true } : {}),
    });
    await expect(
      desk.post(queue, { id, decision: "approved" }),
    ).rejects.toMatchObject({ status: 409 });
    expect(await callback(old)).toBe(false);
    expect(await a.get("me/photos")).toEqual(after);
    expect(await desk.get(queue)).toEqual({ appeals: [] });
  },
);

test("P0-03 losing coverage conceals assigned appeals until an active responder takes over", async () => {
  await appeal();
  const backup = apiFor("backup");
  const {
    appeals: [item],
  } = await desk.get(queue);
  const approval = { id: item.id, decision: "approved" };
  expect(await backup.get(queue)).toEqual({ appeals: [] });
  await expect(backup.post(queue, approval)).rejects.toMatchObject({
    status: 409,
  });
  const coverage = (
    expected_revision: number,
    primary: boolean,
    backup: boolean,
  ) =>
    apiFor("support").post("operations", {
      action: "coverage",
      primary,
      backup,
      expected_revision,
    });
  await coverage(0, false, false);
  for (const staff of [desk, backup]) {
    expect(await staff.get(queue)).toEqual({ appeals: [] });
    await expect(staff.post(queue, approval)).rejects.toMatchObject({
      status: 409,
    });
  }
  await coverage(1, false, true);
  expect(await backup.get(queue)).toEqual({ appeals: [item] });
  await coverage(2, true, true);
  // The backup still owns the request after the primary returns.
  expect(await desk.get(queue)).toEqual({ appeals: [] });
  await expect(desk.post(queue, approval)).rejects.toMatchObject({
    status: 409,
  });
  await backup.post(queue, approval);
  expect((await a.get("me/photos")).appeal_decision).toBe("approved");
  expect((await desk.get("operations")).service_open).toBe(false);
});

test("P0-03 staff approval never resolves an adult eligibility hold", async () => {
  const ok = await pending();
  expect(
    await callback({ ...ok, photo: "failed_capture", adult: "unresolved" }),
  ).toBe(true);
  const { revision } = await a.get("me/photos");
  await a.post("me/verification", {
    action: "appeal",
    expected_revision: revision,
  });
  const {
    appeals: [{ id }],
  } = await desk.get(queue);
  await desk.post(queue, { id, decision: "approved" });
  expect(await a.get("me/photos")).toMatchObject({
    verification: "not_started",
    checks: { account: true, photo: true, adult: false, complete: false },
  });
  expect((await a.get("me/home")).gate?.eligible).toBe(false);
  await expect(a.confirmReadiness()).rejects.toMatchObject({ status: 403 });
});

test("P0-03 a concurrent retry and staff decision can settle the same appeal only once", async () => {
  const { revision } = await appeal();
  const {
    appeals: [{ id }],
  } = await desk.get(queue);
  const outcomes = await Promise.allSettled([
    a.post("me/verification", {
      action: "retry",
      consent: true,
      expected_revision: revision,
    }),
    desk.post(queue, { id, decision: "retry_required" }),
  ]);
  expect(outcomes.filter((t) => t.status === "fulfilled")).toHaveLength(1);
  expect(outcomes.find((t) => t.status === "rejected")).toMatchObject({
    reason: { status: 409 },
  });
  const result = await a.get("me/photos");
  expect(result.revision).toBe(revision + 1);
  expect(result.checks.photo).toBe(result.appeal_decision !== "retry_required");
  expect(await desk.get(queue)).toEqual({ appeals: [] });
});
