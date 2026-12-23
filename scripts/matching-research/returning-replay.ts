import assert from "node:assert/strict";
import { arrival, tape, ids } from "./optional-fixtures";
import { pointsFor, satisfaction } from "./preference-fixtures";
import type { Member } from "./preferences";
import {
  arms,
  authorized,
  key,
  replay,
  type Arm,
  type Edge,
} from "./returning-model";
import { draws, n, potentialCalendar, sum } from "./simulate";
export const settings = { ordinary: 5, constrained: 2 } as const;
export const histories = ["fixed", "returning"] as const;
export const groups = [
  "unmasked",
  "all",
  "masked",
  "later",
  "laterSingle",
  "zero",
] as const;
export const masks = [
  "complete",
  "matches",
  "mismatches",
  "random",
  "multiple",
] as const;
export const design = {
  first: 1120000,
  pools: 512,
  weeks: 10,
  settings,
  histories,
  groups,
  masks,
} as const;
export type History = (typeof histories)[number];
export type Mask = (typeof masks)[number];

export function inputs(index: number) {
  const source = tape(index, true),
    multiple = tape(index).views.find((t) => t.mask === "everyone/mismatches");
  assert(multiple);
  const anchor = source.anchors[0],
    people = source.people;
  const variants = masks.map((mask) => {
    if (mask === "multiple")
      return { mask, members: multiple.members, affected: multiple.affected };
    const members: Member[] = [...people];
    if (mask === "complete" || !anchor)
      return { mask, members, affected: [] as number[] };
    const p = anchor.i,
      facts: Member["facts"] = { ...people[p].facts };
    const target =
      mask === "random"
        ? draws("optional/coin", index)(2)
          ? "matches"
          : "mismatches"
        : mask;
    assert.equal(
      sum(
        anchor[target].map(
          (k) => people[anchor.partner].preferences.entries[k].weight,
        ),
      ),
      5,
    );
    for (const k of anchor[target]) delete facts[k];
    members[p] = { ...people[p], facts };
    return { mask, members, affected: [p] };
  });
  const { possible, masks: slots } = potentialCalendar(index, design.weeks);
  const fixed = slots.map(() => [] as Edge[]),
    returning = slots.map(() => [] as Edge[]);
  for (const { a, b } of possible) {
    let found = 0;
    for (let w = arrival(b); w < slots.length; w++) {
      if (!(slots[w][a] & slots[w][b])) continue;
      const e = authorized({ a, b });
      if (!found) fixed[w].push(e);
      returning[w].push(e);
      if (++found === 2) break;
    }
  }
  for (const [w, g] of source.graphs.entries())
    assert.deepEqual(fixed[w].map(key), g.map(key));
  const degree = people.map(
    (_, i) => ids(fixed[arrival(i)]).filter((x) => x === i).length,
  );
  return {
    index,
    people,
    variants,
    fixed,
    returning,
    single: source.single,
    degree,
    anchors: source.anchors,
    regular: tape(index).anchors,
  };
}
type Pool = ReturnType<typeof inputs>;
type View = Pool["variants"][number];
export function run(t: Pool, v: View, h: History, cap: number, k: Arm) {
  return describeRounds(t, replay(v.members, t[h], cap, k), cap);
}
export function describeRounds(
  t: Pool,
  rounds: ReturnType<typeof replay>,
  cap: number,
) {
  const partner = rounds.map((w) => {
    const q = Array<number>(n).fill(-1);
    for (const e of w.selected) {
      q[e.a] = e.b;
      q[e.b] = e.a;
    }
    return q;
  });
  const stats = {
    minutes: 0,
    unfilled: 0,
    eligible: 0,
    switches: 0,
    changedPairs: 0,
    abstained: 0,
    reviewed: 0,
    weak: 0,
  };
  for (const [w, r] of rounds.entries()) {
    stats.minutes += r.minutes;
    stats.unfilled += cap - r.selected.length;
    if (w >= 6) continue;
    stats.eligible += +r.possible;
    stats.switches += +(r.replacements > 0);
    stats.changedPairs += r.replacements;
    stats.abstained += +(r.possible && !r.replacements);
    stats.reviewed += r.selected.length;
    stats.weak += sum(
      r.selected.map((e) => satisfaction(t.people[e.a], t.people[e.b])),
    );
  }
  return { rounds, partner, stats };
}
type Path = ReturnType<typeof run>;
const blank = () => ({
  people: 0,
  firstLoss: 0,
  delayed: 0,
  missed: 0,
  firstGain: 0,
  earlier: 0,
  newOffer: 0,
  soleLost: 0,
  soleGained: 0,
  waits: 0,
  priorWaits: 0,
  repeatOfferLost: 0,
  advancedThenAbsent: 0,
  recoveredFirstLoss: 0,
  repeatOfferGained: 0,
  repeated: 0,
  lost: 0,
  recovered: 0,
  unresolved: 0,
  partnerChanged: 0,
  directionalLoss: 0,
  directionalGain: 0,
});
type Failure =
  | "delayed"
  | "missed"
  | "soleLost"
  | "repeatOfferLost"
  | "repeated"
  | "unresolved"
  | "directionalLoss"
  | "unmaskedFirst";
function witness(
  t: Pool,
  x: Path,
  y: Path,
  i: number,
  first: number,
  other: number,
  loss: number,
  masked: boolean,
) {
  const w = x.rounds.findIndex(
    (r, j) =>
      r.selected.map(key).sort().join() !==
      y.rounds[j].selected.map(key).sort().join(),
  );
  assert(w >= 0);
  const show = (p: Path) => p.rounds[w].selected.map(key);
  const offers = (p: Path) =>
    p.partner.flatMap((q, w) => (q[i] === -1 ? [] : [w]));
  return {
    pool: t.index,
    person: i,
    masked,
    arrival: arrival(i),
    single: t.single[i],
    diverged: w,
    prior: show(y),
    current: show(x),
    priorOffers: offers(y),
    offers: offers(x),
    first: first === Infinity ? null : first,
    priorFirst: other === Infinity ? null : other,
    loss: loss < 0 ? null : loss,
  };
}
export function contrast(t: Pool, v: View, x: Path, y: Path) {
  const counts = Object.fromEntries(groups.map((g) => [g, blank()]));
  const examples: Partial<Record<Failure, ReturnType<typeof witness>>> = {};
  const affected = new Set(v.affected);
  for (let i = 0; i < n; i++) {
    const start = arrival(i),
      masked = affected.has(i);
    const first = (path: Path) => {
      for (let w = start; w < start + 4; w++)
        if (path.partner[w][i] >= 0) return w;
      return Infinity;
    };
    const a = first(x),
      b = first(y);
    const c = blank();
    c.people++;
    c.waits = +(a >= start + 2);
    c.priorWaits = +(b >= start + 2);
    c.firstLoss = +(a > b);
    c.firstGain = +(a < b);
    c.delayed = +(a > b && Number.isFinite(a));
    c.missed = +(a > b && !Number.isFinite(a));
    c.earlier = +(a < b && Number.isFinite(b));
    c.newOffer = +(a < b && !Number.isFinite(b));
    let loss = -1;
    for (let w = start; w < start + 4; w++) {
      const p = x.partner[w][i],
        q = y.partner[w][i];
      if (p < 0 && q >= 0) {
        if (loss < 0) loss = w;
        c.lost++;
        c.repeatOfferLost += +(w > b);
        // A person can already have had an earlier first offer in this arm,
        // then miss the comparator's first opening. Keep that week separate.
        c.advancedThenAbsent += +(w === b && a < b);
        c.soleLost += +(
          ids(y.rounds[w].graph).filter((j) => j === i).length === 1
        );
      }
      if (q < 0 && p >= 0) {
        c.repeatOfferGained += +(w > a);
        c.soleGained += +(
          ids(x.rounds[w].graph).filter((j) => j === i).length === 1
        );
      }
      if (p >= 0 && q >= 0 && p !== q) {
        c.partnerChanged += +(a === b && a === w);
        const diff =
          pointsFor(t.people[i], t.people[p]) -
          pointsFor(t.people[i], t.people[q]);
        c.directionalLoss += +(diff < 0);
        c.directionalGain += +(diff > 0);
      }
    }
    c.repeated = +(c.lost > 1);
    if (loss >= 0) {
      c.recovered = +x.partner.slice(loss + 1, loss + 5).some((r) => r[i] >= 0);
      c.unresolved = 1 - c.recovered;
      c.recoveredFirstLoss = c.firstLoss * c.recovered;
    }
    for (const f of [
      "delayed",
      "missed",
      "soleLost",
      "repeatOfferLost",
      "repeated",
      "unresolved",
      "directionalLoss",
      "unmaskedFirst",
    ] as const)
      if (
        !examples[f] &&
        (f === "unmaskedFirst" ? c.firstLoss && !masked : c[f])
      )
        examples[f] = witness(t, x, y, i, a, b, loss, masked);
    const membership = ["all", masked ? "masked" : "unmasked"];
    if (start) membership.push("later");
    if (start && t.single[i]) membership.push("laterSingle");
    if (!t.degree[i]) membership.push("zero");
    for (const g of membership)
      for (const k of Object.keys(c) as (keyof typeof c)[])
        counts[g][k] += c[k];
  }
  return { counts, examples };
}
export function cases(t: Pool, cap: number, h: History) {
  const get = (v: View, k: Arm) => run(t, v, h, cap, k);
  const complete = t.variants[0];
  const baseline = get(complete, "wait");
  const full = {
    wait: baseline,
    interval: get(complete, "interval"),
    protected: get(complete, "protected"),
  };
  const panels = t.variants.map((v) => {
    const paths =
      v.mask === "complete"
        ? full
        : {
            wait: baseline,
            interval: get(v, "interval"),
            protected: get(v, "protected"),
          };
    if (h === "fixed") {
      assert.deepEqual(
        paths.protected.partner.map((q) => q.map((a) => a >= 0)),
        baseline.partner.map((q) => q.map((a) => a >= 0)),
      );
    }
    const compare = (x: Path, y: Path) => contrast(t, v, x, y);
    return {
      mask: v.mask,
      people: v.affected.length,
      stats: arms.map((k) => paths[k].stats),
      comparisons: {
        intervalVsFull: compare(paths.interval, full.interval),
        protectedVsFull: compare(paths.protected, full.protected),
        intervalVsWait: compare(paths.interval, baseline),
        protectedVsWait: compare(paths.protected, baseline),
        protectedVsInterval: compare(paths.protected, paths.interval),
      },
    };
  });
  // Rerun identical and restored copies through the same selection boundary.
  for (const k of ["protected", "interval"] as const) {
    const copy = { ...complete, members: structuredClone(complete.members) };
    const restored = {
      ...complete,
      members: t.variants[1].members.map((m, i) => ({
        ...m,
        facts: structuredClone(t.people[i].facts),
      })),
    };
    for (const v of [copy, restored])
      assert.deepEqual(get(v, k).partner, full[k].partner);
  }
  return panels;
}
