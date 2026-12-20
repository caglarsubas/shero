import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { advance, member, reset, start } from "./helpers";

const day = 86400;
const atDay = (n: number) =>
  new Date(Date.parse(start) + day * n * 1000).toISOString();
beforeEach(async () => reset());

async function answer() {
  const a = await member("A", false);
  const interview = await a.post("interviews", {});
  const turn = await a.post(`interviews/${interview.id}/turns`, {
    client_turn_id: crypto.randomUUID(),
    mode: "text",
    text: "I run on Saturdays. I can travel 20 minutes.",
  });
  const profile = await a.post(`interviews/${interview.id}/finish`, {
    expected_interview_revision: turn.revision,
    request_private_report: false,
  });
  const [running, travel] = profile.review.facts;
  await advance(day);
  const confirmed = await a.post("me/profile/confirm", {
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
  return { a, running, travel, confirmed };
}

test("M9 confirming a detail or forgetting a sibling preserves its original source dates", async () => {
  const { a, running, travel, confirmed } = await answer();
  const dates = { source_saved_at: atDay(0), source_expires_at: atDay(90) };
  expect(travel).toMatchObject({ ...dates, confirmed_at: null });
  expect(confirmed.review.facts[1]).toMatchObject({
    ...dates,
    confirmed_at: atDay(1),
  });
  await advance(day);
  const after = await a.post("me/profile/forget", {
    fact_id: running.fact_id,
    expected_profile_revision: confirmed.profile_revision,
  });
  expect(after.review.facts).toMatchObject([
    { ...dates, confirmed_at: atDay(1), use_for_matching: true },
  ]);
  expect(after.review.facts[0].source_turn_id).not.toBe(travel.source_turn_id);
  // A random fact ID can contain the digits of the test year. Require
  // exactly the allowed projection, including no dates or source fields.
  expect(await a.get("me/profile/audience")).toEqual({
    profile_revision: after.profile_revision,
    matching: [
      {
        id: travel.fact_id,
        label: "Travel limit",
        value: "20 minutes",
        strength: "requirement",
      },
    ],
    wording: [],
    photos: [],
    private_details: [],
    community: null,
  });
  await advance(88 * day - 1);
  const preview = await a.post("me/edits/preview", {
    expected_profile_revision: after.profile_revision,
    text: "I can travel 30 minutes.",
  });
  await advance(1);
  await expect(
    a.post(`me/edits/${preview.edit_id}/confirm`, {
      expected_profile_revision: after.profile_revision,
      fact_ids: [travel.fact_id],
    }),
  ).rejects.toMatchObject({ code: "STALE" });
  expect((await a.get("me/profile")).review.facts).toEqual([]);
});

test("M9 a new answer before the expiry sweep starts without a prior requirement, identity or grants", async () => {
  const { a, travel, confirmed } = await answer();
  await advance(89 * day);
  const preview = await a.post("me/edits/preview", {
    expected_profile_revision: confirmed.profile_revision,
    text: "I can travel 30 minutes.",
  });
  const [change] = preview.changes;
  expect(change.before).toBeNull();
  expect(change.fact_id).not.toBe(travel.fact_id);
  const after = await a.post(`me/edits/${preview.edit_id}/confirm`, {
    expected_profile_revision: confirmed.profile_revision,
    fact_ids: [change.fact_id],
  });
  expect(after.review.facts).toMatchObject([
    {
      fact_id: change.fact_id,
      value: "30 minutes",
      strength: "preference",
      use_for_matching: false,
      share_allowed: false,
      source_saved_at: atDay(90),
      source_expires_at: atDay(180),
      confirmed_at: atDay(90),
    },
  ]);
  expect(
    (
      await pool.query(
        "SELECT FROM permissions WHERE member_id=$1 AND subject=$2 AND allowed",
        [a.owner, travel.fact_id],
      )
    ).rowCount,
  ).toBe(0);
  await expect(
    a.post("me/profile/confirm", {
      expected_profile_revision: after.profile_revision,
      facts: [
        {
          fact_id: travel.fact_id,
          strength: "requirement",
          use_for_matching: true,
          share_allowed: false,
        },
      ],
    }),
  ).rejects.toMatchObject({ status: 404 });
});

test("M9 forgetting a correction also retires expired grants from its earlier mixed answer", async () => {
  const { a, running, travel, confirmed } = await answer();
  const preview = await a.post("me/edits/preview", {
    expected_profile_revision: confirmed.profile_revision,
    text: "I run on Sundays.",
  });
  const corrected = await a.post(`me/edits/${preview.edit_id}/confirm`, {
    expected_profile_revision: confirmed.profile_revision,
    fact_ids: [running.fact_id],
  });
  await advance(89 * day);
  expect((await a.get("me/profile")).review.facts).toMatchObject([
    { value: "Sunday" },
  ]);
  const remaining = await a.post("me/profile/forget", {
    expected_profile_revision: corrected.profile_revision,
    fact_id: running.fact_id,
  });
  expect(remaining.review.facts).toEqual([]);
  expect(
    (
      await pool.query(
        "SELECT FROM permissions WHERE member_id=$1 AND subject=$2 AND allowed",
        [a.owner, travel.fact_id],
      )
    ).rowCount,
  ).toBe(0);
});
