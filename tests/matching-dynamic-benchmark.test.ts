import { expect, test } from "vitest";
import results from "../resources/docs/matching-research/dynamic-results.json";
import previous from "../resources/docs/matching-research/hybrid-results.json";
import { dynamicBenchmark } from "../scripts/matching-research/benchmark-dynamic";
import { dynamicMatching, replay } from "../scripts/matching-research/dynamic";
import { schedule } from "../scripts/matching-research/dynamic-fixtures";
import {
  asOf,
  fixture,
} from "../scripts/matching-research/preference-fixtures";

test("later rounds can rewire the wait reference to save a returning member's last options", () => {
  // In both replays an unchanged second roster would use every available
  // partner of someone displaced in week zero. Preserve their joint access.
  for (const [pool, id] of [
    [18, 21],
    [169, 16],
  ]) {
    const { people } = fixture(pool);
    const history = replay(schedule(pool, "turnover"), 5, (s) => {
      if (s.week === 1) {
        const deferred = s.ids.indexOf(id);
        expect(s.deferred).toContain(deferred);
        const used = new Set(s.reference.flatMap((e) => [e.a, e.b]));
        const options = s.edges.filter(
          (e) => e.a === deferred || e.b === deferred,
        );
        expect(options.length).toBeGreaterThan(0);
        expect(used.has(deferred)).toBe(false);
        expect(options.every((e) => used.has(e.a) || used.has(e.b))).toBe(true);
      }
      return dynamicMatching(
        s,
        s.ids.map((i) => people[i]),
        asOf + s.week * 7 * 86400000,
      );
    });
    expect(history.rounds[0].displaced).toContain(id);
    expect(history.rounds[1].pendingStranded).toEqual([]);
    expect(history.rounds[1].jointlyMissed).toEqual([]);
  }
});

test("reproduces every dynamic comparison, protecting individual clocks and shared opportunities", () => {
  expect(() => dynamicBenchmark(1)).toThrow("NEED_MULTIPLE_POOLS");
  const data = dynamicBenchmark();
  expect(data).toEqual(results);
  expect(data.replication.firstPoolIndex).toBe(data.runs);
  expect(data.constrained.capacity).toBe(3);
  const oldPolicies = previous.scenarios[0].results
    .map((row) => row.policy)
    .sort();
  const protectedPolicies = data.controls.filter((p) => p.protection);
  expect(protectedPolicies).toHaveLength(6);
  for (const group of [...data.scenarios, data.constrained, data.replication]) {
    const names = group.results.map((r) => r.policy);
    expect(new Set(names).size).toBe(32);
    expect(
      names
        .filter((name) => !protectedPolicies.some((p) => p.policy === name))
        .sort(),
    ).toEqual(oldPolicies);
    expect(group.dynamicMinus).toHaveLength(31);
    for (const row of group.results) {
      expect(row.uncancelled28).toBeLessThanOrEqual(row.offered28);
      expect(row.uncancelled28).toBeLessThanOrEqual(row.uncancelledAtEnd);
      expect(row.laterArrivals28).toBeLessThanOrEqual(16);
      expect(row.attempts).toBeLessThanOrEqual(group.capacity * data.weeks);
      expect(
        row.uncancelledAtEnd + row.withdrew + row.stillWaiting,
      ).toBeCloseTo(data.members, 4);
      expect(row.conflictWithReference).toBeLessThanOrEqual(
        row.pendingStranded,
      );
      if (group.scenario === "arrivals") {
        expect(row.cancelledPairs + row.withdrew).toBe(0);
        expect(row.offered28).toBe(row.uncancelled28);
      }
      const rule = protectedPolicies.find((p) => p.policy === row.policy);
      if (rule) {
        expect(
          row.strandedAtDisplacement +
            row.jointlyMissedAtDisplacement +
            row.lostCapacity,
        ).toBe(0);
        if (rule.protection === "priority")
          expect(row.pendingCoverageLost).toBe(0);
        if (rule.backup) {
          expect(row.displaced).toBeGreaterThan(0);
          expect(row.vulnerableBatches).toBe(0);
        }
      }
    }
  }
}, 120000);
