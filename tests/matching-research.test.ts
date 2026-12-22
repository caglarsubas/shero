import assert from "node:assert/strict";
import { expect, test } from "vitest";
import {
  allocate,
  score,
  type Edge,
  type Score,
} from "../scripts/matching-research/allocator";
import { benchmark } from "../scripts/matching-research/simulate";
import reference from "../resources/docs/matching-research/results.json";

const edge = (a: number, b: number, ab = 50, ba = ab): Edge => ({
  a,
  b,
  ab,
  ba,
});
const methods: Score[] = ["mean", "minimum", "harmonic", "product"];

test("reciprocal utility is symmetric, and an average can hide one weak direction", () => {
  const uneven = edge(0, 1, 95, 35);
  const balanced = edge(0, 2, 60);
  for (const method of methods) {
    expect(score(edge(0, 1, 0), method)).toBe(0);
    expect(score(uneven, method)).toBe(score(edge(0, 1, 35, 95), method));
    expect(allocate(3, [uneven, balanced], 1, method)).toEqual([
      method === "mean" ? uneven : balanced,
    ]);
  }
  expect(methods.map((m) => score(uneven, m))).toEqual([
    6500, 3500, 5115, 3325,
  ]);
});

test("an early choice can strand two people even when today's batch is full", () => {
  const ab = edge(0, 1, 99),
    ac = edge(0, 2, 75),
    bd = edge(1, 3, 65);
  const graph = [ab, ac, bd];
  expect(allocate(4, graph, 1, "batchWait")).toEqual([ab]);
  expect(allocate(4, graph, 2, "batchWait")).toEqual([ac, bd]);
  expect(allocate(4, graph, 1, "twoBatchWait")).toEqual([ac]);
  expect(allocate(4, graph, 1, "preserveWait")).toEqual([ac]);
  expect(allocate(4, graph, 2, "greedyHarmonic")).toEqual([ab]);
  expect(allocate(4, graph, 2, "harmonic")).toEqual([ac, bd]);
  // If BD disappears from the next snapshot, the earlier plan means nothing.
  expect(allocate(4, [ab, ac], 2, "preserveWait")).toEqual([ab]);
  expect(allocate(4, [], 2, "preserveWait")).toEqual([]);
  expect(allocate(4, graph, 0, "preserveWait")).toEqual([]);
});

test("three levels of lookahead on a graph with an odd cycle and an isolate", () => {
  const graph = [edge(0, 1), edge(0, 2), edge(1, 2), edge(0, 3), edge(4, 5)];
  expect(allocate(7, graph, 1, "twoBatchWait")).toEqual([edge(0, 1)]);
  expect(allocate(7, graph, 1, "preserveWait")).toEqual([edge(0, 3)]);
  expect(allocate(7, graph, 5, "preserveWait")).toEqual([
    edge(0, 3),
    edge(1, 2),
    edge(4, 5),
  ]);
});

test("reject malformed or duplicate pairs, out-of-range scores and invalid capacity", () => {
  for (const edges of [
    [edge(0, 0)],
    [edge(0, 3)],
    [edge(1, 0)],
    [edge(0, 1), edge(0, 1)],
  ])
    expect(() => allocate(3, edges, 1, "preserveWait")).toThrow("INVALID_PAIR");
  for (const value of [-1, 101, NaN, 1.5])
    expect(() => allocate(3, [edge(0, 1, value)], 1, "harmonic")).toThrow(
      "TOY_UTILITY",
    );
  for (const cap of [-1, 0.5, 6])
    expect(() => allocate(3, [], cap, "batchWait")).toThrow("CAPACITY");
});

// Enumerate disjoint subsets independently of blossom and branch-and-bound.
// Edges are in wait order. Include-first visits the lexicographically earliest
// matching of a given size first, making its prefixes an oracle for wait rules.
function enumerate(edges: Edge[]) {
  const result: Edge[][] = [];
  function visit(start: number, used: number, selected: Edge[]) {
    result.push(selected);
    for (let i = start; i < edges.length; i++) {
      const e = edges[i];
      const mask = (1 << e.a) | (1 << e.b);
      if (!(mask & used)) visit(i + 1, used | mask, [...selected, e]);
    }
  }
  visit(0, 0, []);
  return result;
}

test("all 1,024 five-person graphs agree with exhaustive capped optima and wait order", () => {
  const complete: Edge[] = [];
  for (let a = 0; a < 5; a++)
    for (let b = a + 1; b < 5; b++)
      complete.push(
        edge(a, b, (17 * a + 11 * b) % 101, (5 * a + 37 * b) % 101),
      );
  for (let mask = 0; mask < 2 ** complete.length; mask++) {
    const graph = complete.filter((_, i) => mask & (1 << i));
    const options = enumerate(graph);
    const max = Math.max(...options.map((set) => set.length));
    for (const cap of [1, 2]) {
      const size = Math.min(max, cap);
      const candidates = options.filter((set) => set.length === size);
      const reversed = [...graph].reverse();
      assert.deepEqual(allocate(5, reversed, cap, "batchWait"), candidates[0]);
      assert.deepEqual(
        allocate(5, reversed, cap, "preserveWait"),
        options.find((set) => set.length === max)?.slice(0, cap),
      );
      for (const method of methods) {
        const sum = (set: Edge[]) =>
          set.reduce((s, e) => s + score(e, method), 0);
        const actual = allocate(5, reversed, cap, method);
        assert.equal(actual.length, size);
        assert.equal(sum(actual), Math.max(...candidates.map(sum)));
        assert.deepEqual(actual, allocate(5, graph, cap, method));
      }
    }
  }
});

test("five-slot weighted solver agrees with exhaustive search on contested ten-person graphs", () => {
  for (let seed = 0; seed < 12; seed++) {
    const graph: Edge[] = [];
    for (let i = 0; i < 10; i++) {
      for (let j = i + 1; j < 10; j++) {
        if (j === i + 1 || (i * 17 + j * 11 + seed) % 4 === 0)
          graph.push(
            edge(i, j, (i * 7 + seed * j) % 101, (j * 27 + i * seed) % 101),
          );
      }
    }
    const sets = enumerate(graph);
    for (const cap of [3, 4, 5]) {
      const candidates = sets.filter((set) => set.length === cap);
      for (const method of methods) {
        const sum = (set: Edge[]) =>
          set.reduce((s, e) => s + score(e, method), 0);
        const chosen = allocate(10, graph, cap, method);
        assert.equal(chosen.length, cap);
        assert.equal(sum(chosen), Math.max(...candidates.map(sum)));
      }
    }
  }
});

test("paired four-round benchmark reproduces the published synthetic results", () => {
  expect(benchmark()).toEqual(reference);
});
