import assert from "node:assert/strict";
import { expect, test } from "vitest";
import type { Pair } from "../scripts/matching-research/allocator";
import type { Snapshot } from "../scripts/matching-research/dynamic";
import { recoveryWitness } from "../scripts/matching-research/recovery-witness";
import { shiftExposure } from "../scripts/matching-research/shift-protection";

const pair = (a: number, b: number) => ({ a, b });
const ab = pair(0, 1),
  cd = pair(2, 3);
function graph(n: number, edges: Pair[]): Snapshot {
  return {
    week: 4,
    capacity: 1,
    edges: [ab, cd, ...edges],
    reference: [ab],
    deferred: [],
    ids: Array.from({ length: n }, (_, i) => 39 - i),
    waits: Array.from({ length: n }, (_, i) => 400 - i),
  };
}

test("an extra review may remove no partner from any unpaid claimant, even one with a backup", () => {
  const s = graph(8, [pair(2, 4), pair(3, 4), pair(4, 5), pair(4, 6)]);
  expect(shiftExposure(s, [ab], cd)).toMatchObject({
    jointLoss: [],
    stranded: [],
    capacityLoss: 0,
  });
  expect(recoveryWitness(s, [ab], cd, [4], false)).toEqual({
    allow: false,
    reason: "edge",
    required: [4],
    witness: [],
  });
  // Ordinary and extra offers settle their own claims immediately.
  expect(recoveryWitness(s, [ab], cd, [2, 1, 3, 0], false)).toEqual({
    allow: true,
    reason: "pass",
    required: [4],
    witness: [pair(4, 5)],
  });
});

test("the existing claimant and new neighbor need distinct simultaneous options", () => {
  const s = graph(7, [pair(2, 4), pair(4, 6), pair(5, 6)]);
  expect(shiftExposure(s, [ab], cd)).toEqual({
    affected: [4],
    stranded: [],
    jointLoss: [],
    capacityLoss: 0,
  });
  expect(recoveryWitness(s, [ab], cd, [5], false)).toEqual({
    allow: false,
    reason: "joint",
    required: [5, 4],
    witness: [],
  });
  expect(recoveryWitness(s, [ab], cd, [], false).witness).toEqual([pair(4, 6)]);
});

test("preserve the priority maximum in claim order, including at local indices above 31", () => {
  const s = graph(40, [pair(32, 39), pair(33, 39), pair(0, 38)]);
  const before = structuredClone(s);
  // The ordinary review already consumes the sole option of 38.
  for (const order of [
    [33, 32],
    [32, 33],
  ]) {
    const result = recoveryWitness(s, [ab], cd, [38, ...order], true);
    expect(result).toEqual({
      allow: true,
      reason: "pass",
      required: [order[0]],
      witness: [pair(order[0], 39)],
    });
  }
  expect(s).toEqual(before);
});

test("strict exposure tests joint recovery through two exits, including a shared backup", () => {
  const neighbors = [4, 5].flatMap((a) => [6, 7, 8].map((b) => pair(a, b)));
  const fragile = graph(10, [pair(2, 4), ...neighbors]);
  // Individually each target has three partners. Two exits may leave just
  // one available partner for the new neighbor and the older claimant.
  expect(recoveryWitness(fragile, [ab], cd, [5], false).allow).toBe(true);
  expect(recoveryWitness(fragile, [ab], cd, [5], true)).toEqual({
    allow: false,
    reason: "withdrawals",
    required: [5, 4],
    witness: [],
  });
  const stable = graph(10, [...neighbors, pair(2, 4), pair(4, 9)]);
  expect(recoveryWitness(stable, [ab], cd, [5], true)).toMatchObject({
    allow: true,
    reason: "pass",
    required: [5, 4],
  });
});

test("validate the full ordered claims and every proposed edge before filtering served people", () => {
  const s = graph(7, [pair(2, 4)]);
  for (const order of [
    [0, 0],
    [2, 2],
    [4, 4],
    [7],
    [-1],
    [0.5],
    [NaN],
    Array<number>(1),
  ])
    expect(() => recoveryWitness(s, [ab], cd, order, false)).toThrow(
      "INVALID_PRIORITY",
    );
  for (const extra of [pair(3, 2), pair(4, 5), pair(0, 1), pair(2, 2)])
    expect(() => recoveryWitness(s, [ab], extra, [], true)).toThrow(
      "INVALID_SELECTION",
    );
  expect(() => recoveryWitness(s, [], cd, [], true)).toThrow(
    "INVALID_SELECTION",
  );
  expect(() =>
    recoveryWitness({ ...s, ids: s.ids.map(() => 39) }, [ab], cd, [], true),
  ).toThrow("INVALID_SNAPSHOT");
  expect(() =>
    recoveryWitness({ ...s, reference: [pair(2, 1)] }, [ab], cd, [], true),
  ).toThrow("INVALID_SNAPSHOT");
  expect(() =>
    recoveryWitness(s, [ab], cd, [], 0 as unknown as boolean),
  ).toThrow("INVALID_RECOVERY_MODE");
});

// Exhaustively enumerate all disjoint rosters of a tiny graph. Prefer size
// first, then compare the coverage of the ordered priority list.
function oracle(edges: Pair[], order: number[]) {
  let size = -1,
    score = -1,
    covered = 0;
  function visit(start: number, used: number, count: number) {
    const bits = order.reduce((v, i) => 2 * v + ((used >> i) & 1), 0);
    if (count > size || (count === size && bits > score)) {
      size = count;
      score = bits;
      covered = used;
    }
    for (let j = start; j < edges.length; j++) {
      const { a, b } = edges[j];
      const mask = (1 << a) | (1 << b);
      if (!(mask & used)) visit(j + 1, used | mask, count + 1);
    }
  }
  visit(0, 0, 0);
  return { size, covers: (i: number) => Boolean((1 << i) & covered) };
}

test("all residual graphs on five vertices agree with a matching and exit oracle", () => {
  const ids = [2, 3, 4, 5, 6],
    free = ids.slice(2);
  const edges = ids
    .flatMap((a, j) => ids.slice(j + 1).map((b) => pair(a, b)))
    .slice(1);
  let checks = 0;
  for (let mask = 0; mask < 1 << edges.length; mask++) {
    const rest = edges.filter((_, j) => mask & (1 << j)).reverse();
    const s = graph(7, rest);
    const after = rest.filter((e) => e.a >= 4);
    const affected = free.filter((i) => rest.some((e) => e.a < 4 && e.b === i));
    for (const unpaid of [[], [4], [5, 4], [4, 5], [6, 5, 4]]) {
      const order = [...new Set([...unpaid, ...affected])];
      const prior = oracle([cd, ...rest], order);
      for (const strict of [false, true]) {
        const required = order.filter(
          (i) => prior.covers(i) || (strict && affected.includes(i)),
        );
        const possible = oracle(after, required);
        const validAfterExits = Array.from({ length: 7 }, (_, k) => k).every(
          (k) => {
            const survivors = free.filter((_, j) => !(k & (1 << j)));
            const live = after.filter(
              ({ a, b }) => survivors.includes(a) && survivors.includes(b),
            );
            const remaining = required.filter((i) => survivors.includes(i));
            return remaining.every(oracle(live, remaining).covers);
          },
        );
        const reason = unpaid.some((i) => affected.includes(i))
          ? "edge"
          : !required.every(possible.covers)
            ? "joint"
            : strict && affected.length && !validAfterExits
              ? "withdrawals"
              : "pass";
        const got = recoveryWitness(s, [ab], cd, [2, ...unpaid, 0], strict);
        assert.equal(got.reason, reason);
        assert.equal(got.allow, reason === "pass");
        assert.deepEqual(got.required, required);
        if (got.allow) {
          const covered = new Set(got.witness.flatMap(({ a, b }) => [a, b]));
          assert.equal(got.witness.length, possible.size);
          assert.equal(covered.size, 2 * possible.size);
          assert(required.every((i) => covered.has(i)));
          assert(
            got.witness.every((p) =>
              after.some((e) => e.a === p.a && e.b === p.b),
            ),
          );
        } else assert.deepEqual(got.witness, []);
        checks++;
      }
    }
  }
  expect(checks).toBe(5120);
});
