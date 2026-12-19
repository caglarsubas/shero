import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { graphStats, maximumMatching } from "../packages/domain/graph";

// Shero_Market_Research_and_Engineering_Guide.md §7.3 and Appendix A.
// Use the same potential windows and non-time edges for all three arms.
const initialSeed = 20261219;
const pools = 200;
const size = 40;
const members = Array.from({ length: size }, (_, i) => String(i));
const arms = [0, 20, 40];
const reference = [
  [6247, 1620, 2567, 2800, 0],
  [13376, 368, 2912, 3668, 175],
  [22446, 19, 3543, 3982, 200],
];

export function schedulingBenchmark() {
  let seed = initialSeed;
  function draw() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const totals = arms.map(() => ({
    edges: 0,
    zero_options: 0,
    greedy_pairs: 0,
    max_pairs: 0,
    passing_pools: 0,
  }));
  for (let run = 0; run < pools; run++) {
    const windows = members.map(() => {
      const first = Math.floor(draw() * 6);
      const second = (first + 1 + Math.floor(draw() * 5)) % 6;
      return [1 << first, 1 << second];
    });
    const eligible: [number, number][] = [];
    for (let i = 0; i < size; i++)
      for (let j = i + 1; j < size; j++)
        if (draw() < 0.24) eligible.push([i, j]);
    let previous = 0;
    for (const [arm, extra] of arms.entries()) {
      const slots = windows.map(([a, b], i) => (i < extra ? a | b : a));
      const edges: [string, string][] = [];
      const used = new Set<number>();
      for (const [a, b] of eligible) {
        if (!(slots[a] & slots[b])) continue;
        edges.push([members[a], members[b]]);
        if (!used.has(a) && !used.has(b)) used.add(a).add(b);
      }
      const stats = graphStats(members, edges);
      const greedy = used.size / 2;
      assert(
        stats.median !== null &&
          stats.zero_share !== null &&
          stats.coverage !== null,
      );
      assert.equal(stats.edges, edges.length);
      assert(
        stats.max_pairs >= previous &&
          stats.max_pairs >= greedy &&
          stats.max_pairs <= size / 2,
      );
      assert.equal(maximumMatching(members, edges).length, stats.max_pairs);
      previous = stats.max_pairs;
      const row = totals[arm];
      row.edges += stats.edges;
      row.zero_options += stats.degrees.filter((d) => d === 0).length;
      row.greedy_pairs += greedy;
      row.max_pairs += stats.max_pairs;
      row.passing_pools += Number(
        stats.median >= 3 && stats.zero_share <= 0.2 && stats.coverage >= 0.8,
      );
    }
  }
  assert.deepEqual(
    totals.map((row) => [
      row.edges,
      row.zero_options,
      row.greedy_pairs,
      row.max_pairs,
      row.passing_pools,
    ]),
    reference,
  );
  const occurrences = size * pools;
  return {
    synthetic: true,
    algorithm: "general-graph-blossom-v1",
    seed: initialSeed,
    graphs: pools * arms.length,
    pools_per_condition: pools,
    ready_per_pool: size,
    member_occurrences_per_condition: occurrences,
    appendix_totals_verified: true,
    conditions: totals.map((row, i) => ({
      second_window_members: arms[i],
      ...row,
      mean_edges: row.edges / pools,
      zero_share: row.zero_options / occurrences,
      greedy_coverage: (2 * row.greedy_pairs) / occurrences,
      coverage: (2 * row.max_pairs) / occurrences,
      extra_pairs_per_pool: (row.max_pairs - totals[0].max_pairs) / pools,
    })),
  };
}

if (import.meta.main) {
  const output = JSON.stringify(schedulingBenchmark(), null, 2);
  await mkdir(".local", { recursive: true });
  await writeFile(".local/pool.json", `${output}\n`);
  console.log(output);
}
