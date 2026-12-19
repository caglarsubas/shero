import { expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import { scorecard, serviceEconomics } from "../packages/domain/metrics";
import { cutoff, pairWindow } from "../scripts/metrics";
import { advance, apiFor, member, reset } from "./helpers";
import { offered } from "./connect";

const support = apiFor("support");
const metrics = () => support.get("operations/metrics");

test("SH-10 one pair per first acceptance, inclusive 14 days, no later answers or duplicate dates", () => {
  const { entrants, meetings } = pairWindow();
  const [first] = meetings;
  const again = {
    ...first,
    a: first.b,
    b: first.a,
    id: "later",
    opened_at: meetings[10].opened_at,
  };
  // A later connection supplied the date. The pair first accepted at the boundary.
  first.left = null;
  first.right = null;
  const records = [again, ...meetings, ...meetings];
  const at = (delta: number) =>
    scorecard(entrants, [], records, new Date(+cutoff + delta));
  expect(at(-1).conversion_14d).toEqual({ count: 0, total: 0, rate: null });
  expect(at(0)).toMatchObject({
    accepted_pairs: 12,
    conversion_14d: { count: 6, total: 10, rate: 0.6 },
    pairs: { confirmed: 7 },
  });
  expect(at(1).conversion_14d).toEqual({ count: 7, total: 12, rate: 7 / 12 });
  if (!again.right) throw Error("NEED_RIGHT");
  again.right = { ...again.right, answered_at: new Date(+cutoff + 1) };
  expect(at(0)).toMatchObject({
    conversion_14d: { count: 5, total: 10 },
    pairs: { one_sided: 1, confirmed: 6 },
  });
});

test("SH-10 compare staffed admissions with all ready people, including stranded and blocked members", async () => {
  await reset();
  await seedPool();
  await pool.query("UPDATE review_batches SET capacity=3");
  const initial = await metrics();
  expect(initial).toMatchObject({
    entrants: 8, // Seven candidates and J, the earlier wait-only fixture.
    weekly: {
      active: 7,
      ready: 7,
      staffed_seats: 6,
      admitted: 6,
      admitted_pool: { ready: 6, coverage: 1, max_pairs: 3, zero_share: 0 },
    },
    pool: { ready: 7, coverage: 6 / 7, max_pairs: 3, zero_share: 1 / 7 },
  });
  await apiFor("B").post("blocks", { actor: "C", blocked: true });
  const blocked = await metrics();
  expect(blocked.pool).toMatchObject({ ready: 7, coverage: 4 / 7 });
  expect(blocked.weekly.admitted_pool).toMatchObject({ coverage: 4 / 6 });
  await support.post("operations", { action: "stop", expected_revision: 0 });
  expect(await metrics()).toMatchObject({
    pool: { ready: 7 },
    weekly: { ready: 7, admitted: 0, admitted_pool: null },
  });
});

test("SH-10 leads, capacity, unfinished intake and finished profiles awaiting review stay separate", async () => {
  await reset();
  const wait = apiFor("I");
  await wait.post("invitations/redeem", { code: "WAIT-LOCAL" });
  await wait.post("me/consents", {
    adult: true,
    account_control: true,
    area: "dc",
  });
  await member("A", false);
  const b = await member("B", false);
  const interview = await b.post("interviews", {});
  const answered = await b.post(`interviews/${interview.id}/turns`, {
    client_turn_id: crypto.randomUUID(),
    mode: "text",
    text: "I can travel 20 minutes.",
  });
  await b.post(`interviews/${interview.id}/finish`, {
    expected_interview_revision: answered.revision,
    request_private_report: false,
  });
  expect((await metrics()).weekly).toMatchObject({
    eligible_leads: 4,
    awaiting_capacity: 1,
    intake_backlog: 1,
    review_backlog: 1,
    newly_ready: 1,
  });
  await advance(14 * 86400);
  await apiFor("J").post("me/readiness", {
    intent_current: true,
    can_meet: true,
  });
  expect((await apiFor("reviewer").get("reviews")).waits).toEqual([
    { actor: "J", days: 14 },
  ]);
  const snapshot = await metrics();
  expect(snapshot).toMatchObject({
    weekly: { newly_ready: 0 },
    entrants: 1,
    escalations: 1,
  });
  expect(JSON.stringify(snapshot)).not.toMatch(
    /member_id|actor|00000000-|20 minutes/,
  );
});

test("SH-10 a current reservation or connection counts as active, never as ready for another offer", async () => {
  await reset();
  const { a, d, proposal } = await offered();
  expect(await metrics()).toMatchObject({
    entrants: 8,
    weekly: { active: 7, pending_offer: 2, ready: 5, connected: 0 },
  });
  const path = `proposals/${proposal.id}/decisions` as const;
  await a.post(path, { decision: "accept" });
  const { connection_id: id } = await d.post(path, { decision: "accept" });
  expect((await metrics()).weekly).toMatchObject({
    active: 7,
    pending_offer: 0,
    ready: 5,
    connected: 2,
  });
  await advance(7 * 86400);
  expect((await metrics()).weekly).toMatchObject({
    active: 0,
    ready: 0,
    newly_ready: 0,
  });
  await a.post(`connections/${id}/messages`, { text: "CHAT-PRIVATE" });
  await d.get(`connections/${id}/messages`);
  const current = await metrics();
  expect(current).toMatchObject({
    entrants: 8,
    weekly: { active: 1, connected: 1, ready: 0 },
  });
  expect(JSON.stringify(current)).not.toMatch(
    /CHAT-PRIVATE|ROUTE-X|actor|00000000-/,
  );
  await a.post("me/pause", {});
  expect((await metrics()).weekly.active).toBe(0);
});

test("SH-10 reconciliation excludes holds and keeps acquisition denominator after a pause or deletion", async () => {
  await reset();
  await seedPool();
  const expense = { acquisition_cents: 2400, labor_minutes: 15 };
  for (const actor of ["A", "reviewer", "safety", "organizer"]) {
    await expect(
      apiFor(actor).post("operations/metrics", expense),
    ).rejects.toMatchObject({ status: 403 });
  }
  for (const invalid of [
    { ...expense, actor: "A" },
    { ...expense, labor_minutes: -1 },
    { ...expense, acquisition_cents: 1.1 },
    { acquisition_cents: 0, labor_minutes: 0 },
  ]) {
    await expect(
      support.post("operations/metrics", invalid),
    ).rejects.toMatchObject({ code: "INVALID_FIELDS" });
  }
  await support.post("operations/metrics", expense, "one");
  await support.post("operations/metrics", expense, "one");
  await support.post("operations/costs", {
    action: "reserve",
    kind: "voice",
    bucket: "pending",
    simulated_cents: 40,
  });
  await support.post("operations/costs", {
    kind: "model",
    purpose: "failure",
    simulated_cents: 18,
  });
  await advance(14 * 3600); // 05:00 UTC, midnight DC.
  await support.post("operations/metrics", {
    acquisition_cents: 0,
    labor_minutes: 10,
  });
  await apiFor("B").post("me/pause", {});
  await apiFor("A").delete("me", { confirm: true });
  expect((await metrics()).economics).toEqual({
    acquisition_cents: 2400,
    labor_minutes: 25,
    provider_cents: 18,
    cash_cents: 2418,
    acquisition_per_entrant: 300,
    cash_per_pair: null,
    cash_per_date: null,
    days: [
      {
        day: "2027-02-09",
        acquisition_cents: 0,
        labor_minutes: 10,
        provider_cents: 0,
      },
      {
        day: "2027-02-08",
        acquisition_cents: 2400,
        labor_minutes: 15,
        provider_cents: 18,
      },
    ],
  });
  expect(serviceEconomics([], [], 0, 0, 0)).toMatchObject({
    acquisition_per_entrant: null,
    cash_per_pair: null,
    cash_per_date: null,
  });
  expect(
    serviceEconomics(
      [
        {
          day: "2027-02-08",
          labor_minutes: 80,
          acquisition_cents: 7000,
          provider_cents: 0,
        },
      ],
      [{ day: "2027-02-08", cents: 1400 }],
      24,
      12,
      7,
    ),
  ).toMatchObject({ cash_per_pair: 700, cash_per_date: 1200 });
});
