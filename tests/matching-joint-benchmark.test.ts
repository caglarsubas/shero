import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  commonCosts,
  criteria,
  identicalTeams,
  passes,
} from "../scripts/matching-research/standby-work";
import { exactWork } from "../scripts/matching-research/benchmark-proposal";
import {
  summarize,
  collect,
} from "../scripts/matching-research/benchmark-joint";
import { methods } from "../scripts/matching-research/joint-allocation";
import {
  panels,
  primary,
  five,
  arms,
  references,
  simulate,
  type Panel,
  type Result,
} from "../scripts/matching-research/joint-panels";
import {
  panels as previous,
  run as legacy,
  replayPolicy,
} from "../scripts/matching-research/standby-panels";
import { configuration } from "../scripts/matching-research/arrival-panels";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { minutes } from "../scripts/matching-research/continuous-workload";
import { draws, sum } from "../scripts/matching-research/simulate";

const samples = Object.keys(panels) as Panel[];
const read = (p: Panel): ReturnType<typeof summarize> =>
  JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/joint-${p}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
test("five-way match maximizes identical funded teams with exact integer minutes under seeded tie breaks", () => {
  const rand = draws("identical-five", 23);
  for (let i = 0; i < 180; i++) {
    const n = 1 + rand(10),
      order = Array.from({ length: n }, (_, j) => (i + j) % n);
    const costs = order.map(() =>
      Array.from({ length: 5 }, () => rand(4) + Number(i % 3 > 0)),
    );
    let most = -1,
      mask = -1;
    for (let m = 0; m < 2 ** n; m++) {
      const subset = order
        .filter((_, pos) => m & (1 << (n - pos - 1)))
        .map((k) => costs[k]);
      if (subset.some((r) => r.includes(0))) continue;
      const charges = [0, 1, 2, 3, 4].map((k) => sum(subset.map((r) => r[k])));
      if (subset.length >= most && charges.every((c) => c === charges[0])) {
        most = subset.length;
        mask = m;
      }
    }
    const selected = commonCosts(costs, order, 5);
    expect(selected.filter(Boolean)).toHaveLength(most);
    expect(order.reduce((v, j) => v * 2 + Number(selected[j]), 0)).toBe(mask);
  }
  const edge = Array.from({ length: 32 }, (_, i) =>
    i < 16 ? [1, 116, 1, 116, 1] : [116, 1, 116, 1, 116],
  );
  const order = edge.map((_, i) => 31 - i);
  expect(commonCosts(edge, order, 5).every(Boolean)).toBe(true);
  expect(commonCosts([[1, 1, 1, 1, 2]], [0], 5)).toEqual([false]);
  expect(() => commonCosts([[1, 1, 1, 1]], [0], 5)).toThrow(
    "INVALID_FIVE_WAY_COSTS",
  );
  expect(() => commonCosts([[1, 1, 1, 1, 117]], [0], 5)).toThrow();
  expect(() =>
    commonCosts(
      edge,
      edge.map(() => 0),
      5,
    ),
  ).toThrow();
});
test("fresh samples start after Experiment 22 with no repeated or partial teams", async () => {
  const end = Math.max(
    ...Object.values(previous).map((t) => t.first + t.pools),
  );
  const ordered = Object.values(panels).sort((a, b) => a.first - b.first);
  for (const [i, x] of ordered.entries()) {
    assert(
      x.first % 4 === 0 &&
        x.pools % 128 === 0 &&
        x.first >= (i ? ordered[i - 1].first + ordered[i - 1].pools : end),
    );
  }
  expect(() => simulate("busy", panels.busy.first + 1, 4)).toThrow();
  expect(() =>
    simulate("standard", panels.standard.first, panels.standard.pools + 4),
  ).toThrow();
  await expect(collect("wrong" as Panel)).rejects.toThrow();
});
test("whole-team replay reproduces the exact five-way expenditure and all previous trajectories", () => {
  const p = read("standard");
  const rows = simulate("standard", p.first, 128);
  const sample = rows.map((t) => ({
    first: t.first,
    raw: t.paced.filter(
      (r) => r.arm === "firstDispatch" || five.some((k) => k === r.arm),
    ),
  }));
  const work = exactWork<Result["counts"]>(sample, "outreach", {
    primary,
    controls: references,
    same: [],
    ...criteria,
  });
  expect(work.blocks[0]).toEqual(p.outreach.blocks[0]);
  const same = identicalTeams<Result["counts"]>(rows, primary, references);
  assert(p.sameFive.feasible);
  if (same.feasible) expect(same.blocks[0]).toEqual(p.sameFive.blocks[0]);
  else expect(p.sameFive.blocks[0].treated).toBe(0);
  expect(() => summarize("standard", rows)).toThrow();
  const d = panels.standard,
    config = configuration(),
    team = streamTeam(p.first, d, config.setup);
  for (const arm of references)
    for (const pace of [true, false]) {
      const prior = legacy(team, d, arm, pace, config);
      const result = (pace ? rows[0].paced : rows[0].raw).find(
        (r) => r.arm === arm,
      );
      assert(result);
      expect(result.counts).toMatchObject(prior.counts);
      expect(result.changes).toEqual(prior.changes);
    }
}, 360000);
test("up to the first binding change the reference order matches a separate Experiment 22 run", () => {
  const config = configuration(),
    d = panels.standard;
  const team = streamTeam(d.first, d, config.setup);
  const a = replayPolicy(team, d, "guarded", true, config).decision;
  const b = replayPolicy(team, d, "guarded", true, config, "joint").decision;
  let checked = 0,
    changed = false;
  for (const w of b.weeks) {
    const plan = w.joint;
    if (!plan) continue;
    const old = a.weeks[w.week].tickets.filter(
      (t) => t.sent !== undefined && t.sent < 480,
    );
    expect(plan.before.map((p) => p.pool)).toEqual(old.map((t) => t.pool));
    for (const t of old) {
      const m = plan.menus.find((m) => m.pool === t.pool);
      expect(m?.partners[0].id).toBe(t.partner);
      expect(m?.claim.id).toBe(t.id);
    }
    checked++;
    if (JSON.stringify(plan.before) !== JSON.stringify(plan.funded)) {
      changed = true;
      for (const r of plan.funded) {
        const m = plan.menus.find((m) => m.pool === r.pool);
        expect(w.tickets.find((t) => t.pool === r.pool)?.partner).toBe(
          m?.partners[r.index].id,
        );
      }
      break;
    }
  }
  expect(checked).toBeGreaterThan(0);
  expect(changed).toBe(true);
}, 240000);

test("every workload panel reconciles the five policies, ordinary population and opening commitments", () => {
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
    });
    const base = p.prospective.results[0].counts;
    expect(base).toMatchObject({ repeated: 0, recovered: 0, minutes: 0 });
    expect(p.prospective.results.map((r) => r.arm)).toEqual(arms);
    expect(p.prospective.audit.map((r) => r.method)).toEqual(methods);
    for (const r of p.prospective.results)
      assert(r.counts.minutes <= p.prospective.allowance);
    for (const row of p.prospective.audit) {
      const c = p.prospective.results.find((r) => r.arm === row.method)?.counts;
      assert(
        c &&
          row.added.people <= c.peopleAdded &&
          row.removed.people <= c.peopleRemoved,
      );
      for (const a of [row.retained, row.added, row.removed]) {
        assert(a.met <= a.offered && a.offered <= a.people);
        assert(a.meetingGained <= a.met && a.meetingLost <= a.people - a.met);
        assert(
          a.offerGained <= a.offered && a.offerLost <= a.people - a.offered,
        );
      }
    }
    for (const k of ["outreach", "variants", "combined", "unpaced"] as const) {
      const view = p[k],
        basis = k === "combined" ? "combined" : "outreach";
      expect(view.results.map((r) => r.arm)).toEqual(
        k === "variants" ? arms.slice(1) : five,
      );
      expect(sum(view.blocks.map((b) => b.target + b.ordinary))).toBe(
        view.minutes,
      );
      expect(
        view.blocks.every((b) => b.target > 0 && b.target <= b.upper),
      ).toBe(true);
      for (const r of view.results) {
        const c = r.counts;
        expect(minutes(c, basis)).toBe(view.minutes);
        expect(c.minutesSent + c.minutesReviewed).toBe(c.minutes);
        for (const v of [
          "people",
          "later",
          "limited",
          "both",
          "outstanding",
          "followUpPeople",
        ] as const)
          expect(c[v]).toBe(base[v]);
        if (!methods.some((m) => m === r.arm)) {
          expect(c.swaps + c.menus).toBe(0);
          continue;
        }
        expect(c.peopleFunded - c.peopleBefore).toBe(
          c.peopleAdded - c.peopleRemoved,
        );
        expect(c.bothPossible).toBe(c.bothFunded + c.locked);
        expect(c.laterFunded).toBe(c.laterCovered);
        expect(c.limitedFunded).toBe(c.limitedCovered);
        expect(c.bothFunded).toBeGreaterThanOrEqual(c.bothBefore);
        expect(c.laterSeatsAdded + c.limitedSeatsAdded - c.overlapChange).toBe(
          c.peopleAdded - c.peopleRemoved,
        );
        assert(
          c.swaps <= c.withOptions &&
            c.swapsApproved <= c.swaps &&
            c.swapsMet <= c.swapsApproved &&
            c.swapsRecovered <= c.recovered,
        );
        assert(c.resolved <= c.resolvable && c.resolvable <= c.topConflicts);
        if (r.arm !== "pooled") expect(c.peopleRemoved).toBe(0);
        if (r.arm === "fixedPartners") expect(c.swaps + c.resolved).toBe(0);
      }
    }
    const x = p.sameFive;
    if (!x.feasible) {
      expect(x.minutes + x.treated).toBe(0);
      continue;
    }
    expect(x.results.map((r) => r.arm)).toEqual(five);
    expect(sum(x.blocks.map((b) => b.minutes))).toBe(x.minutes);
    expect(sum(x.blocks.map((b) => b.treated))).toBe(x.treated);
    for (const r of x.results) {
      expect(r.teamsWithWork).toBe(x.treated);
      expect(r.counts.minutes).toBe(x.minutes);
    }
  }
});
test("individual gains and losses agree with every access outcome and all 32 staffing orders", () => {
  for (const name of samples) {
    const p = read(name);
    for (const view of [
      p.outreach,
      p.combined,
      p.variants,
      p.unpaced,
      p.prospective,
      ...(p.sameFive.feasible ? [p.sameFive] : []),
    ]) {
      const a = view.results.find((r) => r.arm === primary)?.counts;
      assert(a);
      for (const comp of view.comparisons) {
        const b = view.results.find((r) => r.arm === comp.reference)?.counts;
        assert(b);
        const outcomes = {
          ...criteria.extra,
          recovered: "recovered",
          repeated: "repeated",
          laterOffers: "laterOffered",
          laterMeetings: "laterMet",
        } as const;
        for (const [label, k] of Object.entries(outcomes)) {
          expect(comp.switches[label].more - comp.switches[label].less).toBe(
            a[k] - b[k],
          );
        }
        if ("successes" in comp) {
          expect(comp.successes).toBeGreaterThanOrEqual(Number(passes(a, b)));
          expect(comp.successes).toBeLessThanOrEqual(
            32 - Number(!passes(a, b)),
          );
          expect(comp.successes).toBeLessThanOrEqual(comp.priorCriteria ?? -1);
          if ("jointPasses" in view && view.jointPasses !== undefined)
            assert(view.jointPasses <= comp.successes);
          for (const k of [
            "repeated",
            "laterMet",
            "pairs",
            "limitedOffered",
            "limitedMet",
            "recovered",
          ] as const) {
            const m = comp.metrics[k];
            assert(
              m.min <= m.total && m.total <= m.max && m.total === a[k] - b[k],
            );
          }
        } else expect(comp.success).toBe(passes(a, b));
      }
    }
  }
});
