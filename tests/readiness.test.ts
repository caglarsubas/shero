import { beforeEach, expect, test } from "vitest";
import { seedPool } from "../packages/db/pairing";
import { pool } from "../packages/db/core";
import { apiFor, reset } from "./helpers";

beforeEach(async () => {
  await reset();
  await seedPool();
});
const a = apiFor("A");
const ready = { intent_current: true, can_meet: true };

test("M9 saves private preferences without calling an impossible schedule or travel area ready", async () => {
  const settings = await a.get("me/candidates");
  const invalid = await a.post("me/candidates", {
    expected_profile_revision: settings.profile_revision,
    settings: {
      ...settings.settings,
      windows: ["sat_evening"],
      home_zone: "east",
      zones: ["west"],
    },
  });
  expect(await a.get("me/home")).toMatchObject({
    search: "setup",
    gate: { eligible: false, conflicts: ["time", "area"] },
    readiness_expires_at: null,
  });
  await expect(a.post("me/readiness", ready)).rejects.toMatchObject({
    code: "READINESS_REQUIRED",
  });
  const partial = await a.post("me/candidates", {
    expected_profile_revision: invalid.profile_revision,
    settings: { ...invalid.settings, windows: ["mon_evening", "sat_evening"] },
  });
  expect((await a.get("me/home")).gate?.conflicts).toEqual(["area"]);
  await a.post("me/candidates", {
    expected_profile_revision: partial.profile_revision,
    settings: { ...partial.settings, zones: ["central", "west"] },
  });
  expect(await a.get("me/home")).toMatchObject({
    search: "setup",
    gate: { eligible: true, conflicts: [] },
  });
  expect(await a.post("me/readiness", ready)).toMatchObject({
    search: "looking",
  });
  expect(
    (await pool.query("SELECT FROM first_ready WHERE member_id=$1", [a.owner]))
      .rowCount,
  ).toBe(1);
});

test("M9 an explicitly different goal stays out of the committed relationship pilot", async () => {
  const profile = await a.get("me/profile");
  const draft = await a.post("me/edits/preview", {
    expected_profile_revision: profile.profile_revision,
    text: "I no longer want a committed relationship.",
  });
  const changed = await a.post(`me/edits/${draft.edit_id}/confirm`, {
    expected_profile_revision: profile.profile_revision,
    fact_ids: [draft.changes[0].fact_id],
  });
  expect((await a.get("me/home")).gate?.conflicts).toEqual([]);
  await expect(
    a.post("me/profile/confirm", {
      expected_profile_revision: changed.profile_revision,
      facts: [
        {
          fact_id: draft.changes[0].fact_id,
          use_for_matching: true,
          share_allowed: false,
          strength: "preference",
        },
      ],
    }),
  ).rejects.toMatchObject({ code: "UNRESOLVED" });
  expect((await a.get("me/home")).gate).toMatchObject({
    missing: ["relationship_intent"],
    eligible: false,
    essentials: { relationship_intent: "restricted" },
    conflicts: [],
  });
  await expect(a.post("me/readiness", ready)).rejects.toMatchObject({
    code: "READINESS_REQUIRED",
  });
});

test("M9 a saved detail without matching permission never drives a compatibility check", async () => {
  const profile = await a.get("me/profile");
  const id = profile.review.facts.find(
    (f) => f.field === "availability",
  )?.fact_id;
  await a.post("me/permissions/revoke", { fact_id: id, purpose: "matching" });
  const settings = await a.get("me/candidates");
  await a.post("me/candidates", {
    expected_profile_revision: settings.profile_revision,
    settings: { ...settings.settings, windows: ["sun_morning"] },
  });
  const home = await a.get("me/home");
  expect(home.gate).toMatchObject({
    conflicts: [],
    missing: ["availability"],
    essentials: { availability: "private" },
  });
  expect(JSON.stringify(home.gate)).not.toMatch(
    /ROUTE-X|sun_morning|central|Saturday/,
  );
  expect(home.search).toBe("setup");
});
