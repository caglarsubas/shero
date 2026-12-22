import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  comparisonBlock,
  summarize,
} from "../scripts/matching-research/benchmark-counterfactual";
import type { transfer } from "../scripts/matching-research/benchmark-counterfactual-transfer";
import {
  minutes,
  teamsPerBlock,
} from "../scripts/matching-research/continuous-workload";
import {
  setupStream,
  streamTeam,
} from "../scripts/matching-research/continuous-trial";
import {
  cuts,
  type fitCounterfactual,
} from "../scripts/matching-research/counterfactual-fit";
import {
  design,
  loadInstrument,
  outcomes,
} from "../scripts/matching-research/counterfactual-model";
import {
  pairsFor,
  sampleDesign,
  splits,
} from "../scripts/matching-research/counterfactual-pairs";
import {
  arms,
  decisions,
  experiments,
  focusFor,
  pacedFor,
  type Panel,
} from "../scripts/matching-research/counterfactual-panels";
import { commonTeams } from "../scripts/matching-research/counterfactual-work";
import { seed, sum } from "../scripts/matching-research/simulate";

const names = Object.keys(experiments) as Panel[];
function file<T>(name: string): T {
  return JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/counterfactual-${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}
const result = (panel: Panel) => file<ReturnType<typeof summarize>>(panel);

test("training, calibration, validation and policy tests use disjoint whole teams", () => {
  const ranges = [...Object.values(splits), ...Object.values(experiments)].sort(
    (a, b) => a.first - b.first,
  );
  for (const [i, x] of ranges.entries()) {
    expect(x.first % 4).toBe(0);
    expect(x.pools % 4).toBe(0);
    if (i)
      expect(x.first).toBeGreaterThanOrEqual(
        ranges[i - 1].first + ranges[i - 1].pools,
      );
  }
  const fit = file<ReturnType<typeof fitCounterfactual>>("fit");
  expect(fit).toMatchObject({ design, splits, cuts, ...loadInstrument() });
  const v = fit.validation;
  for (const k of outcomes) {
    const { calibrated, flat } = v.quality[k];
    expect(calibrated.count).toBe(flat.count);
    expect(calibrated.positive).toBe(flat.positive);
    expect(calibrated.brier).toBeGreaterThanOrEqual(0);
    expect(calibrated.brier).toBeLessThanOrEqual(1);
  }
  expect(v.quality.added.calibrated.count).toBe(v.memberDecisions);
  expect(v.quality.futureRepeat.calibrated.count).toBe(v.approvals);
  expect(v.paired.introduced).toBe(v.quality.added.calibrated.positive);
  expect(v.paired.prevented).toBe(v.quality.prevented.calibrated.positive);
  expect(v.withRequest.positive - v.withoutRequest.positive).toBe(v.paired.net);
  expect(v.withoutRequest.positive).toBe(
    v.paired.prevented + v.quality.both.calibrated.positive,
  );
  expect(v.paired.topHits).toBeGreaterThan(v.paired.randomHits);
  expect(v.paired.topHits).toBeLessThan(v.paired.introduced);
});

test("suppressing one approval at a time identifies the same person on two different paths", () => {
  const start = 200012,
    d = sampleDesign(start),
    setup = setupStream(),
    team = streamTeam(start, d, setup);
  const rows = pairsFor(team, d, setup);
  const affected = rows
    .filter((r) => r.index === 200015)
    .flatMap((r) =>
      r.state.members.flatMap((m, i) =>
        r.labels[i].added ? [[r.state.week, m.id, m.endpoint]] : [],
      ),
    );
  expect(affected).toEqual([
    [24, 62, false],
    [25, 62, true],
  ]);
  const annual = sampleDesign(200000);
  const future = pairsFor(
    streamTeam(200000, annual, setup),
    annual,
    setup,
  ).find((r) => r.index === 200003 && r.state.week === 27);
  expect(future?.future).toMatchObject({
    added: 1,
    lostOffer: 2,
    lostMeeting: 1,
  });
  expect(future?.labels.some((m) => m.added)).toBe(false);
}, 60000);

test("both exact budgets reconcile each arm, population, individual transitions and workload order", () => {
  for (const panel of names) {
    const p = result(panel),
      active = arms(panel),
      primary = focusFor(panel);
    expect(p).toMatchObject({
      ...experiments[panel],
      panel,
      synthetic: true,
      seed,
      teamSize: 4,
      orders: 32,
      followUp: 8,
      minutesPerPair: 15,
    });
    expect(p.raw.results.map((r) => r.arm)).toEqual(active);
    const base = p.raw.results[0].counts;
    expect(base).toMatchObject({
      minutes: 0,
      approved: 0,
      repeated: 0,
      laterLost: 0,
      laterOfferLost: 0,
    });
    for (const basis of ["outreach", "combined"] as const) {
      const b = p[basis];
      expect(b.results.map((r) => r.arm)).toEqual(active.slice(1));
      expect(b.blocks).toHaveLength(p.pools / (p.teamSize * teamsPerBlock));
      expect(sum(b.blocks.map((x) => x.baseline + x.target))).toBe(b.minutes);
      expect(sum(b.blocks.map((x) => x.baseline))).toBe(minutes(base, basis));
      expect(
        b.blocks.every(
          (x, i) =>
            x.first === p.first + i * teamsPerBlock * p.teamSize &&
            x.target > 0 &&
            x.target <= x.upper,
        ),
      ).toBe(true);
      for (const { counts: c, treated, sensitivity } of b.results) {
        expect(minutes(c, basis)).toBe(b.minutes);
        expect(treated).toBeGreaterThan(0);
        expect(treated * p.teamSize).toBeLessThanOrEqual(p.pools);
        expect(c).toMatchObject({
          people: base.people,
          later: base.later,
          limited: base.limited,
          afterEleven: base.afterEleven,
          followUpPeople: base.followUpPeople,
          followUpMature: base.followUpMature,
        });
        expect(c.laterMet - base.laterMet).toBe(c.laterGained - c.laterLost);
        expect(c.unrecovered).toBeLessThanOrEqual(c.repeated);
        expect(c.repeated).toBeGreaterThanOrEqual(sensitivity.repeated.min);
        expect(c.repeated).toBeLessThanOrEqual(sensitivity.repeated.max);
      }
      const counts = (arm: string) =>
        b.results.find((x) => x.arm === arm)?.counts;
      const proposed = counts(primary);
      if (!proposed) throw new Error("MISSING_PROPOSAL");
      expect(proposed.rerouted).toBeGreaterThan(0);
      expect(proposed.rescued).toBeLessThanOrEqual(proposed.rerouted);
      expect(
        proposed.member +
          proposed.access +
          proposed.futureRepeat +
          proposed.futureAccess,
      ).toBe(proposed.blockedByRisk);
      for (const {
        reference,
        metrics: m,
        switches: s,
        jointOrders,
      } of b.contrasts) {
        const other = counts(reference);
        if (!other) throw new Error("MISSING_COMPARATOR");
        expect(m.repeated.total).toBe(s.newRepeated - s.avoidedRepeated);
        expect(m.laterOffered.total).toBe(s.offersGained - s.offersLost);
        expect(m.laterMet.total).toBe(s.meetingsGained - s.meetingsLost);
        for (const k of [
          "repeated",
          "laterMet",
          "laterOffered",
          "limitedMet",
        ] as const) {
          expect(m[k].total).toBe(proposed[k] - other[k]);
          expect(m[k].higher + m[k].lower + m[k].tied).toBe(b.blocks.length);
        }
        const pass =
          m.repeated.total < 0 &&
          m.laterMet.total >= 0 &&
          m.laterOffered.total >= 0;
        expect(jointOrders).toBeGreaterThanOrEqual(Number(pass));
        expect(jointOrders).toBeLessThanOrEqual(p.orders - Number(!pass));
      }
    }
    const paced = p.prospective;
    expect(paced.results.map((r) => r.arm)).toEqual(pacedFor(panel));
    expect(paced.perTeam).toBe(12 + 2 * p.activeWeeks);
    expect(paced.allowance * p.teamSize).toBe(paced.perTeam * p.pools);
    for (const r of paced.results)
      expect(r.counts.minutes).toBeLessThanOrEqual(paced.allowance);
  }
});

test("selection diagnostics rescore each approved request on the evaluated policy", () => {
  const audit = file<Awaited<ReturnType<typeof transfer>>>("transfer");
  expect(audit.panels.map((x) => x.panel)).toEqual(names);
  for (const a of audit.panels) {
    const p = result(a.panel);
    expect(a.policy).toBe(focusFor(a.panel));
    expect(a.approvals).toBe(
      p.raw.results.find((r) => r.arm === a.policy)?.counts.approved,
    );
    expect(a.quality.futureAccess.calibrated.count).toBe(a.approvals);
    expect(a.quality.added.calibrated.count).toBe(a.memberDecisions);
    expect(a.paired.net).toBe(a.paired.introduced - a.paired.prevented);
  }
});

test("a fresh standard block reproduces both published budgets under all 32 orders", () => {
  const panel = "standard",
    p = result(panel),
    size = p.teamSize * teamsPerBlock;
  expect(() => decisions(panel, p.first + 1, size)).toThrow(
    "INVALID_PANEL_SHARD",
  );
  expect(() => decisions(panel, p.first + p.pools, size)).toThrow(
    "INVALID_PANEL_SHARD",
  );
  const team = decisions(panel, p.first, size);
  expect(() => summarize(panel, team)).toThrow();
  expect(() =>
    summarize(panel, Array.from({ length: p.pools / size }, () => team).flat()),
  ).toThrow();
  for (const basis of ["outreach", "combined"] as const) {
    const b = comparisonBlock(team, basis);
    expect(b).toMatchObject(p[basis].blocks[0]);
    expect(b.draws).toHaveLength(32);
    for (const d of b.draws)
      expect(
        d.results.every(
          (r) => minutes(r.counts, basis) === b.target + b.baseline,
        ),
      ).toBe(true);
  }
}, 180000);

test("common coverage maximizes the number of identical teams at zero net cost difference", () => {
  for (const differences of [
    [2, 2, -2],
    [5, -2, -1, 0, -3, 7, 4],
    [1, 2, 3],
    [-5, 0, -3],
    [7, -12, 4, 1, 6, -6],
  ]) {
    const order = differences.map((_, i) => i).reverse();
    const keep = commonTeams(differences, order);
    expect(sum(differences.filter((_, i) => keep[i]))).toBe(0);
    let best = 0;
    for (let mask = 0; mask < 2 ** differences.length; mask++) {
      const subset = differences.filter((_, i) => !!(mask & (1 << i)));
      if (sum(subset) === 0) best = Math.max(best, subset.length);
    }
    expect(keep.filter(Boolean)).toHaveLength(best);
  }
  expect(commonTeams([2, 2, -2], [1, 0, 2])).toEqual([false, true, true]);
  expect(() => commonTeams([1, 2], [1, 1])).toThrow("INVALID_TEAM_COSTS");
  expect(() => commonTeams([0.2], [0])).toThrow("INVALID_TEAM_COSTS");
});

test("same-team comparisons expose missing support instead of reporting a zero-work tie", () => {
  for (const panel of names) {
    const p = result(panel);
    expect(p.primaryPolicy).toBe(focusFor(panel));
    for (const basis of ["outreach", "combined"] as const) {
      for (const x of p.sameTeams[basis]) {
        if (!x.feasible) {
          expect([panel, basis, x.reference]).toEqual([
            "stressCheck",
            "outreach",
            "trajectory",
          ]);
          expect(x.treated).toBe(0);
          expect(x.maxDifference).toBeLessThan(0);
          expect(x).not.toHaveProperty("joint");
          continue;
        }
        expect(x.treated).toBeGreaterThan(0);
        expect(x.treated * p.teamSize).toBeLessThanOrEqual(p.pools);
        expect(minutes(x.proposed, basis)).toBe(x.minutes);
        expect(minutes(x.prior, basis)).toBe(x.minutes);
        expect(x.proposed.people).toBe(x.prior.people);
        expect(x.proposed.repeated - x.prior.repeated).toBe(
          x.switches.newRepeated - x.switches.avoidedRepeated,
        );
        expect(x.proposed.laterMet - x.prior.laterMet).toBe(
          x.switches.meetingsGained - x.switches.meetingsLost,
        );
        expect(x.proposed.laterOffered - x.prior.laterOffered).toBe(
          x.switches.offersGained - x.switches.offersLost,
        );
      }
    }
  }
});
