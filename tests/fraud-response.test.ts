import { beforeEach, expect, test } from "vitest";
import { dispatchContact } from "../packages/db/contact";
import { pool } from "../packages/db/core";
import { connect } from "./connect";
import { apiFor, reset, advance } from "./helpers";

beforeEach(async () => {
  await reset();
});
const staff = apiFor("safety"),
  other = apiFor("backup");
const money = {
  action: "restrict",
  reason: "money",
  position: 1,
  expected_revision: 1,
  confirmed: true,
};
async function scenario(category = "scam") {
  const { a, d, id } = await connect();
  const chat = `connections/${id}/messages` as const;
  const selected = await d.post(chat, { text: "Please send a gift card." });
  await dispatchContact();
  await a.post(chat, { text: "Private reply" });
  await dispatchContact();
  const { id: caseId } = await a.post("safety/reports", {
    category,
    connection_id: id,
    message_ids: [selected.messages[0].id],
  });
  const path = `safety/findings/${caseId}` as const;
  const detail = `safety/cases/${caseId}` as const;
  const triage = `operations/cases/${caseId}` as const;
  return { a, d, chat, path, detail, triage, caseId };
}
test("FG-14 allegation alone never sanctions. A reviewed restriction prevents delivery even after an independent appeal succeeds", async () => {
  const { a, d, chat, path, detail, triage, caseId } = await scenario();
  expect((await d.get("me/safety")).actions).toEqual([]);
  expect((await a.get("me/safety")).receipts[0]).toMatchObject({
    id: caseId,
    due_at: "2027-02-09T15:00:00.000Z",
  });
  await staff.post(triage, { action: "acknowledge", expected_revision: 0 });
  await expect(staff.post(path, money)).rejects.toMatchObject({
    code: "REVIEW_REQUIRED",
  });
  await staff.get(detail);
  await expect(other.get(path)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(a.post(path, money)).rejects.toMatchObject({
    code: "ACCESS_DENIED",
  });
  await expect(
    staff.post(path, { ...money, position: 2 }),
  ).rejects.toMatchObject({ code: "REVIEW_REQUIRED" });
  const held = await d.post(chat, { text: "Unsent contact" }, "held-message");
  const result = await staff.post(path, money, "decision-one");
  expect(result.action).toBe("restrict");
  expect(await staff.post(path, money, "decision-one")).toEqual(result);
  await expect(staff.post(path, money)).rejects.toMatchObject({
    code: "STALE",
  });
  await expect(
    d.post(chat, { text: "Unsent contact" }, "held-message"),
  ).rejects.toMatchObject({ code: "SAFETY_LIMIT" });
  expect((await a.get("me/connections")).connections[0].closed).toBe(true);
  const [notice] = (await d.get("me/safety")).actions;
  expect(notice).toMatchObject({
    action: "restrict",
    reason: "money",
    state: "active",
    ends_at: "2027-02-09T15:00:00.000Z",
  });
  expect(JSON.stringify(notice)).not.toContain(caseId);
  expect(JSON.stringify(notice)).not.toMatch(/gift|reporter|message|position/i);
  const challenge = { id: notice.id, reason: "context" };
  await expect(a.post("me/safety", challenge)).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  await a.post("blocks", { actor: "D", blocked: true });
  await d.post("me/safety", challenge, "member-appeal");
  await d.post("me/safety", challenge, "member-appeal");
  await expect(staff.get(detail)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await other.get(detail);
  const review = await other.get(path);
  expect(review.appeal).toBe("context");
  await other.post(path, {
    expected_revision: review.revision,
    action: "reinstate",
    reason: "insufficient",
    confirmed: true,
  });
  expect((await d.get("me/safety")).actions[0].state).toBe("reinstated");
  expect((await a.get("me/controls")).blocked).toContain("D");
  await expect(
    d.post(chat, { text: "Unsent contact" }, "held-message"),
  ).rejects.toMatchObject({ code: "CONNECTION_CLOSED" });
  await dispatchContact();
  const message = await pool.query(
    "SELECT delivered_at,suppressed_at FROM messages WHERE id=$1",
    [held.messages.at(-1)?.id],
  );
  expect(message.rows[0]).toEqual({
    delivered_at: null,
    suppressed_at: expect.any(Date),
  });
});

test("FG-14 deadlines survive offer and acceptance, urgency first, receipt breaks ties", async () => {
  const a = apiFor("A");
  const intake = async () =>
    (await a.post("safety/reports", { category: "scam" })).id;
  const old = await intake();
  await advance(30);
  const newer = await intake();
  await advance(30);
  const urgent = await intake();
  const path = `operations/cases/${urgent}` as const;
  await staff.post(path, {
    action: "urgent",
    reason: "danger",
    expected_revision: 0,
  });
  // Simulate a backlog of routine cases with an earlier, tied deadline.
  await pool.query("UPDATE safety_cases SET due_at=ops_now() WHERE id<>$1", [
    urgent,
  ]);
  const tasks = (await staff.get("operations")).tasks ?? [];
  expect(tasks.map((t) => t.id)).toEqual([urgent, old, newer]);
  expect((await staff.get("safety/cases")).cases.map((c) => c.id)).toEqual([
    urgent,
    old,
    newer,
  ]);
  await staff.post(path, { action: "handoff", expected_revision: 1 });
  await expect(other.get(`safety/cases/${urgent}`)).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  await other.post(path, { action: "accept", expected_revision: 2 });
  expect((await other.get("operations")).tasks?.[0].due_at).toBe(
    tasks[0].due_at,
  );
  await expect(other.get(`safety/findings/${urgent}`)).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
});

test.each(["warn", "restrict", "suspend", "close"] as const)(
  "FG-14 %s scope, sessions, duration and retained outcome",
  async (action) => {
    const { chat, d, triage, detail, path } = await scenario();
    await pool.query(
      "INSERT INTO sessions(member_id,token_hash,expires_at) VALUES ($1,'synthetic',clock_timestamp()+interval '1 day')",
      [d.owner],
    );
    await staff.post(triage, { action: "acknowledge", expected_revision: 0 });
    await staff.get(detail);
    await staff.post(path, { ...money, action });
    const [notice] = (await d.get("me/safety")).actions;
    const revoke = action === "suspend" || action === "close";
    expect(
      (await pool.query("SELECT FROM sessions WHERE member_id=$1", [d.owner]))
        .rowCount,
    ).toBe(revoke ? 0 : 1);
    expect((await d.get("me/setup")).safety_hold).toBe(
      action === "warn" ? null : action,
    );
    if (action === "warn") await d.post(chat, { text: "Allowed contact" });
    else {
      await expect(
        d.post(chat, { text: "Stopped contact" }),
      ).rejects.toMatchObject({ code: "SAFETY_LIMIT" });
      await expect(d.post("me/readiness", {})).rejects.toMatchObject({
        code: "SAFETY_LIMIT",
      });
      expect(
        (
          await pool.query("SELECT FROM readiness WHERE member_id=$1", [
            d.owner,
          ])
        ).rowCount,
      ).toBe(0);
    }
    if (revoke)
      await expect(d.get("me/profile")).rejects.toMatchObject({
        code: "SAFETY_LIMIT",
      });
    await d.post("me/safety", { id: notice.id, reason: "mistaken" });
    await other.get(detail);
    const appeal = await other.get(path);
    await other.post(path, {
      action: "uphold",
      reason: "supported",
      expected_revision: appeal.revision,
      confirmed: true,
    });
    expect((await d.get("me/safety")).actions[0].outcome).toBe("supported");
    expect((await d.get("me/setup")).safety_hold).toBe(
      action === "warn" ? null : action,
    );
    await advance(3600 * (action === "restrict" ? 24 : 168));
    expect((await d.get("me/setup")).safety_hold).toBe(
      action === "close" ? "close" : null,
    );
    if (action === "restrict" || action === "suspend")
      expect((await d.get("me/safety")).actions[0].state).toBe("expired");
  },
);

test("FG-14 impersonation rechecks the current permissioned fixture without exposing it", async () => {
  const { path, detail, triage, d } = await scenario("impersonation");
  await staff.post(triage, { action: "acknowledge", expected_revision: 0 });
  await staff.get(detail);
  expect((await staff.get(path)).check).toBeNull();
  const recheck = { action: "recheck", expected_revision: 1, confirmed: true };
  const check = await staff.post(path, recheck, "recheck-once");
  expect(await staff.post(path, recheck, "recheck-once")).toEqual(check);
  expect(
    (await pool.query("SELECT FROM safety_identity_checks")).rowCount,
  ).toBe(1);
  expect(check.check).toHaveLength(64);
  expect(JSON.stringify(check)).not.toContain(d.owner);
  await expect(staff.post(path, money)).rejects.toMatchObject({
    code: "REVIEW_REQUIRED",
  });
  const body = { ...money, reason: "impersonation", check: check.check };
  await expect(
    staff.post(path, { ...body, check: "x".repeat(64) }),
  ).rejects.toMatchObject({ code: "REVIEW_REQUIRED" });
  await pool.query(
    "UPDATE permissions SET allowed=false WHERE member_id=$1 AND purpose='verification'",
    [d.owner],
  );
  expect((await staff.get(path)).check).toBeNull();
  await expect(staff.post(path, body)).rejects.toMatchObject({
    code: "REVIEW_REQUIRED",
  });
  expect((await d.get("me/safety")).actions).toEqual([]);
});

test("FG-14 only an assigned responder can decide once, two racing decisions leave one finding", async () => {
  const { path, detail, triage, d } = await scenario("impersonation");
  await staff.post(triage, { action: "acknowledge", expected_revision: 0 });
  await staff.get(detail);
  const check = (
    await staff.post(path, {
      action: "recheck",
      expected_revision: 1,
      confirmed: true,
    })
  ).check;
  const input = { ...money, reason: "impersonation", check };
  const result = await Promise.allSettled([
    staff.post(path, input),
    staff.post(path, { ...input, action: "warn" }),
  ]);
  expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect((await d.get("me/safety")).actions).toHaveLength(1);
  expect(
    (await pool.query("SELECT reviewer,checked_attempt FROM safety_findings"))
      .rows,
  ).toEqual([{ reviewer: staff.owner, checked_attempt: expect.any(String) }]);
});
