import { expect, test } from "vitest";
import { waitReference } from "../scripts/matching-research/allocator";
import type {
  OfferResult,
  Snapshot,
} from "../scripts/matching-research/dynamic";
import {
  recoveryObligations,
  type Obligations,
} from "../scripts/matching-research/recovery-obligations";

function queue(
  week: number,
  ids: number[],
  links: [number, number][] = [],
  capacity = 1,
): Snapshot {
  const edges = links.map(([a, b]) => ({ a, b }));
  return {
    week,
    ids,
    edges,
    capacity,
    waits: ids.map((_, i) => ids.length - i),
    deferred: [],
    reference: waitReference(ids.length, edges, capacity).batch,
  };
}
const facts = () => ({ arrival: 0, oneWindow: false });

function ordinary(book: Obligations, s: Snapshot, result: OfferResult = "met") {
  book.begin(s.week, []);
  book.commit(s, s.reference);
  for (const { a, b } of s.reference)
    book.observe(s.week, s.ids[a], s.ids[b], result);
}

test("only eligible unoffered members miss a review, and an omitted reference place creates a distinct displacement", () => {
  const book = recoveryObligations(facts);
  const s = queue(
    0,
    [4, 8, 5, 3, 9],
    [
      [0, 1],
      [0, 2],
      [2, 3],
    ],
  );
  book.begin(0, []);
  book.commit(s, [s.edges[1]]);
  book.observe(0, 4, 5, "declined");
  expect(book.report()).toHaveLength(2);
  expect(book.report()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: 8,
        reason: "displaced",
        opened: 0,
        due: 2,
      }),
      expect.objectContaining({ id: 3, reason: "miss", opened: 0, due: 2 }),
    ]),
  );
  // ID 4 already received an offer. ID 9 still has no compatible edge.
  ordinary(
    book,
    queue(
      1,
      [1, 2, 4, 9],
      [
        [0, 1],
        [1, 2],
      ],
    ),
  );
  expect(
    book
      .report()
      .map((r) => r.id)
      .sort(),
  ).toEqual([3, 8]);
});

test("a committed exposure supersedes a miss and only failed shifted offers create retry claims", () => {
  for (const outcome of ["met", "declined", "cancelled", "noShow"] as const) {
    const book = recoveryObligations(facts);
    const s = queue(
      0,
      [16, 17, 7, 6, 3, 8],
      [
        [0, 1],
        [2, 3],
        [2, 4],
        [4, 5],
      ],
      2,
    );
    book.begin(0, []);
    book.commit(s, s.reference, {
      week: 0,
      recipients: [7, 6],
      neighbors: [3],
    });
    book.observe(0, 16, 17, "met");
    expect(() => book.report()).toThrow("UNRESOLVED_WEEK");
    book.observe(0, 6, 7, outcome);
    const rows = book.report();
    expect(rows.filter((r) => r.id === 3).map((r) => r.reason)).toEqual([
      "exposure",
    ]);
    expect(rows.filter((r) => r.reason === "miss").map((r) => r.id)).toEqual([
      8,
    ]);
    expect(
      rows
        .filter((r) => r.reason === "failedShift")
        .map((r) => r.id)
        .sort(),
    ).toEqual(outcome === "met" ? [] : [6, 7]);
    expect(rows).toHaveLength(outcome === "met" ? 2 : 4);
  }
});

test("a retry closes the original review obligation before its outcome opens a new one", () => {
  const book = recoveryObligations(facts);
  ordinary(book, queue(0, [7, 1], [[0, 1]]), "cancelled");
  ordinary(book, queue(1, [2, 7], [[0, 1]]), "noShow");
  const s = queue(
    2,
    [4, 5, 7, 3],
    [
      [0, 1],
      [2, 3],
    ],
    2,
  );
  book.begin(2, []);
  book.commit(s, s.reference, { week: 2, recipients: [3, 7], neighbors: [] });
  book.observe(2, 7, 3, "declined");
  book.observe(2, 5, 4, "met");
  expect(book.report().filter((r) => r.id === 7)).toMatchObject([
    {
      reason: "cancelled",
      opened: 0,
      due: 2,
      status: "offered",
      closed: 1,
      shifted: false,
    },
    {
      reason: "noShow",
      opened: 1,
      due: 3,
      status: "offered",
      closed: 2,
      shifted: true,
    },
    { reason: "failedShift", opened: 2, due: 4, status: "open" },
  ]);
  ordinary(book, queue(3, [7, 9], [[0, 1]]), "declined");
  const records = book.report().filter((r) => r.id === 7);
  expect(records).toHaveLength(3);
  expect(records[2]).toMatchObject({
    status: "offered",
    closed: 3,
    shifted: false,
  });
  expect(book.deadline(7)).toBe(Infinity);
});

test("priority follows stable IDs, protects the day-28 opportunity and breaks ties by one window then wait order", () => {
  const book = recoveryObligations((id) => ({
    arrival: id === 5 ? 0 : 2,
    oneWindow: id === 1 || id === 2,
  }));
  ordinary(book, queue(0, []));
  ordinary(book, queue(1, []));
  ordinary(
    book,
    queue(
      2,
      [6, 7, 1, 2, 3, 5],
      [
        [0, 1],
        [2, 3],
        [4, 5],
      ],
    ),
  );
  book.begin(3, []);
  const s = queue(3, [3, 2, 1, 5, 9]);
  const before = structuredClone(s);
  expect(book.deadline(5)).toBe(3);
  expect(book.deadline(1)).toBe(4);
  const preview = book.priority(s);
  expect(preview).toEqual([3, 1, 2, 0]);
  preview.length = 0;
  expect(book.priority(s)).toEqual([3, 1, 2, 0]);
  expect(book.priority(queue(3, [1, 3, 2, 5]))).toEqual([3, 0, 2, 1]);
  expect(s).toEqual(before);
  book.commit(s, []);
  expect(
    book.report().every((r) => r.noEdge === 1 && r.due === 4 && !r.escalated),
  ).toBe(true);
  book.begin(4, []);
  const next = queue(4, [3, 5, 1, 2], [[0, 1]]);
  expect(book.deadline(5)).toBe(4);
  expect(book.priority(next)).toEqual([2, 3, 0, 1]);
  book.commit(next, next.reference);
  book.observe(4, 3, 5, "met");
  expect(book.report().find((r) => r.id === 5)).toMatchObject({
    status: "offered",
    closed: 4,
    escalated: false,
  });
});

test("readiness gaps, repeated blocks and missing edges never reset the clock or erase an escalation", () => {
  const book = recoveryObligations(facts);
  ordinary(
    book,
    queue(
      0,
      [1, 2, 3, 4],
      [
        [0, 1],
        [2, 3],
      ],
    ),
  );
  ordinary(book, queue(1, []));
  ordinary(
    book,
    queue(
      2,
      [5, 6, 4, 3],
      [
        [0, 1],
        [1, 2],
      ],
    ),
  );
  const rows = book.report();
  expect(rows).toHaveLength(2);
  expect(rows.find((r) => r.id === 3)).toMatchObject({
    opened: 0,
    due: 2,
    absent: 1,
    noEdge: 1,
    blocked: 0,
    escalated: true,
    status: "open",
  });
  expect(rows.find((r) => r.id === 4)).toMatchObject({
    opened: 0,
    due: 2,
    absent: 1,
    noEdge: 0,
    blocked: 1,
    escalated: true,
    status: "open",
  });
  rows[0].status = "offered";
  rows.pop();
  expect(book.report().map((r) => r.status)).toEqual(["open", "open"]);
  book.begin(3, [3]);
  const s = queue(
    3,
    [7, 8, 4],
    [
      [0, 1],
      [1, 2],
    ],
  );
  expect(book.priority(s)).toEqual([2]);
  expect(book.deadline(3)).toBe(Infinity);
  expect(book.deadline(4)).toBe(2);
  book.commit(s, s.reference);
  book.observe(3, 7, 8, "met");
  expect(book.report().find((r) => r.id === 3)).toMatchObject({
    status: "withdrawn",
    closed: 3,
    escalated: true,
  });
  expect(book.report().find((r) => r.id === 4)).toMatchObject({
    status: "open",
    due: 2,
    blocked: 2,
    escalated: true,
  });
  ordinary(book, queue(4, [4, 9], [[0, 1]]));
  expect(book.report().find((r) => r.id === 4)).toMatchObject({
    status: "offered",
    closed: 4,
    due: 2,
    blocked: 2,
    escalated: true,
  });
});

test("unresolved offers and invalid observations cannot advance time, duplicate claims or consume a real offer", () => {
  const book = recoveryObligations(facts);
  expect(() => book.report()).toThrow("UNRESOLVED_WEEK");
  expect(() => book.begin(1, [])).toThrow("INVALID_WEEK");
  book.begin(0, []);
  const s = queue(0, [5, 3], [[0, 1]]);
  expect(() => book.begin(1, [])).toThrow("INVALID_WEEK");
  expect(() => book.observe(0, 5, 3, "met")).toThrow(
    "INVALID_RECOVERY_OUTCOME",
  );
  book.commit(s, s.reference);
  expect(() => book.commit(s, s.reference)).toThrow("INVALID_WEEK");
  expect(() => book.begin(1, [])).toThrow("INVALID_WEEK");
  for (const args of [
    [1, 5, 3, "met"],
    [0, 5, 6, "met"],
    [0, 5, 3, "bad" as OfferResult],
    [0, "5" as unknown as number, 3, "met"],
  ] as const) {
    expect(() => book.observe(args[0], args[1], args[2], args[3])).toThrow(
      "INVALID_RECOVERY_OUTCOME",
    );
  }
  expect(() => book.report()).toThrow("UNRESOLVED_WEEK");
  book.observe(0, 3, 5, "noShow");
  expect(() => book.observe(0, 5, 3, "noShow")).toThrow(
    "INVALID_RECOVERY_OUTCOME",
  );
  expect(book.report()).toHaveLength(2);
  for (const bad of [[5, 5], [3, -1], [5, NaN], [5, 1.5], Array<number>(1)])
    expect(() => book.begin(1, bad)).toThrow("INVALID_WITHDRAWAL");
  expect(book.report().every((r) => r.status === "open")).toBe(true);
  book.begin(1, [5, 3]);
  expect(() => book.priority(queue(1, [5]))).toThrow("INVALID_RECOVERY_MEMBER");
  book.commit(queue(1, []), []);
  expect(() => book.begin(2, [3])).toThrow("INVALID_WITHDRAWAL");
  expect(book.report().every((r) => r.status === "withdrawn")).toBe(true);
});

test("malformed previews and releases can be retried without changing the claims", () => {
  const book = recoveryObligations(facts);
  ordinary(book, queue(0, [1, 2], [[0, 1]]), "cancelled");
  const s = queue(
    1,
    [1, 3, 2, 4],
    [
      [0, 1],
      [2, 3],
      [0, 2],
    ],
    2,
  );
  book.begin(1, []);
  expect(() => book.priority({ ...s, week: 0 })).toThrow("INVALID_WEEK");
  for (const ids of [[1, 1], [NaN], [2.3], [-1]])
    expect(() => book.priority({ ...s, ids })).toThrow(
      "INVALID_RECOVERY_MEMBER",
    );
  for (const pairs of [[{ a: 0, b: 3 }], [s.edges[0], s.edges[2]], s.edges])
    expect(() => book.commit(s, pairs)).toThrow();
  const bad = [{ a: 0, b: 4 }];
  expect(() => book.commit({ ...s, edges: bad }, bad)).toThrow();
  for (const reference of [[{ a: 0, b: 3 }], [s.edges[0], s.edges[2]]])
    expect(() => book.commit({ ...s, reference }, s.reference)).toThrow(
      "INVALID_RECOVERY_BATCH",
    );
  const release = { week: 1, recipients: [2, 4], neighbors: [] };
  for (const r of [
    { ...release, week: 0 },
    { ...release, recipients: [1, 4] },
    { ...release, neighbors: [1] },
    { ...release, neighbors: [8] },
    { ...release, neighbors: Array<number>(1) },
    { ...release, recipients: Array<number>(2) },
    { ...release, recipients: [2] },
  ])
    expect(() => book.commit(s, s.reference, r)).toThrow(
      "INVALID_RECOVERY_BATCH",
    );
  expect(book.priority(s)).toEqual([0, 2]);
  book.commit(s, s.reference, release);
  book.observe(1, 1, 3, "met");
  book.observe(1, 2, 4, "met");
  expect(book.report().map((r) => r.shifted)).toEqual([false, true]);
});

test("invalid member facts never partially close a previous claim or consume a recovery week", () => {
  let invalid = true;
  const book = recoveryObligations((id) => ({
    arrival: id === 4 && invalid ? 2 : 0,
    oneWindow: false,
  }));
  ordinary(book, queue(0, [1, 2], [[0, 1]]), "noShow");
  const s = queue(
    1,
    [1, 3, 2, 4],
    [
      [0, 1],
      [2, 3],
    ],
  );
  book.begin(1, []);
  expect(() => book.commit(s, s.reference)).toThrow("INVALID_RECOVERY_MEMBER");
  expect(book.priority(s)).toEqual([0, 2]);
  invalid = false;
  book.commit(s, s.reference);
  book.observe(1, 1, 3, "met");
  expect(book.report().find((r) => r.id === 2)).toMatchObject({
    due: 2,
    blocked: 1,
    status: "open",
  });
  expect(book.report()).toHaveLength(3);
});

test("planning never fetches member facts and a pending outcome uses its validated snapshot", () => {
  const inputs = { arrival: 0, oneWindow: true };
  const seen: number[] = [];
  const book = recoveryObligations((id) => {
    seen.push(id);
    return inputs;
  });
  const s = queue(0, [6, 8], [[0, 1]]);
  book.begin(0, []);
  book.priority(s);
  book.priority(s);
  expect(seen).toEqual([]);
  book.commit(s, s.reference);
  inputs.arrival = 8;
  inputs.oneWindow = false;
  book.observe(0, 6, 8, "cancelled");
  expect(seen).toEqual([6, 8]);
  expect(book.report()).toMatchObject([
    { id: 6, arrival: 0, oneWindow: true },
    { id: 8, arrival: 0, oneWindow: true },
  ]);
});
