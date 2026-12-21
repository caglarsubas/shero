import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { advance, apiFor, reset } from "./helpers";
import type { PrivacyQueue } from "../packages/contracts/privacy-requests";

beforeEach(async () => reset());
const a = apiFor("A"),
  b = apiFor("B"),
  support = apiFor("support");
const queue = "operations/privacy",
  path = "me/privacy/requests";
const form = { kind: "correction", topic: "profile" };
const read = async (actor = a, route = path) =>
  (await actor.get(route)) as unknown as PrivacyQueue;

test("FG-03 requests are owner scoped and duplicate submissions retain the original deadline", async () => {
  await expect(
    a.post(path, { ...form, detail: "private text" }),
  ).rejects.toMatchObject({ status: 422 });
  const saved = await a.post(path, form, "privacy-submit");
  await advance(61);
  expect(await a.post(path, form, "privacy-submit")).toEqual(saved);
  expect(await a.post(path, form)).toEqual(saved);
  const [request] = (await read()).requests;
  expect(request).toMatchObject({
    ...form,
    status: "received",
    revision: 1,
    resolved_at: null,
  });
  expect(Date.parse(request.due_at) - Date.parse(request.requested_at)).toBe(
    7 * 86400000,
  );
  expect(await read(b)).toEqual({ requests: [] });
  for (const actor of [
    a,
    apiFor("reviewer"),
    apiFor("safety"),
    apiFor("organizer"),
  ])
    await expect(actor.get(queue)).rejects.toMatchObject({ status: 403 });
  await expect(support.get(path)).rejects.toMatchObject({ status: 403 });
  expect((await read(support, queue)).requests).toEqual([request]);
  expect(JSON.stringify(request)).not.toContain(a.owner);
  await expect(
    a.post(queue, { id: request.id, expected_revision: 1, action: "review" }),
  ).rejects.toMatchObject({ status: 403 });
});

test("FG-03 support reviews a versioned request before responding, without changing member data", async () => {
  await a.post(path, form);
  const original = await a.get("me/setup");
  const [r] = (await read()).requests;
  const act = { id: r.id, expected_revision: 1, action: "review" };
  await expect(
    support.post(queue, { ...act, action: "resolve" }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    support.post(queue, { ...act, extra: "no notes" }),
  ).rejects.toMatchObject({ status: 422 });
  const results = await Promise.allSettled([
    support.post(queue, act),
    support.post(queue, act),
  ]);
  expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  await advance(8 * 86400);
  expect((await read()).requests[0]).toMatchObject({
    status: "reviewing",
    due_at: r.due_at,
    overdue: true,
  });
  await expect(
    support.post(queue, { ...act, action: "resolve" }),
  ).rejects.toMatchObject({ status: 409 });
  for (let i = 0; i < 2; i++)
    expect(
      await support.post(
        queue,
        { ...act, expected_revision: 2, action: "resolve" },
        "privacy-review",
      ),
    ).toEqual({ requests: [] });
  expect((await read()).requests[0]).toMatchObject({
    status: "resolved",
    resolution: "review_details",
    revision: 3,
    overdue: false,
  });
  expect(await a.get("me/setup")).toEqual(original);
  expect((await read(b)).requests).toEqual([]);
  await a.post(path, { kind: "access", topic: "records" });
  await a.delete("me", { confirm: true });
  expect(
    (
      await pool.query("SELECT FROM privacy_requests WHERE member_id=$1", [
        a.owner,
      ])
    ).rowCount,
  ).toBe(0);
  await expect(a.get(path)).rejects.toMatchObject({ status: 403 });
  expect(await read(support, queue)).toEqual({ requests: [] });
});
