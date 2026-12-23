import assert from "node:assert/strict";
import type { Pair } from "./allocator";
import {
  changed,
  check,
  finality,
  type Ledger,
  type Current,
} from "./last-model";
import { day, ids } from "./optional-fixtures";
import { candidates, rating, rules } from "./optional-model";
import { withinBatch } from "./personalized";
import { asOf, fixture } from "./preference-fixtures";
import { days, direction, topics, type Member } from "./preferences";
import { key, opening, authorized, type Edge } from "./returning-model";
import type { History } from "./returning-replay";

export const policies = ["wait", "protected", "both", "permitted"] as const;
export type Policy = (typeof policies)[number];
// Retain every wait edge. Freeze both endpoints of any non-final wait pair.
// Every other change must itself be final, eligible and supported.
export function alternative(
  m: Member[],
  x: Current,
  final: ReadonlySet<string>,
  now: number,
) {
  const { roster, graph } = x;
  const free = new Set(ids(roster.filter((e) => final.has(key(e)))));
  if (!x.replacements || free.size < 4) return roster;
  const prior = new Set(roster.map(key));
  const options = graph.filter(
    (e) =>
      prior.has(key(e)) ||
      (final.has(key(e)) && free.has(e.a) && free.has(e.b)),
  );
  const allowed = candidates(m, options, now).filter(
    (e) => prior.has(key(e)) || rating(e, rules.fitAndCoverage).value.scored,
  );
  return withinBatch(m, allowed, roster, now, true);
}
// Independent small-graph audit. Enumerate all complete pairings of the
// fixed roster, using only authorized edges. No search result reaches the desk.
export function exhaustive(
  m: Member[],
  x: Current,
  final: ReadonlySet<string>,
  now: number,
) {
  const partners = new Map<number, number>();
  for (const { a, b } of x.roster) {
    partners.set(a, b);
    partners.set(b, a);
  }
  const changes = (a: number, b: number) => {
    const before = partners.get(a);
    assert(before !== undefined);
    if (before === b) return 0;
    const old = direction(m[a], m[before], now),
      next = direction(m[a], m[b], now);
    if (
      !old?.coverage ||
      !next ||
      next.coverage < 0.5 - 1e-12 ||
      next.lower / next.coverage < 0.25 - 1e-12 ||
      next.lower < old.upper
    )
      return -Infinity;
    return +(next.lower > old.upper);
  };
  const score = (ps: Pair[]) =>
    ps.reduce((n, { a, b }) => n + changes(a, b) + changes(b, a), 0);
  let best = 0,
    legal = 0,
    count = 0;
  function walk(left: number[], picked: Pair[]) {
    if (!left.length) {
      count++;
      const change = changed(x.roster, picked),
        value = score(picked);
      best = Math.max(best, value);
      if ([...change.added, ...change.removed].every((e) => final.has(key(e))))
        legal = Math.max(legal, value);
      return;
    }
    const [a, ...rest] = left;
    for (const b of rest)
      if (x.graph.some((e) => e.a === a && e.b === b))
        walk(
          rest.filter((i) => i !== b),
          [...picked, { a, b }],
        );
  }
  walk(
    [...partners.keys()].sort((a, b) => a - b),
    [],
  );
  return { best, legal, count, score };
}
export function evaluate(
  m: Member[],
  edges: Edge[],
  used: ReadonlySet<string>,
  week: number,
  cap: number,
  h: History,
  history: Ledger,
  policy: Policy,
) {
  if (!policies.includes(policy)) throw new Error("UNKNOWN_PERMITTED_POLICY");
  const now = asOf + week * 7 * day;
  const top = opening(m, edges, used, now, cap, "protected");
  const final = finality(
    week,
    h === "fixed" ? 1 : h === "returning" ? 2 : null,
    history,
    top.graph,
  );
  const veto = check(top, final, "both"),
    accepted = alternative(m, top, final, now);
  const fallback = check({ ...top, selected: accepted }, final, "both");
  const found = !!fallback.replacements,
    skipped = found && !veto.replacements;
  const finalPairs = top.roster.filter((e) => final.has(key(e))).length;
  const decision =
    policy === "permitted"
      ? skipped
        ? fallback
        : veto
      : check(top, final, policy);
  if (top.possible) {
    const proof = exhaustive(m, top, final, now);
    assert(proof.count >= 2 && proof.best === proof.score(top.selected));
    assert.equal(proof.legal, proof.score(accepted));
    assert.equal(proof.legal > 0, found);
    if (policy === "permitted")
      assert.equal(proof.legal, proof.score(decision.selected));
  }
  return {
    ...decision,
    finalPairs,
    top: top.selected,
    offered: !!top.replacements,
    veto: veto.reason,
    found,
    skipped,
  };
}
export function replay(
  m: Member[],
  calendar: Edge[][],
  cap: number,
  h: History,
  k: Policy,
) {
  const history: Ledger = [],
    used = new Set<string>();
  return calendar.map((edges, w) => {
    const r = evaluate(m, edges, used, w, cap, h, history, k);
    for (const e of r.selected) {
      assert(!used.has(key(e)));
      used.add(key(e));
    }
    history.push({ week: w, graph: r.graph, selected: r.selected });
    return r;
  });
}
export function hand(size: 4 | 6, returning: boolean, extraPrior = true) {
  const cap = size / 2;
  const people = fixture(1359900 + size).people.slice(0, 2 * size + 1);
  const wanted =
    size === 4
      ? [[2, 3], [2, 3], [0, 1], [0]]
      : [[2, 4], [3, 5], [0], [0], [0], [1]];
  for (const [i, who] of wanted.entries()) {
    const p = people[size + i];
    for (const topic of topics) {
      p.facts[topic].value = topic === "running_day" ? days[i] : "Yes";
      const pref = p.preferences.entries[topic];
      pref.weight = 1;
      pref.accepts =
        topic === "running_day" ? who.map((j) => days[j]) : ["Yes"];
    }
  }
  const link = (a: number, b: number) =>
    authorized({ a: size + a, b: size + b });
  const older = Array.from({ length: cap }, (_, i) =>
    authorized({ a: 2 * i, b: 2 * i + 1 }),
  );
  const common = [link(0, 1), link(2, 3), link(0, 2), link(1, 3)];
  const varied =
    size === 4 ? [link(0, 3), link(1, 2)] : [link(0, 4), link(1, 5)];
  const earlier = size === 6 && extraPrior ? varied : [];
  const current = [...common, ...varied, ...(size === 6 ? [link(4, 5)] : [])];
  const next = [size === 4 ? link(0, 4) : link(4, 6)];
  if (returning) next.push(size === 4 ? link(0, 3) : link(4, 5));
  return {
    cap,
    people,
    calendar: [[...older, ...common, ...earlier], current, next],
  };
}
export function hands() {
  return ([4, 6] as const).flatMap((size) =>
    (size === 4 ? [false] : [true, false]).flatMap((extraPrior) =>
      [false, true].map((returning) => {
        const t = hand(size, returning, extraPrior);
        const map = ({ a, b }: Pair) =>
          "ABCDEFG"[a - size] + "ABCDEFG"[b - size];
        return {
          size,
          extraPrior,
          returning,
          results: policies.map((k) => {
            const [, row, next] = replay(
              t.people,
              t.calendar,
              t.cap,
              "returning",
              k,
            );
            const prior = (i: number) =>
              row.roster.find((e) => e.a === i || e.b === i);
            const strict = ids(row.selected).filter((i) => {
              const a = prior(i),
                b = row.selected.find((e) => e.a === i || e.b === i);
              assert(a && b);
              const points = (e: Pair) =>
                direction(t.people[i], t.people[e.a === i ? e.b : e.a], asOf)
                  ?.lower ?? 0;
              return points(b) > points(a);
            }).length;
            return {
              k,
              strict,
              veto: row.veto,
              skipped: row.skipped,
              selected: row.selected.map(map),
              next: next.selected.map(map),
            };
          }),
        };
      }),
    ),
  );
}
