import assert from "node:assert/strict";
import { maximum, waitReference, type Pair } from "./allocator";
import { minutesPerPair } from "./continuous-workload";
import { day, ids } from "./optional-fixtures";
import { candidates, choose, rating, rules } from "./optional-model";
import { withinBatch } from "./personalized";
import { asOf, fixture } from "./preference-fixtures";
import { direction, topics, type Member } from "./preferences";

export const arms = ["wait", "interval", "protected"] as const;
export type Arm = (typeof arms)[number];
export type Right = {
  eligible: boolean;
  reason: boolean;
  pass: boolean;
  block: boolean;
  hold: boolean;
  firm: boolean;
  until: number;
};
export type Edge = Pair & { left: Right; right: Right };
export function authorized({ a, b }: Pair): Edge {
  const right = () => ({
    eligible: true,
    reason: true,
    pass: false,
    block: false,
    hold: false,
    firm: true,
    until: asOf + 90 * day,
  });
  return { a, b, left: right(), right: right() };
}
function open(v: Right, now: number) {
  return (
    v.eligible &&
    v.reason &&
    v.firm &&
    !v.pass &&
    !v.block &&
    !v.hold &&
    now < v.until
  );
}
export const key = ({ a, b }: Pair) => `${a}/${b}`;
export function opening(
  members: Member[],
  links: Edge[],
  used: ReadonlySet<string>,
  now: number,
  cap: number,
  arm: Arm,
) {
  if (!arms.includes(arm)) throw new Error("UNKNOWN_RETURNING_ARM");
  const graph = links
    .filter((e) => !used.has(key(e)) && open(e.left, now) && open(e.right, now))
    .map(({ a, b }) => ({ a, b }));
  const n = members.length;
  const roster = waitReference(n, graph, cap).batch;
  const list = ids(roster).sort((a, b) => a - b);
  const prior = new Set(roster.map(key)),
    people = new Set(list);
  const options = graph.filter((e) => people.has(e.a) && people.has(e.b));
  const alternatives = options.filter((e) => !prior.has(key(e)));
  // A spare edge alone need not permit a complete new pairing.
  const possible = alternatives.some(
    (e) =>
      maximum(
        n,
        options.filter(
          (p) => p.a !== e.a && p.a !== e.b && p.b !== e.a && p.b !== e.b,
        ),
      ) ===
      roster.length - 1,
  );
  let selected = roster;
  if (arm === "interval")
    selected = choose(n, candidates(members, graph, now), cap, "interval");
  if (arm === "protected" && possible) {
    const allowed = candidates(members, options, now).filter(
      (e) => prior.has(key(e)) || rating(e, rules.fitAndCoverage).value.scored,
    );
    selected = withinBatch(members, allowed, roster, now, true);
    assert.deepEqual(
      ids(selected).sort((a, b) => a - b),
      list,
    );
    const map = (pairs: Pair[]) =>
      new Map(
        pairs.flatMap(
          ({ a, b }) =>
            [
              [a, b],
              [b, a],
            ] as [number, number][],
        ),
      );
    const before = map(roster),
      after = map(selected);
    let improved = 0,
      changed = 0;
    for (const [i, j] of after) {
      const first = before.get(i);
      assert(first !== undefined);
      if (j === first) continue;
      const x = direction(members[i], members[first], now),
        y = direction(members[i], members[j], now);
      assert(
        x &&
          y &&
          x.coverage &&
          y.coverage >= 0.5 &&
          y.lower / y.coverage >= 0.25 - 1e-12 &&
          y.lower >= x.upper,
      );
      changed++;
      improved += +(y.lower > x.upper);
    }
    assert(!changed || improved > 0);
  }
  assert(
    selected.length === roster.length &&
      new Set(ids(selected)).size === 2 * roster.length,
  );
  const replacements = selected.filter((e) => !prior.has(key(e))).length;
  return {
    graph,
    roster,
    selected,
    possible,
    replacements,
    minutes: selected.length * minutesPerPair,
  };
}
export function replay(
  members: Member[],
  calendar: Edge[][],
  cap: number,
  arm: Arm,
) {
  const used = new Set<string>();
  return calendar.map((edges, w) => {
    const r = opening(members, edges, used, asOf + w * 7 * day, cap, arm);
    for (const e of r.selected) {
      assert(!used.has(key(e)) && r.graph.some((g) => key(g) === key(e)));
      used.add(key(e));
    }
    return r;
  });
}
export function fivePeople() {
  const p = fixture(1119000).people.slice(0, 5);
  for (const [j, t] of topics.entries()) {
    const yes = t === "running_day" ? "Monday" : "Yes",
      no = t === "running_day" ? "Tuesday" : "No";
    for (const [i, x] of p.entries()) {
      x.facts[t].value = i === 3 || (i === 1 && j === 0) ? no : yes;
      const pref = x.preferences.entries[t];
      pref.weight = 1;
      pref.accepts = [i === 1 || (i === 3 && j === 0) ? no : yes];
    }
  }
  const masked: Member[] = structuredClone(p);
  for (const t of topics.slice(2)) delete masked[2].facts[t];
  return { p, masked };
}
export function five() {
  const { p, masked } = fivePeople();
  const ab = { a: 0, b: 1 },
    ac = { a: 0, b: 2 },
    ae = { a: 0, b: 4 };
  const first = [ab, { a: 2, b: 3 }, ac, { a: 1, b: 3 }].map(authorized);
  const check = (edges: Pair[]) => {
    const run = (m: Member[]) =>
      replay(m, [first, edges.map(authorized)], 2, "protected").map((v) =>
        v.selected.map(key),
      );
    return { complete: run(p), masked: run(masked) };
  };
  return {
    fixed: check([ae]),
    returnAC: check([ac, ae]),
    returnAB: check([ab, ae]),
    initial: direction(p[0], p[1], asOf),
    available: direction(p[0], p[2], asOf),
    hidden: direction(p[0], masked[2], asOf),
  };
}
