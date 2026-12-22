import assert from "node:assert/strict";
import { expect, test } from "vitest";
import { staffingWorld } from "../scripts/matching-research/adaptive-fixtures";
import { validateGraph } from "../scripts/matching-research/allocator";
import { replay } from "../scripts/matching-research/dynamic";
import { loadCache } from "../scripts/matching-research/multi-language";
import { renewalWorld } from "../scripts/matching-research/renewal-fixtures";
import { draws, n } from "../scripts/matching-research/simulate";
import type { Regime } from "../scripts/matching-research/uncertainty-fixtures";

const regimes: Regime[] = ["correlated", "stress", "independent"];
const index = 82301;

test("ordinary edges, notes, outcomes and wait-order histories reproduce the original workload", () => {
  const baseline = (pool: ReturnType<typeof staffingWorld>) =>
    replay(pool.w.tape, 3, (s) => s.reference, pool.resolve);
  for (const regime of regimes) {
    const { pool, weeks } = renewalWorld(index, regime);
    const original = staffingWorld(index, regime);
    // Simulate reading prospective agreements before the control replay.
    for (const [t, { slots, possible }] of weeks.entries()) {
      const extra = possible.find(({ a, b }) => !(slots[a] & slots[b]));
      assert(extra);
      pool.visible[t].pair(extra.a, extra.b);
      pool.resolve(t, extra.a, extra.b);
    }
    assert.deepEqual(pool.w.tape, original.w.tape);
    assert.deepEqual(baseline(pool), baseline(original));
    for (const [t, { edges }] of original.w.tape.weeks.entries()) {
      const { slots, possible } = weeks[t];
      assert.deepEqual(
        possible.filter(({ a, b }) => (slots[a] & slots[b]) !== 0),
        edges,
      );
      assert.deepEqual(pool.visible[t].members, original.visible[t].members);
      for (const { a, b } of edges) {
        assert.equal(
          pool.visible[t].pair(a, b),
          original.visible[t].pair(a, b),
        );
        assert.equal(pool.resolve(t, a, b), original.resolve(t, a, b));
      }
    }
  }
});

test("six-slot windows preserve flexibility and correlated disruptions without narrowing the compatibility graph", () => {
  const base = renewalWorld(index, "correlated");
  validateGraph(n, base.compatible, 3);
  for (const regime of regimes) {
    const { pool, compatible, weeks } = renewalWorld(index, regime);
    assert.deepEqual(compatible, base.compatible);
    const shared = regime !== "independent";
    const draw = draws(
      `shero-uncertainty-v1/disruption/${shared ? "group" : "individual"}`,
      index,
    );
    let disruptions = 0;
    for (const { slots, possible } of weeks) {
      const shock = Array.from(
        { length: shared ? 8 : n },
        () => draw(100) < (regime === "stress" ? 24 : 12),
      );
      assert.equal(slots.length, n);
      for (const [id, { group, constrained }] of pool.w.context.entries()) {
        const mask = slots[id];
        assert(Number.isInteger(mask) && mask >= 0 && mask < 64);
        if (shock[shared ? group : id]) {
          disruptions++;
          assert.equal(mask, 0);
        } else
          assert.equal(
            mask.toString(2).split("1").length - 1,
            constrained ? 1 : 2,
          );
      }
      assert.deepEqual(
        possible,
        compatible.filter(({ a, b }) => slots[a] && slots[b]),
      );
    }
    expect(disruptions).toBeGreaterThan(0);
    const { arrival } = pool.w.tape;
    expect(
      weeks[0].possible.some(({ a, b }) => arrival[a] > 0 || arrival[b] > 0),
    ).toBe(true);
  }
});

test("new pair language and outcomes are order-independent and honor weekly cancellation shocks", () => {
  const { pool, weeks } = renewalWorld(index, "correlated");
  const other = renewalWorld(index, "correlated").pool;
  const language = loadCache("adaptive-pilot");
  const extra = weeks.flatMap(({ slots, possible }, t) =>
    possible
      .filter(({ a, b }) => !(slots[a] & slots[b]))
      .map(({ a, b }) => ({ a, b, t })),
  );
  const expected = extra.map(({ a, b, t }) => ({
    note: pool.visible[t].pair(a, b),
    event: pool.resolve(t, a, b),
  }));
  const observed = extra
    .toReversed()
    .map(({ a, b, t }) => {
      const event = other.resolve(t, b, a);
      const note = other.visible[t].pair(b, a);
      return { note, event };
    })
    .reverse();
  assert.deepEqual(observed, expected);
  expect(new Set(observed.map((e) => e.event))).toEqual(
    new Set(["met", "cancelled", "declined", "noShow"]),
  );
  let cancelled = 0;
  for (const [i, { a, b, t }] of extra.entries()) {
    const { note, event } = observed[i];
    assert.equal(language(note, "meeting").length, 3);
    const shocks = pool.w.tape.weeks[t].cancellations;
    if ((shocks.includes(a) || shocks.includes(b)) && event !== "declined") {
      cancelled++;
      assert.equal(event, "cancelled");
    }
  }
  expect(cancelled).toBeGreaterThan(0);
});

test("unsupported pairs, disruptions, invalid IDs and bad weeks have no synthetic evidence", () => {
  const { pool, weeks, compatible } = renewalWorld(index, "stress");
  const { slots } = weeks[0];
  const disrupted = compatible.find(({ a, b }) => !slots[a] || !slots[b]);
  assert(disrupted);
  const incompatible = slots.findIndex(
    (_, id) => id > 0 && !compatible.some(({ a, b }) => a === 0 && b === id),
  );
  assert(incompatible > 0);
  for (const { a, b } of [disrupted, { a: 0, b: incompatible }]) {
    expect(() => pool.visible[0].pair(a, b)).toThrow("MISSING_PAIR_NOTE");
    expect(() => pool.resolve(0, b, a)).toThrow("MISSING_OFFER");
  }
  for (const id of [-1, n, 0, 0.1, NaN]) {
    expect(() => pool.resolve(0, 0, id)).toThrow("INVALID_PAIR");
    expect(() => pool.visible[0].pair(id, 0)).toThrow("INVALID_PAIR");
  }
  expect(() => pool.resolve(weeks.length, 1, 2)).toThrow("MISSING_OFFER");
  expect(() => renewalWorld(-1, "stress")).toThrow("INVALID_POOL_INDEX");
  expect(() => renewalWorld(index, "bad" as Regime)).toThrow("INVALID_REGIME");
});
