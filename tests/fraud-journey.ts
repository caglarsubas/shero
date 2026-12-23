import { expect } from "@playwright/test";
import { pool } from "../packages/db/core";
import { dispatchContact } from "../packages/db/contact";
import { apiFor, reset } from "./helpers";
import { connect } from "./connect";

export const fraudStages = {
  review: ["evidence", "decision"],
  member: ["notice", "appeal", "received"],
  second: ["reconsider"],
  result: ["reinstated"],
} as const;
export type FraudStage = keyof typeof fraudStages;

export async function fraudJourney(
  display: (stage: FraudStage) => Promise<void>,
) {
  const checks: string[] = [];
  const pass = (text: string) => {
    console.log("PASS", text);
    checks.push(text);
  };
  await reset();
  const { a, d, id } = await connect();
  const staff = apiFor("safety"),
    backup = apiFor("backup");
  const chat = `connections/${id}/messages` as const;
  const selected = (await d.post(chat, { text: "Please send a gift card." }))
    .messages[0];
  await dispatchContact();
  await d.post(chat, { text: "Private unselected detail." });
  await dispatchContact();
  const pending = (
    await d.post(chat, { text: "Queued before review" }, "pending-before")
  ).messages.at(-1);
  const report = await a.post("safety/reports", {
    category: "scam",
    connection_id: id,
    message_ids: [selected.id],
  });
  const detail = `safety/cases/${report.id}` as const;
  const request = `safety/findings/${report.id}` as const;
  expect((await a.get("me/safety")).receipts).toHaveLength(1);
  expect((await d.get("me/safety")).actions).toEqual([]);
  expect((await a.get("me/connections")).connections[0].closed).toBe(false);
  pass("Private report and deadline. No action on allegation alone.");
  await staff.post(`operations/cases/${report.id}`, {
    action: "acknowledge",
    expected_revision: 0,
  });
  const run = async (stage: FraudStage, actor: typeof d) => {
    await display(stage);
    expect(
      (
        await pool.query("DELETE FROM sessions WHERE member_id=$1", [
          actor.owner,
        ])
      ).rowCount,
    ).toBe(1);
  };
  await run("review", staff);
  const submitted = await staff.get(detail);
  const decision = await staff.get(request);
  expect(decision).toMatchObject({
    action: "restrict",
    position: 1,
    reason: "money",
    revision: 2,
  });
  expect(submitted.messages.map((m) => m.text)).toEqual([selected.text]);
  pass(
    "Assigned responder reviewed one selected message and applied a 24-hour restriction.",
  );
  expect((await a.get("me/connections")).connections[0].closed).toBe(true);
  await expect(
    d.post(chat, { text: "Queued before review" }, "pending-before"),
  ).rejects.toMatchObject({ code: "SAFETY_LIMIT" });
  pass("Both sides lost contact. A retry was refused.");
  await a.post("blocks", { actor: "D", blocked: true });
  await run("member", d);
  const [notice] = (await d.get("me/safety")).actions;
  expect(notice).toMatchObject({ appealed: true, state: "active" });
  expect(JSON.stringify(notice)).not.toContain(report.id);
  await expect(staff.get(detail)).rejects.toMatchObject({ code: "NOT_FOUND" });
  pass("Only the affected member appealed. The original reviewer lost access.");
  await run("second", backup);
  expect((await d.get("me/safety")).actions[0]).toMatchObject({
    outcome: "insufficient",
    state: "reinstated",
  });
  expect((await d.get("me/setup")).safety_hold).toBeNull();
  pass("A second assigned responder reversed the finding.");
  await run("result", d);
  expect((await a.get("me/controls")).blocked).toContain("D");
  await expect(
    d.post(chat, { text: "Queued before review" }, "pending-before"),
  ).rejects.toMatchObject({ code: "CONNECTION_CLOSED" });
  await dispatchContact();
  const after = await pool.query(
    "SELECT delivered_at,suppressed_at FROM messages WHERE id=$1",
    [pending?.id],
  );
  expect(after.rows).toEqual([
    { delivered_at: null, suppressed_at: expect.any(Date) },
  ]);
  pass(
    "Reinstatement kept the block, conversation closed and queued contact suppressed.",
  );
  const audit = await pool.query(
    "SELECT f.reviewer,d.reviewer AS second FROM safety_findings f JOIN safety_reconsiderations d ON d.finding_id=f.id",
  );
  expect(audit.rows).toEqual([{ reviewer: staff.owner, second: backup.owner }]);
  pass("One audited decision and one independent superseding decision.");
  return checks;
}
