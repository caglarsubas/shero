import assert from "node:assert/strict";
import {
  currentFacts,
  memberHistory,
  type DecisionState,
} from "./counterfactual-state";
import {
  runStream,
  setupStream,
  streamTeam,
  type StreamDesign,
  type StreamPolicy,
} from "./continuous-trial";
import type { replay } from "./dynamic";
import { teamSize } from "./shared-types";

type History = ReturnType<typeof replay>;
type Team = ReturnType<typeof streamTeam>;
type Study = ReturnType<typeof setupStream>;
type Run = ReturnType<typeof runStream>;
export const splits = {
  train: { first: 200000, pools: 12288 },
  calibrate: { first: 214000, pools: 4096 },
  validate: { first: 220000, pools: 4096 },
} as const;
export const shardSize = 1024;
export type Split = keyof typeof splits;

function dates(h: History) {
  const offers = h.first.map(() => new Set<number>());
  for (const [week, r] of h.rounds.entries())
    for (const { a, b } of r.selected) {
      offers[a].add(week);
      offers[b].add(week);
    }
  return offers;
}
export function effects(
  arrival: number[],
  reference: History,
  allowed: History,
  skipped: History,
) {
  const weeks = reference.rounds.length;
  for (const h of [reference, allowed, skipped]) {
    assert.equal(h.rounds.length, weeks);
    assert.equal(h.first.length, arrival.length);
  }
  const before = dates(reference),
    withRequest = dates(allowed),
    without = dates(skipped);
  return arrival.map((start, id) => {
    const repeat = (offers: Set<number>, met: number) => {
      let lost = 0;
      for (const t of before[id])
        if (!offers.has(t) && (met === -1 || met > t)) lost++;
      return lost >= 2;
    };
    const timely = (t: number) =>
      start + 4 <= weeks && t >= start && t < start + 4;
    const withRepeat = repeat(withRequest[id], allowed.completed[id]);
    const withoutRepeat = repeat(without[id], skipped.completed[id]);
    const met = timely(allowed.completed[id]),
      hadMet = timely(skipped.completed[id]);
    const offer = timely(allowed.first[id]),
      hadOffer = timely(skipped.first[id]);
    return {
      withRepeat,
      withoutRepeat,
      added: withRepeat && !withoutRepeat,
      prevented: withoutRepeat && !withRepeat,
      lostOffer: hadOffer && !offer,
      lostMeeting: hadMet && !met,
      gainedOffer: offer && !hadOffer,
      gainedMeeting: met && !hadMet,
    };
  });
}
type Event = ReturnType<typeof effects>[number];
function tally() {
  return {
    added: 0,
    prevented: 0,
    lostOffer: 0,
    lostMeeting: 0,
    gainedMeeting: 0,
    gainedOffer: 0,
  };
}
function add(total: ReturnType<typeof tally>, e: Event) {
  for (const k of Object.keys(total) as (keyof typeof total)[])
    total[k] += Number(e[k]);
}
function label(
  team: Team,
  run: Run,
  twin: Run,
  pool: number,
  state: DecisionState,
) {
  const { week } = state;
  const future = tally(),
    otherPools = tally();
  const active = new Set(state.members.map((v) => v.id));
  const byPool = team.map((x, i) => {
    const a = run.rows[i].trial.run.history,
      b = twin.rows[i].trial.run.history;
    assert.deepEqual(a.rounds.slice(0, week), b.rounds.slice(0, week));
    const { arrival } = x.world.pool.w.tape;
    const diff = effects(arrival, x.base.run.history, a, b);
    for (const [v, e] of diff.entries()) {
      if (i !== pool) add(otherPools, e);
      else if (arrival[v] > week) add(future, e);
      else if (!active.has(v))
        assert(
          !e.added &&
            !e.prevented &&
            !e.lostOffer &&
            !e.lostMeeting &&
            !e.gainedOffer &&
            !e.gainedMeeting,
        );
    }
    return diff;
  });
  const labels = state.members.map((v) => byPool[pool][v.id]);
  const endpoints = state.members.filter((v) => v.endpoint).map((v) => v.id);
  assert.equal(endpoints.length, 2);
  const action = (h: History) =>
    h.rounds[week].selected.some(
      (e) => endpoints.includes(e.a) && endpoints.includes(e.b),
    );
  assert(action(run.rows[pool].trial.run.history));
  assert(!action(twin.rows[pool].trial.run.history));
  return { index: team[pool].index, state, labels, future, otherPools };
}
export type Example = ReturnType<typeof label>;
const open: StreamPolicy = { desk: "together", model: "none", adaptive: true };
// Re-run the whole team, suppressing just one proposal before dispatch.
// Other requests are scheduled again with the released capacity. Later
// offers, contacts and membership can diverge, all potential draws stay fixed.
export function pairsFor(
  team: Team,
  d: StreamDesign,
  setup: Study,
  makePolicy: () => StreamPolicy = () => open,
) {
  const policy = makePolicy();
  const books = team.map(() => memberHistory());
  const observed = team.map((x) => currentFacts(x.world));
  const states = team.map(() => new Map<number, DecisionState>());
  const run = runStream(team, d, setup, {
    ...policy,
    allow(c) {
      if (policy.allow && !policy.allow(c)) return false;
      const state = books[c.pool].snapshot(c, observed[c.pool], d);
      states[c.pool].set(state.week, state);
      return true;
    },
    record(i, s, p, a) {
      books[i].record(s, p, a);
      policy.record?.(i, s, p, a);
    },
  });
  const examples: Example[] = [];
  for (const [pool, row] of run.rows.entries())
    for (const { week } of row.approvals) {
      const state = states[pool].get(week);
      assert(state);
      let suppressed = 0;
      const comparison = makePolicy();
      const twin = runStream(team, d, setup, {
        ...comparison,
        allow(c) {
          if (comparison.allow && !comparison.allow(c)) return false;
          if (c.pool !== pool || c.snapshot.week !== week) return true;
          suppressed++;
          assert.deepEqual(
            state.members
              .filter((m) => m.endpoint)
              .map((m) => m.id)
              .sort((a, b) => a - b),
            [c.proposal.id, c.proposal.partner].sort((a, b) => a - b),
          );
          return false;
        },
      });
      assert.equal(suppressed, 1);
      assert(!twin.rows[pool].trial.contacts.some((x) => x.week === week));
      examples.push(label(team, run, twin, pool, state));
    }
  return examples;
}
export function sampleDesign(first: number): StreamDesign {
  const g = first / teamSize;
  return {
    activeWeeks: g % 8 === 0 ? 52 : 26,
    busy: Math.floor(g / 8) % 2 === 1,
    pressure: Math.floor(g / 16) % 4 === 0,
  };
}
export function sampleShard(first: number) {
  if (
    !Number.isSafeInteger(first) ||
    !Object.values(splits).some(
      (x) =>
        first >= x.first &&
        first + shardSize <= x.first + x.pools &&
        (first - x.first) % shardSize === 0,
    )
  )
    throw new Error("INVALID_SAMPLE");
  const setup = setupStream();
  const rows: Example[] = [];
  for (let i = first; i < first + shardSize; i += teamSize) {
    const d = sampleDesign(i);
    rows.push(...pairsFor(streamTeam(i, d, setup), d, setup));
  }
  return rows;
}
if (import.meta.main)
  console.log(JSON.stringify(sampleShard(Number(process.argv[2]))));
