import { expect } from "@playwright/test";
import { context, pool, transaction } from "../packages/db/core";
import { acceptVerification } from "../packages/db/setup";
import { simulatedChecks } from "../packages/providers/setup";
import { apiFor, member, reset } from "./helpers";

export const identityStages = {
  capture: ["failed", "pending"],
  result: ["retry", "private"],
  backup: ["factor", "coverage", "urgent", "response"],
} as const;
export type IdentityStage = keyof typeof identityStages;

// One fixture and one set of service assertions for both native UI drivers.
// Do not write cookies, provider receipts, case keys or member records to logs.
export async function identityJourney(
  display: (stage: IdentityStage) => Promise<void>,
) {
  const checks: string[] = [];
  const pass = (message: string) => {
    checks.push(message);
    console.log("PASS", message);
  };
  await reset();
  const a = await member("A", false);
  const interview = await a.post("interviews", {});
  await a.post(`interviews/${interview.id}/finish`, {
    request_private_report: false,
    expected_interview_revision: interview.revision,
  });
  const added = await a.post("me/photos", {
    action: "add",
    fixture: "park",
    expected_revision: 0,
  });
  const first = await a.post("me/verification", {
    action: "start",
    consent: true,
    expected_revision: added.revision,
  });
  expect(first).toMatchObject({
    verification: "failed_capture",
    checks: { account: true, adult: true, photo: false, shared_photo: false },
  });
  const {
    rows: [row],
  } = await pool.query(
    "SELECT id,attempt,media_version FROM verification_attempts WHERE member_id=$1 AND superseded_at IS NULL",
    [a.owner],
  );
  const late = {
    ...simulatedChecks(row.id, "A", row.attempt, row.media_version),
    photo: "pass",
  };
  const replay = () =>
    transaction(async (db) =>
      acceptVerification(await context(db, a.owner), late),
    );

  await display("capture");
  const pending = await a.get("me/photos");
  expect(pending.verification).toBe("appeal_pending");
  pass(
    "A requested an appeal after only the photo check failed. Account and adult results remained separate.",
  );
  expect(await replay()).toBe(false);
  expect(await a.get("me/photos")).toEqual(pending);
  expect((await a.get("me/home")).gate?.eligible).toBe(false);
  pass(
    "A late success during the appeal could not change the result or permit matching.",
  );

  const primary = apiFor("safety");
  const { appeals } = await primary.get("safety/verification");
  expect(appeals).toHaveLength(1);
  await primary.post("safety/verification", {
    id: appeals[0].id,
    decision: "retry_required",
  });
  expect(await replay()).toBe(false);
  await display("result");
  const next = await a.get("me/photos");
  expect(next).toMatchObject({
    verification: "approved",
    checks: {
      account: true,
      adult: true,
      photo: true,
      shared_photo: false,
      complete: false,
    },
  });
  expect(await replay()).toBe(false);
  expect((await a.get("me/profile/portrait")).photos).toEqual([]);
  expect((await a.get("me/home")).gate?.eligible).toBe(false);
  pass(
    "The assigned reviewer requested a fresh capture. A retried successfully without sharing the lead or starting a search.",
  );

  // Simulate revocation by the trusted session store before the next request.
  expect(
    (await pool.query("DELETE FROM sessions WHERE member_id=$1", [a.owner]))
      .rowCount,
  ).toBe(1);
  const support = apiFor("support"),
    backup = apiFor("backup");
  const paused = await support.post("operations", {
    action: "coverage",
    primary: false,
    backup: true,
    expected_revision: 0,
  });
  expect(paused.service_open).toBe(false);
  const { id } = await apiFor("B").post("safety/reports", { category: "scam" });
  const path = `operations/cases/${id}` as const;
  const urgent = await backup.post(path, {
    action: "urgent",
    reason: "danger",
    expected_revision: 0,
  });
  expect(urgent).toMatchObject({
    unresolved: true,
    service_open: false,
    tasks: [{ id, state: "open", urgent_reason: "danger" }],
  });
  expect((await primary.get("operations")).tasks).toEqual([]);
  await expect(support.get(`safety/cases/${id}`)).rejects.toMatchObject({
    status: 403,
  });
  pass(
    "With the primary absent, a critical report reached the backup. Outreach stayed paused and ordinary support had no case access.",
  );

  await display("backup");
  pass(
    "Revoking A’s session cleared the private view on return. The backup completed a separate simulated staff confirmation.",
  );
  const read = await pool.query(
    "SELECT FROM safety_case_access WHERE case_id=$1 AND responder_id=$2 AND action='open'",
    [id, backup.owner],
  );
  expect(read.rowCount).toBeGreaterThan(0);
  const responded = await backup.get("operations");
  expect(responded).toMatchObject({
    service_open: false,
    tasks: [
      {
        id,
        state: "acknowledged",
        revision: 2,
        due_at: urgent.tasks?.[0].due_at,
      },
    ],
  });
  pass(
    "The assigned backup opened and acknowledged the urgent case on screen. Access was recorded and the deadline held.",
  );
  await backup.post(path, { action: "resolve", expected_revision: 2 });
  const b = apiFor("B");
  await b.post(`operations/appeals/${id}`, { expected_revision: 3 });
  await backup.post(path, { action: "reverse", expected_revision: 4 });
  expect((await b.get("operations/appeals")).reports).toEqual([
    { id, state: "reversed", revision: 5 },
  ]);
  const status = await support.get("operations");
  expect(status.service_open).toBe(false);
  await expect(
    support.post("operations", {
      action: "resume",
      expected_revision: status.revision,
    }),
  ).rejects.toMatchObject({ code: "COVERAGE_REQUIRED" });
  const restored = await support.post("operations", {
    action: "coverage",
    primary: true,
    backup: true,
    expected_revision: status.revision,
  });
  expect(restored.service_open).toBe(false);
  expect(
    (
      await support.post("operations", {
        action: "resume",
        expected_revision: restored.revision,
      })
    ).service_open,
  ).toBe(true);
  pass(
    "Resolution and a private appeal did not reopen service. Both responders and an explicit restart were required.",
  );
  return checks;
}
