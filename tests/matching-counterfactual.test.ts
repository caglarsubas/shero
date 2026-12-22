import { test, expect } from "vitest";
import { transitions } from "../scripts/matching-research/benchmark-counterfactual";
import {
  effects,
  sampleShard,
} from "../scripts/matching-research/counterfactual-pairs";
import {
  memberHistory,
  individualNames,
  type CurrentFacts,
} from "../scripts/matching-research/counterfactual-state";
import {
  loadInstrument,
  estimate,
  repeatChances,
  type Forecast,
} from "../scripts/matching-research/counterfactual-model";
import { review } from "../scripts/matching-research/counterfactual-policy";
import { streamHistory } from "../scripts/matching-research/continuous-history";
import type { Candidate } from "../scripts/matching-research/continuous-trial";
import {
  replay,
  replayRounds,
  type Snapshot,
} from "../scripts/matching-research/dynamic";
import { recoveryObligations } from "../scripts/matching-research/recovery-obligations";
import { recoveryOutreach } from "../scripts/matching-research/renewal";

const view = (week: number, ids: number[]): Snapshot => ({
  week,
  ids,
  reference: [],
  edges: [],
  waits: ids.map(() => 24),
  capacity: 2,
  deferred: [],
});
const cfg = { activeWeeks: 26, pressure: false, busy: false };
function history(weeks: number[], met = -1) {
  const arrival = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2];
  const tape = {
    arrival,
    initialWaitHours: arrival.map(() => 0),
    weeks: Array.from({ length: 12 }, (_, i) => ({
      edges: weeks.includes(i) ? [{ a: i, b: 13 }] : [],
      withdrawals: [],
      reconfirmed: weeks.includes(i) ? [i, 13] : [],
      cancellations: [],
    })),
  };
  return replay(
    tape,
    1,
    (s) => s.reference,
    (w) => (w === met ? "met" : "declined"),
  );
}

test("paired comparisons count a threshold crossing once, separately from persistent losses and prevention", () => {
  const arrival = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2];
  const ref = history([2, 4, 6, 9]),
    single = history([2, 4, 6]),
    double = history([2, 4]);
  expect(effects(arrival, ref, double, single)[13]).toMatchObject({
    added: true,
    prevented: false,
    withRepeat: true,
    withoutRepeat: false,
  });
  expect(effects(arrival, ref, single, double)[13]).toMatchObject({
    added: false,
    prevented: true,
  });
  expect(effects(arrival, ref, history([]), double)[13]).toMatchObject({
    added: false,
    prevented: false,
    withRepeat: true,
    withoutRepeat: true,
  });
  expect(effects(arrival, ref, history([3], 3), ref)[13].added).toBe(false);
  expect(
    effects(arrival, ref, history([6], 6), history([5], 5))[13],
  ).toMatchObject({ lostMeeting: true, lostOffer: true });
  expect(
    effects(arrival, ref, history([5], 5), history([6], 6))[13],
  ).toMatchObject({ gainedMeeting: true, gainedOffer: true });
});
test("transition counts distinguish churn from net change, with stable signed keys", () => {
  expect(transitions([1, -2, 3], [1, -4, 5])).toEqual({ more: 2, less: 2 });
  expect(() => transitions([3], [-3])).toThrow("INCONSISTENT_REFERENCE");
  for (const values of [[0], [4, 4], [-3, 3], [1.5]])
    expect(() => transitions(values, [])).toThrow("INVALID_TRANSITION");
  expect(() => sampleShard(230000)).toThrow("INVALID_SAMPLE");
});
test("temporarily absent members stay visible, later entrants, withdrawals and completions stay hidden", () => {
  const tape = {
    arrival: [0, 0, 0, 0, 2],
    initialWaitHours: [0, 0, 0, 0, 0],
    weeks: [
      {
        edges: [{ a: 0, b: 1 }],
        withdrawals: [],
        reconfirmed: [0, 1, 2],
        cancellations: [],
      },
      { edges: [], withdrawals: [3], reconfirmed: [], cancellations: [] },
      { edges: [], withdrawals: [], reconfirmed: [4], cancellations: [] },
    ],
  };
  const events: number[][] = [];
  const it = replayRounds(
    tape,
    1,
    (s) => s.reference,
    undefined,
    undefined,
    () => undefined,
    (_s, _available, present) => events.push([...present]),
  );
  expect(Array.from(it)).toEqual([0, 1, 2]);
  expect(events).toEqual([[0, 1, 2, 3], [2], [2, 4]]);
});
function preview() {
  const book = memberHistory(),
    stream = streamHistory(() => false, false, false, 26);
  const first = view(0, [41, 42, 49]);
  first.edges = [{ a: 0, b: 2 }];
  for (const ledger of [book, stream]) {
    const commit = "record" in ledger ? ledger.record : ledger.commit;
    commit(first, [], undefined);
  }
  const s = view(1, [41, 42]);
  const proposal = {
    id: 41,
    partner: 42,
    week: 1,
    kind: "coordinate" as const,
    windows: 1,
    opened: 0,
    mover: 41,
  };
  const req = { proposal, arrival: 0, oneWindow: false, due: 2 };
  const available = (a: number, b: number) => a !== b;
  const checkpoint = stream.preview(s, req, available, false);
  const c: Candidate = {
    pool: 0,
    snapshot: s,
    proposal,
    available,
    present: [41, 42, 49],
    checkpoint,
  };
  const facts: CurrentFacts = {
    arrival: () => 0,
    limited: (id) => id === 49,
    neighbors: (id) => (id === 41 ? [42, 49, 72] : [41]),
    fit: () => ({ scored: true, lower: 0.5 }),
  };
  return { c, facts, book, req, stream };
}
test("unconfirmed future connections and queue order cannot alter a present person's score", () => {
  const { c, facts, book } = preview();
  const x = book.snapshot(c, facts, cfg, false);
  const y = book.snapshot(
    { ...c, snapshot: view(1, [42, 41]) },
    {
      ...facts,
      neighbors: (id) => [...facts.neighbors(id)].filter((i) => i !== 72),
    },
    cfg,
    false,
  );
  expect(x).toEqual(y);
  const affected = x.members[2];
  expect(affected.id).toBe(49);
  for (const name of ["connected", "onlyLink"] as const)
    expect(affected.features[individualNames.indexOf(name)]).toBe(1);
  expect(affected.features[individualNames.indexOf("misses")]).toBe(0.25);
  const { models } = loadInstrument();
  const scores = estimate(models, x);
  expect(scores.members.map((m) => m.id)).toEqual([41, 42, 49]);
  for (const v of scores.members)
    expect(v.withRequest - v.withoutRequest).toBeCloseTo(v.change);
  expect(scores.members[2].benefit).toBe(0);
  expect(estimate(models, y)).toEqual(scores);
  x.common[0] = NaN;
  expect(() => estimate(models, x)).toThrow("INVALID_COUNTERFACTUAL_FEATURES");
});
test("risk previews are read-only and a new offer clears the same member's exposure", () => {
  const { c, book, facts, stream, req } = preview();
  const approval = { a: 41, b: 42 },
    chosen = [{ a: 0, b: 1 }];
  expect(stream.preview(c.snapshot, req, c.available)).toEqual(c.checkpoint);
  book.snapshot(c, facts, cfg, false);
  book.snapshot(c, facts, cfg);
  stream.commit(c.snapshot, chosen, approval);
  book.record(c.snapshot, chosen, approval);
  const tick = (week: number) =>
    book.snapshot(
      { ...c, snapshot: view(week, [42, 41, 49]) },
      facts,
      cfg,
      false,
    ).members[2].features[individualNames.indexOf("priorExposure")];
  expect(tick(2)).toBe(1);
  book.record(view(2, [49, 50]), chosen, undefined);
  expect(tick(3)).toBe(0);
  expect(() => book.record(view(2, []), [], undefined)).toThrow("OUT_OF_ORDER");
});
const limits = {
  member: 0.03,
  access: 0.06,
  future: 0.08,
  futureRepeat: 0.1,
  benefit: 0.2,
};
const base: Forecast = {
  members: [
    { id: 10, ...repeatChances(0.01, 0, 0.2), access: 0, benefit: 0.7 },
    { id: 92, ...repeatChances(0.01, 0.4, 0), access: 0.02, benefit: 0 },
  ],
  futureAccess: 0.05,
  futureRepeat: 0.08,
};
test("a large benefit and even a negative net risk never excuse one person's added loss", () => {
  const p = structuredClone(base);
  Object.assign(p.members[1], repeatChances(0.04, 0.4, 0));
  expect(review(p, limits, "counterfactual")).toMatchObject({
    block: "member",
    id: 92,
  });
  expect(review(p, limits, "arrivalsOnly").block).toBeNull();
  expect(review(base, limits, "jointRisk").block).toBeNull();
  const risk = repeatChances(0.8, 0.8, 0.2);
  expect(risk.added + risk.prevented).toBeLessThan(1);
  expect(risk.withRequest).toBeLessThanOrEqual(1);
  expect(() => repeatChances(-0.1, 0.1, 0.5)).toThrow();
});
test("individual day-28 access and both future limits bind separately before ranking", () => {
  const p = structuredClone(base);
  p.members[1].access = 0.07;
  expect(review(p, limits, "counterfactual")).toMatchObject({
    block: "access",
    id: 92,
  });
  for (const key of ["futureRepeat", "futureAccess"] as const) {
    const x = { ...base, [key]: 0.3 };
    expect(review(x, limits, "counterfactual").block).toBe(key);
    expect(review(x, limits, "membersOnly").block).toBeNull();
  }
  expect(() =>
    review({ ...base, futureAccess: NaN }, limits, "jointRisk"),
  ).toThrow("INVALID_REVIEW");
});

function choice() {
  const book = recoveryObligations(() => ({ arrival: 0, oneWindow: true }));
  book.begin(0, []);
  const original = { a: 0, b: 1 };
  const s = view(0, [0, 1, 2]);
  s.edges = [original, { a: 1, b: 2 }];
  s.reference = [original];
  s.capacity = 1;
  book.commit(s, [original]);
  book.observe(0, 0, 1, "met");
  const sent: number[] = [];
  const planner = recoveryOutreach(
    "protectCredit",
    book,
    [3, 4, 5, 6, 7].map((b) => ({ a: 2, b })),
    (_, id) => (id === 2 || id === 7 ? 1 : 6),
    {
      optedIn: (id) => id !== 5,
      ask(id, _, role, windows) {
        sent.push(id);
        return { id, role, answer: "confirm", window: windows & -windows };
      },
    },
  );
  book.begin(1, []);
  return { planner, book, sent };
}
test("only permitted alternatives for the original claimant are ranked and only the chosen pair is contacted", () => {
  const { planner, sent, book } = choice();
  const seen: number[] = [];
  const request = planner.prepareRequest(
    view(1, [2, 3, 4, 5, 6, 7]),
    (i, j) => i !== j && j !== 6,
    (p) => {
      expect(p.id).toBe(2);
      seen.push(p.partner);
      return Number(p.partner === 4);
    },
  );
  expect(seen).toEqual([3, 4]);
  expect(sent).toEqual([]);
  expect(request?.proposal).toMatchObject({
    id: 2,
    partner: 4,
    mover: 4,
    kind: "coordinate",
  });
  expect(book.active(2)?.status).toBe("open");
  if (!request) throw new Error("MISSING_REQUEST");
  const replies = request.dispatch();
  expect(sent).toEqual([2, 4]);
  expect(() => request.dispatch()).toThrow("DUPLICATE_DISPATCH");
  expect(request.finish({ replies })).toEqual({ a: 2, b: 4 });
  expect(() => request.dispatch()).toThrow("EXPIRED_REQUEST");
});
test("ties preserve wait order and malformed scores or suppressed requests generate no contacts", () => {
  const { planner, sent } = choice();
  const request = planner.prepareRequest(
    view(1, [2, 3, 4]),
    () => true,
    () => 0,
  );
  expect(request?.proposal.partner).toBe(3);
  request?.finish(undefined);
  expect(sent).toEqual([]);
  expect(() => request?.dispatch()).toThrow("EXPIRED_REQUEST");
  const x = choice();
  expect(() =>
    x.planner.prepareRequest(
      view(1, [2, 3, 4]),
      () => true,
      () => NaN,
    ),
  ).toThrow("INVALID_RENEWAL_RANK");
  expect(x.sent).toEqual([]);
});

test("the stricter reserve only applies when both participants have passed day 28", () => {
  const unchanged = review(base, limits, "counterfactual", false);
  expect(review(base, limits, "deadlineReserve", true)).toEqual(unchanged);
  expect(review(base, limits, "deadlineReserve", false).block).toBe(
    "futureRepeat",
  );
  const low = { ...base, futureRepeat: limits.futureRepeat / 4 };
  expect(review(low, limits, "deadlineReserve", false)).toEqual(unchanged);
  expect(
    review({ ...low, futureAccess: 0.2 }, limits, "deadlineReserve", false)
      .block,
  ).toBe("futureAccess");
});
