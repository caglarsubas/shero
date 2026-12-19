import { expect, test } from "vitest";
import { rehearseMediaRemoval } from "../packages/domain/media-rehearsal";

const received = "2027-03-13T15:00:00Z";
const due = "2027-03-15T15:00:00Z";
const late = "2027-03-15T15:00:01Z";
const sample = {
  synthetic: true,
  request: { id: "request-1", received_at: received, target: "origin" },
  inventory: [
    { location: "origin", placeholder: "circle" },
    { location: "mirror", placeholder: "circle" },
    { location: "preview", placeholder: "triangle" },
    { location: "archive", placeholder: "circle" },
  ],
  checked_at: late,
};
const escalate = { action: "escalate", at: received };
const review = { action: "review", at: due, valid: true };
const remove = (location: string, at = due) => ({
  action: "remove",
  location,
  at,
});
const partial = [
  escalate,
  review,
  remove("origin"),
  remove("preview"),
  remove("mirror"),
];

test("Guide §11 escalated synthetic removal needs all identical locations, including a copy absent from the request", () => {
  const pending = rehearseMediaRemoval({
    ...sample,
    steps: partial,
    checked_at: due,
  });
  expect(pending).toMatchObject({
    state: "removing",
    pending: ["archive"],
    receipt: null,
    deadline: "due",
  });
  expect(pending.audit.map((r) => r.result)).toEqual([
    "received",
    "escalated",
    "accepted",
    "removed",
    "unrelated",
    "removed",
  ]);
  const done = rehearseMediaRemoval({
    ...sample,
    steps: [...partial, remove("archive"), remove("archive", late)],
  });
  expect(done).toMatchObject({
    simulation: true,
    pending: [],
    state: "complete",
    deadline: "met",
    receipt: {
      request_id: "request-1",
      completed_at: due,
      due_at: "2027-03-15T15:00:00.000Z",
      within_window: true,
      locations: ["origin", "mirror", "archive"],
    },
  });
  expect(done.audit.at(-1)?.result).toBe("duplicate");
  expect(done.audit.filter((r) => r.result === "removed")).toHaveLength(3);
});

test("Guide §11 late reviews and retries never reset the simulated 48-hour clock", () => {
  const incomplete = rehearseMediaRemoval({
    ...sample,
    steps: [...partial, { ...review, at: late }],
  });
  expect(incomplete).toMatchObject({ deadline: "past_due", receipt: null });
  const done = rehearseMediaRemoval({
    ...sample,
    steps: [...partial, remove("archive", late)],
  });
  expect(done).toMatchObject({
    deadline: "missed",
    receipt: { within_window: false },
  });
});

test("Guide §11 only reviewed valid synthetic requests can produce a removal receipt", () => {
  const denied = rehearseMediaRemoval({
    ...sample,
    steps: [
      remove("origin", received),
      escalate,
      { ...review, valid: false },
      remove("mirror"),
    ],
  });
  expect(denied).toMatchObject({
    state: "declined",
    deadline: "excluded",
    receipt: null,
  });
  expect(denied.audit.filter((e) => e.result === "removed")).toHaveLength(0);
  expect(() => rehearseMediaRemoval({ ...sample, steps: [review] })).toThrow(
    "ESCALATION_REQUIRED",
  );
  expect(() =>
    rehearseMediaRemoval({
      ...sample,
      steps: [escalate, review, { ...review, valid: false }],
    }),
  ).toThrow("CONFLICTING_REVIEW");
  expect(() =>
    rehearseMediaRemoval({
      ...sample,
      steps: [escalate, review, remove("origin", received)],
    }),
  ).toThrow("INVALID_TIMELINE");
  for (const extra of [
    { synthetic: false },
    { image: "canary" },
    { inventory: [{ location: "origin", placeholder: "unrecognized" }] },
    { inventory: [...sample.inventory, sample.inventory[0]] },
  ]) {
    expect(() =>
      rehearseMediaRemoval({ ...sample, steps: [], ...extra }),
    ).toThrow("INVALID_SYNTHETIC_METADATA");
  }
});
