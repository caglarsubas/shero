import assert from "node:assert/strict";
import { expect, test } from "vitest";
import {
  type FitEdge,
  optimizeHybrid,
} from "../scripts/matching-research/hybrid";

type Limits = Parameters<typeof optimizeHybrid>[3];
const edge = (a: number, b: number, fit: number | null): FitEdge => ({
  a,
  b,
  fit,
});
const roster = (batch: FitEdge[]) => batch.flatMap(({ a, b }) => [a, b]);
const pairs = (batch: FitEdge[]) => batch.map(({ a, b }) => ({ a, b }));
type Guard = NonNullable<Limits["accessGuard"]>;
const modes = ["people", "group", "individual"] as const;

// Compute each constrained person's uncancelled probability from their
// partner, counting both endpoints when both are constrained.
function retainsAccess(reference: FitEdge[], trial: FitEdge[], guard: Guard) {
  function credits(batch: FitEdge[]) {
    const result = new Map<number, number>();
    for (const { a, b } of batch)
      for (const id of [a, b])
        if (guard.constrained[id])
          result.set(id, Math.round(guard.survival[a][b] * 1e6));
    return result;
  }
  const before = credits(reference);
  const after = credits(trial);
  for (const [id, value] of before) {
    const newValue = after.get(id);
    if (
      newValue === undefined ||
      (guard.mode === "individual" && newValue < value)
    )
      return false;
  }
  const sum = (map: Map<number, number>) =>
    [...map.values()].reduce((x, y) => x + y, 0);
  return guard.mode !== "group" || sum(after) >= sum(before);
}

function probabilities(n: number, values: [number, number, number][]) {
  const matrix = Array.from({ length: n }, () => Array<number>(n).fill(0));
  for (const [a, b, value] of values) matrix[a][b] = matrix[b][a] = value;
  return matrix;
}

// Enumerate all disjoint sets in lexicographic order. The earliest full
// maximum gives the reference prefix. A batch may use any subset of any full
// maximum, even if unscored edges are needed for the remaining positions.
function oracle(
  waits: number[],
  edges: FitEdge[],
  capacity: number,
  limits: Limits,
) {
  const all: FitEdge[][] = [];
  const sorted = [...edges].sort((x, y) => x.a - y.a || x.b - y.b);
  function enumerate(start: number, batch: FitEdge[]) {
    all.push(batch);
    const used = roster(batch);
    for (let i = start; i < sorted.length; i++) {
      const e = sorted[i];
      if (!used.includes(e.a) && !used.includes(e.b))
        enumerate(i + 1, [...batch, e]);
    }
  }
  enumerate(0, []);
  const max = Math.max(...all.map((batch) => batch.length));
  const full = all.filter((batch) => batch.length === max);
  const reference = full[0].slice(0, capacity);
  const members = roster(reference);
  const frozen = reference.filter((e) => e.fit === null);
  const deferred = limits.deferred ?? [];
  // Build every simultaneous withdrawal set on this tiny graph. A trial
  // removes its own batch from the population eligible to withdraw.
  const limit = limits.withdrawalLimit ?? (limits.backup ? 1 : 0);
  const departures: number[][] = [[]];
  for (let id = 0; id < waits.length; id++)
    for (let i = departures.length - 1; i >= 0; i--)
      if (departures[i].length < limit) departures.push([...departures[i], id]);
  const pending =
    limits.protection === "priority"
      ? deferred.filter((id) => !members.includes(id))
      : [];
  const protectedPeople = limits.protection ? [...members] : [];
  if (limits.protection === "priority") {
    // Fix the original edges. Retain each deferred coverage bit if any
    // remaining full matching witnesses it and all the earlier retained bits.
    let witnesses = full.filter((set) =>
      reference.every((e) => set.includes(e)),
    );
    for (const id of pending) {
      const withMember = witnesses.filter((set) => roster(set).includes(id));
      if (withMember.length) {
        protectedPeople.push(id);
        witnesses = withMember;
      }
    }
  }
  const admissible = full.filter((set) => {
    const people = roster(set);
    return protectedPeople.every((id) => people.includes(id));
  });
  const locked = members.filter(
    (id) =>
      id === members[0] ||
      id < (limits.protectFirst ?? 0) ||
      waits[id] >= limits.protectAfterHours ||
      limits.deferred?.includes(id) ||
      (limits.opportunity?.[id] ?? 0) > 0 ||
      edges.filter(({ a, b }) => a === id || b === id).length === 1,
  );
  let best: FitEdge[] = [];
  let objective: number[] = [];
  for (const batch of all) {
    if (batch.length !== reference.length) continue;
    if (frozen.some((e) => !batch.includes(e))) continue;
    if (batch.some((e) => e.fit === null && !frozen.includes(e))) continue;
    const ids = roster(batch);
    if (locked.some((id) => !ids.includes(id))) continue;
    if (
      limits.accessGuard &&
      !retainsAccess(reference, batch, limits.accessGuard)
    )
      continue;
    const lost = members.filter((id) => !ids.includes(id)).length;
    if (lost > limits.maxDisplaced) continue;
    const witnesses = admissible.filter((set) =>
      batch.every((e) => set.includes(e)),
    );
    if (!witnesses.length) continue;
    if (lost && (limit || limits.scenarioGuard)) {
      // The residual maximum can shrink. Previous deferrals need no witness
      // under these hypothetical shocks. Every completion may rewire freely.
      const continuations = all
        .filter((set) => batch.every((e) => set.includes(e)))
        .map((set) => set.filter((e) => !batch.includes(e)));
      const displacedNow = members.filter((id) => !ids.includes(id));
      const rosters = continuations.map(roster);
      const survives = departures.every(
        (removed) =>
          removed.some((id) => ids.includes(id)) ||
          rosters.some(
            (people) =>
              !removed.some((id) => people.includes(id)) &&
              displacedNow.every(
                (id) => removed.includes(id) || people.includes(id),
              ),
          ),
      );
      if (!survives) continue;
      if (limits.scenarioGuard) {
        // In a forecast even an absent displaced member still counts.
        const { graphs, minFeasible } = limits.scenarioGuard;
        const feasible = graphs.filter((graph) =>
          continuations.some(
            (set, i) =>
              displacedNow.every((id) => rosters[i].includes(id)) &&
              set.every(({ a, b }) =>
                graph.some((e) => e.a === a && e.b === b),
              ),
          ),
        );
        if (feasible.length < minFeasible) continue;
      }
    }
    // Encode the earliest pending person as the most significant bit. Pick
    // one witness per batch, never combine coverage from incompatible sets.
    const coverage = Math.max(
      ...witnesses.map((set) => {
        const people = roster(set);
        return pending.reduce(
          (rank, id) => 2 * rank + Number(people.includes(id)),
          0,
        );
      }),
    );
    const included =
      limits.protection === "priority"
        ? deferred.filter((id) => ids.includes(id)).length
        : 0;
    const credit = ids.reduce(
      (sum, id) => sum + (limits.opportunity?.[id] ?? 0),
      0,
    );
    const value = batch.reduce(
      (sum, e) => sum + Math.round((e.fit ?? 0) * 1e6),
      0,
    );
    // Compare objectives directly. Enumeration already breaks exact ties
    // in favor of the earliest sorted pairs.
    const rank = [coverage, included, credit, value, -lost];
    const i = rank.findIndex((v, j) => v !== objective[j]);
    if (!objective.length || (i >= 0 && rank[i] > objective[i])) {
      best = batch;
      objective = rank;
    }
  }
  assert(objective.length > 0);
  return pairs(best);
}

test("hybrid keeps the first feasible person, overdue waits, deferrals and sole options", () => {
  const ab = edge(0, 1, 0),
    ac = edge(0, 2, 0.8),
    bc = edge(1, 2, 1);
  const graph = [bc, ac, ab];
  const limits = { maxDisplaced: 2, protectAfterHours: 336 };
  const waits = [335, 335, 12];
  expect(optimizeHybrid(waits, graph, 1, limits)).toEqual(pairs([ac]));
  expect(optimizeHybrid([340, 336, 12], graph, 1, limits)).toEqual(pairs([ab]));
  expect(optimizeHybrid(waits, graph, 1, { ...limits, deferred: [1] })).toEqual(
    pairs([ab]),
  );
  expect(optimizeHybrid(waits, [ac, ab], 1, limits)).toEqual(pairs([ab]));
});

test("unscored reference pairs stay intact and unscored alternatives cannot replace a known zero", () => {
  const limits = { maxDisplaced: 0, protectAfterHours: 336 };
  const waits = [30, 20, 10, 0];
  const ab = edge(0, 1, 0.1),
    cd = edge(2, 3, 0.1),
    bd = edge(1, 3, 1);
  const frozen = edge(0, 1, null),
    zero = edge(0, 2, 0);
  expect(optimizeHybrid(waits, [frozen, cd, bd, zero], 2, limits)).toEqual(
    pairs([frozen, cd]),
  );
  expect(
    optimizeHybrid(waits, [ab, cd, bd, edge(0, 2, null)], 2, limits),
  ).toEqual(pairs([ab, cd]));
  expect(optimizeHybrid(waits, [ab, cd, bd, zero], 2, limits)).toEqual(
    pairs([zero, bd]),
  );
});

test("an unscored residual edge still counts toward the uncapped maximum", () => {
  // AB strands C and D. Reference AC + BD and alternative AD + BC both fit.
  const ad = edge(0, 3, 0.9);
  const graph = [
    edge(0, 1, 1),
    edge(0, 2, 0.4),
    ad,
    edge(1, 2, null),
    edge(1, 3, 0.5),
  ];
  expect(
    optimizeHybrid([4, 3, 2, 1], graph, 1, {
      maxDisplaced: 1,
      protectAfterHours: 336,
    }),
  ).toEqual(pairs([ad]));
});

test("round fits before breaking ties by displaced people, then sorted pairs", () => {
  const waits = [4, 3, 2, 1, 0];
  const limits = { maxDisplaced: 1, protectAfterHours: 336 };
  const ab = edge(0, 1, 0.3),
    ac = edge(0, 2, 0.7),
    bd = edge(1, 3, 0.2);
  const base = [bd, ac, edge(2, 3, 0.1), ab];
  const choose = (fit: number) =>
    optimizeHybrid(waits, [edge(2, 4, fit), ...base], 2, limits);
  expect(choose(0.6000004)).toEqual(pairs([ac, bd]));
  expect(choose(0.6000006)).toEqual(pairs([ab, edge(2, 4, 0.6000006)]));
  const tied = [edge(0, 3, 0.9), edge(1, 2, 0), ...base];
  expect(optimizeHybrid(waits, tied, 2, limits)).toEqual(pairs([ac, bd]));
});

test("joint protection rejects two displaced people competing for one last partner", () => {
  const waits = [7, 6, 5, 4, 3, 2, 1];
  const ab = edge(0, 1, 0.3),
    cd = edge(2, 3, 0.2);
  const ae = edge(0, 4, 1),
    cf = edge(2, 5, 1);
  const graph = [
    ab,
    cd,
    ae,
    cf,
    edge(1, 6, 0.1),
    edge(3, 6, 0.1),
    edge(4, 5, 0.1),
  ];
  const limits = { maxDisplaced: 2, protectAfterHours: 336 };
  // AE + CF leaves both B and D the option of G, but only one can get it.
  expect(optimizeHybrid(waits, graph, 2, limits)).toEqual(pairs([ae, cf]));
  for (const protection of ["joint", "priority"] as const)
    expect(optimizeHybrid(waits, graph, 2, { ...limits, protection })).toEqual(
      pairs([ab, cf]),
    );
});

test("priority locks the earliest jointly coverable deferral in the supplied order", () => {
  const waits = [5, 4, 3, 2, 1];
  const ab = edge(0, 1, 1),
    ac = edge(0, 2, 0.8),
    ad = edge(0, 3, 0.1);
  const graph = [ab, ac, ad, edge(1, 4, 0), edge(2, 4, 0), edge(3, 4, 0)];
  const limits = { maxDisplaced: 1, protectAfterHours: 336, deferred: [3, 2] };
  // AB has room for CE or DE. With D protected, AC cannot cover B and D
  // together in the last slot. A previous deferral outranks AB's higher fit.
  expect(
    optimizeHybrid(waits, graph, 1, { ...limits, protection: "joint" }),
  ).toEqual(pairs([ab]));
  const priority = { ...limits, protection: "priority" } as const;
  expect(optimizeHybrid(waits, graph, 1, priority)).toEqual(pairs([ad]));
  expect(
    optimizeHybrid(waits, graph, 1, { ...priority, deferred: [2, 3] }),
  ).toEqual(pairs([ac]));
});

test("priority counts both people on an edge outside the reference", () => {
  const waits = [6, 5, 4, 3, 2, 1];
  const ab = edge(0, 1, 1),
    cd = edge(2, 3, 1),
    ef = edge(4, 5, 0);
  const graph = [ab, cd, ef, edge(0, 4, 0.3), edge(3, 5, 0.4), edge(1, 2, 0)];
  const limits = { maxDisplaced: 2, protectAfterHours: 336, deferred: [4, 5] };
  expect(
    optimizeHybrid(waits, graph, 2, { ...limits, protection: "priority" }),
  ).toEqual(pairs([ab, ef]));
});

test("priority can free a deferred person's only partner for a later slot", () => {
  const waits = [5, 4, 3, 2, 1];
  const ab = edge(0, 1, 1),
    ac = edge(0, 2, 0);
  const graph = [ab, ac, edge(1, 4, 0), edge(1, 3, 0), edge(2, 3, 0)];
  const limits = { maxDisplaced: 1, protectAfterHours: 336, deferred: [4] };
  // Neither batch can include E now. AB + CD strands E, but AC + BE keeps
  // E's opportunity and lets B fall back to D if E later withdraws.
  expect(
    optimizeHybrid(waits, graph, 1, { ...limits, protection: "joint" }),
  ).toEqual(pairs([ab]));
  for (const backup of [false, true])
    expect(
      optimizeHybrid(waits, graph, 1, {
        ...limits,
        protection: "priority",
        backup,
      }),
    ).toEqual(pairs([ac]));
});

test("newly recoverable opportunities respect deferral order before fit", () => {
  const waits = [6, 5, 4, 3, 2, 1];
  const ae = edge(0, 4, 1),
    af = edge(0, 5, 0);
  const graph = [
    edge(0, 1, 1),
    ae,
    af,
    edge(1, 2, 0),
    edge(1, 3, 0),
    edge(2, 3, 0),
  ];
  const limits = {
    maxDisplaced: 1,
    protectAfterHours: 336,
    protection: "priority",
  } as const;
  // AB precludes both E and F. Either could meet A, but never together.
  expect(
    optimizeHybrid(waits, graph, 1, { ...limits, deferred: [5, 4] }),
  ).toEqual(pairs([af]));
  expect(
    optimizeHybrid(waits, graph, 1, { ...limits, deferred: [4, 5] }),
  ).toEqual(pairs([ae]));
});

test("jointly covering two deferrals takes precedence over serving one immediately", () => {
  const waits = [9, 8, 7, 6, 5, 4, 3, 2, 1];
  const af = edge(0, 5, 1),
    ah = edge(0, 7, 0);
  const be = edge(1, 4, 0),
    bi = edge(1, 8, 1);
  const graph = [
    af,
    ah,
    be,
    bi,
    edge(2, 5, 1),
    edge(3, 4, 0),
    edge(3, 8, 1),
    edge(6, 7, 0),
  ];
  const limits = {
    maxDisplaced: 1,
    protectAfterHours: 336,
    protection: "priority",
  } as const;
  // AF + BI serves I now but strands C. AH + BE can extend to CF + DI,
  // covering both deferred people without serving either in this batch.
  expect(optimizeHybrid(waits, graph, 2, { ...limits, deferred: [8] })).toEqual(
    pairs([af, bi]),
  );
  expect(
    optimizeHybrid(waits, graph, 2, { ...limits, deferred: [8, 2] }),
  ).toEqual(pairs([ah, be]));
});

test("backup requires a joint alternative even when each displaced person has two options", () => {
  const waits = [8, 7, 6, 5, 4, 3, 2, 1];
  const ab = edge(0, 1, 0.3),
    cd = edge(2, 3, 0.2);
  const ae = edge(0, 4, 1),
    cf = edge(2, 5, 1);
  const graph = [
    ab,
    cd,
    ae,
    cf,
    edge(1, 6, 0),
    edge(1, 7, 0),
    edge(3, 6, 0),
    edge(3, 7, 0),
    edge(4, 6, 0),
    edge(5, 7, 0),
  ];
  const limits = {
    maxDisplaced: 2,
    protectAfterHours: 336,
    protection: "priority",
    deferred: [5, 4],
  } as const;
  // With AE + CF, if G withdraws then B and D can each only meet H.
  expect(optimizeHybrid(waits, graph, 2, limits)).toEqual(pairs([ae, cf]));
  const guarded = { ...limits, backup: true };
  // AB + CF protects D. Previously deferred E may lose G after the shock.
  expect(optimizeHybrid(waits, graph, 2, guarded)).toEqual(pairs([ab, cf]));
  const spare = [...graph, edge(1, 8, 0), edge(3, 8, 0)];
  expect(optimizeHybrid([...waits, 0], spare, 2, guarded)).toEqual(
    pairs([ae, cf]),
  );
});

test("backup also considers a departure by one of the displaced people", () => {
  const waits = [6, 5, 4, 3, 2, 1];
  const ab = edge(0, 1, 0.3),
    cd = edge(2, 3, 0.2);
  const ae = edge(0, 4, 1),
    cf = edge(2, 5, 1);
  const graph = [ab, cd, ae, cf, edge(4, 5, 0), edge(1, 3, 0)];
  const limits = {
    maxDisplaced: 2,
    protectAfterHours: 336,
    protection: "priority",
  } as const;
  // B and D could pair together but either departure leaves the other alone.
  expect(optimizeHybrid(waits, graph, 2, limits)).toEqual(pairs([ae, cf]));
  expect(optimizeHybrid(waits, graph, 2, { ...limits, backup: true })).toEqual(
    pairs([ab, cd]),
  );
});

test("multiple exits and forecast thresholds require a simultaneous continuation", () => {
  const waits = [9, 8, 7, 6, 5, 4, 3, 2, 1];
  const ab = edge(0, 1, 0.3),
    cd = edge(2, 3, 0.2);
  const ae = edge(0, 4, 1),
    cf = edge(2, 5, 1);
  const bg = edge(1, 6, 0),
    dg = edge(3, 6, 0),
    dh = edge(3, 7, 0);
  const graph = [
    ab,
    cd,
    ae,
    cf,
    bg,
    dg,
    dh,
    edge(1, 7, 0),
    edge(1, 8, 0),
    edge(3, 8, 0),
    edge(4, 6, 0),
    edge(5, 7, 0),
  ];
  const limits = {
    maxDisplaced: 2,
    protectAfterHours: 336,
    protection: "priority",
  } as const;
  const exits = (withdrawalLimit: number) =>
    optimizeHybrid(waits, graph, 2, { ...limits, withdrawalLimit });
  // AE + CF leaves B and D sharing G, H and I. Two exits leave only one.
  expect(exits(1)).toEqual(pairs([ae, cf]));
  expect(exits(2)).toEqual(pairs([ab, cf]));
  expect(exits(3)).toEqual(pairs([ab, cd]));

  const graphs = [pairs([bg, dh]), pairs([ab, bg, dg]), pairs([dg]), []];
  const forecast = (minFeasible: number) =>
    optimizeHybrid(waits, graph, 2, {
      ...limits,
      scenarioGuard: { graphs, minFeasible },
    });
  // Only the first forecast can serve B and D after AE + CF. In the
  // second, A is already occupied. In the third, B has disappeared.
  expect(forecast(1)).toEqual(pairs([ae, cf]));
  expect(forecast(2)).toEqual(pairs([ab, cf]));
  expect(forecast(3)).toEqual(pairs([ab, cf]));
  expect(forecast(4)).toEqual(pairs([ab, cd]));
});

test("access guards distinguish three pairings of the same roster and freeze missing fits", () => {
  const waits = [6, 5, 4, 3, 2, 1];
  const ab = edge(0, 1, 0.1),
    cd = edge(2, 3, 0.1),
    ef = edge(4, 5, null);
  const ac = edge(0, 2, 1),
    bd = edge(1, 3, 1);
  const ad = edge(0, 3, 0.7),
    bc = edge(1, 2, 0.7);
  const graph = [ab, cd, ef, ac, bd, ad, bc, edge(0, 4, 1), edge(1, 5, 1)];
  const constrained = [true, false, false, true, false, true];
  const survival = probabilities(6, [
    [0, 1, 0.7],
    [2, 3, 0.6],
    [4, 5, 0.9],
    [0, 2, 0.6],
    [1, 3, 0.5],
    [0, 3, 0.65],
    [1, 2, 0.4],
    [0, 4, 1],
    [1, 5, 1],
  ]);
  const choose = (mode: Guard["mode"]) =>
    optimizeHybrid(waits, graph, 3, {
      maxDisplaced: 0,
      protectAfterHours: 336,
      protection: "priority",
      withdrawalLimit: 2,
      accessGuard: { mode, constrained, survival },
    });
  // AD counts twice. It preserves the total for A and D but A loses 0.05.
  expect(choose("people")).toEqual(pairs([ac, bd, ef]));
  expect(choose("group")).toEqual(pairs([ad, bc, ef]));
  expect(choose("individual")).toEqual(pairs([ab, cd, ef]));
});

test("a new constrained person can offset an aggregate decline but cannot replace a protected person", () => {
  const waits = [6, 5, 4, 3, 2, 1];
  const ab = edge(0, 1, 0.1),
    ac = edge(0, 2, 1),
    ad = edge(0, 3, 0.9);
  const graph = [
    ab,
    ac,
    ad,
    edge(1, 2, 0),
    edge(1, 3, 0),
    edge(1, 4, 0),
    edge(1, 5, 0),
    edge(2, 3, 0),
  ];
  const survival = probabilities(6, [
    [0, 1, 0.8],
    [0, 2, 0.45],
    [0, 3, 0.85],
  ]);
  const choose = (mode: Guard["mode"], protectB: boolean) =>
    optimizeHybrid(waits, graph, 1, {
      maxDisplaced: 1,
      protectAfterHours: 336,
      protection: "priority",
      withdrawalLimit: 2,
      deferred: [2],
      accessGuard: {
        mode,
        survival,
        constrained: [true, protectB, true, false, false, false],
      },
    });
  // C is deferred and contributes 0.45 alongside A. AD retains C via BC.
  expect(choose("group", false)).toEqual(pairs([ac]));
  expect(choose("individual", false)).toEqual(pairs([ad]));
  for (const mode of modes) expect(choose(mode, true)).toEqual(pairs([ab]));
});

test("access comparisons round each endpoint to millionths before addition", () => {
  const ab = edge(0, 1, 0),
    cd = edge(2, 3, 0);
  const ac = edge(0, 2, 1),
    bd = edge(1, 3, 1);
  for (const mode of ["group", "individual"] as const) {
    const choose = (p: number) =>
      optimizeHybrid([4, 3, 2, 1], [ab, cd, ac, bd], 2, {
        maxDisplaced: 0,
        protectAfterHours: 336,
        protection: "priority",
        accessGuard: {
          mode,
          constrained: [true, false, false, true],
          survival: probabilities(4, [
            [0, 1, 0.5000004],
            [2, 3, 0.5000004],
            [0, 2, p],
            [1, 3, 0.4999996],
          ]),
        },
      });
    expect(choose(0.4999996)).toEqual(pairs([ac, bd]));
    expect(choose(0.4999994)).toEqual(pairs([ab, cd]));
  }
});

test("opportunity credits outrank fit while retaining incumbents, deferrals and access", () => {
  const waits = [6, 5, 4, 3, 2, 1];
  const ab = edge(0, 1, 1),
    ac = edge(0, 2, 0),
    ad = edge(0, 3, 0.5);
  const bf = edge(1, 5, 0);
  const graph = [
    ab,
    ac,
    ad,
    edge(1, 2, 0),
    edge(1, 3, 0),
    edge(1, 4, 0),
    bf,
    edge(2, 3, 0),
  ];
  function choose(
    opportunity: number[],
    deferred: number[] = [],
    pAC = 0.9,
    options = graph,
  ) {
    return optimizeHybrid(waits, options, 1, {
      maxDisplaced: 1,
      protectAfterHours: 336,
      protection: "priority",
      withdrawalLimit: 2,
      opportunity,
      deferred,
      accessGuard: {
        mode: "individual",
        constrained: [true, false, false, false, false, false],
        survival: probabilities(6, [
          [0, 1, 0.8],
          [0, 2, pAC],
          [0, 3, 0.85],
        ]),
      },
    });
  }
  const creditC = [0, 0, 100, 0, 0, 0];
  expect(choose([0, 0, 0, 0, 0, 0])).toEqual(pairs([ab]));
  expect(choose([0, 0, 2, 1, 0, 0])).toEqual(pairs([ac]));
  expect(choose([0, 1, 100, 0, 0, 0])).toEqual(pairs([ab]));
  expect(choose(creditC, [3])).toEqual(pairs([ad]));
  expect(choose(creditC, [], 0.79)).toEqual(pairs([ab]));
  // After AC, B can meet D, E or F. Without BF, two exits can strand B.
  expect(choose(creditC)).toEqual(pairs([ac]));
  expect(
    choose(
      creditC,
      [],
      0.9,
      graph.filter((e) => e !== bf),
    ),
  ).toEqual(pairs([ab]));
});

test("sum both outsiders' credits before comparing fit", () => {
  const ab = edge(0, 1, 1),
    cd = edge(2, 3, 1),
    cg = edge(2, 6, 0.5),
    ef = edge(4, 5, 0);
  const graph = [ab, cd, cg, ef, edge(3, 7, null), edge(6, 7, null)];
  const choose = (f: number) =>
    optimizeHybrid([8, 7, 6, 5, 4, 3, 2, 1], graph, 2, {
      maxDisplaced: 2,
      protectAfterHours: 336,
      protection: "priority",
      opportunity: [0, 0, 0, 0, 49, f, 100, 0],
    });
  // EF serves two outsiders. A tie with G alone goes to CG on fit.
  expect(choose(50)).toEqual(pairs([ab, cg]));
  expect(choose(51)).toEqual(pairs([ab, cg]));
  expect(choose(52)).toEqual(pairs([ab, ef]));
});

test("opportunity needs one integer in [0, 100] per local index", () => {
  const choose = (opportunity: number[]) =>
    optimizeHybrid([2, 1], [edge(0, 1, 1)], 1, {
      maxDisplaced: 1,
      protectAfterHours: 336,
      protection: "priority",
      opportunity,
    });
  for (const values of [
    [0],
    [0, 0, 0],
    Array<number>(2),
    [0, -1],
    [0, 101],
    [0.5, 0],
    [NaN, 0],
    [Infinity, 0],
  ])
    expect(() => choose(values)).toThrow("INVALID_LIMITS");
});

test("hybrid optimum agrees with exhaustive subsets for every graph on five people", () => {
  const complete: FitEdge[] = [];
  for (let a = 0; a < 5; a++)
    for (let b = a + 1; b < 5; b++)
      complete.push(edge(a, b, ((a * 3 + b * 2) % 5) / 4));
  for (let mask = 0; mask < 2 ** complete.length; mask++) {
    const graph = complete.filter((_, i) => mask & (1 << i));
    for (const capacity of [1, 2]) {
      for (const maxDisplaced of [0, 1, 4]) {
        const limits = { maxDisplaced, protectAfterHours: 336 };
        const waits = [300, 110, 78, 40, 10];
        assert.deepEqual(
          optimizeHybrid(waits, [...graph].reverse(), capacity, limits),
          oracle(waits, graph, capacity, limits),
          `graph ${mask}, capacity ${capacity}, displacement ${maxDisplaced}`,
        );
      }
    }
  }
});

test("joint and priority agree with full witnesses for all five-person graphs", () => {
  const complete: FitEdge[] = [];
  for (let a = 0; a < 5; a++)
    for (let b = a + 1; b < 5; b++)
      complete.push(edge(a, b, ((a * 7 + b * 3) % 5) / 4));
  const waits = [400, 300, 200, 100, 0];
  for (let mask = 0; mask < 2 ** complete.length; mask++) {
    const graph = complete.filter((_, i) => mask & (1 << i));
    for (const capacity of [1, 2])
      for (const protection of ["joint", "priority"] as const)
        for (const deferred of [[], [4, 3], [3, 4]]) {
          const limits = {
            maxDisplaced: 2,
            protectAfterHours: 336,
            protection,
            deferred,
          };
          assert.deepEqual(
            optimizeHybrid(waits, [...graph].reverse(), capacity, limits),
            oracle(waits, graph, capacity, limits),
            `graph ${mask}, capacity ${capacity}, ${protection}, deferred ${deferred}`,
          );
          if (protection === "priority") {
            const guarded = { ...limits, backup: true };
            assert.deepEqual(
              optimizeHybrid(waits, [...graph].reverse(), capacity, guarded),
              oracle(waits, graph, capacity, guarded),
              `graph ${mask}, capacity ${capacity}, backup, deferred ${deferred}`,
            );
          }
        }
  }
});

test("all five-person graphs agree with the access oracle at one and two slots", () => {
  const ids = [0, 1, 2, 3, 4];
  const complete = ids.flatMap((a) =>
    ids.slice(a + 1).map((b) => edge(a, b, ((a * 3 + b * 2) % 5) / 4)),
  );
  const waits = [5, 4, 3, 2, 1];
  for (let mask = 0; mask < 1 << complete.length; mask++) {
    const graph = complete.filter((_, i) => mask & (1 << i));
    const constrained = ids.map((id) => (mask + id) % 3 !== 0);
    const survival = probabilities(
      5,
      graph.map(({ a, b }) => [a, b, ((mask + a + 7 * b) % 11) / 10]),
    );
    for (const capacity of [1, 2]) {
      for (const mode of modes) {
        const limits: Limits = {
          protection: "priority",
          protectAfterHours: 336,
          maxDisplaced: 2,
          accessGuard: { mode, constrained, survival },
        };
        assert.deepEqual(
          optimizeHybrid(waits, [...graph].reverse(), capacity, limits),
          oracle(waits, graph, capacity, limits),
          `graph ${mask}, capacity ${capacity}, access ${mode}`,
        );
      }
    }
  }
});

test("opportunity priorities agree with exhaustive subsets on all five-person graphs", () => {
  const waits = [5, 4, 3, 2, 1];
  const complete: FitEdge[] = [];
  for (let a = 0; a < waits.length; a++)
    for (let b = a + 1; b < waits.length; b++)
      complete.push(edge(a, b, ((a * 3 + b * 2) % 5) / 4));
  for (let mask = 0; mask < 1 << complete.length; mask++) {
    const graph = complete.filter((_, i) => mask & (1 << i));
    for (const capacity of [1, 2])
      for (const profile of [
        { opportunity: [0, 0, 0, 1, 2], deferred: [] },
        { opportunity: [0, 0, 5, 1, 100], deferred: [3] },
      ]) {
        const limits: Limits = {
          protection: "priority",
          protectAfterHours: 336,
          maxDisplaced: 2,
          ...profile,
        };
        assert.deepEqual(
          optimizeHybrid(waits, [...graph].reverse(), capacity, limits),
          oracle(waits, graph, capacity, limits),
          `graph ${mask}, capacity ${capacity}, credits ${profile.opportunity}`,
        );
      }
  }
});

test("credits respect individual access and two exits across all alternatives to AB", () => {
  // AB, CD and EF are fixed in the graph. Vary every link from A or B
  // to the four outsiders. Only D fails A's survival floor.
  const waits = [6, 5, 4, 3, 2, 1];
  const alternatives = [0, 1].flatMap((a) =>
    [2, 3, 4, 5].map((b) => edge(a, b, (b - 2) / 4)),
  );
  const survival = probabilities(6, [
    [0, 1, 0.8],
    [0, 2, 0.9],
    [0, 3, 0.7],
    [0, 4, 0.8],
    [0, 5, 1],
  ]);
  for (let mask = 0; mask < 1 << alternatives.length; mask++) {
    const graph = [
      edge(0, 1, 1),
      edge(2, 3, 0),
      edge(4, 5, 0),
      ...alternatives.filter((_, i) => mask & (1 << i)),
    ];
    for (const deferred of [[], [5]]) {
      const limits: Limits = {
        maxDisplaced: 1,
        protectAfterHours: 336,
        protection: "priority",
        withdrawalLimit: 2,
        accessGuard: {
          mode: "individual",
          constrained: [true, false, false, false, false, false],
          survival,
        },
        deferred,
        opportunity: [0, 0, 2, 100, 1, 0],
      };
      assert.deepEqual(
        optimizeHybrid(waits, [...graph].reverse(), 1, limits),
        oracle(waits, graph, 1, limits),
        `alternatives ${mask}, two exits, deferred ${deferred}`,
      );
    }
  }
});

test("larger mixed-evidence graphs agree with the oracle up to five slots", () => {
  let seed = 4321;
  function draw(limit: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * limit);
  }
  for (let trial = 0; trial < 100; trial++) {
    const waits = Array.from({ length: 10 }, () => draw(450)).sort(
      (a, b) => b - a,
    );
    const graph: FitEdge[] = [];
    for (let a = 0; a < 10; a++)
      for (let b = a + 1; b < 10; b++)
        if ((trial % 2 === 0 && a % 2 === 0 && b === a + 1) || draw(3) === 0)
          graph.push(edge(a, b, draw(6) ? draw(6) / 5 : null));
    const limits = {
      maxDisplaced: draw(6),
      protectAfterHours: 336,
      deferred: [draw(10)],
      protectFirst: trial % 6,
    };
    const capacity = 1 + (trial % 5);
    assert.deepEqual(
      optimizeHybrid(waits, [...graph].reverse(), capacity, limits),
      oracle(waits, graph, capacity, limits),
      `trial ${trial}`,
    );
    for (const protection of ["joint", "priority"] as const) {
      const deferred = [...new Set([...limits.deferred, 8, 6, 9])];
      const guarded = { ...limits, protection, deferred };
      assert.deepEqual(
        optimizeHybrid(waits, [...graph].reverse(), capacity, guarded),
        oracle(waits, graph, capacity, guarded),
        `trial ${trial}, ${protection}`,
      );
      if (protection === "priority") {
        const constrained = waits.map((_, id) => (id + trial) % 3 === 0);
        const survival = probabilities(
          10,
          graph.map(({ a, b }) => [
            a,
            b,
            ((a * 19 + b * 13 + trial) % 31) / 30,
          ]),
        );
        for (const mode of modes) {
          for (const withdrawalLimit of [0, 2]) {
            const policy = {
              ...guarded,
              withdrawalLimit,
              accessGuard: { mode, constrained, survival },
            };
            assert.deepEqual(
              optimizeHybrid(waits, [...graph].reverse(), capacity, policy),
              oracle(waits, graph, capacity, policy),
              `trial ${trial}, access ${mode}, withdrawal limit ${withdrawalLimit}`,
            );
            if (mode === "individual" && withdrawalLimit === 2) {
              const credited = {
                ...policy,
                opportunity: waits.map((_, i) =>
                  (i + trial) % 5 === 0 ? 1 + ((trial + i) % 100) : 0,
                ),
              };
              assert.deepEqual(
                optimizeHybrid(waits, [...graph].reverse(), capacity, credited),
                oracle(waits, graph, capacity, credited),
                `trial ${trial}, individual access, two exits, credits ${credited.opportunity}`,
              );
            }
          }
        }
        const backup = { ...guarded, backup: true };
        assert.deepEqual(
          optimizeHybrid(waits, [...graph].reverse(), capacity, backup),
          oracle(waits, graph, capacity, backup),
          `trial ${trial}, backup`,
        );
        const scenarioGuard = {
          graphs: [
            pairs(graph),
            pairs(graph.filter((_, i) => (i + trial) % 3 !== 0)),
            pairs(graph.filter((e) => (e.a + e.b + trial) % 2 === 0)),
            [],
          ],
          minFeasible: 2 + (trial % 2),
        };
        for (const extra of [
          { withdrawalLimit: 0 },
          { withdrawalLimit: 1 },
          { withdrawalLimit: 2 },
          { withdrawalLimit: 3 },
          { scenarioGuard },
          { scenarioGuard, withdrawalLimit: 2 },
        ]) {
          const policy = { ...guarded, ...extra };
          assert.deepEqual(
            optimizeHybrid(waits, [...graph].reverse(), capacity, policy),
            oracle(waits, graph, capacity, policy),
            `trial ${trial}, limit ${extra.withdrawalLimit}, threshold ${extra.scenarioGuard?.minFeasible}`,
          );
        }
      }
    }
  }
});
