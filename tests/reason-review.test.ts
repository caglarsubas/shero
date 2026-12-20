import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import { advance, apiFor, reset } from "./helpers";

const a = apiFor("A");
const path = "me/profile/sharing";
const wording = "I’m looking for a committed relationship";
beforeEach(async () => {
  await reset();
  await seedPool();
  for (const f of (await a.get("me/profile/audience")).wording)
    await a.post("me/permissions/revoke", {
      fact_id: f.id,
      purpose: "sharing",
    });
});
async function grantRequest() {
  const profile = await a.get("me/profile");
  const goal = profile.review.facts.find(
    (f) => f.field === "relationship_intent",
  );
  if (!goal) throw Error("Expected a goal");
  return {
    fact_id: goal.fact_id,
    expected_profile_revision: profile.profile_revision,
    approved_wording: wording,
  };
}

test("M12 only the chosen disclosure changes, once, without renewing evidence or starting search", async () => {
  await a.post("me/pause", {});
  await a.post("me/resume", {});
  const input = await grantRequest();
  const { review } = await a.get("me/profile");
  const before = await a.get("me/profile/audience");
  const facts = review.facts.map((f) =>
    f.fact_id === input.fact_id
      ? { ...f, approved_wording: wording, share_allowed: true }
      : f,
  );
  const initial = await a.get("me/home");
  expect(initial.search).toBe("reconfirm");
  expect(initial.gate?.confirmation?.has_reason_wording).toBe(false);
  await advance(3600);
  const id = crypto.randomUUID();
  const [one, two] = await Promise.all([
    a.post(path, input, id),
    a.post(path, input, id),
  ]);
  expect(two).toEqual(one);
  expect(one.review.facts).toEqual(facts);
  expect(one.profile_revision).toBe(input.expected_profile_revision + 1);
  expect((await a.get("me/home")).search).toBe("reconfirm");
  expect((await a.get("me/home")).gate?.confirmation?.has_reason_wording).toBe(
    true,
  );
  const after = await a.get("me/profile/audience");
  expect(after.matching).toEqual(before.matching);
  expect(after.photos).toEqual(before.photos);
  expect(one.review.portrait).toEqual([wording]);
  expect(
    (
      await pool.query(
        "SELECT subject,purpose,allowed FROM consent_events WHERE member_id=$1 AND decided_at>$2",
        [a.owner, review.facts[0].confirmed_at],
      )
    ).rows,
  ).toEqual([{ subject: input.fact_id, purpose: "sharing", allowed: true }]);
  await expect(a.post(path, input)).rejects.toMatchObject({ code: "STALE" });
  await a.post("me/permissions/revoke", {
    fact_id: input.fact_id,
    purpose: "sharing",
  });
  expect((await a.post(path, input, id)).review.portrait).toEqual([]);
  expect((await a.get("me/home")).gate?.confirmation?.has_reason_wording).toBe(
    false,
  );
});

test("M12 reject modified, unrelated, private, expired and foreign facts and withdrawn matching", async () => {
  const input = await grantRequest();
  const profile = await a.get("me/profile");
  const foreign = (await apiFor("B").get("me/profile")).review.facts[0];
  await expect(
    a.post(path, { ...input, fact_id: foreign.fact_id }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(apiFor("reviewer").post(path, input)).rejects.toMatchObject({
    status: 403,
  });
  await expect(
    a.post(path, { ...input, use_for_matching: true }),
  ).rejects.toMatchObject({ code: "INVALID_FIELDS" });
  for (const f of profile.review.facts.filter(
    (f) => f.fact_id !== input.fact_id,
  )) {
    await expect(
      a.post(path, { ...input, fact_id: f.fact_id }),
    ).rejects.toMatchObject({ code: "UNAPPROVED_WORDING" });
  }
  await expect(
    a.post(path, { ...input, approved_wording: `${wording}.` }),
  ).rejects.toMatchObject({ code: "UNAPPROVED_WORDING" });
  expect(await a.get("me/profile")).toEqual(profile);
  await a.post("me/permissions/revoke", {
    fact_id: input.fact_id,
    purpose: "matching",
  });
  await expect(a.post(path, input)).rejects.toMatchObject({ code: "STALE" });
  const latest = await grantRequest();
  await expect(a.post(path, latest)).rejects.toMatchObject({
    code: "UNAPPROVED_WORDING",
  });
  await advance(90 * 86400);
  await expect(a.post(path, latest)).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  expect((await a.get("me/profile/audience")).wording).toEqual([]);
});
