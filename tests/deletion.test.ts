import { beforeEach, expect, test } from "vitest";
import { claim, deliver } from "../apps/worker/jobs";
import { seed } from "../packages/db/bootstrap";
import { context, pool, transaction } from "../packages/db/core";
import { dispatchContact } from "../packages/db/contact";
import { dispatchProposal } from "../packages/db/proposals";
import { acceptVerification } from "../packages/db/setup";
import { simulatedChecks } from "../packages/providers/setup";
import {
  dispatchDeletion,
  localDeletionVerified,
} from "../packages/db/deletion";
import { advance, apiFor, member, reset } from "./helpers";
import { connect } from "./connect";

beforeEach(async () => {
  await reset();
});

async function handles(owner: string) {
  await pool.query(
    "INSERT INTO simulated_processor_handles(member_id,processor) SELECT $1,unnest(enum_range(NULL::deletion_processor))",
    [owner],
  );
}

const dashboard = (actor: string) => apiFor(actor).get("operations/deletions");

test("M5-02 deleting during report publication rejects stale callbacks and verifies all five processor requests exactly once", async () => {
  const a = await member("A", true);
  await a.post("me/consents", { alerts: true, voice: true });
  const interview = await a.post("interviews", {});
  const answer = await a.post(`interviews/${interview.id}/turns`, {
    mode: "text",
    client_turn_id: crypto.randomUUID(),
    text: "I run on Saturdays. Keep ROUTE-X private. I can travel 20 minutes.",
  });
  await a.post(`interviews/${interview.id}/finish`, {
    expected_interview_revision: answer.revision,
    request_private_report: true,
  });
  await a.post("me/photos", {
    action: "add",
    expected_revision: 0,
    fixture: "park",
  });
  await a.post("me/verification", {
    action: "start",
    consent: true,
    expected_revision: 1,
  });
  const {
    rows: [attempt],
  } = await pool.query(
    "SELECT id,attempt FROM verification_attempts WHERE member_id=$1",
    [a.owner],
  );
  const receipt = simulatedChecks(attempt.id, "A", attempt.attempt);
  await handles(a.owner);
  await handles(apiFor("D").owner);
  await pool.query(
    "INSERT INTO sessions(member_id,token_hash,expires_at) VALUES ($1,'synthetic',clock_timestamp()+interval '1 day')",
    [a.owner],
  );
  const job = await claim();
  if (!job) throw new Error("EXPECTED_JOB");
  let erased = false;
  await deliver(job, {
    onStage: async (stage) => {
      if (stage === "checking") {
        await a.delete("me", { confirm: true }, "delete-during-work");
        erased = true;
      }
    },
  });
  expect(erased).toBe(true);
  let staleCalls = 0;
  await deliver(job, {
    provider: async () => {
      staleCalls++;
      throw new Error("SHOULD_NOT_RUN");
    },
  });
  expect(staleCalls).toBe(0);
  await seed();
  await a.delete("me", { confirm: true }, "delete-during-work");
  expect((await a.get("me/setup")).deleted).toBe(true);
  await expect(a.get("me/report")).rejects.toMatchObject({
    code: "ACCOUNT_CLOSED",
  });
  expect(
    await transaction(async (db) =>
      acceptVerification(await context(db, a.owner), receipt),
    ),
  ).toBe(false);
  expect(await transaction((db) => localDeletionVerified(db, a.owner))).toBe(
    true,
  );
  expect(
    (await pool.query("SELECT 1 FROM sessions WHERE member_id=$1", [a.owner]))
      .rowCount,
  ).toBe(0);
  expect((await pool.query("SELECT 1 FROM job_leases")).rowCount).toBe(0);
  expect(await dashboard("support")).toMatchObject({
    pending: 1,
    reconciled: 0,
    recent: [{ confirmed: 0, total: 5 }],
  });
  for (const actor of ["A", "reviewer", "organizer", "safety"])
    await expect(dashboard(actor)).rejects.toMatchObject({
      code: "ACCESS_DENIED",
    });
  expect(
    (await Promise.all([dispatchDeletion(), dispatchDeletion()])).filter(
      Boolean,
    ),
  ).toHaveLength(1);
  expect(await dispatchDeletion()).toBe(false);
  const summary = await dashboard("support");
  expect(summary).toMatchObject({
    pending: 0,
    reconciled: 1,
    recent: [{ confirmed: 5, total: 5 }],
  });
  const { rows } = await pool.query(
    "SELECT processor,removed,acknowledged_at FROM processor_deletions ORDER BY processor",
  );
  expect(rows.map((r) => r.processor)).toEqual([
    "voice",
    "photos",
    "verification",
    "reflection",
    "notifications",
  ]);
  expect(rows.every((r) => r.removed === 1 && r.acknowledged_at)).toBe(true);
  expect(
    (
      await pool.query(
        "SELECT DISTINCT member_id FROM simulated_processor_handles",
      )
    ).rows,
  ).toEqual([{ member_id: apiFor("D").owner }]);
  await expect(handles(a.owner)).rejects.toThrow("RETIRED_SUBJECT");
  const events = await pool.query("SELECT * FROM outbox");
  expect(events.rows).toHaveLength(1);
  expect(events.rows[0]).toMatchObject({
    event_type: "deletion.reconciled",
    aggregate_id: summary.recent[0].receipt,
  });
  const serialized = JSON.stringify([events.rows, summary]);
  expect(serialized).not.toContain(a.owner);
  expect(serialized).not.toMatch(
    /ROUTE-X|Saturday|minutes|private|transcript|token_hash|actor|member_id/,
  );
});

test("M5-02 remove both sides of queued work, retain selected safety evidence and anonymous first readiness only", async () => {
  const { a, d, id } = await connect();
  const chat = `connections/${id}/messages` as const;
  const { messages } = await d.post(chat, { text: "Safety selection" });
  expect(await dispatchContact()).toBe(true);
  const receipt = await a.post("safety/reports", {
    category: "scam",
    connection_id: id,
    message_ids: [messages[0].id],
  });
  await d.post(chat, { text: "Unselected content" });
  await a.post(chat, { text: "Queued outgoing canary" });
  await a.delete("me", { confirm: true });
  expect(await dispatchContact()).toBe(false);
  expect(await dispatchProposal()).toBe(false);
  expect(await dispatchDeletion()).toBe(true);
  expect((await pool.query("SELECT * FROM messages")).rowCount).toBe(0);
  expect(
    (
      await pool.query(
        "SELECT 1 FROM outbox WHERE event_type<>'deletion.reconciled'",
      )
    ).rowCount,
  ).toBe(0);
  expect(
    (await pool.query("SELECT * FROM first_ready WHERE member_id IS NULL"))
      .rowCount,
  ).toBe(1);
  expect((await d.get("me/controls")).inbox).toEqual([]);
  expect((await d.get("me/profile")).review.facts.length).toBeGreaterThan(0);
  const detail = await apiFor("safety").get(`safety/cases/${receipt.id}`);
  expect(detail.messages).toHaveLength(1);
  expect(detail.messages[0].text).toBe("Safety selection");
  expect(JSON.stringify(await dashboard("support"))).not.toMatch(
    /scam|Safety selection|Unselected|canary/,
  );
});

test("M5-02 residual derived data holds reconciliation and does not duplicate processor receipts on retry", async () => {
  const a = await member("B", false);
  await handles(a.owner);
  await a.delete("me", { confirm: true });
  // Deliberately inject an overlooked synthetic derived record in this marked database.
  await pool.query("INSERT INTO profiles(member_id) VALUES($1)", [a.owner]);
  expect(await dispatchDeletion()).toBe(true);
  expect(await dashboard("support")).toMatchObject({
    pending: 1,
    recent: [{ code: "LOCAL_REVIEW", confirmed: 5 }],
  });
  expect(await dispatchDeletion()).toBe(false);
  await pool.query("DELETE FROM profiles WHERE member_id=$1", [a.owner]);
  await advance(60);
  expect(await dispatchDeletion()).toBe(true);
  expect(await dashboard("support")).toMatchObject({
    pending: 0,
    recent: [{ code: null, confirmed: 5 }],
  });
  expect(
    (
      await pool.query(
        "SELECT count(*)::int AS n,sum(removed)::int AS copies FROM processor_deletions",
      )
    ).rows,
  ).toEqual([{ n: 5, copies: 5 }]);
});
