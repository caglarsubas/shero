import { expect } from "@playwright/test";
import { pool } from "../packages/db/core";
import { apiFor, reset } from "./helpers";

export const adminStages = {
  support: ["desk", "settings", "history", "shift"],
  primary: ["offer", "pending"],
  backup: ["incoming", "accepted"],
} as const;
export type AdminStage = keyof typeof adminStages;

// The phone uses one browser. End each fictional session at the server
// between staff confirmations. Never put a case ID or cookie in the receipt.
export async function adminJourney(
  display: (stage: AdminStage) => Promise<void>,
) {
  const checks: string[] = [];
  const pass = (summary: string) => {
    checks.push(summary);
    console.log("PASS", summary);
  };
  const support = apiFor("support"),
    primary = apiFor("safety"),
    backup = apiFor("backup");
  const end = async (actor: typeof support) => {
    expect(
      (
        await pool.query("DELETE FROM sessions WHERE member_id=$1", [
          actor.owner,
        ])
      ).rowCount,
    ).toBe(1);
  };
  await reset();
  const { id } = await apiFor("A").post("safety/reports", {
    category: "impersonation",
  });
  const detail = `safety/cases/${id}` as const;
  const due = (await primary.get("operations")).tasks?.[0].due_at;
  expect(due).toBeTruthy();
  await display("support");
  const state = await support.get("operations/admin");
  expect(state.revision).toBe(2);
  expect(state.settings.batch_limit).toBe(3);
  expect(state.history.map((h) => h.action)).toEqual([
    "shift",
    "settings",
    "initial",
  ]);
  expect(state.history[1]).toMatchObject({
    version: 1,
    changed_by: "support",
    settings: { batch_limit: 3 },
  });
  pass(
    "Support lowered the limit from five pairs to three. The audit retained both versions.",
  );
  const duty = state.staff.find((s) => s.actor === "safety");
  expect(duty?.on_duty).toBe(true);
  expect(
    Date.parse(duty?.ends_at ?? "") - Date.parse(duty?.starts_at ?? ""),
  ).toBe(8 * 3600000);
  expect(state.service_open).toBe(true);
  pass("The primary shift covers eight hours and both responders are on duty.");
  await expect(support.get(detail)).rejects.toMatchObject({ status: 403 });
  await end(support);
  pass("Operations access did not reveal the report to support.");
  await display("primary");
  expect((await primary.get("operations")).tasks).toMatchObject([
    { id, due_at: due, handoff_pending: true },
  ]);
  expect(await primary.get(detail)).toMatchObject({
    category: "impersonation",
  });
  pass("The primary offered the handoff and kept the case while waiting.");
  expect((await backup.get("operations")).incoming).toEqual([
    { id, revision: 1, due_at: due },
  ]);
  await expect(backup.get(detail)).rejects.toMatchObject({ status: 404 });
  await end(primary);
  pass(
    "The backup received the original deadline and no evidence before acceptance.",
  );
  await display("backup");
  expect((await backup.get("operations")).tasks).toMatchObject([
    { id, revision: 2, state: "open", due_at: due },
  ]);
  expect(
    (
      await pool.query(
        "SELECT FROM safety_case_access WHERE case_id=$1 AND responder_id=$2 AND action='open'",
        [id, backup.owner],
      )
    ).rowCount,
  ).toBeGreaterThan(0);
  pass(
    "The backup accepted, opened the report and retained its state and deadline.",
  );
  expect((await primary.get("operations")).tasks).toEqual([]);
  await expect(primary.get(detail)).rejects.toMatchObject({ status: 404 });
  await end(backup);
  pass("Former access was denied and all three synthetic sessions ended.");
  return checks;
}
