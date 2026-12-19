import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { advance, apiFor, member, reset } from "./helpers";

beforeEach(async () => reset());

async function summary() {
  const a = await member("A", false);
  const interview = await a.post("interviews", {});
  const turn = await a.post(`interviews/${interview.id}/turns`, {
    client_turn_id: crypto.randomUUID(),
    mode: "text",
    text: "I run on Saturdays. On Sundays I work. I can travel 20 minutes.",
  });
  const saved = await a.post(`interviews/${interview.id}/finish`, {
    expected_interview_revision: turn.revision,
    request_private_report: false,
  });
  const running = saved.review.facts.find((f) => f.field === "running_day");
  if (!running) throw Error("Missing running fixture");
  const profile = await a.post("me/profile/confirm", {
    expected_profile_revision: saved.profile_revision,
    facts: [
      {
        fact_id: running.fact_id,
        share_allowed: true,
        use_for_matching: true,
        approved_wording: "I enjoy weekend runs.",
        strength: "preference",
      },
    ],
  });
  return { a, running, profile };
}

test("M7 stale or missing grants cannot leave a detail shown as approved", async () => {
  const { a, running } = await summary();
  await pool.query(
    `UPDATE permissions SET decided_at=decided_at-interval '1 second'
    WHERE member_id=$1 AND subject=$2 AND purpose='sharing'`,
    [a.owner, running.fact_id],
  );
  await pool.query(
    "DELETE FROM permissions WHERE member_id=$1 AND subject=$2 AND purpose='matching'",
    [a.owner, running.fact_id],
  );
  const { review } = await a.get("me/profile");
  expect(review.portrait).toEqual([]);
  expect(review.matching).toEqual([]);
  expect(review.facts.find((f) => f.fact_id === running.fact_id)).toMatchObject(
    { approved_wording: null, share_allowed: false, use_for_matching: false },
  );
  expect((await a.get("me/profile/audience")).private_details).toHaveLength(3);
});

test("M7 only the owner can inspect current choices and withdraw one use without changing the other", async () => {
  const { a, running, profile } = await summary();
  const path = "me/profile/audience";
  const view = await a.get(path);
  expect(view.wording).toEqual([
    { id: running.fact_id, label: "Running", text: "I enjoy weekend runs." },
  ]);
  expect(view.matching).toEqual([
    {
      id: running.fact_id,
      label: "Running",
      value: "Saturday",
      strength: "preference",
    },
  ]);
  expect(view.private_details.map((f) => f.label)).toHaveLength(2);
  expect(JSON.stringify(view)).not.toMatch(
    /Sundays|20 minutes|source_turn|quote|I run on/,
  );
  for (const role of ["support", "safety", "reviewer", "organizer", "B"])
    await expect(apiFor(role).get(path)).rejects.toMatchObject({ status: 403 });
  await a.post("me/permissions/revoke", {
    fact_id: running.fact_id,
    purpose: "sharing",
    expected_profile_revision: profile.profile_revision,
  });
  expect(await a.get(path)).toMatchObject({
    wording: [],
    matching: view.matching,
  });
  await expect(
    a.post("me/permissions/revoke", {
      fact_id: running.fact_id,
      purpose: "matching",
      expected_profile_revision: profile.profile_revision,
    }),
  ).rejects.toMatchObject({ code: "STALE" });
  expect((await a.get(path)).matching).toEqual(view.matching);
  await advance(366 * 86400);
  expect(await a.get(path)).toMatchObject({
    wording: [],
    matching: [],
    private_details: [],
  });
});

test("M7 a conditional community disclosure and a photo have independent approvals", async () => {
  const { a } = await summary();
  const photo = await a.post("me/photos", {
    action: "add",
    fixture: "park",
    expected_revision: 0,
  });
  await a.post("me/photos", {
    action: "share",
    photo_id: photo.photos[0].id,
    allowed: true,
    expected_revision: photo.revision,
  });
  const joined = await a.post("me/communities", {
    action: "join",
    expected_revision: 0,
  });
  const sharing = await a.post("me/communities", {
    action: "sharing",
    expected_revision: joined.revision,
    allowed: true,
  });
  const view = await a.get("me/profile/audience");
  expect(view.photos).toEqual(["park"]);
  expect(view.community).toEqual({ matching: false, wording: sharing.wording });
  expect(sharing.wording).toBeTruthy();
  await a.post("me/communities", {
    action: "leave",
    expected_revision: sharing.revision,
  });
  expect(await a.get("me/profile/audience")).toMatchObject({
    photos: ["park"],
    community: null,
  });
  await a.post("me/consents", { processing: false });
  await expect(a.get("me/profile/audience")).rejects.toMatchObject({
    status: 403,
  });
});
