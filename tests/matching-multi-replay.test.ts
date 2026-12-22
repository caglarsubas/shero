import { expect, test } from "vitest";
import type { Pair } from "../scripts/matching-research/allocator";
import {
  replay,
  type OfferResult,
  type Snapshot,
} from "../scripts/matching-research/dynamic";
import type { Schedule } from "../scripts/matching-research/dynamic-fixtures";

const ab = { a: 0, b: 1 },
  ac = { a: 0, b: 2 };
const bd = { a: 1, b: 3 },
  cd = { a: 2, b: 3 };
function week(
  reconfirmed: number[],
  edges: Pair[],
  cancellations: number[] = [],
  withdrawals: number[] = [],
) {
  return { reconfirmed, edges, cancellations, withdrawals };
}

for (const result of ["declined", "cancelled", "noShow"] as const) {
  test(`${result} consumes the offer and excludes the pair, while both members can retry`, () => {
    const all = [0, 1, 2, 3];
    const tape: Schedule = {
      arrival: [0, 0, 0, 0],
      initialWaitHours: [2, 1, 3, 4],
      weeks: [
        week(all, [ab, ac, bd, cd]),
        week([0, 1, 2], [cd, bd]),
        week(all, [cd, ac, bd], [1, 3]),
        week(all, [cd, ac, bd]),
        week(all, [ab, ac, bd, cd]),
      ],
    };
    const snapshots: Snapshot[] = [];
    const calls: number[][] = [];
    const { first, completed, rounds } = replay(
      tape,
      1,
      (s) => {
        snapshots.push(s);
        return s.reference;
      },
      (t, a, b) => {
        expect(snapshots).toHaveLength(t + 1);
        calls.push([t, a, b]);
        return t === 0 ? result : "met";
      },
    );
    // CD was a local 0-1 pair. No replacement can use its slot this week.
    expect(snapshots[0]).toMatchObject({ ids: [3, 2, 0, 1], reference: [ab] });
    expect(rounds[0].selected).toEqual([cd]);
    expect(rounds[0][result]).toEqual([cd]);
    expect(snapshots[1]).toMatchObject({ ids: [2, 0, 1], edges: [] });
    // D renews and keeps the original queue age. CD stays excluded.
    expect(snapshots[2]).toMatchObject({
      ids: [3, 2, 0, 1],
      waits: [340, 339, 338, 337],
      edges: [
        { a: 0, b: 3 },
        { a: 1, b: 2 },
      ],
    });
    expect(rounds[2]).toMatchObject({ selected: [bd], cancelled: [] });
    expect(snapshots[3]).toMatchObject({ ids: [2, 0], edges: [ab] });
    expect(snapshots[4].ids).toEqual([]);
    expect(calls).toEqual([
      [0, 2, 3],
      [2, 1, 3],
      [3, 0, 2],
    ]);
    expect(first).toEqual([3, 2, 0, 0]);
    expect(completed).toEqual([3, 2, 3, 2]);
  });
}

test("mixed outcomes stay separate and only meetings close both queues", () => {
  const ids = [0, 1, 2, 3, 4, 5, 6, 7];
  const ef = { a: 4, b: 5 },
    gh = { a: 6, b: 7 };
  const edges = [ab, cd, ef, gh];
  const tape: Schedule = {
    arrival: ids.map(() => 0),
    initialWaitHours: ids,
    weeks: [week(ids, edges, ids), week([1, 2, 3, 5, 7], edges, [], [0, 4, 6])],
  };
  const results: OfferResult[] = ["declined", "cancelled", "noShow", "met"];
  const full = replay(
    tape,
    4,
    (s) => s.reference,
    (_, a) => results[a / 2],
  );
  expect(full.rounds[0]).toMatchObject({
    selected: edges,
    declined: [ab],
    cancelled: [cd],
    noShow: [ef],
  });
  expect(full.rounds[1]).toMatchObject({
    selected: [],
    declined: [],
    cancelled: [],
    noShow: [],
  });
  expect(full.first).toEqual(ids.map(() => 0));
  expect(full.completed).toEqual([-1, -1, -1, -1, -1, -1, 0, 0]);
  expect(full.withdrawn).toEqual([1, -1, -1, -1, 1, -1, -1, -1]);
  // Without a resolver the original tape cancellation flags still apply.
  const original = replay(tape, 4, (s) => s.reference);
  expect(original.rounds[0].cancelled).toEqual(edges);
  expect(original.rounds[0]).not.toHaveProperty("declined");
  expect(original.rounds[0]).not.toHaveProperty("noShow");
});

test("invalid outcomes fail and unselected or forbidden pairs never reach the resolver", () => {
  const tape: Schedule = {
    arrival: [0, 0, 0],
    initialWaitHours: [0, 0, 0],
    weeks: [week([0, 1, 2], [ab])],
  };
  for (const bad of ["accepted", undefined, null, false])
    expect(() =>
      replay(
        tape,
        1,
        (s) => s.reference,
        () => bad as OfferResult,
      ),
    ).toThrow("INVALID_OFFER_RESULT");
  let calls = 0;
  const resolve = (): OfferResult => {
    calls++;
    return "met";
  };
  expect(() => replay(tape, 1, () => [ac], resolve)).toThrow(
    "INVALID_SELECTION",
  );
  const empty = replay(tape, 1, () => [], resolve);
  expect(empty.first).toEqual([-1, -1, -1]);
  expect(calls).toBe(0);
});
