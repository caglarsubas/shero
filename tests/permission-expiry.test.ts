import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import { dispatchProposal } from "../packages/db/proposals";
import type { Profile } from "../packages/contracts/interview";
import { advance, apiFor, reset } from "./helpers";
import { reviewedOffer } from "./connect";

const a = apiFor("A");
const midnight = 14 * 3600; // Feb 8, 10 am DC to Feb 9, midnight DC
function detail(p: Profile, field: "running_day" | "travel_limit") {
  const f = p.review.facts.find((fact) => fact.field === field);
  if (!f) throw Error("MISSING_DEMO_FACT");
  return f;
}
const travel = (p: Profile) => detail(p, "travel_limit");
beforeEach(async () => {
  await reset();
  await seedPool();
});

async function temporary(end = "2027-02-08") {
  const initial = await a.get("me/profile");
  const input = {
    expected_profile_revision: initial.profile_revision,
    facts: [
      {
        fact_id: travel(initial).fact_id,
        strength: "requirement",
        use_for_matching: true,
        share_allowed: false,
        matching_end: end,
      },
    ],
  };
  const saved = await a.post("me/profile/confirm", input, "temp-travel");
  return { saved, input };
}

test("P0-05 a matching-only deadline stops both queued deliveries at DC midnight before any page read", async () => {
  const { saved, input } = await temporary();
  expect(travel(saved)).toMatchObject({
    matching_until: "2027-02-09T05:00:00.000Z",
    use_for_matching: true,
    share_allowed: false,
  });
  const { proposal, d } = await reviewedOffer();
  const path = `proposals/${proposal.id}` as const;
  await advance(midnight - 1);
  expect((await a.get(path)).state).toBe("open");
  const response = await d.get(path);
  // A peer can refresh without being told the precise time left on A's grant.
  expect(response).not.toHaveProperty("recheck_ms");
  expect(response).toHaveProperty("recheck_soon", true);
  const partner = JSON.stringify(response);
  expect(partner).not.toContain("2027-02-09T05:00:00.000Z");
  expect(partner).not.toContain("30 minutes");
  expect(partner).not.toContain(travel(saved).fact_id);
  await advance(1);
  expect(await dispatchProposal()).toBe(true);
  while (await dispatchProposal()) {}
  for (const actor of [a, d])
    expect(await actor.get(path)).toMatchObject({
      state: "closed",
      card: null,
      own_card: null,
      change_checks: [],
    });
  for (const table of ["member_slots", "proposal_deliveries"])
    expect((await pool.query(`SELECT FROM ${table}`)).rowCount).toBe(0);
  expect(
    (
      await pool.query(
        "SELECT FROM job_effects WHERE effect_type='proposal.suppressed'",
      )
    ).rowCount,
  ).toBe(2);
  const replay = await a.post("me/profile/confirm", input, "temp-travel");
  expect(travel(replay)).toMatchObject({
    matching_expired: true,
    use_for_matching: false,
    strength: "requirement",
  });
  expect((await a.get("me/home")).gate).toMatchObject({
    eligible: false,
    held_requirement: true,
  });
  expect(
    (await a.get("me/profile/audience")).matching.some(
      (f) => f.id === travel(saved).fact_id,
    ),
  ).toBe(false);
});

test("P0-05 expired use invalidates an open edit, a stale confirmation and a wait without cleanup", async () => {
  const { saved, input } = await temporary();
  const wait = async () =>
    (await pool.query("SELECT FROM wait_queue WHERE actor='A'")).rowCount;
  await advance(midnight - 1);
  expect(await wait()).toBe(1);
  const edit = await a.post("me/edits/preview", {
    expected_profile_revision: saved.profile_revision,
    text: "I can travel 20 minutes.",
  });
  const stale = {
    expected_profile_revision: saved.profile_revision,
    facts: [{ ...input.facts[0], matching_end: undefined }],
  };
  await advance(1);
  expect(await wait()).toBe(0);
  await expect(
    a.post(`me/edits/${edit.edit_id}/confirm`, {
      expected_profile_revision: saved.profile_revision,
      fact_ids: [travel(saved).fact_id],
    }),
  ).rejects.toMatchObject({ code: "STALE" });
  await expect(a.post("me/profile/confirm", stale)).rejects.toMatchObject({
    code: "STALE",
  });
  const renewal = await a.post("me/profile/confirm", {
    ...stale,
    facts: [{ ...stale.facts[0], matching_end: null }],
  });
  expect(travel(renewal)).toMatchObject({
    matching_until: null,
    matching_expired: false,
    use_for_matching: true,
    source_expires_at: travel(saved).source_expires_at,
  });
  expect((await a.get("me/introductions")).proposal).toBeNull();
});

test("P0-05 matching and sharing deadlines are independent and a status change never renews the other use", async () => {
  const profile = await a.get("me/profile");
  const running = detail(profile, "running_day");
  const choice = {
    fact_id: running.fact_id,
    strength: "preference",
    use_for_matching: true,
    share_allowed: true,
    approved_wording: running.approved_wording,
  };
  const saved = await a.post("me/profile/confirm", {
    expected_profile_revision: profile.profile_revision,
    facts: [
      { ...choice, matching_end: "2027-03-14", sharing_end: "2027-02-08" },
    ],
  });
  const first = detail(saved, "running_day");
  // The local day crossing the spring DST transition ends at 04:00 UTC.
  expect(first.matching_until).toBe("2027-03-15T04:00:00.000Z");
  expect(first.sharing_until).toBe("2027-02-09T05:00:00.000Z");
  await advance(1);
  await a.post("me/profile/confirm", {
    expected_profile_revision: saved.profile_revision,
    facts: [{ ...choice, matching_end: "2027-02-12" }],
  });
  const history = await pool.query(
    "SELECT valid_until FROM consent_events WHERE member_id=$1 AND subject=$2 AND purpose='sharing' AND valid_until IS NOT NULL",
    [a.owner, running.fact_id],
  );
  expect(
    history.rows.every(
      (r) => r.valid_until.toISOString() === first.sharing_until,
    ),
  ).toBe(true);
  expect(history.rowCount).toBeGreaterThan(0);
  await advance(midnight - 1);
  const now = await a.get("me/profile");
  expect(
    now.review.facts.find((f) => f.fact_id === running.fact_id),
  ).toMatchObject({
    use_for_matching: true,
    matching_until: "2027-02-13T05:00:00.000Z",
    sharing_expired: true,
    approved_wording: null,
    share_allowed: false,
  });
  expect((await a.get("me/profile/portrait")).wording).not.toContain(
    running.approved_wording,
  );
  expect((await a.get("me/home")).gate?.eligible).toBe(true);
  expect((await reviewedOffer()).proposal.own_card?.portrait).not.toContain(
    running.approved_wording,
  );
});

test("P0-05 source expiry beats a later end date even before the worker runs", async () => {
  const { saved } = await temporary("2027-12-31");
  const fact = travel(saved);
  const { proposal } = await reviewedOffer();
  await pool.query(
    "UPDATE turns SET expires_at=(SELECT instant FROM local_clock)+interval '1 second' WHERE id=$1",
    [fact.source_turn_id],
  );
  await advance(1);
  expect(
    (await a.get("me/profile")).review.facts.some(
      (f) => f.fact_id === fact.fact_id,
    ),
  ).toBe(false);
  expect((await a.get("me/home")).gate?.held_requirement).toBe(true);
  expect((await a.get(`proposals/${proposal.id}`)).state).toBe("closed");
  expect(
    (await pool.query("SELECT FROM turns WHERE id=$1", [fact.source_turn_id]))
      .rowCount,
  ).toBe(1);
});

test.each(["correct", "forget", "revoke"])(
  "P0-05 %s before expiry retires the offer after one yes and a stale preview cannot restore it",
  async (action) => {
    const { saved } = await temporary();
    const { proposal, d } = await reviewedOffer();
    const path = `proposals/${proposal.id}` as const;
    await d.post(`${path}/decisions`, { decision: "accept" });
    const fact_id = travel(saved).fact_id;
    const expected_profile_revision = saved.profile_revision;
    const preview = await a.post("me/edits/preview", {
      expected_profile_revision,
      text: "I can travel 20 minutes.",
    });
    const apply = () =>
      a.post(`me/edits/${preview.edit_id}/confirm`, {
        expected_profile_revision,
        fact_ids: [fact_id],
      });
    if (action === "correct") {
      const changed = travel(await apply());
      expect(changed).toMatchObject({
        value: "20 minutes",
        use_for_matching: false,
        matching_until: null,
        share_allowed: false,
        strength: "requirement",
      });
    } else if (action === "forget")
      await a.post("me/profile/forget", { expected_profile_revision, fact_id });
    else
      await a.post("me/permissions/revoke", {
        expected_profile_revision,
        fact_id,
        purpose: "matching",
      });
    await expect(apply()).rejects.toMatchObject({ code: "STALE" });
    for (const actor of [a, d])
      expect(await actor.get(path)).toMatchObject({
        state: "closed",
        card: null,
        own_card: null,
        accepted: false,
      });
    while (await dispatchProposal()) {}
    expect((await pool.query("SELECT FROM proposal_deliveries")).rowCount).toBe(
      0,
    );
  },
);

test("P0-05 reject invalid dates or dates on a disabled use atomically", async () => {
  const profile = await a.get("me/profile");
  const choice = {
    fact_id: travel(profile).fact_id,
    strength: "requirement",
    use_for_matching: true,
    share_allowed: false,
  };
  for (const invalid of [
    { matching_end: "2027-02-07" },
    { matching_end: "2027-02-29" },
    { matching_end: "2027-02-08T00:00:00Z" },
    { sharing_end: "2027-02-10" },
  ]) {
    await expect(
      a.post("me/profile/confirm", {
        expected_profile_revision: profile.profile_revision,
        facts: [{ ...choice, ...invalid }],
      }),
    ).rejects.toMatchObject({
      code: expect.stringMatching(/^(STALE|INVALID_FIELDS)$/),
    });
  }
  expect(await a.get("me/profile")).toEqual(profile);
});
