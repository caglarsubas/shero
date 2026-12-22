import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { schedule } from "../scripts/matching-research/dynamic-fixtures";
import { draws, pool, scenarios } from "../scripts/matching-research/simulate";

test("eight-week extension preserves every byte of the original 200 four-round pools", () => {
  const digest = createHash("sha256");
  for (let i = 0; i < 200; i++) {
    const original = pool(i);
    const extended = pool(i, 8);
    digest.update(JSON.stringify(original));
    for (const name of scenarios) {
      assert.equal(extended[name].length, 8);
      assert.equal(
        JSON.stringify(extended[name].slice(0, 4)),
        JSON.stringify(original[name]),
      );
    }
  }
  // Captured before adding an optional step count to the generator.
  expect(digest.digest("hex")).toBe(
    "7405e5bfa881afc1b2aa011ff0716fca2d940522658333ae8b5650c5690a5fcd",
  );
  for (const steps of [0, -1, 1.5, NaN])
    expect(() => pool(0, steps)).toThrow("INVALID_STEPS");
});

test("new arrivals enter four at a time and every graph retains all potential pairs without scores", () => {
  for (const i of [0, 17, 199]) {
    const source = pool(i, 8);
    const quiet = schedule(i, "arrivals");
    const changing = schedule(i, "turnover");
    const contested = schedule(i, "contested");
    for (const input of [quiet, changing, contested]) {
      expect(input.arrival).toEqual(
        [0, 1, 2, 3, 4].flatMap((t) => Array(t ? 4 : 24).fill(t)),
      );
      expect(input.initialWaitHours).toEqual([
        ...Array.from({ length: 24 }, (_, id) => 322 - 14 * id),
        ...Array(16).fill(0),
      ]);
      expect(input.weeks).toHaveLength(8);
      const graphs = input === contested ? source.bottleneck : source.changing;
      for (const [t, week] of input.weeks.entries()) {
        assert.deepEqual(
          week.edges,
          graphs[t].map(({ a, b }) => ({ a, b })),
        );
        if (input === quiet) {
          assert.deepEqual(week.withdrawals, []);
          assert.deepEqual(week.cancellations, []);
          assert.deepEqual(
            week.reconfirmed,
            Array.from({ length: Math.min(40, 24 + 4 * t) }, (_, i) => i),
          );
        }
      }
    }
    expect(schedule(i, "turnover")).toEqual(changing);
  }
});

test("withdrawals precede selection and both markets share independent potential cancellations", () => {
  let noEdge = 0;
  for (let i = 0; i < 200; i++) {
    const { arrival, weeks } = schedule(i, "turnover");
    const contested = schedule(i, "contested");
    // Replay the two independent streams by stable week/ID offsets. For each
    // member only the first withdrawal strictly after their arrival applies.
    const withdrawal = draws("shero-withdrawals-v1", i);
    const cancellation = draws("shero-cancellations-v1", i);
    const leaves = Array.from({ length: 320 }, () => withdrawal(100));
    const cancels = Array.from({ length: 320 }, () => cancellation(100));
    const times = arrival.map((start, id) =>
      weeks.findIndex((_, t) => t > start && leaves[40 * t + id] < 5),
    );
    const ids = arrival.map((_, id) => id);
    for (const [t, week] of weeks.entries()) {
      const withdrawn = ids.filter((id) => times[id] === t);
      const ready = ids.filter(
        (id) => arrival[id] <= t && (times[id] < 0 || t < times[id]),
      );
      const cancelled = ready.filter((id) => cancels[40 * t + id] < 12);
      for (const snapshot of [week, contested.weeks[t]]) {
        assert.deepEqual(snapshot.withdrawals, withdrawn);
        assert.deepEqual(snapshot.cancellations, cancelled);
        assert.deepEqual(snapshot.reconfirmed, ready);
      }
      for (const id of week.cancellations)
        if (!week.edges.some(({ a, b }) => a === id || b === id)) noEdge++;
    }
  }
  expect(noEdge).toBeGreaterThan(0);
});
