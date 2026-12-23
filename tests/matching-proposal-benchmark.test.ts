import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  compareWork,
  primary,
  success,
  summarize,
} from "../scripts/matching-research/benchmark-proposal";
import type { selection } from "../scripts/matching-research/benchmark-proposal-selection";
import {
  minutes,
  teamsPerBlock,
} from "../scripts/matching-research/continuous-workload";
import { experiments } from "../scripts/matching-research/counterfactual-panels";
import { splits } from "../scripts/matching-research/counterfactual-pairs";
import type { fit } from "../scripts/matching-research/proposal-fit";
import {
  buildRule,
  loadModel,
  loadOffsets,
  modelDesign,
  regions,
} from "../scripts/matching-research/proposal-model";
import { outcomes, stages } from "../scripts/matching-research/proposal-pairs";
import {
  arms,
  panels,
  pacedArms,
  simulate,
  type Panel,
} from "../scripts/matching-research/proposal-panels";
import { teamSize } from "../scripts/matching-research/shared-types";
import { sum } from "../scripts/matching-research/simulate";
function saved<T>(name: string): T {
  return JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/proposal-${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}
type Report = ReturnType<typeof summarize>;
const panelNames = Object.keys(panels) as Panel[];

test("the same team cannot be in a fit, calibration, audit or decision sample twice", () => {
  const slices = [
    ...Object.values(experiments),
    ...Object.values(splits),
    ...Object.values(stages),
    ...Object.values(panels),
  ].sort((a, b) => a.first - b.first);
  for (const [j, s] of slices.entries()) {
    expect(s.first % teamSize).toBe(0);
    expect(s.pools % teamSize).toBe(0);
    if (j)
      expect(s.first).toBeGreaterThanOrEqual(
        slices[j - 1].first + slices[j - 1].pools,
      );
  }
});

test("calibrators and all recorded dispositions are consistent with the proposal denominators", () => {
  const f = saved<ReturnType<typeof fit>>("fit");
  expect(f).toMatchObject({ design: modelDesign, ...loadModel() });
  for (const data of [f.training, f.calibration, f.validation]) {
    expect(data.decisions + data.alternatives).toBe(data.proposals);
    expect(data.submitted + data.rejected).toBe(data.decisions);
    const by = Object.values(data.dispositions);
    expect(sum(by.map((r) => r.count))).toBe(data.proposals);
    for (const k of outcomes) {
      expect(sum(by.map((r) => r.events[k]))).toBe(data.events[k]);
    }
    expect(data.dispositions.approved.count).toBe(data.events.approved);
    for (const k of ["silent", "decline", "late", "stale", "workload"] as const)
      expect(data.dispositions[k].count).toBeGreaterThan(0);
  }
  const v = f.validation;
  expect(v.notApproved?.futureAccess.count).toBe(
    v.proposals - v.events.approved,
  );
  expect(v.notApproved?.futureAccess.positive).toBe(
    v.events.futureAccess - v.dispositions.approved.events.futureAccess,
  );
  expect(v.notApproved?.otherAccess.positive).toBeGreaterThan(0);
  expect(v.submittedQuality?.futureAccess.count).toBe(v.submitted);
  expect(v.approvedOnlyLegacy?.futureAccess.count).toBe(v.events.approved);
  for (const k of outcomes) {
    const { model, flat } = v.quality[k];
    expect(model.count).toBe(v.proposals);
    expect(model.positive).toBe(v.events[k]);
    expect(flat.count).toBe(model.count);
    expect(flat.positive).toBe(model.positive);
    expect(model.brier).toBeGreaterThanOrEqual(0);
    expect(model.brier).toBeLessThanOrEqual(1);
  }
  for (const k of ["futureRepeat", "futureAccess"] as const) {
    const { model, approvalProduct } = v.quality[k];
    expect(approvalProduct?.count).toBe(model.count);
    expect(approvalProduct?.positive).toBe(model.positive);
  }
});

test("the final audit evaluates both sets of estimates against exactly the same selected requests", () => {
  const s = saved<Awaited<ReturnType<typeof selection>>>("selection");
  expect(s.design).toEqual(modelDesign);
  const offsets = loadOffsets();
  expect(s.offsets).toEqual(offsets);
  expect(() => buildRule(loadModel(), "balanced", offsets)).toThrow(
    "INVALID_PROPOSAL_VARIANT",
  );
  expect(s.fixedAudit.coverage.withoutRequests).toBe(50);
  expect(s.audit.coverage.withoutRequests).toBe(0);
  expect(s.audit.quality.recoveryLoss.concentration).toEqual({
    teams: 18,
    largest: 27,
    topFour: 80,
  });
  expect(s.fixedAudit.quality.otherRepeat.concentration).toEqual({
    teams: 0,
    largest: 0,
    topFour: 0,
  });
  expect(s.fixedAudit.coverage.byRegime.standard.withoutRequests).toBe(48);
  for (const v of [s.selected, s.fixedAudit, s.audit]) {
    const c = v.coverage;
    expect(c.withRequests + c.withoutRequests).toBe(c.teams);
    expect(c.teams * teamSize).toBe(stages.select.pools);
    expect(sum(regions.map((g) => c.byRegime[g].withoutRequests))).toBe(
      c.withoutRequests,
    );
    expect(v.submitted).toBe(v.proposals);
    expect(v.rejected + v.alternatives).toBe(0);
    expect(
      sum(regions.map((g) => v.byRegime[g]?.futureAccess.count ?? 0)),
    ).toBe(v.proposals);
    expect(v.dispositions.workload.count).toBeGreaterThan(0);
    expect(v.dispositions.stale.count).toBeGreaterThan(0);
  }
  for (const k of outcomes) {
    const { model, prior } = s.audit.quality[k];
    expect(model.count).toBe(s.audit.proposals);
    expect(model.positive).toBe(s.audit.events[k]);
    expect(prior?.count).toBe(model.count);
    expect(prior?.positive).toBe(model.positive);
  }
});

test("budgets and ordinary service reconcile for every arm and all entrants on the six holdouts", () => {
  for (const name of panelNames) {
    const p = saved<Report>(name);
    expect(p).toMatchObject({
      ...panels[name],
      panel: name,
      primary,
      synthetic: true,
      teamSize,
      orders: 32,
      minutesPerPair: 15,
      followUp: 8,
    });
    const base = p.raw.results[0].counts;
    expect(base).toMatchObject({
      minutes: 0,
      repeated: 0,
      approved: 0,
      recovered: 0,
      laterLost: 0,
    });
    expect(p.raw.results.map((r) => r.arm)).toEqual(arms(name));
    expect(arms(name).includes("pressurePath")).toBe(
      p.pressure && p.activeWeeks === 26,
    );
    for (const r of [...p.raw.results, ...p.prospective.results]) {
      expect(r.teamsWithApproval).toBeLessThanOrEqual(r.teamsWithWork);
      expect(r.teamsWithWork * p.teamSize).toBeLessThanOrEqual(p.pools);
    }
    const plan = p.prospective;
    expect(plan.results.map((r) => r.arm)).toEqual(pacedArms);
    expect(plan.perTeam).toBe(12 + 2 * p.activeWeeks);
    expect(plan.allowance * teamSize).toBe(plan.perTeam * p.pools);
    for (const r of plan.results)
      expect(r.counts.minutes).toBeLessThanOrEqual(plan.allowance);
    for (const basis of ["outreach", "combined"] as const) {
      const report = p[basis];
      expect(report.results.map((r) => r.arm)).toEqual(
        arms(name)
          .slice(1)
          .filter((k) => k !== "fixedCutoffs"),
      );
      expect(report.blocks).toHaveLength(p.pools / (teamSize * teamsPerBlock));
      expect(sum(report.blocks.map((b) => b.ordinary))).toBe(
        minutes(base, basis),
      );
      expect(sum(report.blocks.map((b) => b.ordinary + b.target))).toBe(
        report.minutes,
      );
      expect(
        report.blocks.every(
          (b, i) =>
            b.target > 0 &&
            b.target <= b.upper &&
            b.first === p.first + i * teamSize * teamsPerBlock,
        ),
      ).toBe(true);
      for (const { counts: c, treated } of report.results) {
        expect(minutes(c, basis)).toBe(report.minutes);
        expect(treated).toBeGreaterThan(0);
        expect(treated * teamSize).toBeLessThanOrEqual(p.pools);
        expect(c).toMatchObject({
          people: base.people,
          later: base.later,
          limited: base.limited,
          blocked: base.blocked,
          outstanding: base.outstanding,
          followUpPeople: base.followUpPeople,
          followUpMature: base.followUpMature,
        });
        expect(c.laterMet - base.laterMet).toBe(c.laterGained - c.laterLost);
        expect(c.recovered).toBeLessThanOrEqual(c.outstanding);
        if (c.screened)
          expect(
            c.individual + c.access + c.repeat + c.meeting + c.recovery,
          ).toBe(c.blockedByRisk);
      }
      for (const x of report.sameTeams) {
        if (!x.feasible) continue;
        expect(x.treated).toBeGreaterThan(0);
        expect(minutes(x.proposed, basis)).toBe(x.minutes);
        expect(minutes(x.prior, basis)).toBe(x.minutes);
        expect(success(x.proposed, x.prior)).toBe(x.success);
        expect(x.switches.recovered.more - x.switches.recovered.less).toBe(
          x.proposed.recovered - x.prior.recovered,
        );
      }
    }
  }
});

test("people gaining or losing access reconcile with each comparison and all five success criteria", () => {
  for (const name of panelNames) {
    const p = saved<Report>(name);
    for (const report of [p.outreach, p.combined, p.raw, p.prospective]) {
      const a = report.results.find((r) => r.arm === primary)?.counts;
      if (!a) throw new Error("MISSING_PRIMARY");
      for (const c of report.comparisons) {
        const b = report.results.find((r) => r.arm === c.reference)?.counts;
        if (!b) throw new Error("MISSING_REFERENCE");
        for (const [key, k] of [
          ["repeated", "repeated"],
          ["laterOffers", "laterOffered"],
          ["laterMeetings", "laterMet"],
          ["recovered", "recovered"],
        ] as const) {
          expect(c.switches[key].more - c.switches[key].less).toBe(a[k] - b[k]);
        }
        if ("successes" in c) {
          expect(c.successes).toBeGreaterThanOrEqual(Number(success(a, b)));
          expect(c.successes).toBeLessThanOrEqual(
            p.orders - Number(!success(a, b)),
          );
          for (const k of [
            "repeated",
            "pairs",
            "laterMet",
            "laterOffered",
            "recovered",
            "limitedMet",
          ] as const) {
            expect(Number.isFinite(c.metrics[k].se)).toBe(true);
            expect(c.metrics[k].total).toBe(a[k] - b[k]);
            expect(c.metrics[k].max).toBeGreaterThanOrEqual(a[k] - b[k]);
            expect(c.metrics[k].min).toBeLessThanOrEqual(a[k] - b[k]);
          }
        } else expect(c.success).toBe(success(a, b));
      }
    }
  }
});

test("fresh full-policy replay recovers the first block of both exact workloads", () => {
  const p = saved<Report>("standard");
  expect(() => simulate(p.panel, p.first + 1, 4)).toThrow(
    "INVALID_PROPOSAL_PANEL",
  );
  expect(() => simulate(p.panel, p.first + p.pools, 4)).toThrow(
    "INVALID_PROPOSAL_PANEL",
  );
  const teams = simulate(p.panel, p.first, teamsPerBlock * teamSize);
  expect(() => summarize(p.panel, teams)).toThrow();
  for (const basis of ["outreach", "combined"] as const) {
    const b = compareWork(teams, basis);
    expect(b.blocks[0]).toEqual(p[basis].blocks[0]);
    expect(b.comparisons.every((v) => v.metrics.pairs.se === null)).toBe(true);
    expect(b.results.every((r) => minutes(r.counts, basis) === b.minutes)).toBe(
      true,
    );
  }
}, 300000);
