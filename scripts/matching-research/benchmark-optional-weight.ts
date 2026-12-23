import assert from "node:assert/strict";
import { summarize } from "./benchmark-optional";
import {
  active,
  day,
  designs,
  masks,
  tape,
  type Tape,
} from "./optional-fixtures";
import { candidates, compare, rating, rules } from "./optional-model";
import { simulate } from "./optional-replay";
import { asOf } from "./preference-fixtures";
import { topics } from "./preferences";
import { sum } from "./simulate";
type Kind = keyof typeof designs;
// Distinguish the weight hidden from a nominated chooser from effects on
// every other chooser of that person, whose priorities may differ.
export function weights(t: Tape) {
  const edges = (members: Tape["views"][number]["members"]) =>
    t.graphs
      .slice(0, active)
      .map((g, w) => candidates(members, g, asOf + w * 7 * day));
  const baseline = edges(t.people);
  const scenes = t.views.map((v) => edges(v.members));
  return t.views.map((v, idx) => {
    const anchor = [0, 0, 0, 0, 0],
      left = [0, 0, 0, 0, 0],
      right = [0, 0, 0, 0, 0];
    const r = { comparisons: 0, reversals: 0 };
    for (const i of v.affected) {
      const a = t.anchors.find((t) => t.i === i);
      assert(a);
      const weight = sum(
        topics.map((k) =>
          v.members[i].facts[k]
            ? 0
            : t.people[a.partner].preferences.entries[k].weight,
        ),
      );
      assert(weight >= 3 && weight <= 7);
      anchor[weight - 3]++;
    }
    const mirrored = v.mask.endsWith("/matches")
      ? idx + 1
      : v.mask.endsWith("/mismatches")
        ? idx - 1
        : null;
    for (const [w, graph] of scenes[idx].entries()) {
      const comparable = graph.map((e, i) => {
        const { ab, ba } = e.bounds;
        assert(ab && ba);
        if (ab.coverage < 1) left[Math.round(10 * (1 - ab.coverage)) - 3]++;
        if (ba.coverage < 1) right[Math.round(10 * (1 - ba.coverage)) - 3]++;
        if (mirrored === null) return false;
        const alt = scenes[mirrored][w][i].bounds;
        return (
          ab.coverage === alt.ab?.coverage && ba.coverage === alt.ba?.coverage
        );
      });
      if (mirrored === null) continue;
      const rated = graph.map((e) => rating(e, rules.observed50).value);
      const full = baseline[w].map((e) => rating(e, rules.observed50).value);
      for (let i = 0; i < graph.length; i++)
        for (
          let j = i + 1;
          j < graph.length && graph[i].a === graph[j].a;
          j++
        ) {
          if (!comparable[i] || !comparable[j]) continue;
          if (
            ![i, j].some(
              (k) =>
                graph[k].bounds.ab?.coverage !== 1 ||
                graph[k].bounds.ba?.coverage !== 1,
            )
          )
            continue;
          r.comparisons++;
          r.reversals += +(
            compare(rated[i], rated[j]) * compare(full[i], full[j]) <
            0
          );
        }
    }
    return { anchor, left, right, ...r };
  });
}
export function collectBalanced(s: Kind) {
  const d = designs[s];
  const samples = Array.from({ length: d.pools }, (_, i) => {
    const index = d.first + i;
    const balanced = tape(index, true);
    return {
      base: weights(tape(index)),
      balanced: weights(balanced),
      pool: simulate(index, d.capacity, balanced),
    };
  });
  const counts = (kind: "base" | "balanced") =>
    Object.fromEntries(
      masks.map((mask, j) => {
        const values = samples.map((x) => x[kind][j]);
        const hist = (k: "left" | "right" | "anchor") =>
          values[0][k].map((_, i) => sum(values.map((x) => x[k][i])));
        return [
          mask,
          {
            anchor: hist("anchor"),
            left: hist("left"),
            right: hist("right"),
            comparisons: sum(values.map((x) => x.comparisons)),
            reversals: sum(values.map((x) => x.reversals)),
          },
        ];
      }),
    );
  return {
    base: counts("base"),
    balanced: counts("balanced"),
    work: summarize(
      s,
      samples.map((t) => t.pool),
    ),
  };
}
if (import.meta.main) {
  const s = process.argv[2];
  if (s !== "ordinary" && s !== "constrained")
    throw new Error("UNKNOWN_OPTIONAL_SCENARIO");
  console.log(JSON.stringify(collectBalanced(s), null, 2));
}
