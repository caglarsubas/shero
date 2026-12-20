import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import { dispatchProposal } from "../packages/db/proposals";
import { intervals } from "../packages/domain/candidates";
import type { SearchSettings } from "../packages/contracts/candidates";
import { advance, apiFor, reset } from "./helpers";
import { reviewedOffer } from "./connect";

const reviewer = apiFor("reviewer");
async function snapshot() {
  const result = (await reviewer.get("reviews")).pool;
  if (!result) throw Error("Missing pool");
  return result;
}
async function change(actor: string, patch: Partial<SearchSettings>) {
  const member = apiFor(actor);
  const { profile_revision, settings } = await member.get("me/candidates");
  if (!settings) throw Error("Missing settings");
  return member.post("me/candidates", {
    expected_profile_revision: profile_revision,
    settings: { ...settings, ...patch },
  });
}
beforeEach(async () => {
  await reset();
  await seedPool();
});

test("P0-04 score all seven before capacity, including the longest wait with no options", async () => {
  await pool.query(
    "UPDATE readiness SET waiting_since=(SELECT instant FROM local_clock)-interval '15 days' WHERE member_id=$1",
    [apiFor("G").owner],
  );
  await pool.query("UPDATE review_batches SET capacity=1");
  const p = await snapshot();
  expect(p.eligible).toMatchObject({
    ready: 7,
    edges: 5,
    degrees: [0, 1, 1, 1, 2, 2, 3],
    coverage: 6 / 7,
  });
  expect(p.supply).toMatchObject({
    targets: { median: false, zero_share: true, coverage: true },
    full: {
      count: 7,
      zero: 1,
      median_hours: 0,
      longest_hours: 360,
      overdue: 1,
    },
    explainable: { count: 7, zero: 1, longest_hours: 360 },
    admitted: { count: 2, zero: 2, longest_hours: 360, overdue: 1 },
    batch: { remaining: 1, pairs: 1, coverage: 2 / 7, unpaired: 5 },
  });
  expect(p.options.filter((o) => o.suggested)).toHaveLength(1);
  expect(
    (await apiFor("support").get("operations/metrics")).pool,
  ).toMatchObject({ ready: 7, coverage: 6 / 7 });
  expect(JSON.stringify(p.supply)).not.toMatch(
    /waiting_since|actor|gender|smokes|travel_limit|windows/,
  );
  await apiFor("support").post("operations", {
    action: "stop",
    expected_revision: 0,
  });
  const stopped = await snapshot();
  expect(stopped.eligible).toEqual(p.eligible);
  expect(stopped.supply.batch).toMatchObject({
    pairs: 0,
    remaining: 0,
    coverage: 0,
    unpaired: 7,
  });
  expect(stopped.options.some((o) => o.suggested)).toBe(false);
});

test("P0-04 one-sided age, withheld wording and empty pools retain the correct denominator", async () => {
  await change("E", { min_age: 35 });
  const p = await snapshot();
  expect(p.eligible).toMatchObject({
    ready: 7,
    coverage: 4 / 7,
    zero_share: 3 / 7,
  });
  expect(p.options.some((o) => o.members.join("") === "EF")).toBe(false);
  expect(p.supply.targets).toEqual({
    median: false,
    zero_share: false,
    coverage: false,
  });
  const d = apiFor("D");
  const f = (await d.get("me/profile")).review.facts.find(
    (x) => x.field === "relationship_intent",
  );
  await d.post("me/permissions/revoke", {
    purpose: "sharing",
    fact_id: f?.fact_id,
  });
  const hidden = await snapshot();
  expect(hidden.eligible).toEqual(p.eligible);
  expect(hidden.supply.explainable).toMatchObject({ count: 7, zero: 4 });
  expect(hidden.supply.batch).toMatchObject({
    pairs: 1,
    unpaired: 5,
    coverage: 2 / 7,
  });
  await advance(7 * 86400);
  const empty = await snapshot();
  expect(empty.supply.full).toMatchObject({
    count: 0,
    median_hours: null,
    longest_hours: null,
  });
  expect(empty.supply.batch.coverage).toBeNull();
  expect(empty.supply.targets).toBeNull();
});

test("P0-04 the last DC window ends before the 48-hour deadline, with no weekly rollover", async () => {
  const d = apiFor("D");
  const a = apiFor("A");
  await change("D", { windows_through: "2027-02-11" });
  await advance(3 * 86400 + 8 * 3600);
  const { proposal } = await reviewedOffer();
  expect((await d.get("me/candidates")).settings?.windows_through).toBe(
    "2027-02-11",
  );
  await advance(7199);
  const path = `proposals/${proposal.id}` as const;
  expect(await a.get(path)).toMatchObject({
    state: "open",
    recheck_soon: true,
  });
  expect(JSON.stringify(await a.get(path))).not.toContain("windows_through");
  await advance(1);
  while (await dispatchProposal()) {}
  for (const m of [a, d])
    expect(await m.get(path)).toMatchObject({
      state: "closed",
      card: null,
      own_card: null,
    });
  expect((await pool.query("SELECT FROM proposal_deliveries")).rowCount).toBe(
    0,
  );
  expect((await d.get("me/home")).gate).toMatchObject({
    eligible: false,
    conflicts: ["time"],
  });
  expect(
    (await snapshot()).options.every((o) => !o.members.includes("D")),
  ).toBe(true);
});

test("P0-04 partial schedule expiry removes only the lost intersection and preserves unrelated choices", async () => {
  // A still has Tuesday when Monday closes. B's Wednesday cannot match A.
  const result = await change("A", { windows_through: "2027-02-09" });
  expect(result.settings?.windows_through).toBe("2027-02-09");
  const edges = async () =>
    (await snapshot()).options.map((o) => o.members.join("")).sort();
  expect(await edges()).toEqual(["AB", "AC", "BC", "EF"]);
  await advance(10 * 3600);
  expect(await edges()).toEqual(["AC", "BC", "EF"]);
  expect((await snapshot()).eligible.ready).toBe(7);
  await advance(86400);
  expect((await snapshot()).eligible.ready).toBe(6);
  expect((await apiFor("support").get("operations/metrics")).pool?.ready).toBe(
    6,
  );
  expect((await apiFor("A").get("me/home")).gate?.conflicts).toContain("time");
  await change("A", { windows_through: null });
  expect(await edges()).toEqual(["AB", "AC", "AD", "BC", "EF"]);
});

test("P0-04 invalid and elapsed dates, stale previews and the DC daylight saving boundary", async () => {
  const d = apiFor("D");
  const before = await d.get("me/candidates");
  for (const bad of ["2027-02-29", "2027-02-07", "2027-02-09T00:00Z"])
    await expect(change("D", { windows_through: bad })).rejects.toMatchObject({
      status: 422,
    });
  expect(await d.get("me/candidates")).toEqual(before);
  if (!before.settings) throw Error("Missing settings");
  const settings = {
    ...before.settings,
    windows: ["sun_evening"] as SearchSettings["windows"],
    windows_through: "2027-03-14",
  };
  expect(
    intervals(settings, "Weekends", new Date("2027-03-12T12:00Z")),
  ).toEqual([
    {
      start: Date.parse("2027-03-14T22:00Z"),
      end: Date.parse("2027-03-15T00:00Z"),
    },
  ]);
  const old = await d.get("me/candidates/checks");
  await advance(10 * 3600);
  await expect(
    d.post("me/candidates", {
      expected_profile_revision: before.profile_revision,
      expected_checks_revision: old.revision,
      settings: {
        ...before.settings,
        windows: ["mon_evening"],
        windows_through: "2027-02-08",
      },
    }),
  ).rejects.toMatchObject({ code: "STALE" });
});
