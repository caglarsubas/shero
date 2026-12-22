import assert from "node:assert/strict";
import type { Pair } from "./allocator";
import type { Candidate, StreamDesign } from "./continuous-trial";
import type { Snapshot } from "./dynamic";
import { asOf } from "./preference-fixtures";
import { reciprocal } from "./preferences";
import type { Assignment } from "./shared-replay";

export const commonNames = [
  "pressure",
  "busy",
  "week",
  "remaining",
  "annual",
  "prior",
  "size",
  "ready",
  "freeSlots",
  "joint",
  "claimAge",
  "partnerAge",
  "claimLimited",
  "partnerLimited",
  "mutualFit",
  "fitKnown",
  "claimDegree",
  "partnerDegree",
  "newcomers",
  "recentEndpoint",
  "deadlineEndpoint",
  "exposed",
] as const;
export const individualNames = [
  "claim",
  "partner",
  "later",
  "limited",
  "age",
  "within28",
  "deadline",
  "readyNow",
  "availableEdges",
  "onReference",
  "degree",
  "connected",
  "onlyLink",
  "sharedLinks",
  "misses",
  "priorExposure",
  "priorOffers",
  "recentlyEligible",
] as const;
export type PersonState = {
  id: number;
  later: boolean;
  limited: boolean;
  within28: boolean;
  endpoint: boolean;
  features: number[];
};
export type DecisionState = {
  week: number;
  common: number[];
  members: PersonState[];
};
const scaled = (n: number, cap: number) => Math.min(n / cap, 1);

// The ledger stores observed offers and misses only. A direct connection
// is a possible source of interference, never proof of a usable window.
export function memberHistory() {
  const offered = new Map<number, number>(),
    missed = new Map<number, number>(),
    lastEdge = new Map<number, number>(),
    exposed = new Set<number>();
  let week = 0;
  function record(s: Snapshot, selection: Pair[], approved: Pair | undefined) {
    if (s.week !== week) throw new Error("OUT_OF_ORDER");
    const chosen = new Set(
      selection.flatMap(({ a, b }) => [s.ids[a], s.ids[b]]),
    );
    const seen = new Set(s.edges.flatMap(({ a, b }) => [s.ids[a], s.ids[b]]));
    for (const i of seen) {
      lastEdge.set(i, week);
      if (!chosen.has(i)) missed.set(i, (missed.get(i) ?? 0) + 1);
    }
    for (const i of chosen) {
      offered.set(i, (offered.get(i) ?? 0) + 1);
      missed.delete(i);
      exposed.delete(i);
    }
    if (approved)
      for (const id of pending) if (!chosen.has(id)) exposed.add(id);
    pending = [];
    week++;
  }
  let pending: number[] = [];
  function snapshot(
    candidate: Candidate,
    facts: CurrentFacts,
    design: StreamDesign,
    remember = true,
  ): DecisionState {
    const {
      snapshot: s,
      proposal: { id, partner, kind },
      present,
      checkpoint: c,
      available,
    } = candidate;
    if (
      s.week !== week ||
      week >= design.activeWeeks ||
      id === partner ||
      !present.includes(id) ||
      !present.includes(partner) ||
      !available(id, partner)
    )
      throw new Error("INVALID_CANDIDATE");
    const local = new Set(present);
    assert(
      local.size === present.length &&
        local.size <= 40 &&
        s.ids.every((v) => local.has(v)),
    );
    const ready = new Set(s.ids),
      degree = new Map<number, Set<number>>();
    const linked = (a: number, b: number) => degree.get(a)?.has(b) ?? false;
    for (const v of present) {
      const peers = new Set<number>();
      for (const other of facts.neighbors(v))
        if (local.has(other) && available(v, other)) peers.add(other);
      degree.set(v, peers);
    }
    const links = (v: number) => degree.get(v)?.size ?? 0;
    const age = (v: number) => week - facts.arrival(v);
    const recent = (v: number) => facts.arrival(v) > 0 && age(v) <= 3;
    const endpoints = [id, partner];
    const fit = facts.fit(id, partner, week);
    const common = [
      +design.pressure,
      +design.busy,
      scaled(week, 52),
      scaled(design.activeWeeks - week, 26),
      +(design.activeWeeks === 52),
      scaled(c.prior, 4),
      scaled(present.length, 40),
      scaled(s.ids.length, 24),
      scaled(s.capacity - s.reference.length, 3),
      +(kind === "coordinate"),
      scaled(age(id), 12),
      scaled(age(partner), 12),
      +facts.limited(id),
      +facts.limited(partner),
      fit.lower,
      +fit.scored,
      scaled(links(id), 12),
      scaled(links(partner), 12),
      scaled(present.filter(recent).length, 12),
      +endpoints.some(recent),
      +endpoints.some((v) => recent(v) && age(v) === 3),
      scaled(c.exposed.length, 6),
    ];
    const positions = new Map(s.ids.map((v, i) => [v, i]));
    const reference = new Set(
      s.reference.flatMap((e) => [s.ids[e.a], s.ids[e.b]]),
    );
    const members = present.map((v) => {
      const a = age(v),
        later = facts.arrival(v) > 0,
        limited = facts.limited(v),
        endpoint = endpoints.includes(v);
      assert(a >= 0);
      const pos = positions.get(v);
      const direct = endpoint
        ? 0
        : Number(linked(v, id)) + Number(linked(v, partner));
      const features = [
        +(v === id),
        +(v === partner),
        +later,
        +limited,
        scaled(a, 12),
        +(a <= 3),
        +(a === 3),
        +ready.has(v),
        scaled(s.edges.filter((e) => e.a === pos || e.b === pos).length, 4),
        +reference.has(v),
        scaled(links(v), 12),
        +(direct > 0),
        +(direct > 0 && direct === links(v)),
        +(direct === 2),
        scaled(missed.get(v) ?? 0, 4),
        +exposed.has(v),
        scaled(offered.get(v) ?? 0, 6),
        +(lastEdge.get(v) === week - 1),
      ];
      return { id: v, later, limited, endpoint, within28: a <= 3, features };
    });
    if (remember) pending = [...c.exposed];
    return { week, common, members };
  }
  return { record, snapshot };
}

export type CurrentFacts = {
  arrival: (id: number) => number;
  limited: (id: number) => boolean;
  neighbors: (id: number) => Iterable<number>;
  fit: (
    a: number,
    b: number,
    week: number,
  ) => { lower: number; scored: boolean };
};
// Only present IDs can enter features. Never inspect another person's
// unconfirmed calendar, simulated response, future note or outcome.
export function currentFacts({
  pool: { w },
  compatible,
}: Assignment["world"]): CurrentFacts {
  const adjacency = new Map<number, number[]>();
  for (const { a, b } of compatible) {
    for (const [i, j] of [
      [a, b],
      [b, a],
    ]) {
      const list = adjacency.get(i) ?? [];
      list.push(j);
      adjacency.set(i, list);
    }
  }
  return {
    arrival: (id) => w.tape.arrival[id],
    limited: (id) => w.context[id].constrained,
    neighbors: (id) => adjacency.get(id) ?? [],
    fit: (a, b, week) =>
      reciprocal(
        w.profiles.people[a],
        w.profiles.people[b],
        asOf + week * 168 * 3600000,
      ),
  };
}
