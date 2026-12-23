import assert from "node:assert/strict";
import type { Pair } from "./allocator";
import { day, arrival, ids } from "./optional-fixtures";
import { asOf, pointsFor } from "./preference-fixtures";
import { direction } from "./preferences";
import { key } from "./returning-model";
import {
  contrast,
  describeRounds,
  type inputs,
  groups,
  type History,
} from "./returning-replay";
import { controls, play, type Rule } from "./last-model";
export type Pool = ReturnType<typeof inputs>;
export type View = Pool["variants"][number];
export type Path = ReturnType<typeof describeRounds>;
export type Rounds = ReturnType<typeof play>;
export const list = (pairs: Pair[]) => pairs.map(key).sort().join(",");
const equal = (a: Pair[], b: Pair[]) => list(a) === list(b);
const samePeople = (a: Pair[], b: Pair[]) =>
  ids(a).sort().join() === ids(b).sort().join();

export function compare(t: Pool, v: View, current: Path, base: Path) {
  let graphs = 0,
    timing = 0,
    latest = -1;
  let witness = null;
  for (const [w, r] of current.rounds.entries()) {
    const b = base.rounds[w],
      graph = !equal(r.graph, b.graph),
      people = !samePeople(r.selected, b.selected);
    graphs += +graph;
    timing += +people;
    if ((graph || people) && !witness) {
      assert(latest >= 0);
      const preceding = (path: Path) => list(path.rounds[latest].selected);
      witness = {
        pool: t.index,
        week: w,
        graph,
        people,
        decision: latest,
        prior: preceding(base),
        current: preceding(current),
        lost: b.graph
          .filter((e) => !r.graph.some((p) => key(e) === key(p)))
          .map(key),
        gained: r.graph
          .filter((e) => !b.graph.some((p) => key(e) === key(p)))
          .map(key),
        priorOffers: list(b.selected),
        offers: list(r.selected),
      };
    }
    if (!equal(r.selected, b.selected)) latest = w;
  }
  for (let i = 0; i < t.people.length; i++)
    assert(arrival(i) + 8 <= current.rounds.length);
  return { ...contrast(t, v, current, base), graphs, timing, witness };
}
function members(t: Pool, v: View, i: number) {
  const masked = v.affected.includes(i);
  return groups.filter(
    (g) =>
      g === "all" ||
      (g === "masked" && masked) ||
      (g === "unmasked" && !masked) ||
      (g === "later" && arrival(i) > 0) ||
      (g === "laterSingle" && arrival(i) > 0 && t.single[i]) ||
      (g === "zero" && !t.degree[i]),
  );
}
// Exposure and strict improvement use only the current permitted interval.
// Audit against complete fictional values separately, after the choice.
export function inspect(t: Pool, v: View, cap: number, rounds: Rounds) {
  const path = describeRounds(t, rounds, cap);
  const stats = {
    minutes: path.stats.minutes,
    unfilled: path.stats.unfilled,
    feasible: 0,
    unsupported: 0,
    proposed: 0,
    rejectedRemoved: 0,
    rejectedAdded: 0,
    rejectedBoth: 0,
    switches: 0,
    changedPairs: 0,
    strict: 0,
    ties: 0,
    actualGain: 0,
  };
  const seen = new Set<number>(),
    strict = new Set<number>(),
    actual = new Set<number>(),
    tied = new Set<number>(),
    first = new Set<number>(),
    repeat = new Set<number>();
  for (const [w, r] of rounds.entries()) {
    stats.feasible += +r.possible;
    stats.unsupported += +(r.reason === "unsupported");
    stats.proposed += +(r.possible && r.reason !== "unsupported");
    stats.rejectedRemoved += +(r.reason === "removed");
    stats.rejectedAdded += +(r.reason === "added");
    stats.rejectedBoth += +(r.reason === "both");
    stats.switches += +(r.replacements > 0);
    stats.changedPairs += r.replacements;
    const old = stats.strict;
    const now = asOf + w * 7 * day;
    assert(samePeople(r.roster, r.selected));
    if (r.replacements)
      for (const { a, b } of r.roster)
        for (const [i, j] of [
          [a, b],
          [b, a],
        ]) {
          const k = path.partner[w][i];
          if (k === j) continue;
          const x = direction(v.members[i], v.members[j], now),
            y = direction(v.members[i], v.members[k], now);
          assert(
            x &&
              y &&
              x.coverage &&
              y.coverage >= 0.5 &&
              y.lower >= x.upper &&
              y.lower / y.coverage >= 0.25 - 1e-12,
          );
          const delta =
            pointsFor(t.people[i], t.people[k]) -
            pointsFor(t.people[i], t.people[j]);
          assert(delta >= 0);
          if (delta > 0) {
            actual.add(i);
            stats.actualGain++;
          }
          if (y.lower > x.upper) {
            assert(delta > 0);
            strict.add(i);
            (seen.has(i) ? repeat : first).add(i);
            stats.strict++;
          } else {
            stats.ties++;
            tied.add(i);
          }
        }
    if (r.replacements) assert(stats.strict > old);
    for (const i of ids(r.selected)) seen.add(i);
  }
  assert.equal(stats.feasible, stats.unsupported + stats.proposed);
  assert.equal(
    stats.proposed,
    stats.switches +
      stats.rejectedRemoved +
      stats.rejectedAdded +
      stats.rejectedBoth,
  );
  const byGroup = Object.fromEntries(
    groups.map((g) => {
      const group = t.people
        .map((_, i) => i)
        .filter((i) => members(t, v, i).includes(g));
      const count = (s: Set<number>) => group.filter((i) => s.has(i)).length;
      return [
        g,
        {
          people: group.length,
          strict: count(strict),
          actual: count(actual),
          tieOnly: group.filter((i) => tied.has(i) && !strict.has(i)).length,
          first: count(first),
          repeat: count(repeat),
        },
      ];
    }),
  );
  return { path, stats, byGroup, strict: [...strict].sort((a, b) => a - b) };
}
export function unchanged(r: ReturnType<typeof compare>) {
  assert.equal(r.graphs + r.timing, 0);
  const c = r.counts.all;
  assert.equal(
    c.firstLoss + c.firstGain + c.lost + c.repeatOfferGained + c.soleGained,
    0,
  );
}
export function cases(t: Pool, h: History, cap: number) {
  const complete = t.variants[0];
  // Reuse the wait choices only. Group membership belongs to the current view.
  const waitRounds = play(complete.members, t[h], cap, h, "wait");
  const run = (v: View, k: Rule) =>
    inspect(
      t,
      v,
      cap,
      k === "wait" ? waitRounds : play(v.members, t[h], cap, h, k),
    );
  const wait = run(complete, "wait");
  const full = controls.map((k) => (k === "wait" ? wait : run(complete, k)));
  const rows = t.variants.map((v) =>
    controls.map((k, i) => {
      const r = v === complete ? full[i] : run(v, k);
      const vsWait = compare(t, v, r.path, wait.path),
        vsFull = compare(t, v, r.path, full[i].path);
      for (const g of groups)
        assert.equal(r.byGroup[g].people, vsWait.counts[g].people);
      if (k === "both") {
        unchanged(vsWait);
        unchanged(vsFull);
        assert.equal(vsWait.counts.all.directionalLoss, 0);
      }
      return {
        mask: v.mask,
        k,
        affected: v.affected.length,
        stats: r.stats,
        benefit: r.byGroup,
        vsWait,
        vsFull,
      };
    }),
  );
  for (const v of [
    structuredClone(complete),
    {
      ...complete,
      members: t.variants[1].members.map((p, i) => ({
        ...p,
        facts: structuredClone(t.people[i].facts),
      })),
    },
  ]) {
    const restored = run(v, "both");
    assert.deepEqual(
      restored.path.partner,
      full[controls.indexOf("both")].path.partner,
    );
  }
  return rows;
}
