import assert from "node:assert/strict";
import { expect, test } from "vitest";
import {
  selectPairs,
  type RatedPair,
} from "../scripts/matching-research/personalized";

function pair(a: number, b: number, lower?: number, upper = lower): RatedPair {
  return {
    a,
    b,
    lower: lower ?? 0,
    upper: upper ?? 1,
    scored: lower !== undefined,
  };
}

test("only strict dominance overrides partner wait order for the earliest person", () => {
  const weak = pair(0, 1, 0.1, 0.3);
  const touching = pair(0, 2, 0.2, 0.6);
  const stronger = pair(0, 3, 0.6, 0.9);
  const later = pair(4, 5, 1);
  const options = [later, stronger, touching, weak];
  expect(selectPairs(6, options, 1)).toEqual([touching]);
  const unknown = pair(0, 1);
  expect(selectPairs(6, [later, stronger, unknown], 1)).toEqual([unknown]);
});

test("equivalent harmonic fits retain wait order despite floating-point rounding", () => {
  const earlier = pair(0, 1, 1 / 3);
  const equivalent = pair(0, 2, (2 * 0.2) / (1 + 0.2));
  expect(selectPairs(3, [equivalent, earlier], 1)).toEqual([earlier]);
  const higher = pair(0, 2, 1 / 3 + 1e-10);
  expect(selectPairs(3, [higher, earlier], 1)).toEqual([higher]);
});

test("the first choice can make a previously feasible high score strand two people", () => {
  const first = pair(0, 1, 0.8);
  const next = pair(2, 4, 0.2);
  const last = pair(3, 5, 1);
  // 23 belongs to 04 + 15 + 23, but after 01 only 24 + 35 can fill the pool.
  const edges = [pair(2, 3, 1), pair(0, 4, 0.1), pair(1, 5), last, next, first];
  expect(selectPairs(6, edges, 2)).toEqual([first, next]);
  expect(selectPairs(6, edges, 3)).toEqual([first, next, last]);
});

// Enumerate complete possibilities once, independently of the graph solver.
// In each maximum matching, edges occur in increasing order of first endpoint.
// The only valid continuations are the next edges of matchings with our prefix.
function oracle(edges: RatedPair[]) {
  const sets: RatedPair[][] = [];
  function visit(i: number, selected: RatedPair[]) {
    if (i === edges.length) {
      sets.push(selected);
      return;
    }
    visit(i + 1, selected);
    const e = edges[i];
    const taken = selected.flatMap(({ a, b }) => [a, b]);
    if (!taken.includes(e.a) && !taken.includes(e.b))
      visit(i + 1, [...selected, e]);
  }
  visit(0, []);
  const size = Math.max(...sets.map((set) => set.length));
  let remaining = sets.filter((set) => set.length === size);
  const chosen: RatedPair[] = [];
  for (let i = 0; i < size; i++) {
    const options = remaining.map((set) => set[i]);
    const oldest = Math.min(...options.map((e) => e.a));
    const group = options.filter((e) => e.a === oldest);
    const survivors = group.filter(
      (e) =>
        !e.scored ||
        !group.some((other) => other.scored && other.lower > e.upper),
    );
    const winner = survivors.sort((x, y) => x.b - y.b)[0];
    chosen.push(winner);
    remaining = remaining.filter((set) => set[i] === winner);
  }
  return chosen;
}

test("all 15,625 four-person graphs with absent, unknown, or three rated edge types", () => {
  const bounds = [undefined, [0, 0.4], [0.4, 0.8], [0.7, 1]];
  for (let mask = 0; mask < 5 ** 6; mask++) {
    let choices = mask;
    const graph: RatedPair[] = [];
    for (let a = 0; a < 4; a++)
      for (let b = a + 1; b < 4; b++) {
        const choice = choices % 5;
        choices = Math.floor(choices / 5);
        if (choice === 0) continue;
        const range = bounds[choice - 1];
        graph.push(pair(a, b, range?.[0], range?.[1]));
      }
    const expected = oracle(graph);
    for (const cap of [1, 2])
      assert.deepEqual(
        selectPairs(4, [...graph].reverse(), cap),
        expected.slice(0, cap),
        `graph ${mask}, capacity ${cap}`,
      );
  }
});
