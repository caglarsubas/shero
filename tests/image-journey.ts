import { expect } from "@playwright/test";
import { member, reset } from "./helpers";

export const imageStages = {
  pending: ["pending", "removed"],
  retry: ["timeout", "approved"],
  unavailable: ["unavailable", "help"],
} as const;
export type ImageStage = keyof typeof imageStages;

// Each screen uses the same harmless example. Only member actions go through
// the mobile UI. The provider scenarios are set up between captures here.
export async function imageJourney(
  display: (stage: ImageStage) => Promise<void>,
) {
  const checks: string[] = [];
  function pass(message: string) {
    checks.push(message);
    console.log("PASS", message);
  }
  await reset();
  const a = await member("A", false);
  const interview = await a.post("interviews", {});
  await a.post(`interviews/${interview.id}/finish`, {
    request_private_report: false,
    expected_interview_revision: interview.revision,
  });
  const variants = ["preview", "thumbnail"] as const;
  async function hidden(id: string) {
    for (const variant of variants) {
      const denied = await a.get(`me/photos/${id}/${variant}`).then(
        () => false,
        (e) => e.status === 404 && e.code === "NOT_FOUND",
      );
      expect(denied, `Deny ${variant} access`).toBe(true);
    }
  }
  async function privatePortrait() {
    expect((await a.get("me/profile/portrait")).photos).toHaveLength(0);
  }
  async function hold(example: "pending" | "timeout" | "unavailable") {
    const before = await a.get("me/photos");
    const state = await a.post("me/photos", {
      action: "add",
      expected_revision: before.revision,
      fixture: "park",
      example,
    });
    expect(state.photos).toHaveLength(0);
    expect(state.held).toHaveLength(1);
    const [{ id, status }] = state.held;
    expect(Object.keys(state.held[0]).sort()).toEqual(["id", "status"]);
    expect(status).toBe(example === "pending" ? "pending" : "unavailable");
    expect(state.checks.shared_photo).toBe(false);
    await hidden(id);
    await privatePortrait();
    return id;
  }

  const first = await hold("pending");
  pass(
    "A pending photo was absent from the portrait. Both preview and thumbnail requests were denied.",
  );
  await display("pending");
  const removed = await a.get("me/photos");
  expect(removed.photos).toHaveLength(0);
  expect(removed.held).toHaveLength(0);
  await hidden(first);
  pass(
    "A status refresh kept the photo hidden. The member removed it and both owner views stayed inaccessible.",
  );

  const second = await hold("timeout");
  pass(
    "An interrupted check kept the replacement hidden on both read paths and out of the portrait.",
  );
  await display("retry");
  const approved = await a.get("me/photos");
  expect(approved.held).toHaveLength(0);
  expect(approved.photos).toHaveLength(1);
  const [photo] = approved.photos;
  expect(photo.id === second && !photo.share_allowed).toBe(true);
  for (const variant of variants) {
    const data: unknown = await a.get(`me/photos/${second}/${variant}`);
    expect(
      !!data &&
        typeof data === "object" &&
        "variant" in data &&
        data.variant === variant &&
        "fixture" in data &&
        data.fixture === "park",
      `Allow the current owner ${variant}`,
    ).toBe(true);
  }
  await hidden(first);
  pass(
    "Retry cleared only the current photo for owner preview and thumbnail. The removed version stayed inaccessible.",
  );
  await privatePortrait();
  expect(approved.checks.shared_photo).toBe(false);
  expect(approved.checks.photo).toBe(false);
  expect((await a.get("me/home")).gate?.eligible).toBe(false);
  pass(
    "Approval left sharing off, the portrait empty, photo consistency unverified and search on hold.",
  );

  await a.post("me/photos", {
    action: "remove",
    photo_id: second,
    expected_revision: approved.revision,
  });
  await hidden(second);
  pass("Removing the approved photo immediately retired both owner views.");
  const third = await hold("unavailable");
  await display("unavailable");
  const last = await a.get("me/photos");
  expect(last.photos).toHaveLength(0);
  expect(last.held).toHaveLength(1);
  expect(last.held[0].id === third).toBe(true);
  expect(last.held[0].status).toBe("unavailable");
  await hidden(third);
  await privatePortrait();
  pass(
    "A second unavailable photo stayed hidden after retry. The member could open Help and privacy.",
  );
  return checks;
}
