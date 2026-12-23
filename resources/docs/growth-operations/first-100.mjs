// Read-only synthetic examples. Run from the root with Node 24, no project build.
import assert from "node:assert/strict";
import { graphStats } from "../../../packages/domain/graph.ts";

// Distinct opt-ins issued a code, after deduplication and capacity holds.
const cohorts = [
  { repeat: 70, complementary: 0, friend: 0 },
  { repeat: 30, complementary: 30, friend: 10 },
  { repeat: 20, complementary: 40, friend: 0 },
];
const sum = (values) => values.reduce((a, b) => a + b, 0);
const totals = Object.keys(cohorts[0]).map((k) =>
  sum(cohorts.map((c) => c[k])),
);
assert.deepEqual(totals, [120, 70, 10]);
const codes = sum(totals);
const starts = (n) => (n * 4) / 5;
const ready = (n) => (starts(n) * 5) / 8;
assert.deepEqual(
  cohorts.map((c) => ready(sum(Object.values(c)))),
  [35, 35, 30],
);
assert.deepEqual(totals.map(ready), [60, 35, 5]);
assert.deepEqual([codes, starts(codes), ready(codes)], [200, 160, 100]);
console.log("Codes, starts, first ready", codes, starts(codes), ready(codes));
for (const percent of [68, 50, 40, 25]) {
  const needed = Math.ceil((100 * 100) / percent);
  const direct = needed - totals[2];
  console.log(
    "Yield %, codes, community audience at 25% / 10% issuance",
    percent,
    needed,
    direct * 4,
    direct * 10,
  );
}
// At four delivered pairs a week, subtract existing waits from the next two batches.
const perBatch = 4 * 2;
for (const incoming of [12, 17]) {
  const waiting = Math.max(0, incoming - perBatch);
  const ceiling = Math.max(0, 2 * perBatch - waiting);
  assert.equal(ceiling, incoming === 12 ? 12 : 7);
  console.log("Ready, waiting, next codes at most", incoming, waiting, ceiling);
}
assert.equal(Math.ceil(100 / perBatch), 13);
assert.equal(Math.ceil(100 / (perBatch * 0.7)), 18);

// An edge means both are eligible and available. No identity or inferred trait.
// Three groups of four, with all six possible edges per group. Eight isolated.
const members = Array.from({ length: 30 }, (_, i) => String(i));
const seed = members.slice(0, 20);
const base = [];
for (let i = 0; i < 12; i++) {
  for (let j = i + 1; j < i - (i % 4) + 4; j++)
    base.push([members[i], members[j]]);
}
function extraEdges(complementary) {
  return members.slice(20).flatMap((v, i) => {
    const first = complementary ? (i < 5 ? 12 : 16) : 0;
    return members.slice(first, first + 4).map((u) => [u, v]);
  });
}
for (const [label, pool, added, expected] of [
  ["Before", seed, [], [20, 18, 3, 8, 6, 5]],
  ["Same four", members, extraEdges(false), [30, 58, 3, 8, 8, 5]],
  ["Complementary", members, extraEdges(true), [30, 58, 4, 0, 14, 5]],
]) {
  const g = graphStats(pool, base.concat(added));
  const zero = g.degrees.filter((n) => n === 0).length;
  const batchCeiling = Math.min(5, g.max_pairs);
  const row = [g.ready, g.edges, g.median, zero, g.max_pairs, batchCeiling];
  assert.deepEqual(row, expected);
  assert.equal(g.zero_share, zero / pool.length);
  assert.equal(g.coverage, (2 * g.max_pairs) / pool.length);
  console.log(label, row, "coverage %", (100 * g.coverage).toFixed(1));
}
