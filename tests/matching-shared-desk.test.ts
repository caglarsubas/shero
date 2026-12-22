import { expect, test, vi } from "vitest";
import type { Load } from "../scripts/matching-research/async-renewal";
import type { Reply } from "../scripts/matching-research/renewal";
import {
  sharedDesk,
  type Forecaster,
  type Pending,
} from "../scripts/matching-research/shared-desk";
import {
  teamSize,
  type SharedRule,
} from "../scripts/matching-research/shared-types";

const full = Array.from({ length: teamSize }, () => ({
  base: 3,
  movable: true,
  standby: true,
  available: true,
}));
const short = full.map((s) => ({ ...s, base: 2, movable: false }));
const empty = Array<undefined>(teamSize).fill(undefined);
const zero = () => ({ offer: 0, meeting: 0, access: 0 });

function setup(
  policy: SharedRule,
  {
    load = "normal",
    replyAt = () => 30,
    expires = () => Infinity,
    score = zero,
  }: {
    load?: Load;
    replyAt?: (pool: number, id: number) => number;
    expires?: (pool: number, id: number) => number;
    score?: Forecaster;
  } = {},
) {
  const clocks = full.map((_, pool) => ({
    delay: vi.fn((_: number, id: number, sent = 0) => replyAt(pool, id) - sent),
    lapse: vi.fn((_: number, id: number) => expires(pool, id)),
  }));
  const desk = sharedDesk(policy, load, clocks, score);
  desk.schedule(0, full, empty);
  return { ...desk, clocks };
}

function request(
  week: number,
  coordinate = false,
  answer: Reply["answer"] = "confirm",
) {
  const id = 2 * week,
    partner = id + 1;
  const dispatch = vi.fn(() =>
    (coordinate ? [id, partner] : [id]).map((person): Reply => {
      const value = coordinate && person === id ? "confirm" : answer;
      return {
        id: person,
        role: !coordinate ? "renew" : person === id ? "keep" : "move",
        answer: value,
        ...(value === "confirm" && { window: 1 }),
      };
    }),
  );
  const finish = vi.fn<Pending["finish"]>((r) => {
    if (r && !r.withheld && r.replies.every((p) => p.answer === "confirm"))
      return { a: id, b: partner };
  });
  return {
    arrival: 0,
    due: week + 1,
    oneWindow: false,
    dispatch,
    finish,
    proposal: {
      week,
      opened: week - 1,
      id,
      partner,
      windows: 1,
      ...(coordinate
        ? { kind: "coordinate", mover: partner }
        : { kind: "renew" }),
    },
  } satisfies Pending;
}

test("a scarce desk commits admissions without querying denied or future responses", () => {
  function compare(late: boolean) {
    const desk = setup("split", {
      load: "busy",
      replyAt: () => (late ? 2880 : 30),
      expires: () => (late ? 300 : Infinity),
    });
    const cases = full.map(() => request(1));
    desk.schedule(1, short, cases);
    const w = desk.weeks[1];
    expect(w.available).toBe(20);
    expect(w.shiftCaps).toEqual([11, 6, 3]);
    for (const pool of [3, 0]) {
      expect(cases[pool].dispatch).not.toHaveBeenCalled();
      expect(cases[pool].finish).toHaveBeenCalledExactlyOnceWith(undefined);
      expect(desk.clocks[pool].delay).not.toHaveBeenCalled();
      expect(desk.clocks[pool].lapse).not.toHaveBeenCalled();
    }
    expect(w.minutes).toEqual(late ? [6, 0, 0] : [10, 4, 0]);
    return w.tickets.map((t) => [t.pool, t.sent]);
  }
  const early = compare(false);
  expect(early).toEqual([
    [1, 3],
    [2, 6],
    [3, undefined],
    [0, undefined],
  ]);
  expect(compare(true)).toEqual(early);
});

test("coordination priority moves one eligible case ahead of the rotating admission order", () => {
  for (const policy of ["split", "priority"] as const) {
    const desk = setup(policy, { load: "busy" });
    const offered = desk.schedule(
      1,
      short,
      full.map((_, pool) => request(1, pool === 0)),
    );
    const admitted = desk.weeks[1].tickets.filter((t) => t.sent);
    expect(admitted.map((t) => t.pool)).toEqual(
      policy === "priority" ? [0, 1] : [1, 2],
    );
    // Although the two cases fit the 20-minute budget, the handoff leaves
    // 1, 3 and 3 minutes in separate shifts. A renewal needs four together.
    if (policy === "priority") {
      expect(desk.weeks[1].minutes).toEqual([10, 3, 0]);
      expect(admitted[1].status).toBe("unreviewed");
      expect(offered.map(Boolean)).toEqual([true, false, false, false]);
    } else expect(offered.map(Boolean)).toEqual([false, true, true, false]);
  }
});

test("ties rotate and a past staffing denial takes precedence until the pool is served", () => {
  const desk = setup("singleShift", { load: "busy" });
  for (const week of [1, 2, 3, 4, 5]) {
    // A one-window claim in a recently served pool cannot jump prior denials.
    const cases = full.map((_, pool) => ({
      ...request(week),
      oneWindow: week === 2 && pool === 1,
    }));
    desk.schedule(week, short, cases);
  }
  const admitted = desk.weeks
    .slice(1)
    .map((w) => w.tickets.filter((t) => t.sent));
  expect(admitted.map((ts) => ts.map((t) => t.pool))).toEqual([
    [1],
    [2],
    [3],
    [0],
    [1],
  ]);
  expect(admitted.map(([t]) => t.denials)).toEqual([0, 1, 2, 3, 3]);
});

test("four-week limits use actual minutes, expire on time, and block before any prompt", () => {
  const desk = setup("together");
  for (const week of [1, 2, 3, 4, 5])
    desk.schedule(
      week,
      full,
      full.map(() => request(week)),
    );
  const weeks = desk.weeks.slice(1);
  expect(weeks.map((w) => w.available)).toEqual([40, 36, 8, 1, 29]);
  expect(weeks.map((w) => w.minutes)).toEqual([
    [20, 8, 0],
    [20, 8, 0],
    [7, 0, 0],
    [0, 0, 0],
    [20, 8, 0],
  ]);
  expect(
    weeks[3].tickets.every((t) => t.status === "workload" && !t.sent),
  ).toBe(true);
});

test("pooling can borrow unused weekly and rolling minutes from other pools", () => {
  for (const policy of ["local", "priority"] as const) {
    const desk = setup(policy);
    for (const week of [1, 2, 3, 4, 5, 6]) {
      const item = request(week, week === 1);
      desk.schedule(week, week === 1 ? short : full, [
        item,
        undefined,
        undefined,
        undefined,
      ]);
    }
    // Locally, a short roster cannot reserve ten minutes. Two seven-minute
    // renewals then exhaust its usable four-week allowance until week six.
    expect(desk.weeks.slice(1).map((w) => w.tickets[0].status)).toEqual(
      policy === "local"
        ? [
            "workload",
            "approved",
            "approved",
            "workload",
            "workload",
            "approved",
          ]
        : Array(6).fill("approved"),
    );
  }
});

test("a single reviewer never overlaps dispatches, checks or a handoff across four pools", () => {
  const desk = setup("split");
  desk.schedule(
    1,
    full,
    full.map(() => request(1, true)),
  );
  const w = desk.weeks[1];
  expect(w.tickets.map((t) => t.sent)).toEqual([5, 10, 15, 20]);
  expect(w.minutes).toEqual([22, 11, 4]);
  expect(w.tickets.every((t) => t.status === "approved")).toBe(true);
  expect(
    w.tickets.flatMap((t) => t.parts.map((p) => [p.shift, p.start, p.finish])),
  ).toEqual([
    [0, 450, 452],
    [1, 1890, 1893],
    [1, 1893, 1897],
    [1, 1897, 1901],
    [2, 2865, 2869],
  ]);
});

test("the same staggered replies close under a single shift, wait for both, or split with one handoff minute", () => {
  for (const policy of ["singleShift", "together", "split"] as const) {
    const desk = setup(policy, { replyAt: (_, id) => (id === 2 ? 1890 : 450) });
    const [pair] = desk.schedule(1, full, [
      request(1, true),
      undefined,
      undefined,
      undefined,
    ]);
    const [t] = desk.weeks[1].tickets;
    expect(pair).toEqual(policy === "singleShift" ? undefined : { a: 2, b: 3 });
    expect(t.status).toBe(policy === "singleShift" ? "unreviewed" : "approved");
    expect(t.parts).toEqual(
      policy === "singleShift"
        ? []
        : policy === "together"
          ? [{ shift: 1, start: 1890, finish: 1894, ids: [2, 3] }]
          : [
              { shift: 0, start: 450, finish: 452, ids: [3] },
              { shift: 1, start: 1890, finish: 1893, ids: [2] },
            ],
    );
  }
});

test("unfinished handoffs get the next review before earlier admissions", () => {
  const desk = setup("split", {
    replyAt: (pool, id) => (pool === 2 && id === 2 ? 30 : 1500),
  });
  desk.schedule(1, full, [undefined, request(1), request(1, true), undefined]);
  const [first, second] = desk.weeks[1].tickets;
  expect(first.pool).toBe(1);
  expect(second.parts[1]).toEqual({
    shift: 1,
    start: 1890,
    finish: 1893,
    ids: [3],
  });
  expect(first.parts[0].start).toBe(1893);
});

test("a lapse stops the next shift or voids a completed review at the cutoff", () => {
  for (const expiry of [1890, 2880]) {
    const desk = setup("split", {
      replyAt: (_, id) => (id === 2 ? 30 : 1500),
      expires: (_, id) => (id === 3 ? expiry : Infinity),
    });
    const item = request(1, true);
    const [pair] = desk.schedule(1, full, [
      item,
      undefined,
      undefined,
      undefined,
    ]);
    expect(pair).toBeUndefined();
    expect(item.finish.mock.calls[0][0]?.withheld).toBe("stale");
    expect(desk.weeks[1].minutes).toEqual([7, expiry === 1890 ? 0 : 3, 0]);
  }
});

test("a partner decline ends a partial check and reaches only the right pool when it arrives", () => {
  for (const at of [1500, 2880, 10081]) {
    const desk = setup("split", { replyAt: (_, id) => (id === 2 ? 30 : at) });
    const item = request(1, true, "decline");
    const [pair] = desk.schedule(1, full, [
      item,
      undefined,
      undefined,
      undefined,
    ]);
    expect(pair).toBeUndefined();
    expect(desk.weeks[1].minutes).toEqual([7, 0, 0]);
    expect(item.finish.mock.calls[0][0]?.replies[1].answer).toBe(
      at < 2880 ? "decline" : "silent",
    );
    expect(desk.stopped(0, 2, 3)).toBe(at <= 10080);
    expect(desk.stopped(0, 3, 3)).toBe(true);
    expect(desk.stopped(0, 3, 2)).toBe(false);
    expect(desk.stopped(1, 3, 3)).toBe(false);
  }
});

test("risk is charged per pool after approval only and excludes a high-risk priority case before dispatch", () => {
  const desk = setup("priority", { score: () => ({ ...zero(), offer: 0.07 }) });
  desk.schedule(1, full, [
    request(1, false, "silent"),
    request(1),
    undefined,
    undefined,
  ]);
  const denied = request(2, true);
  desk.schedule(2, full, [request(2), denied, undefined, undefined]);
  expect(denied.dispatch).not.toHaveBeenCalled();
  expect(desk.weeks[2].tickets.map((t) => [t.pool, t.prior, t.status])).toEqual(
    [
      [0, 0, "approved"],
      [1, 1, "risk"],
    ],
  );
});
