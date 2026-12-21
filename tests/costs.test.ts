import { beforeEach, expect, test, vi } from "vitest";
import type { Costs } from "../packages/contracts/costs";
import { tick } from "../apps/worker/jobs";
import {
  reserve,
  documentAllocation,
  accruedCostsByDay,
} from "../packages/db/costs";
import { context, transaction } from "../packages/db/core";
import { advance, apiFor, member, reset } from "./helpers";
import { input } from "./services";
const support = apiFor("support");
const path = "operations/costs";
const quote = { kind: "tool", purpose: "evaluation", simulated_cents: 17999 };
beforeEach(async () => reset());

test("support sees only aggregates and duplicate or invalid attempts cannot change the shared ceiling", async () => {
  for (const name of ["A", "D"])
    await (await member(name, false)).post("interviews", {});
  for (const actor of ["A", "reviewer", "safety", "organizer"]) {
    await expect(apiFor(actor).get(path)).rejects.toMatchObject({
      status: 403,
    });
    await expect(apiFor(actor).post(path, quote)).rejects.toMatchObject({
      status: 403,
    });
  }
  for (const cents of [-1, 0, 1.2, 18001, "30"])
    await expect(
      support.post(path, { ...quote, simulated_cents: cents }),
    ).rejects.toMatchObject({ status: 422 });
  const first = await support.post(path, quote, "one-evaluation");
  expect(await support.post(path, quote, "one-evaluation")).toEqual(first);
  await expect(
    support.post(path, { ...quote, simulated_cents: 1 }, "one-evaluation"),
  ).rejects.toMatchObject({ code: "KEY_REUSED" });
  await expect(
    support.post(path, { ...quote, purpose: "development" }),
  ).rejects.toMatchObject({ code: "BUDGET_LIMIT" });
  await transaction((db) =>
    documentAllocation(db, { ceiling: 18000, reason: "recovery" }),
  );
  // Independent member locks force the shared cap, not the actor lock, to arbitrate.
  const outcomes = await Promise.all(
    (["voice", "model"] as const).map((kind, i) =>
      transaction(async (db) => {
        const ctx = await context(db, apiFor(i ? "A" : "D").owner);
        return reserve(ctx, { kind, purpose: "failure", simulated_cents: 1 });
      }),
    ),
  );
  expect(outcomes.sort()).toEqual([false, true]);
  expect(await support.get(path)).toMatchObject({
    limit: 18000,
    simulated: 18000,
    remaining: 0,
    actual: 0,
  });
});

test("depleted budget blocks new admissions and drafts, retains basic review and reporting", async () => {
  const a = await member("A", true);
  await a.post("me/consents", { voice: true });
  const row = await a.post("interviews", {});
  const base = `interviews/${row.id}` as const;
  await support.post(path, { ...quote, simulated_cents: 18000 });
  await expect(
    apiFor("H").post("invitations/redeem", { code: "DC-LOCAL" }),
  ).rejects.toMatchObject({ code: "BUDGET_LIMIT" });
  await expect(
    a.post(`${base}/voice`, {
      action: "start",
      expected_interview_revision: row.revision,
    }),
  ).rejects.toMatchObject({ code: "BUDGET_LIMIT" });
  const turn = await a.post(`${base}/turns`, {
    mode: "text",
    client_turn_id: crypto.randomUUID(),
    text: input,
  });
  await a.post(`${base}/finish`, {
    expected_interview_revision: turn.revision,
    request_private_report: true,
  });
  const provider = vi.fn();
  expect(await tick({ provider })).toBe(true);
  expect(provider).not.toHaveBeenCalled();
  expect(await a.get("me/report")).toMatchObject({
    state: "failed",
    next_action: "budget_hold",
  });
  await expect(
    a.post("me/report/retry", { report_revision: 1, attempt: 1 }),
  ).rejects.toMatchObject({ code: "BUDGET_LIMIT" });
  expect(await a.get("me/profile")).toBeTruthy();
  expect(await a.post("safety/reports", { category: "scam" })).toHaveProperty(
    "id",
  );
  expect((await support.get(path)).remaining).toBe(0);
});

test("failed draft and explicit retry each use one fictional cent, actual spend stays zero", async () => {
  const a = await member("A", true);
  const row = await a.post("interviews", {});
  const base = `interviews/${row.id}` as const;
  const turn = await a.post(`${base}/turns`, {
    mode: "text",
    client_turn_id: crypto.randomUUID(),
    text: input,
  });
  await a.post(`${base}/finish`, {
    expected_interview_revision: turn.revision,
    request_private_report: true,
  });
  await tick({
    provider: async () => {
      throw Error("simulated failure");
    },
  });
  await a.post("me/report/retry", { report_revision: 1, attempt: 1 });
  await tick();
  expect(await support.get(path)).toMatchObject({
    actual: 0,
    simulated: 2,
    groups: [
      { kind: "model", purpose: "retry", calls: 1 },
      { kind: "model", purpose: "session", calls: 1 },
    ],
  });
});

test("SH-11 the $162 hold protects downstream extraction, text recovery and a saved review", async () => {
  const a = await member("A", false);
  await a.post("me/consents", { voice: true });
  const current = await a.post("interviews", {});
  const base = `interviews/${current.id}` as const;
  await support.post(path, { ...quote, simulated_cents: 16199 });
  await expect(
    a.post(`${base}/voice`, {
      action: "start",
      expected_interview_revision: current.revision,
    }),
  ).rejects.toMatchObject({ code: "BUDGET_LIMIT" });
  await support.post(path, { ...quote, simulated_cents: 1 });
  await expect(
    a.post(`${base}/voice`, {
      action: "start",
      expected_interview_revision: current.revision,
    }),
  ).rejects.toMatchObject({ code: "BUDGET_LIMIT" });
  const saved = await a.post(`${base}/turns`, {
    mode: "text",
    client_turn_id: crypto.randomUUID(),
    text: input,
  });
  const summary = await a.post(`${base}/finish`, {
    expected_interview_revision: saved.revision,
    request_private_report: false,
  });
  expect((await a.get("me/profile")).review.facts).toEqual(
    summary.review.facts,
  );
  expect(summary.review.facts.length).toBeGreaterThan(0);
  expect(await support.get(path)).toMatchObject({
    remaining: 1800,
    available: 0,
    alerts: [9000, 13500, 16200],
  });
});

const hold = (bucket: string, simulated_cents: number, key?: string) =>
  support.post(
    path,
    { action: "reserve", bucket, kind: "tool", simulated_cents },
    key,
  );
const settle = (id: string, simulated_cents: number, key?: string) =>
  support.post(path, { action: "settle", id, simulated_cents }, key);
const allocate = (ceiling: number) =>
  transaction((db) => documentAllocation(db, { ceiling, reason: "recovery" }));

function holdId(state: Costs, bucket: Costs["holds"][number]["bucket"]) {
  const hold = state.holds.find((h) => h.bucket === bucket);
  if (!hold) throw new Error(`Missing ${bucket} reservation`);
  return hold.id;
}

test("CAP-059 a failed retry spends the last simulated cent once and preserves typed recovery", async () => {
  const a = await member("A", true);
  const d = await member("D", false);
  await d.post("me/consents", { voice: true });
  const ongoing = await d.post("interviews", {});
  const row = await a.post("interviews", {});
  const typed = () => ({
    mode: "text",
    client_turn_id: crypto.randomUUID(),
    text: input,
  });
  const turn = await a.post(`interviews/${row.id}/turns`, typed());
  const saved = await a.post(`interviews/${row.id}/finish`, {
    expected_interview_revision: turn.revision,
    request_private_report: true,
  });
  await support.post(path, { ...quote, simulated_cents: 17998 });
  await allocate(18000);

  const provider = vi.fn(async () => {
    throw Error("simulated failure");
  });
  expect(await tick({ provider })).toBe(true);
  expect((await support.get(path)).available).toBe(1);
  expect(await a.get("me/report")).toMatchObject({
    state: "failed",
    next_action: "retry",
  });
  const retry = (key: string) =>
    a.post("me/report/retry", { report_revision: 1, attempt: 1 }, key);
  // Two clients retry the same failed draft. One replays after dispatch.
  const attempts = await Promise.all([retry("first"), retry("second")]);
  expect(attempts.map((r) => r?.attempt)).toEqual([2, 2]);
  expect(await tick({ provider })).toBe(true);
  expect(await retry("first")).toMatchObject({
    attempt: 2,
    state: "failed",
    next_action: "budget_hold",
  });
  await expect(
    a.post("me/report/retry", { report_revision: 1, attempt: 2 }),
  ).rejects.toMatchObject({ code: "BUDGET_LIMIT" });
  expect(await tick({ provider })).toBe(false);
  expect(provider).toHaveBeenCalledTimes(2);
  expect((await a.get("me/profile")).review.facts).toEqual(saved.review.facts);

  const base = `interviews/${ongoing.id}` as const;
  await expect(
    d.post(`${base}/voice`, {
      action: "start",
      expected_interview_revision: ongoing.revision,
    }),
  ).rejects.toMatchObject({ code: "BUDGET_LIMIT" });
  const fallback = await d.post(`${base}/turns`, typed());
  const summary = await d.post(`${base}/finish`, {
    expected_interview_revision: fallback.revision,
    request_private_report: false,
  });
  expect(summary.review.facts.length).toBeGreaterThan(0);
  expect((await d.get("me/profile")).review.facts).toEqual(
    summary.review.facts,
  );
  expect(await support.get(path)).toMatchObject({
    actual: 0,
    accrued: 18000,
    available: 0,
    remaining: 0,
    daily_used: 2,
    groups: [
      { kind: "model", purpose: "retry", calls: 1, simulated_cents: 1 },
      { kind: "model", purpose: "session", calls: 1, simulated_cents: 1 },
      { ...quote, calls: 1, simulated_cents: 17998 },
    ],
  });
});

test("SH-11 commitments, renewals and QA reduce available funds. Pending work converts once, with an unused balance released", async () => {
  expect((await hold("development", 6500)).alerts).toEqual([]);
  const renewal = await hold("renewal", 2500, "renewal");
  expect(await hold("renewal", 2500, "renewal")).toEqual(renewal);
  expect(renewal.alerts).toEqual([9000]);
  const qa = await hold("qa", 4500);
  expect(qa.alerts).toEqual([9000, 13500]);
  const pending = await hold("pending", 2000);
  expect(pending).toMatchObject({
    simulated: 15500,
    accrued: 0,
    reserved: 15500,
    remaining: 2500,
    daily_used: 2000,
    daily_available: 0,
  });
  const id = holdId(pending, "pending");
  await expect(settle(id, 2001)).rejects.toMatchObject({
    code: "BUDGET_LIMIT",
  });
  const closed = await settle(id, 1700, "settlement");
  expect(closed).toMatchObject({
    simulated: 15200,
    accrued: 1700,
    reserved: 13500,
    remaining: 2800,
    daily_used: 1700,
    daily_available: 300,
  });
  expect(await settle(id, 1700, "settlement")).toEqual(closed);
  await expect(settle(id, 1700)).rejects.toMatchObject({ code: "STALE" });
  expect(await settle(holdId(qa, "qa"), 0)).toMatchObject({
    reserved: 9000,
    accrued: 1700,
  });
  expect((await hold("qa", 5500)).alerts).toEqual([9000, 13500, 16200]);
  await expect(hold("renewal", 1)).rejects.toMatchObject({
    code: "BUDGET_LIMIT",
  });
  await advance(86400);
  const renewalId = holdId(renewal, "renewal");
  await settle(renewalId, 2500);
  expect(
    await transaction(async (db) =>
      accruedCostsByDay(await context(db, support.owner)),
    ),
  ).toEqual([
    { day: "2027-02-08", cents: 1700 },
    { day: "2027-02-09", cents: 2500 },
  ]);
});

test("SH-11 owner allocation is absolute and unavailable through support, alerts survive release and recrossing", async () => {
  await expect(allocate(17000)).rejects.toMatchObject({
    code: "ALLOCATION_NOT_REQUIRED",
  });
  const totals = await hold("development", 16200);
  expect(totals).toMatchObject({ alerts: [9000, 13500, 16200], available: 0 });
  await expect(
    support.post(path, {
      action: "allocate",
      ceiling: 17000,
      reason: "recovery",
    }),
  ).rejects.toMatchObject({ status: 422 });
  await expect(allocate(18001)).rejects.toThrow();
  await allocate(17000);
  await allocate(17000);
  await expect(allocate(18000)).rejects.toMatchObject({
    code: "ALLOCATION_NOT_REQUIRED",
  });
  expect(await hold("qa", 800)).toMatchObject({
    available: 0,
    remaining: 1000,
    approvals: [{ ceiling: 17000, reason: "recovery" }],
  });
  await expect(hold("qa", 1)).rejects.toMatchObject({ code: "BUDGET_LIMIT" });
  await allocate(18000);
  await expect(hold("qa", 1001)).rejects.toMatchObject({
    code: "BUDGET_LIMIT",
  });
  await settle(totals.holds[0].id, 0);
  expect((await hold("qa", 17200)).alerts).toEqual([9000, 13500, 16200]);
});

test("SH-11 one prepaid quote covers a capture and extraction. Abandonment and retries stay billed. Interview limit survives reload", async () => {
  const a = await member("A", true);
  await a.post("me/consents", { voice: true });
  const start = await a.post("interviews", {});
  const base = `interviews/${start.id}` as const;
  const capture = (revision: number, key?: string) =>
    a.post(
      `${base}/voice`,
      { action: "start", expected_interview_revision: revision },
      key,
    );
  const first = await capture(start.revision, "original");
  await capture(start.revision, "original");
  const reply = { sample: "commitment", capture_id: first.capture_id };
  await a.post(`${base}/voice`, { ...reply, action: "partial" });
  const answered = await a.post(`${base}/voice`, { ...reply, action: "final" });
  expect(await support.get(path)).toMatchObject({
    accrued: 2,
    reserved: 0,
    groups: [
      { kind: "model", calls: 1 },
      { kind: "voice", calls: 1 },
    ],
  });
  await capture(answered.revision);
  const stopped = await a.post(`${base}/voice`, { action: "text" });
  const retry = await capture(stopped.revision);
  await a.post(`${base}/voice`, {
    capture_id: retry.capture_id,
    action: "final",
    sample: "failure",
  });
  expect((await support.get(path)).accrued).toBe(6);
  // Simulate earlier work under the same participant lock.
  expect(
    await transaction(async (db) =>
      reserve(await context(db, a.owner), {
        kind: "model",
        purpose: "retry",
        simulated_cents: 44,
      }),
    ),
  ).toBe(true);
  const loaded = await a.get(base);
  await expect(capture(loaded.revision)).rejects.toMatchObject({
    code: "BUDGET_LIMIT",
  });
  const typed = await a.post(`${base}/turns`, {
    mode: "text",
    client_turn_id: crypto.randomUUID(),
    text: input,
  });
  await a.post(`${base}/finish`, {
    expected_interview_revision: typed.revision,
    request_private_report: true,
  });
  const provider = vi.fn();
  expect(await tick({ provider })).toBe(true);
  expect(provider).not.toHaveBeenCalled();
  expect(await a.get("me/report")).toMatchObject({
    next_action: "budget_hold",
  });
  expect((await support.get(path)).accrued).toBe(50);
  await a.delete("me", { confirm: true });
  expect((await support.get(path)).accrued).toBe(50);
});

test("SH-11 the daily limit follows the DC date and carries unsettled work until it is closed", async () => {
  const a = await member("A", false);
  await a.post("me/consents", { voice: true });
  const start = await a.post("interviews", {});
  const capture = () =>
    a.post(`interviews/${start.id}/voice`, {
      action: "start",
      expected_interview_revision: start.revision,
    });
  const { holds } = await hold("pending", 1998);
  await support.post(path, {
    kind: "voice",
    purpose: "failure",
    simulated_cents: 2,
  });
  await expect(hold("pending", 1)).rejects.toMatchObject({
    code: "BUDGET_LIMIT",
  });
  await advance(14 * 3600 - 1); // One second before DC midnight.
  await expect(capture()).rejects.toMatchObject({ code: "BUDGET_LIMIT" });
  await advance(1);
  expect((await support.get(path)).daily_available).toBe(2);
  await capture();
  expect((await support.get(path)).daily_available).toBe(0);
  expect(await settle(holds[0].id, 1990)).toMatchObject({
    accrued: 1994,
    daily_used: 1992,
    daily_available: 8,
  });
});
