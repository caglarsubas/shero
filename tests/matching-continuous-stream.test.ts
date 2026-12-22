import { expect, test } from "vitest";
import { timingFixture } from "../scripts/matching-research/async-timing";
import {
  streamHistory,
  featureNames,
} from "../scripts/matching-research/continuous-history";
import { streamImpact } from "../scripts/matching-research/continuous-impact";
import {
  continuousWorld,
  streamRoster,
} from "../scripts/matching-research/continuous-world";
import { replay, type Snapshot } from "../scripts/matching-research/dynamic";
import type { Schedule } from "../scripts/matching-research/dynamic-fixtures";
import { asOf } from "../scripts/matching-research/preference-fixtures";
import type { Pending } from "../scripts/matching-research/shared-desk";
import { OpportunityHistory } from "../scripts/matching-research/underserved";

test("extending an intake never changes earlier arrivals, compatible windows, evidence, staffing or pair outcomes", () => {
  const short = continuousWorld(160104, "correlated", 19),
    year = continuousWorld(160104, "correlated", 60);
  const { tape, profiles } = year.pool.w;
  expect(tape.arrival.length).toBeGreaterThan(100);
  const n = short.pool.w.tape.arrival.length;
  expect(tape.arrival.slice(0, n)).toEqual(short.pool.w.tape.arrival);
  expect(tape.weeks.slice(0, 19)).toEqual(short.pool.w.tape.weeks);
  expect(year.weeks.slice(0, 19)).toEqual(short.weeks);
  for (const field of [
    "people",
    "equal",
    "shuffled",
    "masked",
    "optOut",
  ] as const) {
    expect(profiles[field]).toHaveLength(tape.arrival.length);
    expect(profiles[field].slice(0, n)).toEqual(short.pool.w.profiles[field]);
    expect(new Set(profiles[field].map((x) => x.id)).size).toBe(
      tape.arrival.length,
    );
  }
  expect(profiles.people[46].facts.children.matchingAt).toBe(
    asOf + tape.arrival[46] * 168 * 3600000 - 1000,
  );
  for (const [t, w] of short.weeks.entries())
    for (const { a, b } of w.possible) {
      expect(short.pool.resolve(t, a, b)).toBe(year.pool.resolve(t, b, a));
      expect(short.pool.visible[t].pair(a, b)).toBe(
        year.pool.visible[t].pair(b, a),
      );
    }
  expect(streamRoster(160104, 60, "standard").slice(0, 19)).toEqual(
    streamRoster(160104, 19, "standard"),
  );
  expect(
    streamRoster(160104, 60, "standard")
      .slice(11)
      .some((r) => r.movable || r.available || r.standby),
  ).toBe(false);
});

test("withdrawn places can be refilled, while completed IDs and failed pairs stay out across the old boundary", () => {
  const { pool } = continuousWorld(169020, "stress", 60);
  const { arrival, weeks } = pool.w.tape;
  const live = new Set<number>(),
    gone = new Set<number>(),
    met = new Set<number>();
  const ledger = new OpportunityHistory(arrival.length);
  const history = replay(
    pool.w.tape,
    3,
    (s) => {
      const { week } = s;
      for (const id of weeks[week].withdrawals) {
        expect(live.delete(id)).toBe(true);
        gone.add(id);
      }
      for (const [i, t] of arrival.entries()) if (t === week) live.add(i);
      expect(live.size).toBeLessThanOrEqual(40);
      expect(
        s.ids.every((i) => live.has(i) && !gone.has(i) && !met.has(i)),
      ).toBe(true);
      ledger.record(s, s.reference);
      for (const e of s.reference) {
        met.add(s.ids[e.a]);
        met.add(s.ids[e.b]);
      }
      return s.reference;
    },
    () => "met",
  );
  expect(history.rounds).toHaveLength(60);
  expect(history.first.some((t, i) => i > 40 && t > 11)).toBe(true);
  expect(weeks.some((w) => w.withdrawals.length > 1)).toBe(true);
  const edges = [
    { a: 1, b: 45 },
    { a: 2, b: 5 },
  ]; // collides at fixed stride 40
  const tape: Schedule = {
    continuous: true,
    arrival: Array(46).fill(0),
    initialWaitHours: Array(46).fill(0),
    weeks: edges.map((e) => ({
      edges: [e],
      reconfirmed: [1, 2, 5, 45],
      withdrawals: [],
      cancellations: [1],
    })),
  };
  expect(
    replay(tape, 1, (s) => s.reference).rounds.map((x) => x.selected),
  ).toEqual(edges.map((e) => [e]));
  expect(() =>
    replay({ ...tape, continuous: undefined }, 1, (s) => s.reference),
  ).toThrow("POOL_SIZE");
  tape.weeks[0].reconfirmed = Array.from({ length: 41 }, (_, i) => i);
  expect(() => replay(tape, 1, (s) => s.reference)).toThrow("POOL_SIZE");
});

test("response bounds follow actual stable IDs, without weakening the eleven-week defaults", () => {
  const clock = timingFixture(4, "slow", { members: 128, weeks: 60 });
  expect(clock.delay(53, 101)).toBeGreaterThan(0);
  expect(clock.delay(9, 3)).toBe(timingFixture(4, "slow").delay(9, 3));
  expect(() => clock.lapse(60, 100)).toThrow("INVALID_WEEK");
  expect(() => clock.delay(58, 128)).toThrow("INVALID_MEMBER");
  expect(() => timingFixture(4, "slow").delay(11, 3)).toThrow("INVALID_WEEK");
  expect(() => continuousWorld(1, "correlated", 3.2)).toThrow("INVALID_STREAM");
  expect(() => streamRoster(1, 0, "standard")).toThrow("INVALID_WEEKS");
});

const snap = (
  week: number,
  ids: number[],
  edges: Snapshot["edges"] = [],
): Snapshot => ({
  week,
  ids,
  waits: ids.map(() => 168),
  deferred: [],
  reference: [],
  edges,
  capacity: 2,
});
function request(week: number, id = 51, partner = 52): Pending {
  return {
    proposal: { id, partner, kind: "renew", week, opened: 0, windows: 1 },
    due: 3,
    arrival: 0,
    oneWindow: false,
    dispatch() {
      throw new Error("must not read a reply");
    },
    finish() {
      throw new Error("must not approve here");
    },
  };
}
test("exposure follows people across local reindexing until a real offer, even beyond eleven weeks", () => {
  const book = streamHistory((id) => id === 50, false, false, 26);
  const edge = { a: 0, b: 1 };
  book.commit(snap(0, [50, 51], [edge]), [], undefined);
  for (let week = 1; week < 12; week++)
    book.commit(snap(week, []), [], undefined);
  const s = snap(12, [51, 52]);
  const c = book.preview(s, request(12), () => true);
  expect(c).toMatchObject({
    exposed: [50],
    fragile: [50],
    doubles: [],
    prior: 0,
    week: 12,
  });
  expect(c.features).toHaveLength(featureNames.length);
  expect(() => book.preview(s, request(12), () => true)).toThrow(
    "INVALID_CHECKPOINT",
  );
  book.commit(s, [edge], { a: 51, b: 52 });
  const t = snap(13, [51, 53, 50, 54]);
  const next = book.preview(t, request(13, 51, 53), () => true);
  expect(next).toMatchObject({ exposed: [50], doubles: [50], prior: 1 });
  book.commit(t, [{ a: 2, b: 3 }], undefined);
  expect(book.preview(snap(14, [51]), request(14), () => true)).toMatchObject({
    exposed: [],
    doubles: [],
    fragile: [],
    prior: 1,
  });
  expect(book.approvals).toEqual([c]);
});

test("a rejected request cannot create exposure, and a departed neighbor cannot block a new window", () => {
  const book = streamHistory(() => false, true, true, 52);
  const edge = { a: 0, b: 1 };
  for (let t = 0; t < 2; t++)
    book.commit(snap(t, [50, 51], [edge]), [], undefined);
  expect(book.preview(snap(2, [51]), request(2), () => true).fragile).toEqual([
    50,
  ]);
  book.commit(snap(2, [51]), [], undefined);
  expect(
    book.preview(snap(3, [51]), request(3), (_a, b) => b !== 50),
  ).toMatchObject({ fragile: [], doubles: [], exposed: [], prior: 0 });
  book.commit(snap(3, [51]), [], undefined);
  expect(() => book.commit(snap(3, []), [], undefined)).toThrow("INVALID_WEEK");
});

test("two different lost weeks count once per person, with recovery and earlier completion audited separately", () => {
  const world = continuousWorld(4, "correlated", 24);
  const x = { world, index: 4, roster: streamRoster(4, 24, "standard") };
  const { tape, context } = world.pool.w;
  const id = tape.arrival.indexOf(13);
  expect(id).toBeGreaterThan(39);
  context[id].constrained = true;
  const history = (offers: number[], complete = -1) => {
    const h = replay(tape, 2, () => []);
    for (const w of offers) {
      h.rounds[w].selected.push({ a: w, b: id });
      if (h.first[id] < 0) h.first[id] = w;
      h.first[w] = w;
    }
    h.completed[id] = complete;
    return h;
  };
  const before = history([13, 16, 18]);
  const after = history([13, 21]);
  after.rounds[13].selected[0] = { a: 1, b: id };
  const audit = streamImpact(x, 16, before, after);
  expect(audit.witness).toEqual({
    id,
    lost: [16, 18],
    received: [13, 21],
    met: -1,
  });
  for (const g of Object.values(audit.groups))
    expect(g).toMatchObject({ repeated: 1, unrecovered: 0 });
  expect(audit.groups.all.people).toEqual(
    tape.arrival.filter((t) => t < 16).length,
  );
  expect(streamImpact(x, 16, before, history([])).groups.both).toMatchObject({
    lostOffer: 1,
    unrecovered: 1,
  });
  expect(streamImpact(x, 16, before, history([14], 14)).loss.repeat).toBe(0);
  const later = streamImpact(x, 13, before, history([]));
  expect(later.loss.repeat).toBe(0);
  expect(later.tail).toMatchObject({ repeated: 1, partialRepeated: 0 });
  expect(later.tail.mature).toBe(
    tape.arrival.filter((t) => t >= 13 && t <= 20).length,
  );
  expect(later.tail.people).toBe(tape.arrival.filter((t) => t >= 13).length);
  expect(() => streamImpact(x, 22, before, after)).toThrow("INVALID_HORIZON");
});
