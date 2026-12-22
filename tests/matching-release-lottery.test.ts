import { expect, test } from "vitest";
import {
  lotteryWeights,
  matchProbability,
} from "../scripts/matching-research/release-lottery";

// Exhaust every full pattern of coin flips. Later flips after the first win
// carry probability mass but do not result in another review.
function enumerate(k: number, p: number) {
  let none = 0;
  const release = Array<number>(k).fill(0);
  for (let path = 0; path < 2 ** k; path++) {
    let weight = 1,
      first = -1;
    for (let j = 0; j < k; j++) {
      const win = Boolean(path & (1 << j));
      weight *= win ? p : 1 - p;
      if (win && first < 0) first = j;
    }
    if (first < 0) none += weight;
    else release[first] += weight;
  }
  return { none, release };
}

test("first eligible opening weights match every possible coin-flip path", () => {
  for (let k = 0; k <= 8; k++) {
    for (const p of [0, 0.125, 0.33, 0.5, 0.75, 0.95, 1]) {
      const actual = lotteryWeights(k, p);
      const oracle = enumerate(k, p);
      expect(actual.release).toHaveLength(k);
      expect(actual.none).toBeCloseTo(oracle.none, 13);
      for (const [j, w] of actual.release.entries())
        expect(w).toBeCloseTo(oracle.release[j], 13);
      expect(actual.release.reduce((a, b) => a + b, actual.none)).toBeCloseTo(
        1,
        14,
      );
    }
  }
});

test("a pool can release once at most and may have no opportunity", () => {
  expect(lotteryWeights(0, 1)).toEqual({ none: 1, release: [] });
  expect(lotteryWeights(3, 0)).toEqual({ none: 1, release: [0, 0, 0] });
  expect(lotteryWeights(3, 1)).toEqual({ none: 0, release: [1, 0, 0] });
  expect(lotteryWeights(3, 0.5)).toEqual({
    none: 0.125,
    release: [0.5, 0.25, 0.125],
  });
});

test("zero-use, nonresponse and full attainable use have deterministic boundaries", () => {
  expect(matchProbability([], 0)).toBe(0);
  expect(matchProbability([0, 0], 0)).toBe(0);
  expect(matchProbability([0, 3, 8, 0], 0)).toBe(0);
  expect(matchProbability([0, 3, 8, 0], 2)).toBe(1);
  expect(matchProbability([0, 1, 1, 2, 2, 3, 3, 3, 3], 6)).toBeCloseTo(0.5, 14);
  expect(matchProbability([2, 2], 1)).toBeCloseTo(1 - Math.sqrt(0.5), 14);
});

test("every attainable use total matches the enumerated expectation regardless of pool order", () => {
  const counts = [0, 1, 8, 3, 3, 0, 5, 6, 2, 2, 2, 7, 4];
  const available = counts.filter((k) => k > 0).length;
  let prior = -1;
  for (let used = 0; used <= available; used++) {
    const p = matchProbability(counts, used);
    expect(p).toBeGreaterThan(prior);
    expect(p).toBe(matchProbability(counts.toReversed(), used));
    const expected = counts.reduce(
      (n, k) => n + enumerate(k, p).release.reduce((a, b) => a + b, 0),
      0,
    );
    expect(expected).toBeCloseTo(used, 12);
    prior = p;
  }
});

test("invalid probabilities, opening counts and unreachable use totals fail closed", () => {
  for (const k of [-1, 1.5, 9, NaN, Infinity]) {
    expect(() => lotteryWeights(k, 0.5)).toThrow("INVALID_OPENINGS");
    expect(() => matchProbability([1, k], 0)).toThrow("INVALID_OPENINGS");
  }
  expect(() => matchProbability(Array<number>(1), 0)).toThrow(
    "INVALID_OPENINGS",
  );
  for (const p of [-0.01, 1.01, NaN, Infinity])
    expect(() => lotteryWeights(0, p)).toThrow("INVALID_PROBABILITY");
  for (const used of [-1, 0.5, 2, NaN, Infinity])
    expect(() => matchProbability([0, 8], used)).toThrow("INVALID_USE");
  expect(() => matchProbability([0, 0], 1)).toThrow("INVALID_USE");
});
