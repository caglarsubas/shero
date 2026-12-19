import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { dispatchContact } from "../packages/db/contact";
import { connect } from "./connect";
import { advance, apiFor, reset } from "./helpers";

beforeEach(async () => reset());

function required<T>(row: T | null) {
  if (!row) throw Error("MISSING_PAUSE");
  return row;
}
const j = apiFor("J");
const path = "me/pause/choices";
const ready = { intent_current: true, can_meet: true };
const choices = (
  expected_revision: string,
  seeing_someone = true,
  check_in = true,
) => ({ expected_revision, seeing_someone, check_in });

test("M8 a private pause leaves the other member, safety access and chat alone, then requires fresh readiness", async () => {
  const { a, d, id } = await connect();
  const peer = await d.get("me/home");
  const paused = await a.post("me/pause", {});
  expect(paused.pause_choices).toMatchObject({
    seeing_someone: false,
    check_in: null,
  });
  const input = choices(required(paused.pause_choices).revision);
  const saved = await a.post(path, input);
  expect(saved.pause_choices).toMatchObject({
    seeing_someone: true,
    check_in: { day: "2027-05-08", due: false },
  });
  expect(await d.get("me/home")).toEqual(peer);
  expect((await a.get("me/controls")).inbox).toEqual([]);
  expect(await a.get("me/profile")).not.toHaveProperty("pause_choices");
  expect(await a.post("safety/reports", { category: "scam" })).toHaveProperty(
    "id",
  );
  await a.post(`connections/${id}/messages`, { text: "See you soon!" });
  await dispatchContact();
  expect((await d.get(`connections/${id}/messages`)).messages).toHaveLength(1);
  await expect(a.post("me/readiness", ready)).rejects.toMatchObject({
    status: 403,
  });
  const resumed = await a.post("me/resume", {
    expected_revision: required(saved.pause_choices).revision,
  });
  expect(resumed).toMatchObject({ pause_choices: null, search: "reconfirm" });
  await expect(a.post("me/readiness", ready)).rejects.toMatchObject({
    status: 403,
  });
  await a.post(`connections/${id}/close`, {});
  expect((await a.get("me/home")).search).toBe("reconfirm");
  expect((await a.post("me/readiness", ready)).search).toBe("looking");
});

test("M8 the private Home prompt uses DC calendar dates and expires after seven days without contact or reactivation", async () => {
  const pause = required((await j.post("me/pause", {})).pause_choices);
  const receipt = await j.post(path, choices(pause.revision, false));
  expect(receipt.pause_choices).toMatchObject({
    seeing_someone: false,
    check_in: { day: "2027-05-08", due: false },
  });
  await advance(
    (Date.parse("2027-05-08T04:00:00Z") - Date.parse("2027-02-08T15:00:00Z")) /
      1000 -
      1,
  );
  expect((await j.get("me/home")).pause_choices).toEqual(receipt.pause_choices);
  await advance(1);
  const due = required((await j.get("me/home")).pause_choices);
  expect(due.check_in).toEqual({ day: "2027-05-08", due: true });
  await advance(7 * 86400 - 1);
  expect((await j.get("me/home")).pause_choices).toEqual(due);
  await advance(1);
  expect(await j.get("me/home")).toMatchObject({
    search: "paused",
    pause_choices: { check_in: null, seeing_someone: false },
  });
  await expect(j.post(path, choices(due.revision))).rejects.toMatchObject({
    code: "STALE",
  });
  expect((await j.get("me/controls")).inbox).toEqual([]);
  expect((await j.get("me/setup")).alerts).toBe(false);
});

test("M8 private choices need a current owner revision and cannot be restored by a retry or stale tab", async () => {
  const pause = required((await j.post("me/pause", {})).pause_choices);
  const input = choices(pause.revision);
  for (const actor of ["support", "reviewer", "organizer", "safety", "A"]) {
    await expect(apiFor(actor).post(path, input)).rejects.toMatchObject({
      status: 403,
    });
  }
  await expect(j.post(path, { ...input, partner: "D" })).rejects.toMatchObject({
    status: 422,
  });
  const key = crypto.randomUUID();
  const [left, right] = await Promise.all([
    j.post(path, input, key),
    j.post(path, input, key),
  ]);
  const saved = required(left.pause_choices);
  expect(saved).toEqual(right.pause_choices);
  await expect(j.post(path, input)).rejects.toMatchObject({ code: "STALE" });
  await expect(
    j.post("me/resume", { expected_revision: pause.revision }),
  ).rejects.toMatchObject({ code: "STALE" });
  await expect(j.post("me/resume", {})).rejects.toMatchObject({
    code: "STALE",
  });
  const off = required(
    (await j.post(path, choices(saved.revision, true, false))).pause_choices,
  );
  expect(off).toMatchObject({ seeing_someone: true, check_in: null });
  expect((await j.post(path, input, key)).pause_choices).toEqual(off);
  await j.post("me/resume", { expected_revision: off.revision });
  expect((await j.post("me/pause", {})).pause_choices).toMatchObject({
    seeing_someone: false,
    check_in: null,
  });
  await expect(j.post(path, choices(off.revision))).rejects.toMatchObject({
    code: "STALE",
  });
});

test("M8 a stale check-in grant suppresses the prompt even on the scheduled day", async () => {
  const pause = required((await j.post("me/pause", {})).pause_choices);
  const updated = await j.post(path, choices(pause.revision, true, true));
  await advance(89 * 86400);
  expect((await j.get("me/home")).pause_choices?.check_in?.due).toBe(true);
  await pool.query(
    `UPDATE permissions SET decided_at=decided_at - interval '1 second' WHERE member_id=$1 AND purpose='pause_check_in'`,
    [j.owner],
  );
  expect((await j.get("me/home")).pause_choices).toMatchObject({
    seeing_someone: true,
    check_in: null,
  });
  await expect(
    j.post(path, choices(required(updated.pause_choices).revision)),
  ).rejects.toMatchObject({ code: "STALE" });
});

test("M8 withdrawing processing or deleting the account clears private pause choices and invalidates previous permissions", async () => {
  const pause = required((await j.post("me/pause", {})).pause_choices);
  await j.post(path, choices(pause.revision));
  await j.post("me/consents", { processing: false });
  expect((await j.get("me/home")).pause_choices).toBeNull();
  await expect(j.post(path, choices(pause.revision))).rejects.toMatchObject({
    status: 403,
  });
  await j.post("me/consents", { processing: true });
  const next = required((await j.get("me/home")).pause_choices);
  expect(next).toMatchObject({ seeing_someone: false, check_in: null });
  await j.post(path, choices(next.revision));
  await j.delete("me", { confirm: true });
  expect(
    (
      await pool.query("SELECT FROM private_pauses WHERE member_id=$1", [
        j.owner,
      ])
    ).rowCount,
  ).toBe(0);
});
