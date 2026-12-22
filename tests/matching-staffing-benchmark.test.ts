import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { staffingBenchmark } from "../scripts/matching-research/benchmark-staffing";
import { sum } from "../scripts/matching-research/simulate";

const saved = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/${name}-results.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );

test("all staffing comparisons reproduce on a fresh replay", () => {
  expect(() => staffingBenchmark(1)).toThrow("INVALID_RUNS");
  expect(() => staffingBenchmark(201)).toThrow("INVALID_RUNS");
  const snapshot = saved("staffing");
  expect(staffingBenchmark()).toEqual(snapshot);
}, 300000);

test("saved staffing comparisons account for every credit and reconcile person-level changes", () => {
  const data: ReturnType<typeof staffingBenchmark> = saved("staffing");
  const prior = saved("adaptive");
  expect(data.selection).toEqual(prior.selection);
  expect(data.open.results.map((r) => r.policy).slice(0, 95)).toEqual(
    prior.rolling.results.map((r: { policy: string }) => r.policy),
  );
  expect(data.standard.first).toBeGreaterThanOrEqual(
    prior.cohorts.confirmation.first + prior.cohorts.confirmation.pools,
  );
  expect(data.tight.first).toBe(data.standard.first);
  expect(data.tight.roster.weeklyBase).toEqual(data.standard.roster.weeklyBase);
  expect(data.tight.results.find((r) => r.policy === "selectedGuard")).toEqual(
    data.standard.results.find((r) => r.policy === "selectedGuard"),
  );
  expect(data.open.first).toBe(data.standard.first);
  expect(data.stress.first).toBeGreaterThanOrEqual(
    data.standard.first + data.standard.runs,
  );
  expect(data.confirmation.first).toBeGreaterThanOrEqual(
    data.stress.first + data.stress.runs,
  );
  for (const panel of [
    data.standard,
    data.tight,
    data.open,
    data.stress,
    data.confirmation,
  ]) {
    const { results, runs, weeks, roster } = panel;
    const row = (name: string) => {
      const found = results.find((r) => r.policy === name);
      assert(found);
      return found;
    };
    const fixed = row("selectedGuard");
    const unguarded = row("staffedOpening");
    expect(new Set(results.map((r) => r.policy)).size).toBe(results.length);
    expect(results.filter((r) => r.timing)).toHaveLength(7);
    expect(panel.allocations).toBe(runs * weeks * results.length);
    expect(roster.staffed).toBe(sum(roster.weeklyBase));
    expect(fixed.weeklySlots).toEqual(roster.weeklyBase);
    expect(roster.staffed <= roster.planned).toBe(true);
    expect(
      fixed.byGroup.all.lostMeeting +
        fixed.byGroup.all.gainedMeeting +
        fixed.byGroup.all.missingPeople,
    ).toBe(0);
    for (const r of results) {
      const {
        counts: c,
        byGroup: g,
        access: a,
        timing: t,
        protection: p,
        vsStaffedOpening: v,
      } = r;
      expect(c.offered).toBe(c.declined + c.accepted);
      expect(c.accepted).toBe(c.cancelled + c.noShow + c.met);
      expect(c.budget).toBe(sum(r.weeklySlots));
      expect(c.budget).toBe(
        roster.staffed +
          (r.policy === "additionalSlots" ? 2 * runs : 0) -
          (t?.expired ?? 0),
      );
      expect(r.weeklySlots.slice(8)).toEqual(roster.weeklyBase.slice(8));
      expect(g.all.entrants).toBe(40 * runs);
      expect(g.all.met28).toBe(c.met28);
      expect(g.all.offered28).toBe(c.offered28);
      expect(g.oneWindow.met28).toBe(c.oneWindow28);
      for (const name of [
        "all",
        "later",
        "oneWindow",
        "both",
        "finalIntake",
      ] as const) {
        const before = fixed.byGroup[name],
          after = g[name];
        expect(after.entrants).toBe(before.entrants);
        expect(after.gainedMeeting - after.lostMeeting).toBe(
          after.met28 - before.met28,
        );
        expect(after.gainedOffer - after.lostOffer).toBe(
          after.offered28 - before.offered28,
        );
        expect(after.minusFixed.delta).toBeCloseTo(
          (after.met28 - before.met28) / runs,
          5,
        );
        expect(after.recoveredMeeting).toBeLessThanOrEqual(after.lostMeeting);
        expect(after.recoveredOffer).toBeLessThanOrEqual(after.lostOffer);
        expect(after.restoredPeople).toBeLessThanOrEqual(after.missingPeople);
        expect(after.missingPeople).toBeLessThanOrEqual(
          after.missingOfferWeeks,
        );
      }
      if (!t) continue;
      const trace = r.trace;
      assert(v && p && trace);
      expect(trace.neighborEvents).toBe(p.exposed);
      expect(trace.neighborEvents).toBe(
        trace.neighborExited +
          trace.neighborReoffered +
          trace.neighborUnresolved,
      );
      expect(trace.lostRecipient + trace.lostNeighbor + trace.lostOther).toBe(
        g.all.lostMeeting,
      );
      expect(t.saved).toBeLessThanOrEqual(2 * runs);
      expect(t.saved).toBe(t.expired + t.released);
      expect(t.released).toBe(r.usedExtra);
      expect(p.claims).toBe(p.reoffered + p.exited + p.unresolved);
      expect(v.avoided + v.persisted).toBe(unguarded.byGroup.all.lostMeeting);
      expect(v.newLoss + v.persisted).toBe(g.all.lostMeeting);
      expect(v.retainedGain + v.forgoneGain).toBe(
        unguarded.byGroup.all.gainedMeeting,
      );
      expect(v.retainedGain + v.newGain).toBe(g.all.gainedMeeting);
      expect(
        c.lateOmitted +
          c.vulnerableToTwo +
          c.lostCapacity +
          c.priorLost +
          c.overdueOmissions,
      ).toBe(0);
      expect(a).toMatchObject({
        omittedOneWindow: 0,
        omittedLater: 0,
        omittedBoth: 0,
        higherHistoricalRisk: 0,
        higherCancellation: 0,
        lowerMeeting: 0,
      });
      if (!["staffedOpening", "retainPairs"].includes(r.policy)) {
        expect(
          p.strandedOnRelease + p.jointLossOnRelease + p.releasedChangedBatch,
        ).toBe(0);
      }
    }
    expect(row("isolatedOpening").protection?.exposed).toBe(0);
    for (const c of panel.contrasts) {
      const a = row(c.policy),
        b = row(c.reference);
      expect(c.met28.delta).toBeCloseTo(
        (a.counts.met28 - b.counts.met28) / runs,
        5,
      );
      expect(c.lostMeeting.delta).toBeCloseTo(
        (a.byGroup.all.lostMeeting - b.byGroup.all.lostMeeting) / runs,
        5,
      );
    }
  }
  const protectedRun = data.standard.results.find(
    (r) => r.policy === "protectedOpening",
  );
  assert(protectedRun?.timing && protectedRun.protection);
  for (const n of [
    protectedRun.timing.released,
    protectedRun.timing.expired,
    protectedRun.timing.vetoed,
    protectedRun.protection.reoffered,
  ])
    expect(n).toBeGreaterThan(0);
});
