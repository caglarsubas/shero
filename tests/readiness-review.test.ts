import { sweep } from "../apps/worker/jobs";
import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import { advance, apiFor, reset } from "./helpers";

beforeEach(async () => {
  await reset();
  await seedPool();
});

const a = apiFor("A");
const decision = { intent_current: true, can_meet: true };
const path = "me/readiness";

async function snapshot() {
  const { gate } = await a.get("me/home");
  if (!gate?.confirmation) throw Error("Missing readiness review");
  return { ...decision, expected_revision: gate.confirmation.revision };
}
async function pauseAndReturn() {
  expect((await a.post("me/pause", {})).gate?.confirmation).toBeNull();
  expect((await a.post("me/resume", {})).search).toBe("reconfirm");
}

test("M11 a search decision belongs to the current owner, cycle and local day", async () => {
  await pauseAndReturn();
  const old = await snapshot();
  await expect(apiFor("B").post(path, old)).rejects.toMatchObject({
    code: "STALE",
  });
  await expect(a.post(path, decision)).rejects.toMatchObject({
    code: "INVALID_FIELDS",
  });
  await expect(a.post(path, { ...old, can_meet: false })).rejects.toMatchObject(
    { code: "INVALID_FIELDS" },
  );
  await expect(
    a.post(path, { ...old, intent_current: false }),
  ).rejects.toMatchObject({ code: "INVALID_FIELDS" });
  await pauseAndReturn();
  await expect(a.post(path, old)).rejects.toMatchObject({ code: "STALE" });
  const today = await snapshot();
  await advance(14 * 3600 - 1);
  expect(await snapshot()).toEqual(today);
  await advance(1);
  await expect(a.post(path, today)).rejects.toMatchObject({ code: "STALE" });
  expect((await a.get("me/home")).search).toBe("reconfirm");
});

test("M11 readiness cannot reuse an older compatible choice or resurrect a withdrawn grant", async () => {
  await pauseAndReturn();
  const old = await snapshot();
  const prefs = await a.get("me/candidates");
  await a.post("me/candidates", {
    expected_profile_revision: prefs.profile_revision,
    settings: {
      ...prefs.settings,
      home_zone: "east",
      zones: ["central", "west"],
      windows: ["mon_evening", "sat_evening"],
    },
  });
  const review = (await a.get("me/home")).gate?.confirmation;
  expect(review).toMatchObject({
    travel_limit: "30 minutes",
    fit: { zones: ["central"], windows: ["mon_evening"] },
  });
  expect(JSON.stringify(review)).not.toMatch(
    /ROUTE-X|east|west|sat_evening|smokes|gender/,
  );
  await expect(a.post(path, old)).rejects.toMatchObject({ code: "STALE" });
  const current = await snapshot();
  const profile = await a.get("me/profile");
  const fact_id = profile.review.facts.find(
    (f) => f.field === "availability",
  )?.fact_id;
  await a.post("me/permissions/revoke", { fact_id, purpose: "matching" });
  expect((await a.get("me/home")).gate).toMatchObject({
    confirmation: null,
    availability: null,
  });
  await expect(a.post(path, current)).rejects.toMatchObject({
    code: "READINESS_REQUIRED",
  });
  expect((await a.get("me/home")).search).toBe("setup");
});

test("M11 concurrent confirmations have one effect and replay after a pause never restarts search", async () => {
  await pauseAndReturn();
  const uses = await a.get("me/profile/audience");
  const prefs = await a.get("me/candidates");
  const body = await snapshot();
  const attempts = await Promise.allSettled(
    ["one", "two"].map((key) => a.post(path, body, key)),
  );
  expect(attempts.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(attempts.find((r) => r.status === "rejected")).toMatchObject({
    reason: { code: "STALE" },
  });
  expect((await a.get("me/home")).search).toBe("looking");
  await pauseAndReturn();
  const key = attempts[0].status === "fulfilled" ? "one" : "two";
  expect((await a.post(path, body, key)).search).toBe("reconfirm");
  expect((await a.confirmReadiness()).search).toBe("looking");
  expect(await a.get("me/profile/audience")).toEqual(uses);
  expect(await a.get("me/candidates")).toEqual(prefs);
  expect(
    (await pool.query("SELECT FROM first_ready WHERE member_id=$1", [a.owner]))
      .rowCount,
  ).toBe(1);
});

test("M11 Home holds an expired firm answer before the worker removes it, then requires a fresh decision", async () => {
  const { profile_revision } = await a.get("me/profile");
  const draft = await a.post("me/edits/preview", {
    expected_profile_revision: profile_revision,
    text: "I want children.",
  });
  const fact_id = draft.changes[0].fact_id;
  const changed = await a.post(`me/edits/${draft.edit_id}/confirm`, {
    expected_profile_revision: profile_revision,
    fact_ids: [fact_id],
  });
  await a.post("me/profile/confirm", {
    expected_profile_revision: changed.profile_revision,
    facts: [
      {
        fact_id,
        strength: "requirement",
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
  const older = await snapshot();
  await pool.query(
    "UPDATE turns SET expires_at=(SELECT instant FROM local_clock) WHERE id=(SELECT source_turn_id FROM facts WHERE id=$1)",
    [fact_id],
  );
  const held = await a.get("me/home");
  expect(held).toMatchObject({
    search: "setup",
    gate: {
      missing: [],
      held_requirement: true,
      eligible: false,
      confirmation: null,
    },
  });
  expect(JSON.stringify(held.gate)).not.toContain("children");
  await expect(a.post(path, older)).rejects.toMatchObject({
    code: "READINESS_REQUIRED",
  });
  await sweep();
  expect(await a.get("me/home")).toMatchObject({
    search: "setup",
    gate: { held_requirement: false, eligible: true },
  });
  await expect(a.post(path, older)).rejects.toMatchObject({ code: "STALE" });
  // P0-05. A fresh confirmation alone cannot relax a forgotten firm filter.
  await expect(a.confirmReadiness()).rejects.toMatchObject({
    code: "READINESS_REQUIRED",
  });
  const current = await a.get("me/home");
  expect(current.search).toBe("setup");
  expect(current.gate?.confirmation?.needs_requirement_review).toBe(true);
  expect(JSON.stringify(current.gate)).not.toMatch(/children/i);
  const confirmed = {
    ...(await snapshot()),
    reviewed_expired_requirements: true,
  };
  await advance(14 * 3600);
  await expect(a.post(path, confirmed)).rejects.toMatchObject({
    code: "STALE",
  });
  const fresh = { ...confirmed, ...(await snapshot()) };
  const ready = await a.post(path, fresh, "reviewed");
  expect(ready.search).toBe("looking");
  expect(ready.gate?.confirmation?.needs_requirement_review).toBe(false);
  await pauseAndReturn();
  expect((await a.post(path, fresh, "reviewed")).search).toBe("reconfirm");
  expect((await a.confirmReadiness()).search).toBe("looking");
});
