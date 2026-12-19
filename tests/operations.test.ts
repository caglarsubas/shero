import { beforeEach, expect, test } from "vitest";
import { tick } from "../apps/worker/jobs";
import { advance, apiFor, member, reset } from "./helpers";
import { connect, offered } from "./connect";
import { seedPool } from "../packages/db/pairing";
import { pool } from "../packages/db/core";
import { dispatchContact } from "../packages/db/contact";
import { dispatchProposal } from "../packages/db/proposals";

beforeEach(async () => reset());
const support = apiFor("support"),
  safety = apiFor("safety");
const paused = { code: "SERVICE_PAUSED", status: 409 };

test("MK-12 losing the backup alone fences admissions and pending offers until an explicit restart", async () => {
  const { a, d } = await offered();
  const change = {
    action: "coverage",
    primary: true,
    backup: false,
    expected_revision: 0,
  };
  const hold = await support.post("operations", change, "backup-lost");
  expect(hold).toMatchObject({
    service_open: false,
    mode: "coverage",
    revision: 1,
  });
  expect(await support.post("operations", change, "backup-lost")).toEqual(hold);
  await expect(safety.post("operations", change)).rejects.toMatchObject({
    code: "STALE",
  });
  await expect(
    apiFor("H").post("invitations/redeem", { code: "DC-LOCAL" }),
  ).rejects.toMatchObject(paused);
  await expect(
    support.post("operations", { action: "resume", expected_revision: 1 }),
  ).rejects.toMatchObject({ code: "COVERAGE_REQUIRED" });
  expect(
    await safety.post("operations", {
      ...change,
      backup: true,
      expected_revision: 1,
    }),
  ).toMatchObject({ service_open: false });
  expect(
    await support.post("operations", {
      action: "resume",
      expected_revision: 2,
    }),
  ).toMatchObject({ service_open: true });
  await dispatchProposal();
  await dispatchProposal();
  for (const viewer of [a, d])
    expect((await viewer.get("me/introductions")).proposal).toMatchObject({
      state: "closed",
      card: null,
      own_card: null,
    });
  expect((await pool.query("SELECT FROM member_slots")).rowCount).toBe(0);
  expect((await pool.query("SELECT FROM proposal_deliveries")).rowCount).toBe(
    0,
  );
  expect((await pool.query("SELECT FROM operating_decisions")).rowCount).toBe(
    3,
  );
});

test("M5-01 shutdown preserves prior messages, suppresses queued sends and leaves safety actions available", async () => {
  const { a, d, id } = await connect();
  const path = `connections/${id}/messages` as const;
  await a.post(path, { text: "Already sent" });
  await dispatchContact();
  await a.post(path, { text: "Queued" });
  await safety.post("operations", { action: "shutdown", expected_revision: 0 });
  expect((await d.get(path)).messages.map((m) => m.text)).toEqual([
    "Already sent",
  ]);
  await expect(d.post(path, { text: "No" })).rejects.toMatchObject(paused);
  await d.post("safety/reports", {
    category: "other",
    connection_id: id,
    message_ids: [],
    block_now: false,
  });
  await support.post("operations", { action: "resume", expected_revision: 1 });
  await dispatchContact();
  expect((await d.get(path)).messages.map((m) => m.text)).toEqual([
    "Already sent",
  ]);
  await support.post("operations", { action: "stop", expected_revision: 2 });
  await d.post("blocks", { actor: "A", blocked: true });
  await a.delete("me", { confirm: true });
  expect((await pool.query("SELECT FROM safety_reports")).rowCount).toBe(1);
});

test("MK-10 assigned safety can escalate, respond, resolve and hear the reporter’s private appeal", async () => {
  const a = apiFor("A"),
    other = apiFor("B");
  const { id } = await a.post("safety/reports", { category: "scam" });
  const path = `operations/cases/${id}` as const,
    appeal = `operations/appeals/${id}` as const;
  const urgent = { action: "urgent", reason: "danger", expected_revision: 0 };
  expect(await support.get("operations")).not.toHaveProperty("tasks");
  await expect(support.post(path, urgent)).rejects.toMatchObject({
    status: 403,
  });
  await expect(other.get("operations")).rejects.toMatchObject({ status: 403 });
  expect((await safety.get("operations")).tasks).toMatchObject([
    { id, state: "open", overdue: false },
  ]);
  expect(await safety.post(path, urgent)).toMatchObject({
    mode: "incident",
    unresolved: true,
    service_open: false,
  });
  await advance(3600);
  expect((await safety.get("operations")).tasks).toMatchObject([
    { overdue: true },
  ]);
  await safety.post(path, { action: "acknowledge", expected_revision: 1 });
  await expect(
    support.post("operations", { action: "resume", expected_revision: 1 }),
  ).rejects.toMatchObject({ code: "COVERAGE_REQUIRED" });
  await safety.post(path, { action: "resolve", expected_revision: 2 });
  await support.post("operations", { action: "resume", expected_revision: 1 });
  expect((await other.get("operations/appeals")).reports).toEqual([]);
  await expect(
    other.post(appeal, { expected_revision: 3 }),
  ).rejects.toMatchObject({ status: 404 });
  expect(await a.post(appeal, { expected_revision: 3 })).toEqual({
    reports: [{ id, state: "appealed", revision: 4 }],
  });
  expect(
    await safety.post(path, { action: "reverse", expected_revision: 4 }),
  ).toMatchObject({ mode: "incident", service_open: false });
  expect((await a.get("operations/appeals")).reports).toEqual([
    { id, state: "reversed", revision: 5 },
  ]);
  await expect(a.post(appeal, { expected_revision: 5 })).rejects.toMatchObject({
    code: "STALE",
  });
  expect(
    (
      await pool.query("SELECT action FROM safety_actions ORDER BY revision")
    ).rows.map((r) => r.action),
  ).toEqual(["urgent", "acknowledge", "resolve", "appeal", "reverse"]);
});

test("M5-01 a primary responder absence during report processing cancels only the pending alert", async () => {
  const a = await member("A", true);
  await a.post("me/consents", { alerts: true });
  const { id } = await a.post("interviews", {});
  const { revision } = await a.post(`interviews/${id}/turns`, {
    mode: "text",
    client_turn_id: crypto.randomUUID(),
    text: "I want commitment. I can meet on weeknights. I can travel 20 minutes.",
  });
  await a.post(`interviews/${id}/finish`, {
    request_private_report: true,
    expected_interview_revision: revision,
  });
  await tick({
    onStage: async (stage) => {
      if (stage !== "checking") return;
      const change = {
        action: "coverage",
        primary: false,
        backup: true,
        expected_revision: 0,
      };
      await support.post("operations", change);
      await support.post("operations", {
        ...change,
        primary: true,
        expected_revision: 1,
      });
      await support.post("operations", {
        action: "resume",
        expected_revision: 2,
      });
    },
  });
  expect((await a.get("me/report"))?.state).toBe("ready");
  expect((await a.get("me/controls")).inbox).toEqual([]);
  expect(
    (
      await pool.query(
        "SELECT FROM job_effects WHERE effect_type='alert.suppressed'",
      )
    ).rowCount,
  ).toBe(1);
});

test("M5-01 concurrent decisions at the same revision apply once and never overwrite a stop", async () => {
  const results = await Promise.allSettled([
    support.post("operations", { action: "stop", expected_revision: 0 }),
    safety.post("operations", { action: "shutdown", expected_revision: 0 }),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.find((r) => r.status === "rejected")).toMatchObject({
    reason: { code: "STALE" },
  });
  expect(await support.get("operations")).toMatchObject({
    revision: 1,
    service_open: false,
  });
});

test("M5-01 a breach after routine triage needs a fresh response. A reassigned case cannot be changed using a stale listing", async () => {
  const { id } = await apiFor("D").post("safety/reports", {
    category: "other",
  });
  const path = `operations/cases/${id}` as const;
  await safety.post(path, { action: "acknowledge", expected_revision: 0 });
  const escalation = {
    action: "urgent",
    reason: "breach",
    expected_revision: 1,
  };
  await pool.query("UPDATE safety_cases SET assigned_to=NULL WHERE id=$1", [
    id,
  ]);
  await expect(safety.post(path, escalation)).rejects.toMatchObject({
    status: 404,
  });
  expect((await safety.get("operations")).tasks).toEqual([]);
  await pool.query("UPDATE safety_cases SET assigned_to=$2 WHERE id=$1", [
    id,
    safety.owner,
  ]);
  const result = await safety.post(path, escalation, "escalate-once");
  expect(result).toMatchObject({
    service_open: false,
    unresolved: true,
    tasks: [{ id, state: "open", urgent_reason: "breach" }],
  });
  expect(await safety.post(path, escalation, "escalate-once")).toEqual(result);
  await expect(
    safety.post(path, { action: "resolve", expected_revision: 2 }),
  ).rejects.toMatchObject({ code: "STALE" });
  expect((await pool.query("SELECT FROM operating_decisions")).rowCount).toBe(
    1,
  );
});

test("M5-01 a ready pair cannot release during a stop or resume a stale approval after restoration", async () => {
  await seedPool();
  const reviewer = apiFor("reviewer");
  const option = (await reviewer.get("reviews")).pool?.options.find(
    (row) => row.members.join("") === "AD",
  );
  if (!option) throw new Error("NO_DEMO_PAIR");
  const { members, expected_revisions } = option;
  await reviewer.post("reviews", { members, expected_revisions });
  for (const actor of members) {
    const member = apiFor(actor);
    const [request] = (await member.get("me/introductions")).requests;
    await member.post(`reviews/${request.id}/intent`, { current: true });
  }
  const review = (await reviewer.get("reviews")).pool?.options.find(
    (row) => row.members.join("") === "AD",
  )?.review;
  if (!review) throw new Error("NO_DEMO_REVIEW");
  const approve = () =>
    reviewer.post(`reviews/${review.id}/approve`, {
      review_version: review.review_version,
      expected_revisions,
    });
  await support.post("operations", { action: "stop", expected_revision: 0 });
  expect((await reviewer.get("reviews")).pool?.staffed).toBe(false);
  await expect(
    reviewer.post("reviews", { members, expected_revisions }),
  ).rejects.toMatchObject(paused);
  await expect(approve()).rejects.toMatchObject({ status: 409 });
  await safety.post("operations", { action: "resume", expected_revision: 1 });
  await expect(approve()).rejects.toMatchObject({ status: 409 });
  expect((await pool.query("SELECT FROM proposals")).rowCount).toBe(0);
  expect((await apiFor("A").get("me/introductions")).requests).toEqual([]);
});
