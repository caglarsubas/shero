import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import { dispatchProposal } from "../packages/db/proposals";
import { apiFor, reset, start } from "./helpers";
import { connect, offered, reviewedOffer } from "./connect";

const reviewer = apiFor("reviewer");
beforeEach(async () => reset());

async function expectSuppressed(id: string) {
  while (await dispatchProposal()) {}
  for (const actor of ["A", "D"]) {
    expect(await apiFor(actor).get(`proposals/${id}`)).toMatchObject({
      state: "closed",
      card: null,
      own_card: null,
    });
  }
  expect(
    (
      await pool.query(`SELECT
   (SELECT count(*)::int FROM job_effects WHERE effect_type='proposal.suppressed') suppressed,
   (SELECT count(*)::int FROM member_slots) slots,
   (SELECT count(*)::int FROM proposal_deliveries) sent,
   (SELECT released FROM review_batches WHERE current_batch) released`)
    ).rows,
  ).toEqual([{ suppressed: 2, slots: 0, sent: 0, released: 1 }]);
}

test("P0-04 the restricted decision pins the checks, reviewer, revisions and release and disappears with its subject", async () => {
  const { a, d, proposal } = await offered();
  const [left, right] = await Promise.all([
    a.get("me/profile"),
    d.get("me/profile"),
  ]);
  const { rows } = await pool.query("SELECT * FROM pair_review_decisions");
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    proposal_id: proposal.id,
    action: "release",
    reviewer_id: reviewer.owner,
    policy: "dc-reciprocal-v3",
    rev_a: left.profile_revision,
    rev_b: right.profile_revision,
    released_at: new Date(start),
    outcomes: expect.arrayContaining([
      "RECIPROCAL",
      "REQUIREMENTS_MET",
      "TRAVEL_FITS",
      "WINDOW_OVERLAPS",
      "INTENT_BOTH",
      "STAFFED",
    ]),
  });
  expect(JSON.stringify(rows)).not.toMatch(
    /30 minutes|Thursday|central|running|route-x|non-smoker|weeknight/i,
  );
  for (const actor of [a, d]) {
    const json = JSON.stringify(await actor.get("me/introductions"));
    expect(json).not.toContain(rows[0].review_id);
    expect(json).not.toMatch(
      /reviewer_id|outcomes|review_version|policy|REQUIREMENTS_MET|STAFFED/,
    );
  }
  const {
    rows: [access],
  } = await pool.query(
    "SELECT has_table_privilege('shero_wait_reader','pair_review_decisions','SELECT') allowed",
  );
  expect(access.allowed).toBe(false);
  await a.delete("me", { confirm: true });
  expect((await pool.query("SELECT FROM pair_review_decisions")).rowCount).toBe(
    0,
  );
});

test("P0-04 a reviewer hold never attests to unchecked release rules and cannot be replayed as an approval", async () => {
  await seedPool();
  const choice = (await reviewer.get("reviews")).pool?.options[0];
  if (!choice) throw Error("MISSING_OPTION");
  const { members, expected_revisions } = choice;
  const options = await reviewer.post("reviews", {
    members,
    expected_revisions,
  });
  const review = options.pool?.options.find(
    (o) => o.members.join() === members.join(),
  )?.review;
  if (!review) throw Error("MISSING_REVIEW");
  const command = { expected_revisions, review_version: review.review_version };
  const path = `reviews/${review.id}/hold` as const;
  for (let i = 0; i < 2; i++)
    await reviewer.post(path, { ...command, reason: "clarify" }, "hold-again");
  await expect(
    reviewer.post(`reviews/${review.id}/approve`, command),
  ).rejects.toMatchObject({ code: "STALE_REVIEW" });
  expect(
    (
      await pool.query(
        "SELECT action,review_id,released_at,proposal_id,outcomes FROM pair_review_decisions",
      )
    ).rows,
  ).toEqual([
    {
      action: "hold",
      review_id: review.id,
      released_at: null,
      proposal_id: null,
      outcomes: [],
    },
  ]);
  expect(await dispatchProposal()).toBe(false);
});

test.each([
  ["missing receipt", "DELETE FROM pair_review_decisions"],
  ["mismatched revision", "UPDATE pair_review_decisions SET rev_b=rev_b+1"],
  [
    "incomplete checks",
    "UPDATE pair_review_decisions SET outcomes=ARRAY['STAFFED']",
  ],
  ["invalid intent", "UPDATE pair_intents SET invalidated=true"],
  [
    "suspended reviewer",
    "UPDATE members SET suspended=true WHERE role='reviewer'",
  ],
  [
    "unassigned reviewer",
    "UPDATE review_batches SET staffed_by=(SELECT id FROM members WHERE role='support')",
  ],
] as const)(
  "P0-04 %s at dispatch withholds both offers before any read",
  async (_, change) => {
    const { proposal } = await offered();
    await pool.query(change);
    await expectSuppressed(proposal.id);
  },
);

test("P0-04 withdrawing the matching grant for a firm requirement after approval prevents both deliveries", async () => {
  await seedPool();
  const a = apiFor("A");
  const profile = await a.get("me/profile");
  const travel = profile.review.facts.find((f) => f.field === "travel_limit");
  if (!travel) throw Error("MISSING_TRAVEL");
  const saved = await a.post("me/profile/confirm", {
    expected_profile_revision: profile.profile_revision,
    facts: [
      {
        fact_id: travel.fact_id,
        strength: "requirement",
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
  const { proposal } = await reviewedOffer();
  await a.post("me/permissions/revoke", {
    expected_profile_revision: saved.profile_revision,
    fact_id: travel.fact_id,
    purpose: "matching",
  });
  await expectSuppressed(proposal.id);
  expect((await a.get("me/home")).gate?.held_requirement).toBe(true);
  expect(
    (
      await pool.query(
        "SELECT FROM pair_review_decisions WHERE action='release'",
      )
    ).rowCount,
  ).toBe(1);
});

test("P0-04 established mutual connections survive an upgrade without historical decision evidence", async () => {
  const { a, id } = await connect();
  await pool.query("DELETE FROM pair_review_decisions");
  expect((await a.get("me/introductions")).proposal).toMatchObject({
    state: "connected",
    connection_id: id,
  });
});

test("P0-04 reassignment and invalid confirmation times prevent release without spending a slot", async () => {
  await seedPool();
  const choice = (await reviewer.get("reviews")).pool?.options[0];
  if (!choice) throw Error("MISSING_OPTION");
  const { members, expected_revisions } = choice;
  await reviewer.post("reviews", { members, expected_revisions });
  for (const id of members) {
    const member = apiFor(id);
    const [request] = (await member.get("me/introductions")).requests;
    await member.post(`reviews/${request.id}/intent`, { current: true });
  }
  const review = (await reviewer.get("reviews")).pool?.options.find(
    (o) => o.members.join() === members.join(),
  )?.review;
  if (!review) throw Error("MISSING_REVIEW");
  const approve = () =>
    reviewer.post(`reviews/${review.id}/approve`, {
      expected_revisions,
      review_version: review.review_version,
    });
  await pool.query(
    "UPDATE members SET role='reviewer' WHERE actor='organizer'",
  );
  await pool.query("UPDATE review_batches SET staffed_by=$1", [
    apiFor("organizer").owner,
  ]);
  await expect(approve()).rejects.toMatchObject({ status: 403 });
  await pool.query("UPDATE review_batches SET staffed_by=$1", [reviewer.owner]);
  await pool.query(
    "UPDATE pair_intents SET confirmed_at=confirmed_at + interval '1 hour'",
  );
  await expect(approve()).rejects.toMatchObject({ status: 409 });
  expect(
    (await pool.query("SELECT released FROM review_batches")).rows,
  ).toEqual([{ released: 0 }]);
  for (const table of [
    "pair_review_decisions",
    "proposals",
    "member_slots",
    "batch_members",
  ])
    expect((await pool.query(`SELECT FROM ${table}`)).rowCount).toBe(0);
  expect(await dispatchProposal()).toBe(false);
});
