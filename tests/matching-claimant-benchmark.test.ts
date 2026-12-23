import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { configuration } from "../scripts/matching-research/arrival-panels";
import {
  audit,
  collect,
  summarize,
} from "../scripts/matching-research/benchmark-claimant";
import { exactWork } from "../scripts/matching-research/benchmark-proposal";
import {
  controlled,
  tolerance,
} from "../scripts/matching-research/claimant-control";
import {
  horizons,
  loadModel,
} from "../scripts/matching-research/claimant-model";
import {
  panels,
  primary,
  references,
  arms,
  six,
  simulate,
  type Panel,
  type Result,
} from "../scripts/matching-research/claimant-panels";
import { paired } from "../scripts/matching-research/claimant-probe";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { minutes } from "../scripts/matching-research/continuous-workload";
import { evaluate } from "../scripts/matching-research/joint-panels";
import { replayPolicy } from "../scripts/matching-research/standby-panels";
import {
  commonCosts,
  criteria,
  identicalTeams,
  passes,
} from "../scripts/matching-research/standby-work";
import { draws, sum } from "../scripts/matching-research/simulate";
const samples = Object.keys(panels) as Panel[];
const read = (p: Panel): ReturnType<typeof summarize> =>
  JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/claimant-${p}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
test("six-policy selection agrees with exact enumeration, including an independent fifth difference", () => {
  const rng = draws("six-policy", 24);
  for (let trial = 0; trial < 150; trial++) {
    const n = 1 + rng(10),
      order = Array.from({ length: n }, (_, i) => (i + trial) % n);
    const costs = order.map(() =>
      Array.from({ length: 6 }, () => rng(4) + Number(trial % 4 > 0)),
    );
    let count = 0,
      mask = 0;
    for (let m = 0; m < 2 ** n; m++) {
      const chosen = order
        .filter((_, i) => m & (1 << (n - i - 1)))
        .map((j) => costs[j]);
      if (chosen.length < count || chosen.some((c) => c.includes(0))) continue;
      const sums = costs[0].map((_, i) => sum(chosen.map((c) => c[i])));
      if (new Set(sums).size === 1) {
        count = chosen.length;
        mask = m;
      }
    }
    const actual = commonCosts(costs, order, 6);
    expect(actual.filter(Boolean)).toHaveLength(count);
    expect(order.reduce((v, i) => 2 * v + Number(actual[i]), 0)).toBe(mask);
  }
  const edge = Array.from({ length: 32 }, (_, i) =>
    i < 16 ? [116, 116, 116, 116, 116, 1] : [1, 1, 1, 1, 1, 116],
  );
  const order = edge.map((_, i) => i);
  expect(commonCosts(edge, order, 6).filter(Boolean)).toHaveLength(32);
  edge[0][4] = 115;
  expect(commonCosts(edge, order, 6).filter(Boolean)).toHaveLength(30);
  expect(() => commonCosts([[1, 1, 1, 1, 1]], [0], 6)).toThrow(
    "INVALID_SIX_WAY_COSTS",
  );
  expect(() => commonCosts([[1, 1, 1, 1, 117, 1]], [0], 6)).toThrow();
});
test("reject invalid samples and incomplete groups before any benchmark", async () => {
  await expect(collect("other" as Panel)).rejects.toThrow();
  expect(() => simulate("busy", panels.busy.first + 1, 4)).toThrow();
  expect(() => simulate("standard", panels.standard.first, 2049)).toThrow();
  expect(() => summarize("standard", [])).toThrow();
});
test("higher forecasts can still delay a single-window claimant by four weeks", () => {
  const d = panels.standard,
    config = configuration(),
    model = loadModel();
  const team = streamTeam(441240, d, config.setup);
  const ctrl = controlled(primary, model);
  const { decision } = replayPolicy(
    team,
    d,
    "guarded",
    true,
    config,
    "joint",
    ctrl,
  );
  expect(ctrl.changes).toHaveLength(1);
  const x = ctrl.changes[0];
  for (const k of horizons)
    expect(x.chosen.probability[k]).toBeGreaterThanOrEqual(
      x.initial.probability[k],
    );
  expect(x.initial.rank - x.chosen.rank).toBeLessThanOrEqual(tolerance);
  expect(x.initial.probability.four).toBeCloseTo(0.388061, 5);
  expect(x.chosen.probability.four).toBeCloseTo(0.397615, 5);
  expect(
    decision.rows[x.pool].trial.rows.find(
      (r) => r.id === x.id && r.opened === x.opened,
    ),
  ).toMatchObject({
    reason: "noShow",
    oneWindow: true,
    status: "offered",
    closed: x.week + 4,
  });
  expect(
    decision.weeks[x.week].tickets.find((t) => t.pool === x.pool),
  ).toMatchObject({ kind: "renew", status: "incomplete" });
  const result = paired(
    team,
    d,
    config,
    model,
    primary,
    decision,
    ctrl.changes,
  );
  expect(result).toMatchObject({
    replays: 1,
    nowBefore: 1,
    nowAfter: 0,
    endBefore: 1,
    endAfter: 1,
    fourBefore: 1,
    fourAfter: 0,
    fourLost: 1,
  });
  expect(() =>
    paired(team, d, config, model, primary, decision, [{ ...x, old: x.next }]),
  ).toThrow();
}, 240000);
test("whole-team replay reproduces the first matched block, including prior policies with and without accrual", () => {
  const p = read("standard"),
    rows = simulate("standard", p.first, 128);
  const first = rows.map((t) => ({
    first: t.first,
    raw: t.paced.filter(
      (r) => r.arm === "firstDispatch" || six.some((a) => a === r.arm),
    ),
  }));
  const work = exactWork<Result["counts"]>(first, "outreach", {
    primary,
    controls: references,
    same: [],
    ...criteria,
  });
  expect(work.blocks[0]).toEqual(p.outreach.blocks[0]);
  const same = identicalTeams<Result["counts"]>(rows, primary, references);
  assert(p.sameSix.feasible);
  expect(p.sameSix.blocks[0].treated).toBe(same.treated);
  expect(p.sameSix.blocks[0].minutes).toBe(same.minutes);
  const d = panels.standard,
    config = configuration(),
    team = streamTeam(p.first, d, config.setup);
  for (const pace of [true, false]) {
    for (const arm of references) {
      const prior = evaluate(team, d, arm, pace, config).result;
      const report = (pace ? rows[0].paced : rows[0].raw).find(
        (r) => r.arm === arm,
      );
      assert(report);
      expect(report.counts).toMatchObject(prior.counts);
      expect(report.changes).toEqual(prior.changes);
    }
  }
  expect(
    rows[0].paced.find((r) => r.arm === "joint")?.counts.replays,
  ).toBeGreaterThan(0);
}, 360000);
test("all five earlier policies and all safeguards retain the same population at equal actual work", () => {
  for (const name of samples) {
    const p = read(name);
    expect(p).toMatchObject({
      ...panels[name],
      primary,
      synthetic: true,
      orders: 32,
      teamSize: 4,
      teamsPerBlock: 32,
      followUp: 8,
      tolerance,
      horizons,
    });
    const base = p.prospective.results[0].counts;
    expect(p.prospective.results.map((r) => r.arm)).toEqual(arms);
    expect(base).toMatchObject({ repeated: 0, recovered: 0, minutes: 0 });
    for (const r of p.prospective.results)
      expect(r.counts.minutes).toBeLessThanOrEqual(p.prospective.allowance);
    for (const k of ["outreach", "variants", "unpaced", "combined"] as const) {
      const view = p[k],
        basis = k === "combined" ? "combined" : "outreach";
      expect(view.results.map((r) => r.arm)).toEqual(
        k === "variants" ? arms.slice(1) : six,
      );
      expect(sum(view.blocks.map((b) => b.ordinary + b.target))).toBe(
        view.minutes,
      );
      for (const r of view.results) {
        const c = r.counts;
        expect(minutes(c, basis)).toBe(view.minutes);
        // These full-population losses use ordinary service as reference.
        // The one-switch probes use the restored partner instead.
        expect(c.laterOfferLost).toBeGreaterThanOrEqual(
          Math.max(0, base.laterOffered - c.laterOffered),
        );
        expect(c.limitedOfferLost).toBeGreaterThanOrEqual(
          Math.max(0, base.limitedOffered - c.limitedOffered),
        );
        for (const value of [
          c.probeLaterOfferLost,
          c.probeLaterOfferGained,
          c.probeLimitedOfferLost,
          c.probeLimitedOfferGained,
        ]) {
          expect(value).toBeLessThanOrEqual(3 * c.replays);
        }
        if (r.arm === primary && k === "outreach") {
          expect(c.laterOfferLost).toBeGreaterThan(c.probeLaterOfferLost);
          expect(c.limitedOfferLost).toBeGreaterThan(c.probeLimitedOfferLost);
        }
        audit(
          {
            arm: r.arm as Result["arm"],
            counts: c,
          },
          base,
          k !== "unpaced",
        );
        if (r.arm === primary) {
          expect(
            c.claimDisplaced +
              c.peopleRemoved +
              c.selectedDrop +
              c.downBand +
              c.selectedWide,
          ).toBe(0);
          expect(
            c.laterSeatsAdded + c.limitedSeatsAdded - c.overlapChange,
          ).toBe(c.peopleAdded);
          for (const h of horizons) {
            expect(c[`${h}After`] - c[`${h}Before`]).toBe(
              c[`${h}Gained`] - c[`${h}Lost`],
            );
          }
        }
      }
    }
    const s = p.sameSix;
    if (s.feasible) {
      expect(s.results.map((r) => r.arm)).toEqual(six);
      expect(sum(s.blocks.map((b) => b.treated))).toBe(s.treated);
      expect(sum(s.blocks.map((b) => b.minutes))).toBe(s.minutes);
      for (const r of s.results) {
        expect(r.teamsWithWork).toBe(s.treated);
        expect(r.counts.minutes).toBe(s.minutes);
      }
    } else expect(s.minutes + s.treated).toBe(0);
  }
});
test("individual effects and pass counts reconcile across assignment orders and matched teams", () => {
  for (const name of samples) {
    const p = read(name);
    for (const view of [
      p.outreach,
      p.combined,
      p.variants,
      p.unpaced,
      p.prospective,
      ...(p.sameSix.feasible ? [p.sameSix] : []),
    ]) {
      const a = view.results.find((r) => r.arm === primary)?.counts;
      assert(a);
      for (const c of view.comparisons) {
        const b = view.results.find((r) => r.arm === c.reference)?.counts;
        assert(b);
        for (const [label, k] of Object.entries({
          ...criteria.extra,
          repeated: "repeated",
          recovered: "recovered",
          laterOffers: "laterOffered",
          laterMeetings: "laterMet",
        } as const)) {
          expect(c.switches[label].more - c.switches[label].less).toBe(
            a[k] - b[k],
          );
        }
        if ("successes" in c) {
          expect(c.successes).toBeGreaterThanOrEqual(Number(passes(a, b)));
          expect(c.successes).toBeLessThanOrEqual(c.priorCriteria ?? -1);
          if ("jointPasses" in view && view.jointPasses !== undefined)
            assert(view.jointPasses <= c.successes);
          for (const k of [
            "repeated",
            "laterMet",
            "limitedMet",
            "pairs",
            "recovered",
          ] as const) {
            const m = c.metrics[k];
            assert(
              m.min <= m.total && m.total <= m.max && m.total === a[k] - b[k],
            );
          }
        } else expect(c.success).toBe(passes(a, b));
      }
    }
    for (const c of p.outreach.sameTeams)
      if (c.feasible) {
        expect(c.minutes).toBe(c.proposed.minutes);
        expect(c.minutes).toBe(c.prior.minutes);
        expect(c.success).toBe(passes(c.proposed, c.prior));
      }
  }
});
