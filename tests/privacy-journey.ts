import { expect } from "@playwright/test";
import { pool } from "../packages/db/core";
import { dispatchExport } from "../packages/db/privacy-export";
import { seedPool } from "../packages/db/pairing";
import type { Visibility } from "../packages/contracts/privacy-visibility";
import type { PrivacyQueue } from "../packages/contracts/privacy-requests";
import { reset, apiFor } from "./helpers";

export const privacyStages = {
  hide: ["controls", "visibility", "hidden"],
  allow: ["audience", "approved"],
  request: ["history", "correction", "received", "verify", "queued"],
  collect: ["resolved", "ready", "denied"],
} as const;
export type PrivacyStage = keyof typeof privacyStages;

export async function privacyJourney(
  display: (stage: PrivacyStage) => Promise<void>,
) {
  const checks: string[] = [];
  function pass(message: string) {
    checks.push(message);
    console.log("PASS", message);
  }
  await reset();
  await seedPool();
  const a = apiFor("A"),
    d = apiFor("D"),
    support = apiFor("support"),
    reviewer = apiFor("reviewer");
  const visibility = async () =>
    (await a.get("me/privacy/visibility")) as unknown as Visibility;
  const pair = async () => {
    const option = (await reviewer.get("reviews")).pool?.options.find(
      (x) => x.members.join("") === "AD",
    );
    if (!option) throw Error("MISSING_REVIEW");
    return option;
  };
  const { members, expected_revisions } = await pair();
  await reviewer.post("reviews", { members, expected_revisions });
  for (const owner of [a, d]) {
    const [request] = (await owner.get("me/introductions")).requests;
    await owner.post(`reviews/${request.id}/intent`, { current: true });
  }
  const original = (await pair()).review;
  if (!original) throw Error("MISSING_REVIEW");
  await display("hide");
  const held = await visibility();
  expect(held).toMatchObject({
    incognito: true,
    version: 1,
    pending: [{ approved: false }],
  });
  expect((await pair()).cards).toEqual([]);
  await expect(
    reviewer.post(`reviews/${original.id}/approve`, {
      expected_revisions,
      review_version: original.review_version,
    }),
  ).rejects.toMatchObject({ status: 409 });
  pass(
    "Incognito hid the review previews and blocked the previous release command after both intent checks.",
  );
  await display("allow");
  const granted = await visibility();
  expect(granted.pending).toMatchObject([{ approved: true }]);
  expect(granted.version).toBe(2);
  expect((await d.get("me/introductions")).proposal).toBeNull();
  pass("The separate one-audience approval did not release an introduction.");
  const ready = (await pair()).review;
  if (!ready) throw Error("MISSING_REVIEW");
  await reviewer.post(`reviews/${ready.id}/approve`, {
    expected_revisions,
    review_version: ready.review_version,
  });
  const memberReceipts = async () =>
    (await visibility()).history.filter((x) => x.audience === "member");
  expect(await memberReceipts()).toHaveLength(0);
  for (let n = 0; n < 2; n++) {
    const card = (await d.get("me/introductions")).proposal?.card;
    expect(card?.portrait).toEqual(granted.pending[0].wording);
  }
  expect(await memberReceipts()).toHaveLength(1);
  pass(
    "The authorized peer received approved wording. A repeat read created no second receipt.",
  );
  await display("request");
  const route = "me/privacy/requests";
  const read = async () => (await a.get(route)) as unknown as PrivacyQueue;
  const [ticket] = (await read()).requests;
  expect(ticket).toMatchObject({
    kind: "correction",
    topic: "profile",
    status: "received",
  });
  expect(Date.parse(ticket.due_at) - Date.parse(ticket.requested_at)).toBe(
    7 * 86400000,
  );
  expect(await d.get(route)).toEqual({ requests: [] });
  pass(
    "Only the requester saw the correction and its seven-day rehearsal deadline.",
  );
  const queue = "operations/privacy";
  await support.post(queue, {
    id: ticket.id,
    action: "review",
    expected_revision: 1,
  });
  await support.post(queue, {
    id: ticket.id,
    action: "resolve",
    expected_revision: 2,
  });
  expect((await read()).requests[0].resolution).toBe("review_details");
  expect(await d.get(route)).toEqual({ requests: [] });
  pass(
    "The support fixture returned private correction instructions without editing the member profile.",
  );
  const state = async () =>
    (
      await pool.query(
        "SELECT ready_at IS NOT NULL AS ready,downloaded_at IS NOT NULL AS used FROM privacy_exports WHERE member_id=$1",
        [a.owner],
      )
    ).rows;
  expect(await state()).toEqual([{ ready: false, used: false }]);
  expect(await dispatchExport()).toBe(true);
  expect(await state()).toEqual([{ ready: true, used: false }]);
  pass(
    "The first identity check queued one export. A worker made it ready for that login.",
  );
  await display("collect");
  expect(await state()).toEqual([{ ready: true, used: true }]);
  expect(
    (
      await pool.query(
        "SELECT FROM privacy_export_challenges WHERE member_id=$1",
        [a.owner],
      )
    ).rowCount,
  ).toBe(0);
  pass(
    "The wrong account failed the second check. The requesting login redeemed the one-use JSON response.",
  );
  return checks;
}
