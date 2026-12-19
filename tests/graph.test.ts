import assert from "node:assert/strict";
import { schedulingBenchmark } from "./benchmark-pool";
import { expect, test } from "vitest";
import { graphStats, maximumMatching } from "../packages/domain/graph";

type Pair = [string, string];
const ids = (count: number) =>
  Array.from({ length: count }, (_, index) => `v${index}`);
function complete(vertices: string[]): Pair[] {
  return vertices.flatMap((a, i) =>
    vertices.slice(i + 1).map((b): Pair => [a, b]),
  );
}
function* permutations(vertices: string[]): Generator<string[]> {
  if (!vertices.length) yield [];
  for (const v of vertices)
    for (const rest of permutations(vertices.filter((other) => other !== v)))
      yield [v, ...rest];
}

const triangle: Pair[] = [
  ["A", "B"],
  ["A", "C"],
  ["B", "C"],
  ["A", "D"],
  ["E", "F"],
];
const blocked = triangle.filter(([a, b]) => !(a === "B" && b === "C"));
test("M3-02 MK-06 greedy trap, blocked edge and isolated member survive all 5,040 vertex orders", () => {
  const vertices = [..."ABCDEFG"];
  expect(maximumMatching(vertices, triangle)).toEqual([
    ["A", "D"],
    ["B", "C"],
    ["E", "F"],
  ]);
  let orders = 0;
  for (const order of permutations(vertices)) {
    assert.deepEqual(graphStats(order, triangle), {
      ready: 7,
      edges: 5,
      degrees: [0, 1, 1, 1, 2, 2, 3],
      median: 1,
      zero_share: 1 / 7,
      max_pairs: 3,
      coverage: 6 / 7,
    });
    assert.deepEqual(graphStats(order, blocked), {
      ready: 7,
      edges: 4,
      degrees: [0, 1, 1, 1, 1, 1, 3],
      median: 1,
      zero_share: 1 / 7,
      max_pairs: 2,
      coverage: 4 / 7,
    });
    orders++;
  }
  expect(orders).toBe(5040);
});

test("M3-01 MK-06 explainability keeps the same denominator, including members with no options", () => {
  expect(graphStats([], [])).toEqual({
    ready: 0,
    edges: 0,
    degrees: [],
    median: null,
    zero_share: null,
    max_pairs: 0,
    coverage: null,
  });
  expect(graphStats(["one"], [])).toEqual({
    ready: 1,
    edges: 0,
    degrees: [0],
    median: 0,
    zero_share: 1,
    max_pairs: 0,
    coverage: 0,
  });
  const all = [..."ABCD"];
  expect(
    graphStats(all, [
      ["A", "B"],
      ["B", "C"],
    ]),
  ).toMatchObject({ median: 1, coverage: 0.5, zero_share: 0.25 });
  expect(graphStats(all, [["A", "B"]])).toMatchObject({
    median: 0.5,
    coverage: 0.5,
    zero_share: 0.5,
  });
  expect(graphStats(all, [])).toMatchObject({
    median: 0,
    coverage: 0,
    zero_share: 1,
  });
});

test("M3-02 MK-06 priority breaks ties without replacing a larger matching or depending on edge order", () => {
  const edges: Pair[] = [
    ["A", "C"],
    ["B", "C"],
    ["A", "D"],
    ["B", "E"],
  ];
  const vertices = [..."ABCDE"];
  expect(maximumMatching(vertices, edges)).toEqual([
    ["A", "D"],
    ["B", "C"],
  ]);
  const reversed = edges.map(([a, b]): Pair => [b, a]).reverse();
  expect(maximumMatching(vertices, reversed)).toEqual(
    maximumMatching(vertices, edges),
  );
  expect(maximumMatching([..."ABCED"], edges)).toEqual([
    ["A", "C"],
    ["B", "E"],
  ]);
  expect(graphStats(vertices, [...edges, ...reversed])).toEqual(
    graphStats(vertices, edges),
  );
  expect(() => graphStats(vertices, [["A", "A"]])).toThrow();
  expect(() => graphStats(vertices, [["A", "unready"]])).toThrow();
  expect(() => graphStats(["A", "A"], [])).toThrow();
});

// Independent oracle. Enumerate leaving the first available member alone
// and pairing that member with each possible neighbor. The high bit of the
// coverage mask belongs to the first priority vertex. Graphs here have <=14
// vertices, so comparing (cardinality, mask) is exact in a JS number.
function enumerate(vertices: string[], edges: Pair[]) {
  const n = vertices.length;
  const unit = 1 << n;
  const bits = new Map(vertices.map((id, i) => [id, 1 << (n - i - 1)]));
  const bit = (id: string) => bits.get(id) ?? 0;
  const options = new Map<number, number>();
  for (const [a, b] of edges) {
    const left = Math.max(bit(a), bit(b)),
      right = Math.min(bit(a), bit(b));
    options.set(left, (options.get(left) ?? 0) | right);
  }
  const memo = new Map([[0, 0]]);
  function best(mask: number): number {
    const cached = memo.get(mask);
    if (cached !== undefined) return cached;
    const first = 1 << (31 - Math.clz32(mask));
    const rest = mask ^ first;
    let score = best(rest);
    let partners = rest & (options.get(first) ?? 0);
    while (partners) {
      const next = partners & -partners;
      partners ^= next;
      score = Math.max(score, unit + first + next + best(rest ^ next));
    }
    memo.set(mask, score);
    return score;
  }
  const expected = best(unit - 1);
  const actual = maximumMatching(vertices, edges);
  assert.equal(
    graphStats(vertices, edges).max_pairs,
    Math.floor(expected / unit),
  );
  let served = 0;
  for (const [a, b] of actual) {
    const first = bit(a),
      next = bit(b);
    assert.ok((options.get(first) ?? 0) & next);
    assert.equal(served & (first | next), 0);
    served |= first | next;
  }
  assert.equal(actual.length * unit + served, expected);
}

test("MK-06 exact size, disjointness and wait priority on all 33,867 labeled graphs of one through six vertices", () => {
  let cases = 0;
  for (let n = 1; n <= 6; n++) {
    const vertices = ids(n),
      edges = complete(vertices);
    for (let mask = 0; mask < 1 << edges.length; mask++) {
      enumerate(
        vertices,
        edges.filter((_, i) => mask & (1 << i)),
      );
      cases++;
    }
  }
  expect(cases).toBe(33867);
});

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function shuffle<T>(items: T[], draw: () => number) {
  const result = items.slice();
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(draw() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

test("MK-06 independent oracle on 1,250 larger sparse and dense graphs with shuffled IDs and edges", () => {
  const draw = randomSource(20261220);
  for (let run = 0; run < 1250; run++) {
    const vertices = ids(7 + (run % 8)),
      density = draw();
    const edges = complete(vertices).filter(() => draw() < density);
    const order = shuffle(vertices, draw);
    enumerate(order, edges);
    const reversed = shuffle(edges, draw).map(([a, b]): Pair => [b, a]);
    assert.deepEqual(
      maximumMatching(order, edges),
      maximumMatching(order, reversed),
    );
    assert.deepEqual(graphStats(vertices, edges), graphStats(order, reversed));
  }
});

test.each([
  [3, 7, 40, 84, 3, 12],
  [3, 8, 44, 96, 3, 12],
  [4, 7, 44, 112, 4, 16],
])(
  "MK-06 four %i × %i components expose competition for the same counterparts",
  (left, right, ready, count, median, pairs) => {
    const vertices = ids(ready);
    const edges: Pair[] = [];
    for (let group = 0; group < 4; group++) {
      const offset = group * (left + right);
      for (let i = 0; i < left; i++)
        for (let j = 0; j < right; j++)
          edges.push([vertices[offset + i], vertices[offset + left + j]]);
    }
    const diagnostics = {
      ready,
      edges: count,
      median,
      zero_share: 0,
      max_pairs: pairs,
      coverage: (2 * pairs) / ready,
      degrees: [
        ...Array<number>(4 * right).fill(left),
        ...Array<number>(4 * left).fill(right),
      ],
    };
    const draw = randomSource(20261221);
    for (let run = 0; run < 20; run++) {
      const order = shuffle(vertices, draw);
      expect(graphStats(order, shuffle(edges, draw))).toEqual(diagnostics);
      expect(maximumMatching(order, edges)).toHaveLength(pairs);
    }
  },
);

test("MK-06 an uncapped complete pool covers 40 people, staffing five pairs reaches at most 10 per batch", () => {
  const vertices = ids(40),
    edges = complete(vertices);
  const all = graphStats(vertices, edges);
  expect(all).toMatchObject({
    ready: 40,
    edges: 780,
    median: 39,
    zero_share: 0,
    max_pairs: 20,
    coverage: 1,
  });
  expect(maximumMatching(vertices, edges)).toHaveLength(20);
  const staffedLimit = 5;
  expect((2 * Math.min(staffedLimit, all.max_pairs)) / all.ready).toBe(0.25);
  expect(Math.ceil(all.max_pairs / staffedLimit)).toBe(4);
});

test("MK-06 Appendix A matches every published total for 600 synthetic graphs", () => {
  const results = schedulingBenchmark();
  expect(results.graphs).toBe(600);
  expect(results.conditions.map((row) => row.coverage)).toEqual([
    0.7, 0.917, 0.9955,
  ]);
  expect(results.conditions[1].extra_pairs_per_pool).toBe(4.34);
});
