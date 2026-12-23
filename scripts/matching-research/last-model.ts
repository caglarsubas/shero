import assert from "node:assert/strict";
import type { Pair } from "./allocator";
import { day } from "./optional-fixtures";
import { asOf, fixture } from "./preference-fixtures";
import type { Member } from "./preferences";
import {
  authorized,
  fivePeople,
  key,
  opening,
  type Edge,
} from "./returning-model";
import type { History } from "./returning-replay";

export const controls = [
  "wait",
  "protected",
  "removed",
  "added",
  "both",
] as const;
export type Rule = (typeof controls)[number];
export type Ledger = { week: number; graph: Pair[]; selected: Pair[] }[];
export type Limit = 1 | 2 | null;
export type Current = ReturnType<typeof opening>;

// Synthetic ledger only. Neither a study endpoint nor a future calendar
// establishes a final appearance. Missing or inconsistent history fails closed.
export function finality(
  week: number,
  limit: Limit,
  history: Ledger,
  graph: Pair[],
) {
  const none = new Set<string>();
  if (
    (limit !== 1 && limit !== 2) ||
    history.length !== week ||
    !Number.isSafeInteger(week)
  )
    return none;
  const seen = new Set<string>(),
    used = new Set<string>();
  for (const [i, r] of history.entries()) {
    if (!r || r.week !== i) return none;
    const links = new Set(r.graph.map(key));
    if (links.size !== r.graph.length) return none;
    for (const k of links) {
      if (used.has(k)) return none;
      if (seen.has(k)) used.add(k);
      seen.add(k);
    }
    const offers = new Set(r.selected.map(key));
    if (offers.size !== r.selected.length) return none;
    for (const k of offers) {
      if (!links.has(k)) return none;
      used.add(k);
    }
  }
  const now = new Set(graph.map(key));
  if (now.size !== graph.length) return none;
  return new Set(
    [...now].filter((k) => !used.has(k) && +seen.has(k) === limit - 1),
  );
}
export function changed(a: Pair[], b: Pair[]) {
  const prior = new Set(a.map(key)),
    next = new Set(b.map(key));
  return {
    removed: a.filter((e) => !next.has(key(e))),
    added: b.filter((e) => !prior.has(key(e))),
  };
}
export function check(
  current: Current,
  final: ReadonlySet<string>,
  rule: Rule,
) {
  if (!controls.includes(rule))
    throw new Error("INVALID_FINAL_APPEARANCE_RULE");
  const { roster, selected } = current;
  const { removed, added } = changed(roster, selected);
  const left = removed.every((e) => final.has(key(e))),
    right = added.every((e) => final.has(key(e)));
  const allowed =
    rule === "protected" ||
    (rule === "removed"
      ? left
      : rule === "added"
        ? right
        : rule === "both" && left && right);
  const reason = !current.possible
    ? "none"
    : !added.length
      ? "unsupported"
      : allowed
        ? "switch"
        : !left && !right
          ? "both"
          : !left
            ? "removed"
            : "added";
  return {
    ...current,
    reason,
    selected: allowed ? selected : roster,
    replacements: allowed ? added.length : 0,
  };
}
export function play(
  members: Member[],
  calendar: Edge[][],
  cap: number,
  h: History,
  rule: Rule,
) {
  const ledger: Ledger = [],
    used = new Set<string>();
  const limit = h === "fixed" ? 1 : h === "returning" ? 2 : null;
  return calendar.map((edges, week) => {
    const now = asOf + week * 7 * day;
    const x = opening(
      members,
      edges,
      used,
      now,
      cap,
      rule === "wait" ? "wait" : "protected",
    );
    const r = check(x, finality(week, limit, ledger, x.graph), rule);
    for (const e of r.selected) {
      assert(!used.has(key(e)) && r.graph.some((p) => key(p) === key(e)));
      used.add(key(e));
    }
    ledger.push({ week, graph: r.graph, selected: r.selected });
    return r;
  });
}
export function hand(
  which: "none" | "removed" | "added" | "both",
  suffix: "none" | "AC" | "AB",
) {
  const { p, masked } = fivePeople();
  // Four distinct earlier entrants fill the two slots.
  const first = fixture(1119000).people.slice(5, 9);
  const edge = (a: number, b: number) => authorized({ a: a + 4, b: b + 4 });
  const ab = edge(0, 1),
    cd = edge(2, 3),
    ac = edge(0, 2),
    bd = edge(1, 3),
    ae = edge(0, 4);
  const start = [authorized({ a: 0, b: 1 }), authorized({ a: 2, b: 3 })];
  if (which === "removed" || which === "both") start.push(ab, cd);
  if (which === "added" || which === "both") start.push(ac, bd);
  const calendar = [
    start,
    [ab, cd, ac, bd],
    suffix === "none" ? [ae] : [suffix === "AC" ? ac : ab, ae],
  ];
  return {
    complete: [...first, ...p],
    hidden: [...first, ...masked],
    calendar,
  };
}
export function controlsByHand() {
  return (
    [
      ["none", "none"],
      ["none", "AB"],
      ["none", "AC"],
      ["removed", "AC"],
      ["added", "AB"],
      ["both", "none"],
    ] as const
  ).map(([which, suffix]) => {
    const t = hand(which, suffix);
    const strip = ({ a, b }: Pair) => "ABCDE"[a - 4] + "ABCDE"[b - 4];
    const run = (m: Member[], k: Rule) =>
      play(m, t.calendar, 2, "returning", k)
        .slice(1)
        .map((r) => r.selected.map(strip));
    return {
      which,
      suffix,
      arms: controls.map((k) => ({
        k,
        complete: run(t.complete, k),
        hidden: run(t.hidden, k),
      })),
    };
  });
}
