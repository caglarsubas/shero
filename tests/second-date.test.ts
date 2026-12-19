import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { connect } from "./connect";
import { advance, apiFor, reset } from "./helpers";

beforeEach(async () => reset());

const first = { action: "attendance", attendance: "yes", met_on: "2027-02-08" };
const second = {
  action: "second",
  second_attendance: "yes",
  second_met_on: "2027-02-09",
};

test("M7 a second meeting needs its own later DC day and an explicit first meeting", async () => {
  const { a, id } = await connect();
  const path = `connections/${id}/outcomes` as const;
  await expect(
    a.post(path, { ...second, expected_revision: 0 }),
  ).rejects.toMatchObject({ code: "STALE" });
  const { revision } = await a.post(path, { ...first, expected_revision: 0 });
  // 14 hours after Feb 8 10 am DC is the next local midnight.
  await advance(14 * 3600 - 1);
  for (const invalid of [
    {},
    { second_met_on: "2027-02-07" },
    { second_met_on: first.met_on },
    { second_met_on: "2027-02-30" },
    { second_met_on: undefined },
    { second_attendance: "no" },
    { second_attendance: "skip" },
    { again: "yes" },
  ]) {
    await expect(
      a.post(path, { ...second, ...invalid, expected_revision: revision }),
    ).rejects.toMatchObject({ status: 422 });
  }
  await advance(1);
  expect(
    await a.post(path, { ...second, expected_revision: revision }),
  ).toMatchObject({
    second_attendance: "yes",
    second_met_on: second.second_met_on,
    again: null,
  });
});

test("M7 second date answers are private, independent of interest and never change plans or matching", async () => {
  const { a, d, id } = await connect();
  const path = `connections/${id}/outcomes` as const;
  await a.post(path, { ...first, expected_revision: 0 });
  const interest = await a.post(path, {
    action: "feedback",
    again: "yes",
    expected_revision: 1,
  });
  expect(interest.second_attendance).toBeNull();
  await advance(86400);
  const peer = await d.get(path);
  const profile = await a.get("me/profile");
  let revision = interest.revision;
  for (const answer of ["no", "not_yet", "skip"]) {
    const updated = await a.post(path, {
      action: "second",
      second_attendance: answer,
      expected_revision: revision,
    });
    expect(updated).toMatchObject({
      second_attendance: answer,
      second_met_on: null,
      again: "yes",
    });
    revision = updated.revision;
  }
  const key = crypto.randomUUID();
  const input = { ...second, expected_revision: revision };
  const [saved, retry] = await Promise.all([
    a.post(path, input, key),
    a.post(path, input, key),
  ]);
  expect(retry).toEqual(saved);
  expect(saved.revision).toBe(revision + 1);
  await expect(
    a.post(path, { ...input, second_met_on: first.met_on }, key),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    a.post(path, { action: "forget_second", expected_revision: revision }),
  ).rejects.toMatchObject({ code: "STALE" });
  expect(
    await a.post(path, {
      action: "feedback",
      again: "unsure",
      expected_revision: saved.revision,
    }),
  ).toMatchObject({
    second_attendance: "yes",
    second_met_on: second.second_met_on,
  });
  expect(await d.get(path)).toEqual(peer);
  expect(await a.get("me/profile")).toEqual(profile);
  for (const actor of ["support", "reviewer", "safety", "B"])
    await expect(apiFor(actor).get(path)).rejects.toMatchObject({
      status: actor === "B" ? 404 : 403,
    });
  for (const table of ["plans", "messages"])
    expect((await pool.query(`SELECT 1 FROM ${table}`)).rowCount).toBe(0);
  const forgotten = await a.post(path, {
    action: "forget_second",
    expected_revision: saved.revision + 1,
  });
  expect(forgotten).toMatchObject({
    again: "unsure",
    met_on: first.met_on,
    second_attendance: null,
    second_met_on: null,
  });
  expect(await a.post(path, input, key)).toEqual(forgotten);
});

test("M7 corrections, processing withdrawal and deletion clear only the reporting member’s second date", async () => {
  const { a, d, id } = await connect();
  const path = `connections/${id}/outcomes` as const;
  await advance(86400);
  await d.post("blocks", { actor: "A", blocked: true });
  for (const api of [a, d]) {
    await api.post(path, { ...first, expected_revision: 0 });
    await api.post(path, { ...second, expected_revision: 1 });
  }
  const peer = await d.get(path);
  const corrected = await a.post(path, {
    ...first,
    met_on: second.second_met_on,
    expected_revision: 2,
  });
  expect(corrected).toMatchObject({
    second_attendance: null,
    second_met_on: null,
  });
  await a.post(path, { ...first, expected_revision: corrected.revision });
  await a.post(path, { ...second, expected_revision: corrected.revision + 1 });
  await a.post("me/consents", { processing: false });
  await expect(a.get(path)).rejects.toMatchObject({ status: 403 });
  const result = await pool.query(
    "SELECT second_attendance,second_met_on,second_answered_at FROM outcomes WHERE member_id=$1",
    [a.owner],
  );
  expect(result.rows).toEqual([
    { second_attendance: null, second_met_on: null, second_answered_at: null },
  ]);
  expect(await d.get(path)).toEqual(peer);
  await d.delete("me", { confirm: true });
  expect(
    (await pool.query("SELECT 1 FROM outcomes WHERE member_id=$1", [d.owner]))
      .rowCount,
  ).toBe(0);
});
