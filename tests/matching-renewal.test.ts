import { expect, test } from "vitest";
import {
  waitReference,
  type Pair,
} from "../scripts/matching-research/allocator";
import type { Snapshot } from "../scripts/matching-research/dynamic";
import { recoveryObligations } from "../scripts/matching-research/recovery-obligations";
import {
  recoveryOutreach,
  type OutreachRule,
  type ResponseChannel,
} from "../scripts/matching-research/renewal";
import { reviewTiming } from "../scripts/matching-research/review-timing";

const yes: ResponseChannel = {
  optedIn: () => true,
  ask: (id, _, role, mask) => ({
    id,
    role,
    answer: "confirm",
    window: mask & -mask,
  }),
};
function queue(
  week: number,
  ids: number[],
  edges: Pair[] = [],
  capacity = 1,
): Snapshot {
  return {
    week,
    ids,
    waits: ids.map((_, i) => ids.length - i),
    edges,
    capacity,
    reference: waitReference(ids.length, edges, capacity).batch,
    deferred: [],
  };
}
const eligible = () => true;
const pair = { a: 2, b: 3 };
const edge = { a: 0, b: 1 };
function setup(
  rule: OutreachRule = "combined",
  slots = [0, 0, 1, 6],
  channel = yes,
) {
  const book = recoveryObligations((id) => ({
    arrival: 0,
    oneWindow: id === 2,
  }));
  book.begin(0, []);
  const s = queue(0, [0, 1, 2], [edge, { a: 0, b: 2 }]);
  book.commit(s, s.reference);
  book.observe(0, 0, 1, "met");
  const reads: number[] = [];
  const planner = recoveryOutreach(
    rule,
    book,
    [pair],
    (_, id) => {
      reads.push(id);
      return slots[id];
    },
    channel,
  );
  return { book, reads, ...planner };
}
test("a renewal uses the active partner's windows only and cannot itself close an obligation", () => {
  const { book, confirm, contacts, reads } = setup();
  book.begin(1, []);
  const s = queue(1, [3]);
  expect(confirm(s, eligible)).toEqual(pair);
  expect(reads).toEqual([3]);
  expect(contacts).toEqual([
    {
      kind: "renew",
      week: 1,
      opened: 0,
      id: 2,
      partner: 3,
      windows: 6,
      full: false,
      original: [],
      confirmed: true,
      replies: [{ id: 2, role: "renew", answer: "confirm", window: 2 }],
    },
  ]);
  expect(book.active(2)?.status).toBe("open");
  expect(() => confirm(s, eligible)).toThrow("INVALID_WEEK");
  const updated = queue(1, [2, 3], [edge]);
  book.commit(updated, [edge]);
  book.observe(1, 2, 3, "cancelled");
  expect(book.report().map((r) => [r.reason, r.status])).toEqual([
    ["miss", "offered"],
    ["cancelled", "open"],
    ["cancelled", "open"],
  ]);
});
test("coordination requires matching replies and only the flexible person moves", () => {
  for (const silent of [2, 3, undefined]) {
    const { book, confirm, contacts } = setup("coordinateOnly", undefined, {
      ...yes,
      ask: (id, t, role, windows) =>
        id === silent
          ? { id, role, answer: "silent" }
          : yes.ask(id, t, role, windows),
    });
    book.begin(1, []);
    expect(confirm(queue(1, [2, 3]), eligible)).toEqual(
      silent ? undefined : pair,
    );
    expect(contacts[0]).toMatchObject({
      mover: 3,
      windows: 1,
      kind: "coordinate",
      replies: [{ role: "keep" }, { role: "move" }],
    });
  }
});
test("two one-window members, overlapping times and disruptions cannot trigger a move", () => {
  for (const masks of [
    [1, 4],
    [1, 3],
    [0, 6],
    [1, 0],
  ]) {
    const { book, confirm, contacts } = setup("combined", [0, 0, ...masks]);
    book.begin(1, []);
    expect(confirm(queue(1, [2, 3]), eligible)).toBeUndefined();
    expect(contacts).toEqual([]);
  }
});
test("no contact without an open claim, compatibility, an available partner and opt-in", () => {
  for (const missing of [
    "claim",
    "pair",
    "available",
    "partner",
    "optIn",
    "partnerOptIn",
    "busy",
    "claimantBusy",
  ]) {
    const { book, confirm, contacts } = setup("combined", [0, 0, 1, 6, 2, 4], {
      ...yes,
      optedIn: (id) =>
        missing !== "optIn" && (missing !== "partnerOptIn" || id !== 3),
    });
    book.begin(1, missing === "claim" ? [2] : []);
    const options: Record<string, Snapshot> = {
      pair: queue(1, [4]),
      partner: queue(1, []),
      partnerOptIn: queue(1, [2, 3]),
      busy: queue(1, [3, 4], [edge], 2),
      claimantBusy: queue(1, [2, 4, 3], [edge], 2),
    };
    expect(
      confirm(options[missing] ?? queue(1, [3]), () => missing !== "available"),
    ).toBeUndefined();
    expect(contacts).toEqual([]);
  }
});
test("a declined reminder stops outreach, silence permits just one spaced retry", () => {
  for (const answer of ["decline", "silent"] as const) {
    const { book, confirm, contacts } = setup("combined", undefined, {
      ...yes,
      ask: (id, _, role) => ({ id, role, answer }),
    });
    for (let week = 1; week <= 6; week++) {
      book.begin(week, []);
      const s = queue(week, [3]);
      expect(confirm(s, eligible)).toBeUndefined();
      book.commit(s, []);
    }
    expect(contacts.map((c) => c.week)).toEqual(
      answer === "decline" ? [1] : [1, 3],
    );
    expect(book.report()[0]).toMatchObject({
      absent: 6,
      escalated: true,
      status: "open",
    });
  }
});
test("the delayed treatment waits for a recorded readiness or availability gap", () => {
  for (const ids of [[3], [2, 3]]) {
    const { book, confirm, contacts } = setup("afterBlock");
    for (const t of [1, 2]) {
      const s = queue(t, ids);
      book.begin(t, []);
      expect(confirm(s, eligible)).toEqual(t === 1 ? undefined : pair);
      if (t === 1) book.commit(s, []);
    }
    expect(contacts.map((c) => c.week)).toEqual([2]);
  }
});
test("the full-review control and single-action controls stay separate", () => {
  for (const rule of [
    "combined",
    "renewOnly",
    "coordinateOnly",
    "anyCapacity",
  ] as const) {
    const { book, confirm, contacts } = setup(rule, [0, 0, 1, 6, 2, 4]);
    book.begin(1, []);
    const s = queue(1, [4, 5, 3], [edge]);
    expect(confirm(s, eligible)).toEqual(
      rule === "anyCapacity" ? pair : undefined,
    );
    if (rule === "anyCapacity")
      expect(contacts[0]).toMatchObject({ full: true, original: [4, 5] });
    else expect(contacts).toEqual([]);
    if (rule === "renewOnly" || rule === "coordinateOnly") {
      const trial = setup(rule);
      trial.book.begin(1, []);
      expect(
        trial.confirm(queue(1, rule === "renewOnly" ? [2, 3] : [3]), eligible),
      ).toBeUndefined();
      expect(trial.contacts).toEqual([]);
    }
  }
});
test("invalid response identity, role, window or claimed silence fails closed", () => {
  for (const invalid of [
    { id: 3 },
    { role: "move" as const },
    { window: 3 },
    { window: 8 },
    { window: undefined },
    { answer: "silent" as const },
  ]) {
    const { book, confirm, contacts } = setup("combined", undefined, {
      ...yes,
      ask: (...args) => ({ ...yes.ask(...args), ...invalid }),
    });
    book.begin(1, []);
    expect(() => confirm(queue(1, [3]), eligible)).toThrow("INVALID_RESPONSE");
    expect(contacts).toEqual([]);
  }
  const { book, confirm } = setup("combined", [0, 0, 1, 64]);
  book.begin(1, []);
  expect(() => confirm(queue(1, [2, 3]), eligible)).toThrow("INVALID_WINDOWS");
});
test("protecting a transferable review considers notice, mobility and the cumulative cap without consuming credit", () => {
  const roster = Array.from({ length: 8 }, (_, t) => ({
    base: 3,
    standby: true,
    available: true,
    movable: t !== 1,
  }));
  const timing = reviewTiming(roster, () => false, 2);
  const two = (week: number) =>
    queue(week, [0, 1, 2, 3], [edge, { a: 2, b: 3 }], 3);
  expect(timing.costsCredit(two(0))).toBe(true);
  expect(timing.costsCredit(two(1))).toBe(false);
  expect(timing.costsCredit(two(6))).toBe(false);
  expect(timing.costsCredit(queue(0, [0, 1], [edge], 3))).toBe(false);
  expect(timing.log).toEqual([]);
  for (const t of [0, 1, 2]) timing.staffing.adjust(two(t));
  expect(timing.costsCredit(two(3))).toBe(false);
  expect(timing.log.map((r) => r.saved)).toEqual([1, 0, 1]);
});
