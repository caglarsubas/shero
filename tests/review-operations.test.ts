import { beforeEach, expect, test } from "vitest";
import { type Api, advance, apiFor, reset } from "./helpers";
import { pool } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import { dispatchProposal } from "../packages/db/proposals";

const reviewer = apiFor("reviewer");
const nextReviewer = apiFor("reviewer2");
const support = apiFor("support");
const admin = "operations/admin";

async function assign(actor: "reviewer" | "reviewer2") {
  const { revision, settings } = await support.get(admin);
  return support.post(admin, {
    ...settings,
    action: "settings",
    expected_revision: revision,
    reviewer: actor,
  });
}

async function access(hours: number) {
  const { revision } = await support.get(admin);
  return support.post(admin, {
    action: "access",
    expected_revision: revision,
    actor: "reviewer",
    hours,
  });
}
beforeEach(async () => {
  await reset();
  await seedPool();
});

async function pair(key = "AD", owner = reviewer) {
  const result = (await owner.get("reviews")).pool?.options.find(
    (x) => x.members.join("") === key,
  );
  if (!result) throw Error("MISSING_PAIR");
  return result;
}

async function request(key = "AD") {
  const { members, expected_revisions } = await pair(key);
  await reviewer.post("reviews", { members, expected_revisions });
}

async function confirm(key = "AD") {
  for (const actor of key) {
    const user = apiFor(actor);
    const [req] = (await user.get("me/introductions")).requests;
    await user.post(`reviews/${req.id}/intent`, { current: true });
  }
}

async function decision(key = "AD", owner: Api = reviewer) {
  const { review, expected_revisions } = await pair(key, owner);
  if (!review) throw Error("MISSING_REVIEW");
  const payload = { expected_revisions, review_version: review.review_version };
  return {
    ...review,
    hold: () =>
      owner.post(`reviews/${review.id}/hold`, {
        ...payload,
        reason: "clarify",
      }),
    resolve: (staff = owner, token?: string) =>
      staff.post(
        `reviews/${review.id}/resolve`,
        { ...payload, expired: review.expired },
        token,
      ),
    approve: () => owner.post(`reviews/${review.id}/approve`, payload),
  };
}

test("FG-18 a hold cannot be bypassed. Explicit resolution keeps the deadline and asks for both intents again", async () => {
  await request();
  await confirm();
  const original = await decision();
  await original.hold();
  await expect(request()).rejects.toMatchObject({ code: "STALE_REVIEW" });
  const held = await decision();
  expect(held.hold_reason).toBe("clarify");
  await expect(held.resolve(apiFor("support"))).rejects.toMatchObject({
    status: 403,
  });
  await advance(3600);
  await held.resolve(reviewer, "resolve-twice");
  await held.resolve(reviewer, "resolve-twice");
  await expect(held.resolve()).rejects.toMatchObject({ code: "STALE_REVIEW" });
  const next = await decision();
  expect(next).toMatchObject({
    confirmed: 0,
    expires_at: original.expires_at,
    state: "waiting",
  });
  expect(next.id).not.toBe(original.id);
  expect(
    (
      await pool.query(
        "SELECT held_review_id,replacement_id,reviewer_id,held_version FROM review_hold_resolutions",
      )
    ).rows,
  ).toEqual([
    {
      held_review_id: original.id,
      replacement_id: next.id,
      reviewer_id: reviewer.owner,
      held_version: held.review_version,
    },
  ]);
  await expect(next.approve()).rejects.toMatchObject({
    code: "INTENT_REQUIRED",
  });
  await confirm();
  await (await decision()).approve();
  expect(
    (await pool.query("SELECT count(*)::int n FROM proposals")).rows,
  ).toEqual([{ n: 1 }]);
});

test("FG-18 expiry cannot silently clear a hold or extend its original consent window", async () => {
  await request();
  await (await decision()).hold();
  const before = await decision();
  await advance(86400);
  await expect(before.resolve()).rejects.toMatchObject({
    code: "STALE_REVIEW",
  });
  await expect(request()).rejects.toMatchObject({ code: "STALE_REVIEW" });
  const expired = await decision();
  expect(expired).toMatchObject({
    expired: true,
    expires_at: before.expires_at,
  });
  await expired.resolve();
  expect((await pair()).review).toBeNull();
  expect(
    (await pool.query("SELECT replacement_id FROM review_hold_resolutions"))
      .rows,
  ).toEqual([{ replacement_id: null }]);
  for (const actor of ["A", "D"])
    expect((await apiFor(actor).get("me/introductions")).requests).toEqual([]);
  await request();
  expect((await decision()).expires_at).not.toBe(before.expires_at);
});

test.each(["block", "matching", "stop"])(
  "FG-18 resolution cannot bypass %s",
  async (change) => {
    await request();
    await (await decision()).hold();
    const held = await decision();
    const a = apiFor("A");
    if (change === "block")
      await a.post("blocks", { actor: "D", blocked: true });
    else if (change === "matching") {
      const { review } = await a.get("me/profile");
      const fact_id = review.facts.find(
        (f) => f.field === "relationship_intent",
      )?.fact_id;
      await a.post("me/permissions/revoke", { fact_id, purpose: "matching" });
    } else
      await support.post("operations", {
        action: "stop",
        expected_revision: (await support.get("operations")).revision,
      });
    await expect(held.resolve()).rejects.toMatchObject({
      code: change === "stop" ? "SERVICE_PAUSED" : "STALE_REVIEW",
    });
    expect(
      (await pool.query("SELECT FROM review_hold_resolutions")).rowCount,
    ).toBe(0);
    expect((await pool.query("SELECT state FROM pair_reviews")).rows).toEqual([
      { state: "held" },
    ]);
  },
);

test("FG-18 only the current assigned reviewer can read a hold and resolve it with the updated version", async () => {
  await request();
  await (await decision()).hold();
  const held = await decision();
  await expect(nextReviewer.get("reviews")).rejects.toMatchObject({
    status: 403,
  });
  expect(await assign("reviewer2")).toMatchObject({ assigned: true });
  for (const read of ["reviews", "reviews/waits/j"] as const)
    await expect(reviewer.get(read)).rejects.toMatchObject({ status: 403 });
  await expect(held.resolve()).rejects.toMatchObject({ status: 403 });
  await expect(held.resolve(nextReviewer)).rejects.toMatchObject({
    code: "STALE_REVIEW",
  });
  const fresh = await decision("AD", nextReviewer);
  expect(fresh).toMatchObject({
    id: held.id,
    expires_at: held.expires_at,
    hold_reason: "clarify",
  });
  await fresh.resolve();
  await confirm();
  await (await decision("AD", nextReviewer)).approve();
  expect(
    (await pool.query("SELECT reviewer_id FROM review_hold_resolutions")).rows,
  ).toEqual([{ reviewer_id: nextReviewer.owner }]);
});

test("FG-18 a shorter reviewer grant cannot promise a member a check beyond its expiry", async () => {
  await advance(14 * 86400);
  const j = apiFor("J");
  await j.confirmReadiness();
  const detail = (await reviewer.get("reviews/waits/j")).wait_review;
  await reviewer.post("reviews/waits", {
    actor: "J",
    revision: detail?.revision,
    reviewed: true,
    next_day: detail?.days_available[0],
  });
  expect((await j.get("me/home")).next_review_at).toBeTruthy();
  await access(1);
  expect((await j.get("me/home")).next_review_at).toBeNull();
  await apiFor("G").confirmReadiness();
  const other = (await reviewer.get("reviews/waits/g")).wait_review;
  expect(other?.days_available).toEqual([]);
});

test("FG-18 reviewer reassignment invalidates wait forms even after assigning the first person again", async () => {
  await advance(14 * 86400);
  await apiFor("J").confirmReadiness();
  const { wait_review } = await reviewer.get("reviews/waits/j");
  const record = {
    actor: "J",
    reviewed: true,
    revision: wait_review?.revision,
    next_day: null,
  };
  await assign("reviewer2");
  await expect(reviewer.post("reviews/waits", record)).rejects.toMatchObject({
    status: 403,
  });
  await assign("reviewer");
  await expect(reviewer.post("reviews/waits", record)).rejects.toMatchObject({
    code: "STALE",
  });
});

test.each(["assignment", "expiry", "regrant"])(
  "FG-18 reviewer %s invalidates queued releases before dispatch",
  async (change) => {
    if (change === "expiry") await access(1);
    await request();
    await confirm();
    await (await decision()).approve();
    if (change === "assignment") {
      await assign("reviewer2");
      await assign("reviewer");
    } else {
      if (change === "expiry") await advance(3600);
      else await access(0);
      await expect(reviewer.get("reviews")).rejects.toMatchObject({
        status: 403,
      });
      expect((await support.get(admin)).assigned).toBe(false);
      if (change === "regrant") await access(8);
    }
    while (await dispatchProposal()) {}
    expect((await pool.query("SELECT FROM proposal_deliveries")).rowCount).toBe(
      0,
    );
    expect((await pool.query("SELECT FROM member_slots")).rowCount).toBe(0);
    expect((await pool.query("SELECT state FROM proposals")).rows).toEqual([
      { state: "closed" },
    ]);
  },
);
