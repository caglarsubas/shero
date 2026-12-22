import assert from "node:assert/strict";
import { expect, test } from "vitest";
import {
  replay,
  replayRounds,
  type Snapshot,
} from "../scripts/matching-research/dynamic";
import type { Schedule } from "../scripts/matching-research/dynamic-fixtures";
import { recoveryObligations } from "../scripts/matching-research/recovery-obligations";
import { recoveryOutreach } from "../scripts/matching-research/renewal";

const first = { a: 0, b: 1 };
const missed = { a: 0, b: 2 };
const recovery = { a: 2, b: 3 };
const reference = (s: Snapshot) => s.reference;
const tape: Schedule = {
  arrival: [0, 0, 0, 1, 2],
  initialWaitHours: [14, 10, 6, 0, 0],
  weeks: [
    {
      reconfirmed: [0, 1, 2],
      edges: [first, missed],
      withdrawals: [],
      cancellations: [],
    },
    { reconfirmed: [3], edges: [recovery], withdrawals: [], cancellations: [] },
    {
      reconfirmed: [2, 3, 4],
      edges: [recovery],
      withdrawals: [],
      cancellations: [],
    },
  ],
};

test("every pool prepares before any current staffing, selection or outcome, regardless of resume order", () => {
  const original = structuredClone(tape);
  const pools = [0, 1, 2, 3];
  const prepared = tape.weeks.map(() => new Set<number>());
  const stages = pools.map(() => [] as string[]);
  const approvals = new Set<number>();
  const members = pools.map(() => [] as number[][]);
  const checks = pools.map(() => [] as ((a: number, b: number) => boolean)[]);
  const runners = pools.map((pool) =>
    replayRounds(
      tape,
      {
        base: 1,
        addSlot(s) {
          stages[pool].push(`staff ${s.week}`);
          return false;
        },
      },
      (s) => {
        stages[pool].push(`choose ${s.week}`);
        return s.reference;
      },
      (week) => {
        stages[pool].push(`resolve ${week}`);
        return "met";
      },
      (week) => stages[pool].push(`begin ${week}`),
      (s) => {
        expect(prepared[s.week]).toEqual(new Set(pools));
        stages[pool].push(`confirm ${s.week}`);
        expect(s.ids).toEqual(members[pool][s.week]);
        expect(s.capacity).toBe(1);
        if (s.week === 1 && approvals.has(pool)) return recovery;
      },
      (s, available) => {
        prepared[s.week].add(pool);
        stages[pool].push(`prepare ${s.week}`);
        members[pool].push([...s.ids]);
        checks[pool].push(available);
        // Changes to the draft must not influence confirmation or allocation.
        s.ids.length = s.edges.length = s.reference.length = 0;
        s.capacity = 0;
      },
    ),
  );
  expect(stages.flat()).toEqual([]);
  for (let t = 0; t < tape.weeks.length; t++) {
    for (const pool of t % 2 ? pools.toReversed() : pools) {
      expect(runners[pool].next()).toEqual({ done: false, value: t });
      expect(stages[pool].slice(-2)).toEqual([`begin ${t}`, `prepare ${t}`]);
    }
    for (const log of stages)
      for (const step of ["confirm", "staff", "choose", "resolve"])
        expect(log).not.toContain(`${step} ${t}`);
    if (t === 1) {
      expect(members.map((views) => views[t])).toEqual([[3], [3], [3], [3]]);
      approvals.add(0);
      approvals.add(2);
    }
  }
  for (const pool of pools.toReversed()) {
    const confirm = (s: Snapshot) =>
      s.week === 1 && approvals.has(pool) ? recovery : undefined;
    const result = runners[pool].next();
    assert(result.done);
    expect(result.value).toEqual(
      replay(tape, 1, reference, () => "met", undefined, confirm),
    );
    expect(result.value.completed[2]).toBe(approvals.has(pool) ? 1 : 2);
    expect(runners[pool].next().done).toBe(true);
    // Retaining an earlier eligibility predicate cannot reveal a later meeting.
    expect(checks[pool][0](0, 1)).toBe(true);
    expect(checks[pool][0](2, 3)).toBe(false);
    expect(checks[pool][1](2, 3)).toBe(true);
    expect(checks[pool][2](2, 3)).toBe(!approvals.has(pool));
  }
  expect(tape).toEqual(original);
});

test("resume revalidates the original graph even if preparation removed every competing edge", () => {
  const runner = replayRounds(
    tape,
    1,
    reference,
    undefined,
    undefined,
    () => first,
    (s) => {
      s.edges.length = 0;
    },
  );
  expect(runner.next()).toEqual({ value: 0, done: false });
  expect(() => runner.next()).toThrow("INVALID_RENEWAL");
});

function claim() {
  const book = recoveryObligations((id) => ({
    arrival: 0,
    oneWindow: id === 2,
  }));
  book.begin(0, []);
  book.commit(
    {
      week: 0,
      ids: [0, 1, 2],
      waits: [14, 10, 6],
      edges: [first, missed],
      reference: [first],
      capacity: 1,
      deferred: [],
    },
    [first],
  );
  book.observe(0, 0, 1, "met");
  const sent: number[] = [];
  const planner = recoveryOutreach(
    "combined",
    book,
    [recovery],
    (_, id) => (id === 2 ? 1 : 6),
    {
      optedIn: () => true,
      ask(id, _, role, windows) {
        sent.push(id);
        return { id, role, answer: "confirm", window: windows & -windows };
      },
    },
  );
  function prepare(week: number, ids = [3]) {
    book.begin(week, []);
    const view: Snapshot = {
      week,
      ids,
      waits: ids.map(() => 168),
      edges: [],
      deferred: [],
      capacity: 1,
      reference: [],
    };
    const request = planner.prepareRequest(view, () => true);
    assert(request);
    return { view, request };
  }
  return { book, sent, prepare, ...planner };
}

test("preparing, dispatching and finishing a coordination request are separate single-use steps", () => {
  const { prepare, prepareRequest, contacts, sent, book } = claim();
  const { request, view } = prepare(1, [2, 3]);
  expect(sent).toEqual([]);
  expect(() => prepareRequest(view, () => true)).toThrow("INVALID_WEEK");
  request.proposal.id = 0;
  const replies = request.dispatch();
  expect(sent).toEqual([2, 3]);
  expect(contacts).toEqual([]);
  expect(() => request.dispatch()).toThrow("DUPLICATE_DISPATCH");
  expect(request.finish({ replies })).toEqual(recovery);
  expect(() => request.finish({ replies })).toThrow("EXPIRED_REQUEST");
  expect(() => request.dispatch()).toThrow("EXPIRED_REQUEST");
  expect(sent).toEqual([2, 3]);
  expect(contacts).toHaveLength(1);
  expect(contacts[0]).toMatchObject({
    id: 2,
    partner: 3,
    confirmed: true,
    kind: "coordinate",
  });
  expect(book.active(2)?.status).toBe("open");
});

test("refusing a proposal before dispatch uses no contact and permits a fresh request next week", () => {
  const { prepare, sent, contacts, book } = claim();
  const { request, view } = prepare(1);
  expect(request.finish(undefined)).toBeUndefined();
  expect(() => request.dispatch()).toThrow("EXPIRED_REQUEST");
  expect(sent).toEqual([]);
  expect(contacts).toEqual([]);
  book.commit(view, []);
  const fresh = prepare(2).request;
  expect(fresh.finish({ replies: fresh.dispatch() })).toEqual(recovery);
  expect(contacts.map((c) => c.week)).toEqual([2]);
});

test("advancing a pool invalidates both undelivered and dispatched request handles", () => {
  for (const dispatch of [false, true]) {
    const { prepare, contacts, sent, book } = claim();
    const { request, view } = prepare(1);
    const delivery = dispatch ? { replies: request.dispatch() } : undefined;
    book.commit(view, []);
    prepare(2);
    expect(() => request.dispatch()).toThrow("EXPIRED_REQUEST");
    expect(() => request.finish(delivery)).toThrow("EXPIRED_REQUEST");
    expect(sent).toEqual(dispatch ? [2] : []);
    expect(contacts).toEqual([]);
  }
});

test("an invalid finish cannot fabricate, erase or rewrite dispatched evidence, even on retry", () => {
  for (const mode of ["fabricate", "erase", "rewrite"]) {
    const { prepare, contacts } = claim();
    const { request } = prepare(1);
    const replies = mode === "fabricate" ? [] : request.dispatch();
    if (mode === "rewrite") replies[0].window = 4;
    const delivery = mode === "erase" ? undefined : { replies };
    expect(() => request.finish(delivery)).toThrow("INVALID_DELIVERY");
    expect(() => request.finish(undefined)).toThrow("EXPIRED_REQUEST");
    expect(contacts).toEqual([]);
  }
});

test("a verified reply withheld for staleness is a contact, never a reusable pair approval", () => {
  const { prepare, contacts } = claim();
  const { request } = prepare(1);
  const replies = request.dispatch();
  expect(request.finish({ replies, withheld: "stale" })).toBeUndefined();
  expect(contacts[0]).toMatchObject({ confirmed: true, withheld: "stale" });
  expect(() => request.finish({ replies })).toThrow("EXPIRED_REQUEST");
  expect(contacts).toHaveLength(1);
});
