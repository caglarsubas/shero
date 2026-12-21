import { beforeEach, test, expect } from "vitest";
import { pool } from "../packages/db/core";
import { apiFor, reset } from "./helpers";

beforeEach(async () => reset());
const m = apiFor("A"),
  support = apiFor("support"),
  safety = apiFor("safety");
test("FG-01 unfamiliar sign-in reports are private, category-only and safe to retry", async () => {
  const report = { category: "unfamiliar_sign_in" };
  await expect(
    m.post("safety/reports", { ...report, contact: "private" }),
  ).rejects.toMatchObject({ status: 422 });
  const first = await m.post("safety/reports", report, "sign-in-receipt");
  expect(await m.post("safety/reports", report, "sign-in-receipt")).toEqual(
    first,
  );
  const path = `safety/cases/${first.id}` as const;
  await expect(support.get(path)).rejects.toMatchObject({ status: 403 });
  await expect(apiFor("backup").get(path)).rejects.toMatchObject({
    status: 404,
  });
  expect(await safety.get(path)).toMatchObject({ ...report, messages: [] });
  expect((await safety.get("operations")).tasks).toHaveLength(1);
});
test("FG-01 a support review can acknowledge a lost contact, never assign an identity", async () => {
  const route = "operations/recovery";
  await expect(m.get(route)).rejects.toMatchObject({ status: 403 });
  await expect(safety.get(route)).rejects.toMatchObject({ status: 403 });
  expect(await support.get(route)).toEqual({ requests: [] });
  const {
    rows: [r],
  } = await pool.query(
    "INSERT INTO recovery_reviews(member_id,requested_at) VALUES($1,ops_now()) RETURNING id,requested_at",
    [m.owner],
  );
  expect(await support.get(route)).toEqual({
    requests: [{ id: r.id, requested_at: r.requested_at.toISOString() }],
  });
  const cmd = { id: r.id };
  await expect(
    support.post(route, { ...cmd, grant: true }),
  ).rejects.toMatchObject({ status: 422 });
  await expect(m.post(route, cmd)).rejects.toMatchObject({ status: 403 });
  for (let n = 0; n < 2; n++)
    expect(await support.post(route, cmd, "review-contact")).toEqual({
      requests: [],
    });
  await expect(support.post(route, cmd)).rejects.toMatchObject({ status: 409 });
  expect(
    (
      await pool.query(
        "SELECT reviewer_id FROM recovery_reviews WHERE reviewed_at IS NOT NULL",
      )
    ).rows,
  ).toEqual([{ reviewer_id: support.owner }]);
  expect(
    (await pool.query("SELECT FROM sessions WHERE member_id=$1", [m.owner]))
      .rowCount,
  ).toBe(0);
});
