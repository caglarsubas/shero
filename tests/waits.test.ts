import { beforeEach, expect, test } from "vitest";
import { pool, transaction } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import { advance, apiFor, reset } from "./helpers";

const day = 86400;
const ready = { intent_current: true, can_meet: true };
const j = apiFor("J");
const staff = apiFor("reviewer");
const support = apiFor("support");

beforeEach(async () => reset());

async function due() {
  await advance(14 * day);
  await j.post("me/readiness", ready);
  const { wait_review: review } = await staff.get("reviews/waits/j");
  if (!review) throw Error("Missing the due wait");
  return {
    actor: "J",
    revision: review.revision,
    reviewed: true,
    next_day: review.days_available[0],
  };
}

test("M7 a reviewer can commit a DC follow-up, without a proposal, a new wait or automatic renewal", async () => {
  await advance(14 * day - 1);
  await j.post("me/readiness", ready);
  await expect(staff.get("reviews/waits/j")).rejects.toMatchObject({
    status: 409,
  });
  await advance(1);
  const detail = await staff.get("reviews/waits/j");
  const review = detail.wait_review;
  expect(review?.days_available[0]).toBe("2027-02-23");
  expect(JSON.stringify(detail)).not.toMatch(
    /member_id|00000000-|Saturday|minutes|committed|profile_revision/,
  );
  const record = {
    actor: "J",
    revision: review?.revision,
    reviewed: true,
    next_day: "2027-02-23",
  };
  const result = await staff.post("reviews/waits", record, "one");
  expect(result).toEqual({ waits: [] });
  expect(await staff.post("reviews/waits", record, "one")).toEqual(result);
  expect((await support.get("operations/metrics")).escalations).toBe(0);
  const home = await j.get("me/home");
  expect(home).toMatchObject({
    search: "looking",
    escalated: false,
    wait_reviewed_at: "2027-02-22T15:00:00.000Z",
    next_review_at: "2027-02-23T05:00:00.000Z",
    readiness_expires_at: "2027-03-01T14:59:59.000Z",
    introduction: { proposal: null, requests: [] },
  });
  expect(JSON.stringify(home)).not.toMatch(
    /wait_revision|reviewer_id|wait_reviewer/,
  );
  await advance(14 * 3600);
  expect((await staff.get("reviews")).waits).toEqual([
    { actor: "J", days: 14 },
  ]);
  expect(await j.get("me/home")).toMatchObject({
    next_review_at: null,
    escalated: true,
  });
  await expect(staff.post("reviews/waits", record)).rejects.toMatchObject({
    status: 409,
  });
  await advance(7 * day - 14 * 3600 - 1);
  expect(await j.get("me/home")).toMatchObject({
    search: "reconfirm",
    escalated: false,
  });
  expect((await staff.get("reviews")).waits).toEqual([]);
  expect(
    (await pool.query("SELECT count(*)::int n FROM first_ready")).rows[0].n,
  ).toBe(1);
  expect((await pool.query("SELECT * FROM member_slots")).rowCount).toBe(0);
});

test("M7 an unscheduled check has no invented date, survives renewal and returns for personal review after a week", async () => {
  const record = { ...(await due()), next_day: null };
  const attempts = await Promise.allSettled([
    staff.post("reviews/waits", record),
    staff.post("reviews/waits", record),
  ]);
  expect(attempts.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(attempts.find((r) => r.status === "rejected")).toMatchObject({
    reason: { status: 409 },
  });
  expect(await j.get("me/home")).toMatchObject({
    next_review_at: null,
    escalated: false,
    wait_reviewed_at: "2027-02-22T15:00:00.000Z",
  });
  await advance(6 * day);
  await j.post("me/readiness", ready);
  expect((await staff.get("reviews")).waits).toEqual([]);
  await advance(day);
  expect((await staff.get("reviews")).waits).toEqual([
    { actor: "J", days: 21 },
  ]);
  await j.delete("me", { confirm: true });
  expect((await staff.get("reviews")).waits).toEqual([]);
  expect(
    (await pool.query("SELECT 1 FROM readiness WHERE member_id=$1", [j.owner]))
      .rowCount,
  ).toBe(0);
});

test("M7 a wait cannot be signed by another role, backdated or recorded from a stale or paused screen", async () => {
  const record = await due();
  for (const actor of ["A", "J", "support", "organizer", "safety"]) {
    await expect(apiFor(actor).get("reviews/waits/j")).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      apiFor(actor).post("reviews/waits", record),
    ).rejects.toMatchObject({ status: 403 });
  }
  for (const invalid of [
    { ...record, notes: "do not store" },
    { ...record, reviewed: false },
    { ...record, next_day: "2027-02-29" },
  ])
    await expect(staff.post("reviews/waits", invalid)).rejects.toMatchObject({
      status: 422,
    });
  for (const next_day of ["2027-02-22", "2027-03-02"])
    await expect(
      staff.post("reviews/waits", { ...record, next_day }),
    ).rejects.toMatchObject({ status: 409 });
  await j.post("me/pause", {});
  await expect(staff.post("reviews/waits", record)).rejects.toMatchObject({
    status: 409,
  });
  await j.post("me/resume", {});
  await j.post("me/readiness", ready);
  await expect(staff.post("reviews/waits", record)).rejects.toMatchObject({
    status: 409,
  });
  expect(await j.get("me/home")).toMatchObject({
    wait_reviewed_at: null,
    escalated: true,
  });
  await expect(
    transaction(async (db) => {
      await db.query("SET LOCAL ROLE shero_wait_reader");
      await db.query("SELECT * FROM readiness");
    }),
  ).rejects.toMatchObject({ code: "42501" });
});

test("M7 loss of staffing blocks an appointment and a stop hides future commitments", async () => {
  const record = await due();
  await pool.query("UPDATE review_batches SET enabled=false");
  await expect(staff.post("reviews/waits", record)).rejects.toMatchObject({
    status: 409,
  });
  await pool.query("UPDATE review_batches SET enabled=true");
  await staff.post("reviews/waits", record);
  await support.post("operations", { action: "stop", expected_revision: 0 });
  expect(await j.get("me/home")).toMatchObject({
    service_open: false,
    next_review_at: null,
  });
  await j.post("me/pause", {});
  await j.post("me/resume", {});
  expect(await j.post("me/readiness", ready)).toMatchObject({
    wait_reviewed_at: null,
    next_review_at: null,
  });
});

test("M7 a reviewed wait never changes the pool or releases an introduction", async () => {
  await seedPool();
  await advance(14 * day);
  for (const actor of "ABCDEFG")
    await apiFor(actor).post("me/readiness", ready);
  const before = await staff.get("reviews");
  const { wait_review: review } = await staff.get("reviews/waits/g");
  const after = await staff.post("reviews/waits", {
    actor: "G",
    revision: review?.revision,
    reviewed: true,
    next_day: null,
  });
  expect(after.pool).toEqual(before.pool);
  expect(after.waits).toHaveLength(before.waits.length - 1);
  expect(after.waits.some((w) => w.actor === "G")).toBe(false);
  expect((await apiFor("G").get("me/home")).next_review_at).toBeNull();
});

for (const purpose of ["photo_sharing", "matching"] as const) {
  test(`M7 a stale ${purpose} grant ends eligibility on Home and in the staff queue`, async () => {
    const record = await due();
    const result = await pool.query(
      "UPDATE permissions SET decided_at=decided_at-interval '1 second' WHERE member_id=$1 AND purpose=$2 AND allowed",
      [j.owner, purpose],
    );
    expect(result.rowCount).toBeGreaterThan(0);
    if (purpose === "photo_sharing") {
      expect((await j.get("me/photos")).checks.shared_photo).toBe(false);
      expect((await j.get("me/profile/audience")).photos).toEqual([]);
    }
    expect((await j.get("me/home")).gate?.eligible).toBe(false);
    expect((await staff.get("reviews")).waits).toEqual([]);
    await expect(staff.post("reviews/waits", record)).rejects.toMatchObject({
      code: "STALE",
    });
    expect((await support.get("operations/metrics")).escalations).toBe(0);
  });
}
