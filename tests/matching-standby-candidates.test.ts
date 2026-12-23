import { expect, test } from "vitest";
import {
  waitReference,
  type Pair,
} from "../scripts/matching-research/allocator";
import type { Snapshot } from "../scripts/matching-research/dynamic";
import { recoveryObligations } from "../scripts/matching-research/recovery-obligations";
import {
  recoveryOutreach,
  type StandbyEvent,
} from "../scripts/matching-research/renewal";
import { memberHistory } from "../scripts/matching-research/counterfactual-state";
import { lastOptions } from "../scripts/matching-research/standby-schedule";

function snapshot(week: number, ids: number[], edges: Pair[] = []): Snapshot {
  return {
    week,
    ids,
    waits: ids.map(() => 1),
    edges,
    capacity: 1,
    reference: waitReference(ids.length, edges, 1).batch,
    deferred: [],
  };
}
function queue(excluded = -1) {
  const book = recoveryObligations(() => ({ arrival: 0, oneWindow: false }));
  book.begin(0, []);
  const before = snapshot(
    0,
    [0, 1, 2, 3, 4],
    [1, 2, 3, 4].map((b) => ({ a: 0, b })),
  );
  book.commit(before, before.reference);
  book.observe(0, 0, 1, "met");
  book.begin(1, []);
  const calls: number[] = [],
    events: StandbyEvent[] = [],
    ranked: number[] = [];
  const planner = recoveryOutreach(
    "protectCredit",
    book,
    [
      { a: 2, b: 5 },
      { a: 2, b: 6 },
      { a: 3, b: 5 },
      { a: 4, b: 5 },
    ],
    (_week, id) => {
      if (id < 5) throw new Error("ABSENT_SCHEDULE_READ");
      return 1;
    },
    {
      optedIn: (id) => id !== excluded,
      ask: (id, _, role) => {
        calls.push(id);
        return { id, role, answer: "confirm", window: 1 };
      },
    },
  );
  const submit = (safe: (id: number, other: number) => boolean) =>
    planner.prepareRequest(
      snapshot(1, [5, 6]),
      () => true,
      (p) => {
        ranked.push(p.id);
        return safe(p.id, p.partner) ? 1 : -1;
      },
      (e) => events.push(e),
    );
  return { book, planner, submit, calls, events, ranked };
}
test("the primary keeps priority if even one permitted partner survives screening", () => {
  const t = queue();
  const request = t.submit((id, p) => id === 3 || p === 6);
  expect(t.ranked).toEqual([2, 2]);
  expect(request?.proposal).toMatchObject({ id: 2, partner: 6 });
  expect(t.calls).toEqual([]);
  expect(t.events).toEqual([]);
  request?.finish(undefined);
  expect(t.planner.contacts).toHaveLength(0);
});
test("only a fully screened alternate can be contacted and the original clock is unchanged", () => {
  const t = queue();
  const before = t.book.active(2);
  const request = t.submit((id) => id === 3);
  expect(t.events).toEqual([
    { week: 1, primary: 2, alternate: 3, accepted: true },
  ]);
  expect(t.ranked).toEqual([2, 2, 3]);
  expect(t.calls).toEqual([]);
  if (!request) throw new Error("MISSING_BACKUP");
  expect(request.proposal).toMatchObject({ opened: 0, id: 3, partner: 5 });
  const replies = request.dispatch();
  expect(t.calls).toEqual([3]);
  expect(() => request.dispatch()).toThrow("DUPLICATE_DISPATCH");
  expect(request.finish({ replies })).toEqual({ a: 3, b: 5 });
  expect(t.book.active(2)).toEqual(before);
  expect(t.book.active(3)?.status).toBe("open");
  expect(t.planner.contacts).toHaveLength(1);
});
test("rejection of the second viable claimant ends the search and opt-outs do not consume a slot", () => {
  const x = queue();
  expect(x.submit((id) => id === 4)).toBeUndefined();
  expect(x.ranked).toEqual([2, 2, 3]);
  expect(x.events[0]).toMatchObject({ accepted: false, alternate: 3 });
  expect(x.calls).toEqual([]);
  const y = queue(3);
  expect(y.submit((id) => id === 4)?.proposal.id).toBe(4);
  expect(y.ranked).toEqual([2, 2, 4]);
  expect(y.events[0]).toMatchObject({ accepted: true, alternate: 4 });
});
test("a preview cannot silently omit risk evaluation or invent a result for a missing backup", () => {
  const t = queue();
  expect(() =>
    t.planner.prepareRequest(
      snapshot(1, [5, 6]),
      () => true,
      undefined,
      () => {},
    ),
  ).toThrow("MISSING_STANDBY_SCREEN");
  const x = queue();
  expect(
    x.planner.prepareRequest(
      snapshot(1, [6]),
      () => true,
      () => -1,
      (e) => x.events.push(e),
    ),
  ).toBeUndefined();
  expect(x.events).toEqual([{ week: 1, primary: 2, accepted: false }]);
  expect(x.calls).toEqual([]);
});
test("loss of one or both remaining links vetoes a request for a single-window bystander, even while absent", () => {
  function check(peers: number[], limited = true, served = false) {
    const ids = served ? [1, 2, 3] : [1, 3];
    const view = snapshot(0, ids, served ? [{ a: 1, b: 2 }] : []);
    const state = memberHistory().snapshot(
      {
        pool: 0,
        snapshot: view,
        present: [0, 1, 2, 3],
        proposal: {
          id: 0,
          partner: 1,
          opened: 0,
          week: 0,
          kind: "renew",
          windows: 1,
        },
        available: (a, b) => a !== b,
        checkpoint: {
          week: 0,
          prior: 0,
          features: [],
          exposed: [],
          doubles: [],
          fragile: [],
        },
      },
      {
        arrival: () => 0,
        limited: (id) => id === 2 && limited,
        neighbors: (id) =>
          id === 2 ? peers : [0, 1, 2].filter((i) => i !== id),
        fit: () => ({ lower: 1, scored: true }),
      },
      { activeWeeks: 26, busy: false, pressure: false },
    );
    return lastOptions(state);
  }
  expect(check([0])).toEqual([2]);
  expect(check([0, 1])).toEqual([2]);
  expect(check([1, 4])).toEqual([2]); // A future member cannot serve as an alternative.
  expect(check([0, 1, 3])).toEqual([]);
  expect(check([])).toEqual([]);
  expect(check([1], false)).toEqual([]);
  expect(check([0], true, true)).toEqual([]);
});
