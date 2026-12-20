import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { offered } from "./connect";
import { advance, apiFor, member, reset } from "./helpers";

beforeEach(async () => reset());
const path = "me/profile/matching";
async function finished(
  actor = "A",
  goal = "I want a committed relationship.",
) {
  const a = await member(actor, false);
  const interview = await a.post("interviews", {});
  const turn = await a.post(`interviews/${interview.id}/turns`, {
    client_turn_id: crypto.randomUUID(),
    mode: "text",
    text: `${goal} I can meet on weeknights. I can travel 20 minutes. I run on Saturdays. Keep ROUTE-X private.`,
  });
  await a.post(`interviews/${interview.id}/finish`, {
    expected_interview_revision: turn.revision,
    request_private_report: false,
  });
  const profile = await a.get("me/profile");
  const [intent, time, travel, running, route] = profile.review.facts;
  expect(profile.review.facts.map((f) => f.field)).toEqual([
    "relationship_intent",
    "availability",
    "travel_limit",
    "running_day",
    "route",
  ]);
  return { a, profile, intent, time, travel, running, route };
}

test("M10 confirm selected essentials once without renewing disclosure, evidence or readiness", async () => {
  const { a, profile, intent, time, travel } = await finished();
  const wording = "I’m looking for a committed relationship.";
  const shared = await a.post("me/profile/confirm", {
    expected_profile_revision: profile.profile_revision,
    facts: [
      {
        fact_id: intent.fact_id,
        strength: "requirement",
        use_for_matching: false,
        share_allowed: true,
        approved_wording: wording,
      },
    ],
  });
  await advance(86400);
  const request = {
    expected_profile_revision: shared.profile_revision,
    changes: [intent, time].map((f) => ({ fact_id: f.fact_id, allowed: true })),
  };
  const key = crypto.randomUUID();
  const [first, replay] = await Promise.all([
    a.post(path, request, key),
    a.post(path, request, key),
  ]);
  expect(first).toEqual(replay);
  expect(first.profile_revision).toBe(shared.profile_revision + 1);
  expect(first.review.facts[0]).toEqual({
    ...shared.review.facts[0],
    use_for_matching: true,
  });
  expect(first.review.facts[1]).toMatchObject({
    confirmed: true,
    use_for_matching: true,
    share_allowed: false,
    source_expires_at: time.source_expires_at,
  });
  expect(first.review.facts[2]).toEqual(travel);
  const after = await a.get("me/profile/audience");
  expect(after.wording.map((x) => x.text)).toEqual([wording]);
  expect(after.matching.map((x) => x.value)).toEqual([
    intent.value,
    time.value,
  ]);
  expect(
    (
      await pool.query(
        "SELECT purpose FROM consent_events WHERE member_id=$1 AND decided_at > $2 ORDER BY subject",
        [a.owner, shared.review.facts[0].confirmed_at],
      )
    ).rows,
  ).toEqual([{ purpose: "matching" }, { purpose: "matching" }]);
  await expect(a.post(path, request)).rejects.toMatchObject({ code: "STALE" });
  const off = await a.post(path, {
    expected_profile_revision: first.profile_revision,
    changes: [{ fact_id: intent.fact_id, allowed: false }],
  });
  expect(off.review.facts[0]).toEqual(shared.review.facts[0]);
  expect(off.review.portrait).toEqual([wording]);
  expect((await a.get("me/home")).search).toBe("setup");
  expect(await a.countRuns()).toBe(0);
});

test("M10 an invalid, private, expired or foreign item rejects the entire matching change", async () => {
  const { a, profile, intent, time, running, route } = await finished(
    "A",
    "I no longer want a committed relationship.",
  );
  const b = await finished("B");
  const allow = (fact_id: string) => ({ fact_id, allowed: true });
  const request = (second: object) =>
    a.post(path, {
      expected_profile_revision: profile.profile_revision,
      changes: [allow(time.fact_id), second],
    });
  for (const [item, code] of [
    [intent, "UNRESOLVED"],
    [running, "UNRESOLVED"],
    [route, "UNRESOLVED"],
    [b.time, "NOT_FOUND"],
    [time, "DUPLICATE_FACT"],
  ] as const) {
    await expect(request(allow(item.fact_id))).rejects.toMatchObject({ code });
    expect(await a.get("me/profile")).toEqual(profile);
  }
  await expect(
    request({ ...allow(b.time.fact_id), share_allowed: true }),
  ).rejects.toMatchObject({ code: "INVALID_FIELDS" });
  await advance(90 * 86400);
  await expect(request(allow(intent.fact_id))).rejects.toMatchObject({
    status: 404,
  });
  expect((await a.get("me/profile")).review.facts).toHaveLength(0);
  expect(
    (
      await pool.query(
        "SELECT 1 FROM consent_events WHERE member_id=$1 AND purpose='matching' AND allowed",
        [a.owner],
      )
    ).rowCount,
  ).toBe(0);
});

test("M10 turning matching off closes a pending offer and restoring it cannot restart search", async () => {
  const { a, d } = await offered();
  const profile = await a.get("me/profile");
  const fact_id = profile.review.facts.find(
    (f) => f.field === "availability",
  )?.fact_id;
  const set = (allowed: boolean, expected_profile_revision: number) =>
    a.post(path, {
      expected_profile_revision,
      changes: [{ fact_id, allowed }],
    });
  const off = await set(false, profile.profile_revision);
  expect((await d.get("me/introductions")).proposal).toMatchObject({
    state: "closed",
    card: null,
    own_card: null,
  });
  expect((await a.get("me/home")).readiness_expires_at).toBeNull();
  expect(off.review.portrait).toEqual(profile.review.portrait);
  await set(true, off.profile_revision);
  expect((await a.get("me/home")).search).toBe("setup");
  await expect(apiFor("reviewer").post(path, {})).rejects.toMatchObject({
    status: 403,
  });
});
