import { expect } from "@playwright/test";
import { pool } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import { dispatchProposal } from "../packages/db/proposals";
import { reviewedOffer } from "./connect";
import { apiFor, reset } from "./helpers";

export type PoolShot =
  "pool" | "capacity" | "one-sided" | "reviewed" | "closed-a" | "closed-d";

// The two device drivers run the same service commands. A screenshot may
// only count after the device has identified the right session and state.
export async function poolJourney(display: (shot: PoolShot) => Promise<void>) {
  const checks: string[] = [];
  function pass(check: string) {
    checks.push(check);
    console.log("PASS", check);
  }
  await reset();
  await seedPool();
  const reviewer = apiFor("reviewer");
  async function snapshot() {
    const view = (await reviewer.get("reviews")).pool;
    if (!view) throw Error("MISSING_POOL");
    expect(view.staffed).toBe(true);
    expect(view.released).toBe(0);
    expect(view.eligible.ready).toBe(7);
    expect(view.explainable.ready).toBe(7);
    return view;
  }

  const full = await snapshot();
  expect(full.eligible).toMatchObject({
    degrees: [0, 1, 1, 1, 2, 2, 3],
    edges: 5,
    max_pairs: 3,
    coverage: 6 / 7,
    zero_share: 1 / 7,
  });
  expect(full.explainable.coverage).toBe(6 / 7);
  expect(full.supply).toMatchObject({
    full: { count: 7, zero: 1 },
    explainable: { count: 7, zero: 1 },
    targets: { median: false, zero_share: true, coverage: true },
    batch: { pairs: 3, unpaired: 1, coverage: 6 / 7 },
  });
  expect(
    full.options
      .filter((o) => o.suggested)
      .map((o) => o.members.join(""))
      .sort(),
  ).toEqual(["AD", "BC", "EF"]);
  await display("pool");
  pass(
    "Five reciprocal options allow three simultaneous pairs. One person with no options stays in the seven-person pool.",
  );

  // Change only the isolated fixture's lifetime release budget. This
  // cannot make an otherwise unsuitable pair eligible or change demand.
  expect(
    (
      await pool.query(
        "UPDATE review_batches SET capacity=1 WHERE current_batch AND released=0",
      )
    ).rowCount,
  ).toBe(1);
  const limited = await snapshot();
  expect(limited.capacity).toBe(1);
  expect(limited.eligible).toEqual(full.eligible);
  expect(limited.explainable).toEqual(full.explainable);
  expect(limited.supply).toMatchObject({
    full: full.supply.full,
    admitted: { count: 2 },
    batch: { remaining: 1, pairs: 1, unpaired: 5, coverage: 2 / 7 },
  });
  expect(limited.options.filter((o) => o.suggested)).toHaveLength(1);
  await display("capacity");
  pass(
    "One staffed pair limits this batch to two people. Eligible and explainable coverage remain six of seven.",
  );

  const e = apiFor("E");
  const { profile_revision, settings } = await e.get("me/candidates");
  if (!settings) throw Error("MISSING_SETTINGS");
  await e.post("me/candidates", {
    expected_profile_revision: profile_revision,
    settings: { ...settings, min_age: 35 },
  });
  const fewer = await snapshot();
  expect(fewer.eligible).toMatchObject({
    degrees: [0, 0, 0, 1, 2, 2, 3],
    edges: 4,
    max_pairs: 2,
    coverage: 4 / 7,
    zero_share: 3 / 7,
  });
  expect(fewer.supply).toMatchObject({
    full: { count: 7, zero: 3 },
    explainable: { count: 7, zero: 3 },
    targets: { median: false, zero_share: false, coverage: false },
    batch: { remaining: 1, pairs: 1, unpaired: 5, coverage: 2 / 7 },
  });
  expect(fewer.options.some((o) => o.members.join("") === "EF")).toBe(false);
  await display("one-sided");
  pass(
    "One member's age preference rules out E and F. Three people have no options and all seven still count.",
  );

  const a = apiFor("A");
  const profile = await a.get("me/profile");
  const limit = profile.review.facts.find((f) => f.field === "travel_limit");
  if (!limit) throw Error("MISSING_REQUIREMENT");
  const saved = await a.post("me/profile/confirm", {
    expected_profile_revision: profile.profile_revision,
    facts: [
      {
        fact_id: limit.fact_id,
        strength: "requirement",
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
  const { proposal, d } = await reviewedOffer();
  const path = `proposals/${proposal.id}` as const;
  expect(proposal.card?.actor).toBe("D");
  expect(
    proposal.matching_checks?.some((c) => c.fact_id === limit.fact_id),
  ).toBe(true);
  const other = await d.get(path);
  expect(other.card?.actor).toBe("A");
  expect(JSON.stringify(other).includes(limit.fact_id)).toBe(false);
  expect(JSON.stringify(other)).not.toMatch(/30 minutes|ROUTE-X/);
  await display("reviewed");
  pass(
    "After two intent checks and reviewer release A can open D's card. D cannot see A's private requirement.",
  );

  expect(
    (
      await pool.query(
        "SELECT FROM outbox WHERE event_type='proposal.released'",
      )
    ).rowCount,
  ).toBe(2);
  expect((await pool.query("SELECT FROM proposal_deliveries")).rowCount).toBe(
    0,
  );
  await a.post("me/permissions/revoke", {
    fact_id: limit.fact_id,
    expected_profile_revision: saved.profile_revision,
    purpose: "matching",
  });
  expect(await dispatchProposal()).toBe(true);
  expect(await dispatchProposal()).toBe(true);
  expect(await dispatchProposal()).toBe(false);
  const { rows } = await pool.query(`SELECT
    (SELECT count(*)::int FROM job_effects WHERE effect_type='proposal.suppressed') AS suppressed,
    (SELECT count(*)::int FROM proposal_deliveries) AS delivered,
    (SELECT count(*)::int FROM member_slots) AS reservations,
    (SELECT count(*)::int FROM decisions) AS decisions,
    (SELECT released FROM review_batches WHERE current_batch) AS released`);
  expect(rows).toEqual([
    { suppressed: 2, delivered: 0, reservations: 0, decisions: 0, released: 1 },
  ]);
  pass(
    "Withdrawal before dispatch suppresses both notices and releases both reservations without restoring the spent batch place.",
  );

  const closed = await a.get(path);
  expect(closed).toMatchObject({
    state: "closed",
    card: null,
    own_card: null,
    accepted: false,
    connection_id: null,
    change_checks: [],
  });
  expect(closed.matching_checks).toBeUndefined();
  expect((await a.get("me/home")).gate?.held_requirement).toBe(true);
  await display("closed-a");
  pass(
    "A sees the neutral closure. Matching remains on hold for the unresolved requirement.",
  );
  expect(await d.get(path)).toEqual(closed);
  await display("closed-d");
  pass(
    "D sees the same neutral closure without a cause, a private answer or the withdrawn card.",
  );
  return checks;
}
