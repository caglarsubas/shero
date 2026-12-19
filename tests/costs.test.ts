import { beforeEach, expect, test, vi } from "vitest";
import { tick } from "../apps/worker/jobs";
import { reserve } from "../packages/db/costs";
import { context, transaction } from "../packages/db/core";
import { apiFor, member, reset } from "./helpers";
import { input } from "./services";
const support = apiFor("support");
const path = "operations/costs";
const quote = { kind: "tool", purpose: "evaluation", simulated_cents: 17999 };
beforeEach(async () => reset());

test("support sees only aggregates and duplicate or invalid attempts cannot change the shared ceiling", async () => {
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
