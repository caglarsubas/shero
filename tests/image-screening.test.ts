import { beforeEach, expect, test } from "vitest";
import { tick } from "../apps/worker/jobs";
import { type Ctx, context, pool, transaction } from "../packages/db/core";
import { localDeletionVerified } from "../packages/db/deletion";
import {
  acceptImageCheck,
  dispatchImages,
  rehearseDisabledImage,
  screenLegacyPhotos,
  screenPhoto,
} from "../packages/db/image-screening";
import {
  type ImageRequest,
  simulateImageCheck,
} from "../packages/providers/image-screening";
import { advance, apiFor, member, reset } from "./helpers";

const a = apiFor("A");
const safety = apiFor("safety");
const add = { action: "add", fixture: "park", expected_revision: 0 };
const asOwner = <T>(fn: (ctx: Ctx) => Promise<T>) =>
  transaction(async (db) => fn(await context(db, a.owner)));

beforeEach(async () => {
  await reset();
  await member("A", false);
  const interview = await a.post("interviews", {});
  await a.post(`interviews/${interview.id}/finish`, {
    expected_interview_revision: interview.revision,
    request_private_report: false,
  });
});

async function requestFor(id: string) {
  return (
    await pool.query<ImageRequest>(
      "SELECT revision,attempt,surface FROM image_screenings WHERE photo_id=$1",
      [id],
    )
  ).rows[0];
}

async function inaccessible(id: string) {
  for (const variant of ["preview", "thumbnail"])
    await expect(a.get(`me/photos/${id}/${variant}`)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  expect((await a.get("me/profile/portrait")).photos).toEqual([]);
}

test("EXT-07 pending requires both current decisions and one worker can settle it", async () => {
  const held = await a.post("me/photos", { ...add, example: "pending" });
  const id = held.held[0].id;
  await inaccessible(id);
  const pending = await requestFor(id);
  const receipt = simulateImageCheck(pending, "clean");
  for (const patch of [
    { attempt: crypto.randomUUID() },
    { revision: crypto.randomUUID() },
    { surface: "chat" },
    { moderation: undefined },
    { comparison: undefined },
    { provider: "obsolete" },
    { simulated: false },
    { media: "unsupported" },
  ]) {
    expect(
      await asOwner((ctx) => acceptImageCheck(ctx, { ...receipt, ...patch })),
    ).toBe(false);
  }
  expect((await a.get("me/photos")).photos).toEqual([]);
  expect((await Promise.all([tick(), tick()])).filter(Boolean)).toHaveLength(1);
  expect(await a.get("me/photos")).toMatchObject({
    revision: held.revision + 1,
    held: [],
    photos: [{ id, fixture: "park", share_allowed: false }],
  });
  expect(await asOwner((ctx) => acceptImageCheck(ctx, receipt))).toBe(false);
  expect((await a.get("me/profile/portrait")).photos).toEqual([]);
});

test("EXT-07 a delayed clean result cannot outlive withdrawal, same-instant renewal or removal", async () => {
  const state = await a.post("me/photos", { ...add, example: "pending" });
  const id = state.held[0].id;
  const old = simulateImageCheck(await requestFor(id), "clean");
  await a.post("me/consents", { processing: false });
  await a.post("me/consents", { processing: true });
  expect(await tick()).toBe(false);
  expect(await asOwner((ctx) => acceptImageCheck(ctx, old))).toBe(false);
  await inaccessible(id);
  const removed = await a.post("me/photos", {
    action: "remove",
    photo_id: id,
    expected_revision: (await a.get("me/photos")).revision,
  });
  const next = await a.post("me/photos", {
    ...add,
    expected_revision: removed.revision,
    example: "timeout",
  });
  const replacement = next.held[0].id;
  const timedOut = await requestFor(replacement);
  expect(await asOwner((ctx) => acceptImageCheck(ctx, old))).toBe(false);
  expect(
    await asOwner((ctx) =>
      acceptImageCheck(ctx, simulateImageCheck(timedOut, "clean")),
    ),
  ).toBe(false);
  await inaccessible(replacement);
  await a.post("me/photos", {
    action: "retry",
    photo_id: replacement,
    expected_revision: next.revision,
  });
  expect((await requestFor(replacement)).attempt).not.toEqual(timedOut.attempt);
  await inaccessible(id);
});

test("EXT-07 replacement rotates the revision, revokes disclosure and requires moderation even on a known clear", async () => {
  const state = await a.post("me/photos", add);
  const id = state.photos[0].id;
  const original = await requestFor(id);
  await a.post("me/photos", {
    action: "share",
    photo_id: id,
    allowed: true,
    expected_revision: state.revision,
  });
  expect((await a.get("me/profile/portrait")).photos).toEqual(["park"]);
  await pool.query("UPDATE member_photos SET position=position WHERE id=$1", [
    id,
  ]);
  expect(await requestFor(id)).toEqual(original);
  await pool.query("UPDATE member_photos SET fixture='coast' WHERE id=$1", [
    id,
  ]);
  await inaccessible(id);
  expect((await requestFor(id)).revision).not.toBe(original.revision);
  expect(
    (
      await pool.query(
        "SELECT allowed FROM permissions WHERE subject=$1 AND purpose='photo_sharing'",
        [id],
      )
    ).rows,
  ).toEqual([{ allowed: false }]);
  await asOwner((ctx) => screenPhoto(ctx, id, "pending"));
  expect(
    await asOwner((ctx) =>
      acceptImageCheck(ctx, simulateImageCheck(original, "clean")),
    ),
  ).toBe(false);
  const replacement = await requestFor(id);
  expect(
    await asOwner((ctx) =>
      acceptImageCheck(ctx, simulateImageCheck(replacement, "reject")),
    ),
  ).toBe(true);
  expect(
    await asOwner((ctx) =>
      acceptImageCheck(ctx, simulateImageCheck(replacement, "clean")),
    ),
  ).toBe(false);
  await inaccessible(id);
  expect((await pool.query("SELECT FROM image_incidents")).rowCount).toBe(0);
});

test("EXT-07 legacy screening uses the adapter only for authorized fixtures and stale or missing checks stay hidden", async () => {
  const id = (await a.post("me/photos", add)).photos[0].id;
  await pool.query("UPDATE member_photos SET fixture='studio' WHERE id=$1", [
    id,
  ]);
  await transaction(screenLegacyPhotos);
  expect((await a.get("me/photos")).photos[0].fixture).toBe("studio");
  await pool.query(
    "UPDATE image_screenings SET provider='old' WHERE photo_id=$1",
    [id],
  );
  await inaccessible(id);
  await pool.query("DELETE FROM image_screenings WHERE photo_id=$1", [id]);
  await inaccessible(id);
  await a.post("me/consents", { processing: false });
  await pool.query("UPDATE member_photos SET fixture='coast' WHERE id=$1", [
    id,
  ]);
  await transaction(screenLegacyPhotos);
  await a.post("me/consents", { processing: true });
  await inaccessible(id);
});

test("EXT-07 a hit seals once and survives deletion, outage and concurrent delivery without identifying data", async () => {
  const cmd = { ...add, example: "unavailable" };
  const state = await a.post("me/photos", cmd, "held-image");
  const [{ id }] = state.held;
  expect(await a.post("me/photos", cmd, "held-image")).toEqual(state);
  await inaccessible(id);
  const blocked = await requestFor(id);
  for (const mode of ["match", "clean"] as const)
    expect(
      await asOwner((ctx) =>
        acceptImageCheck(ctx, simulateImageCheck(blocked, mode)),
      ),
    ).toBe(false);
  await expect(
    a.post("me/photos", {
      action: "retry",
      photo_id: id,
      expected_revision: state.revision,
    }),
  ).rejects.toMatchObject({ code: "IMAGE_UNAVAILABLE" });
  const tickets = await pool.query(
    "SELECT id,escalated_to FROM image_incidents",
  );
  expect(tickets.rows).toEqual([
    { id: expect.any(String), escalated_to: safety.owner },
  ]);
  const ticket = tickets.rows[0].id;
  expect(await safety.get("safety/images")).toEqual({
    simulated: true,
    receipts: [
      { id: ticket, status: "queued", recorded_at: expect.any(String) },
    ],
  });
  await a.delete("me", { confirm: true });
  expect(await transaction((db) => localDeletionVerified(db, a.owner))).toBe(
    true,
  );
  expect(
    (
      await pool.query("SELECT FROM image_screenings WHERE member_id=$1", [
        a.owner,
      ])
    ).rowCount,
  ).toBe(0);
  expect(
    (
      await pool.query("SELECT FROM image_incidents WHERE revision=$1", [
        blocked.revision,
      ])
    ).rowCount,
  ).toBe(1);
  expect(
    await dispatchImages(() => {
      throw Error("simulated outage");
    }),
  ).toBe(true);
  expect(await dispatchImages()).toBe(false);
  await advance(61);
  expect(
    (
      await Promise.all([dispatchImages(), dispatchImages(), dispatchImages()])
    ).filter(Boolean),
  ).toHaveLength(1);
  expect(
    (
      await pool.query(
        "SELECT disposition,destination FROM image_dispositions WHERE incident_id=$1 ORDER BY recorded_at",
        [ticket],
      )
    ).rows,
  ).toEqual([
    { disposition: "retry", destination: "synthetic-desk" },
    { disposition: "reported", destination: "synthetic-desk" },
  ]);
  expect(await safety.get("safety/images")).toEqual({
    simulated: true,
    receipts: [
      { id: ticket, status: "reported", recorded_at: expect.any(String) },
    ],
  });
  expect(
    (await pool.query("SELECT responder_id FROM image_receipt_access")).rows,
  ).toEqual([{ responder_id: safety.owner }, { responder_id: safety.owner }]);
});

test("EXT-07 only the on-call safety account can read limited dispositions, even after a shift changes", async () => {
  await a.post("me/photos", { ...add, example: "unavailable" });
  for (const role of ["A", "B", "reviewer", "organizer", "support", "backup"])
    await expect(apiFor(role).get("safety/images")).rejects.toMatchObject({
      status: 403,
    });
  await transaction(async (db) => {
    await db.query("SET LOCAL ROLE shero_safety_reader");
    for (const table of [
      "image_incidents",
      "image_screenings",
      "image_dispositions",
      "image_receipt_access",
    ])
      expect(
        (
          await db.query(
            "SELECT has_table_privilege(current_user,$1,'SELECT') AS allowed",
            [table],
          )
        ).rows[0].allowed,
      ).toBe(false);
  });
  await pool.query(
    "UPDATE staff_terms SET expires_at=ops_now() WHERE staff_id=$1",
    [safety.owner],
  );
  await expect(safety.get("safety/images")).rejects.toMatchObject({
    status: 403,
  });
  expect(await tick()).toBe(true);
  expect(await apiFor("backup").get("safety/images")).toMatchObject({
    receipts: [{ status: "reported" }],
  });
  expect(
    (await pool.query("SELECT responder_id FROM image_receipt_access")).rows,
  ).toEqual([{ responder_id: apiFor("backup").owner }]);
});

test.each(["chat", "coaching"] as const)(
  "EXT-07 %s harmless fixtures exercise both checks without enabling display or the worker upload path",
  async (surface) => {
    for (const mode of [
      "pending",
      "clean",
      "timeout",
      "reject",
      "match",
    ] as const) {
      const token = await asOwner((ctx) =>
        rehearseDisabledImage(ctx, surface, mode),
      );
      expect(
        await asOwner((ctx) =>
          acceptImageCheck(
            ctx,
            simulateImageCheck(
              { ...token, attempt: crypto.randomUUID() },
              "clean",
            ),
          ),
        ),
      ).toBe(false);
      await inaccessible(token.revision);
      for (const variant of ["preview", "thumbnail"])
        await expect(
          a.get(`me/${surface}/images/${token.revision}/${variant}`),
        ).rejects.toMatchObject({ status: 404 });
    }
    expect(await tick()).toBe(true);
    expect(await tick()).toBe(false);
    expect(
      (await pool.query("SELECT surface FROM image_incidents")).rows,
    ).toEqual([{ surface }]);
    expect(
      (
        await pool.query(
          "SELECT state FROM image_screenings WHERE surface=$1 AND state='pending'",
          [surface],
        )
      ).rowCount,
    ).toBe(1);
    expect((await a.get("me/photos")).photos).toEqual([]);
  },
);
