import { beforeEach, expect, test } from "vitest";
import { member, reset } from "./helpers";

beforeEach(async () => reset());

test("M11 an addition cannot silently cancel an appeal or invalidate a passed photo check", async () => {
  const a = await member("A", false);
  const interview = await a.post("interviews", {});
  await a.post(`interviews/${interview.id}/finish`, {
    request_private_report: false,
    expected_interview_revision: interview.revision,
  });
  const added = await a.post("me/photos", {
    action: "add",
    fixture: "park",
    expected_revision: 0,
  });
  const failed = await a.post("me/verification", {
    action: "start",
    consent: true,
    expected_revision: added.revision,
  });
  const appeal = await a.post("me/verification", {
    action: "appeal",
    expected_revision: failed.revision,
  });
  const add = {
    action: "add",
    fixture: "coast",
    expected_revision: appeal.revision,
  };
  await expect(a.post("me/photos", add)).rejects.toMatchObject({
    code: "PHOTO_RESET_REQUIRED",
  });
  expect(await a.get("me/photos")).toEqual(appeal);
  const passed = await a.post("me/verification", {
    action: "retry",
    consent: true,
    expected_revision: appeal.revision,
  });
  await expect(
    a.post("me/photos", { ...add, acknowledge_reset: true }),
  ).rejects.toMatchObject({ code: "STALE" });
  const next = { ...add, expected_revision: passed.revision };
  await expect(a.post("me/photos", next)).rejects.toMatchObject({
    code: "PHOTO_RESET_REQUIRED",
  });
  expect(await a.get("me/photos")).toEqual(passed);
  const confirmed = { ...next, acknowledge_reset: true };
  const changed = await a.post("me/photos", confirmed, "confirmed-add");
  expect(await a.post("me/photos", confirmed, "confirmed-add")).toEqual(
    changed,
  );
  expect(changed).toMatchObject({
    verification: "not_started",
    photos: [
      { fixture: "park", share_allowed: false },
      { fixture: "coast", share_allowed: false },
    ],
    checks: { account: true, adult: true, photo: false, complete: false },
  });
});
