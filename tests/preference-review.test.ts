import { beforeEach, expect, test } from "vitest";
import type { MeetingChecks } from "../packages/contracts/candidates";
import { execute } from "../packages/db/commands";
import { pool } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import { apiFor, advance, reset } from "./helpers";

const a = apiFor("A");
const path = "me/candidates/checks";
async function check(actor: string) {
  return (await execute(apiFor(actor).owner, "GET", path, {}))
    .data as MeetingChecks;
}
beforeEach(async () => {
  await reset();
  await seedPool();
});

test("M11 only current, matching-approved availability and travel reach the owner's preference check", async () => {
  const first = await check("A");
  expect(first.approved).toEqual({
    availability: "Weeknights",
    travel_limit: "30 minutes",
  });
  expect(JSON.stringify(first)).not.toMatch(
    /ROUTE-X|Saturday|commitment|portrait|photo|turn_id/i,
  );
  const other = await check("B");
  expect(other.approved.travel_limit).toBe("20 minutes");
  const profile = await a.get("me/profile");
  await a.post("me/permissions/revoke", {
    fact_id: profile.review.facts.find((f) => f.field === "travel_limit")
      ?.fact_id,
    purpose: "matching",
  });
  expect(JSON.parse(JSON.stringify((await check("A")).approved))).toEqual({
    availability: "Weeknights",
  });
  expect(await check("B")).toEqual(other);
  await expect(check("reviewer")).rejects.toMatchObject({
    code: "ACCESS_DENIED",
  });
  await expect(check("H")).rejects.toMatchObject({ code: "SETUP_REQUIRED" });
});

test("M11 an expiring source invalidates an open preference preview before the cleanup worker runs", async () => {
  const current = await a.get("me/candidates");
  const first = await check("A");
  const input = {
    expected_profile_revision: current.profile_revision,
    expected_checks_revision: first.revision,
    settings: { ...current.settings, windows: ["fri_late"] },
  };
  await expect(
    a.post("me/candidates", {
      ...input,
      expected_checks_revision: (await check("B")).revision,
    }),
  ).rejects.toMatchObject({ code: "STALE" });
  await advance(91 * 24 * 60 * 60);
  const expired = await check("A");
  expect(expired.profile_revision).toEqual(first.profile_revision);
  expect(expired.approved.travel_limit).toBeUndefined();
  expect(expired.revision).not.toEqual(first.revision);
  const events = async () =>
    (
      await pool.query("SELECT FROM consent_events WHERE member_id=$1", [
        a.owner,
      ])
    ).rowCount;
  const count = await events();
  await expect(a.post("me/candidates", input)).rejects.toMatchObject({
    code: "STALE",
  });
  expect(await events()).toEqual(count);
  expect(await a.get("me/candidates")).toEqual(current);
});
