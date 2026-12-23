import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { horizons } from "../scripts/matching-research/claimant-model";
import { settings } from "../scripts/matching-research/claimant-sample";
import { keys, phases } from "../scripts/matching-research/continuation-model";
import { panels as previous } from "../scripts/matching-research/continuation-panels";
import type { Outcomes } from "../scripts/matching-research/continuation-replay";
import { stages as priorStages } from "../scripts/matching-research/continuation-sample";
import type { summarize } from "../scripts/matching-research/benchmark-joint-gain-fit";
import {
  outcomes,
  evidence,
} from "../scripts/matching-research/joint-gain-fit";
import {
  file,
  path,
  levels,
  validateModel,
  loadModel,
  heads,
  evidenceReason,
  reason,
  design,
  type Forecast,
} from "../scripts/matching-research/joint-gain-model";
import { panels } from "../scripts/matching-research/joint-gain-panels";
import {
  stages,
  partition,
  collect,
  type Stage,
} from "../scripts/matching-research/joint-gain-sample";
import { effect, type Scores } from "../scripts/matching-research/paired-model";
import { offset } from "../scripts/matching-research/paired-fit";
import { sum } from "../scripts/matching-research/simulate";
const no = { offer: false, meeting: false, opportunity: false },
  yes = { ...no, offer: true };
const pair = (
  before: number | null,
  after: number | null,
  original = no,
  swap = yes,
): Outcomes => ({ before, after, original, swap });
test("a verified joint gain requires a timely improvement without sacrificing the other endpoint or the exact recovery week", () => {
  for (const row of [
    pair(0, 0),
    pair(3, 2),
    pair(null, 6),
    pair(1, 1, yes, { ...yes, meeting: true }),
  ])
    expect(outcomes(row)).toMatchObject({
      gain: true,
      harm: false,
      delay: false,
    });
  expect(outcomes(pair(1, 2))).toMatchObject({
    gain: false,
    delay: true,
    immediate: false,
    remainingHarm: true,
  });
  expect(outcomes(pair(0, null))).toMatchObject({
    gain: false,
    delay: true,
    harm: true,
    immediate: true,
    remainingHarm: false,
  });
  expect(outcomes(pair(null, null))).toMatchObject({
    gain: false,
    improved: true,
    unresolved: true,
    harm: false,
  });
  expect(outcomes(pair(4, 1, { ...no, meeting: true }, yes))).toMatchObject({
    gain: false,
    improved: false,
    harm: true,
  });
  expect(outcomes(pair(2, 1, no, { ...no, opportunity: true })).gain).toBe(
    false,
  );
});
test("the event partition accounts for every claimant and replacement outcome once", () => {
  for (const before of [null, 0, 1, 2])
    for (const after of [null, 0, 1, 2])
      for (let i = 0; i < 16; i++) {
        const x = outcomes(
          pair(
            before,
            after,
            { ...no, offer: !!(i & 1), meeting: !!(i & 2) },
            { ...no, offer: !!(i & 4), meeting: !!(i & 8) },
          ),
        );
        expect(+x.immediate + +x.remainingHarm).toBe(+x.harm);
        expect(+x.gain + +x.harm).toBeLessThanOrEqual(1);
        expect(x.gain).toBe(
          x.improved && after !== null && (before === null || after <= before),
        );
      }
});
const team = (id: number, gain = true, harm = false, immediate = false) => ({
  team: id,
  gain,
  harm,
  immediate,
});
const strong = Array.from({ length: 40 }, (_, i) => team(i));
test("one vote per team, any harm overrides gains, ties have no direction and unrelated duplicates cannot qualify", () => {
  const good = evidence(strong);
  expect(evidenceReason(good)).toBe("accept");
  expect(evidenceReason(evidence(strong.map(() => team(1))))).toBe("sparse");
  expect(
    evidenceReason(evidence(strong.map((r, i) => team(r.team, i < 4)))),
  ).toBe("unproven");
  const unsafe = evidence([
    ...strong,
    team(1, false, true),
    team(1, false, true, true),
    team(2, false, true),
  ]);
  expect(unsafe).toMatchObject({
    teams: 40,
    proposals: 43,
    wins: 38,
    harms: 2,
    immediateTeams: 1,
  });
  expect(evidenceReason(unsafe)).toBe("unsafe");
  expect(evidenceReason()).toBe("sparse");
  expect(() => evidence([team(1, true, true)])).toThrow();
  expect(() => evidence([team(1, false, false, true)])).toThrow();
});
test("each risk and recovery safeguard is binding before approval even in a supported group", () => {
  const good = evidence(strong);
  const f: Forecast = {
    gain: design.minGain,
    immediate: design.maxImmediate,
    harm: design.maxHarm,
    scores: Object.fromEntries(
      horizons.map((k) => [k, effect(0.1, 0.5)]),
    ) as Scores,
  };
  const decide = (v: Partial<Forecast>) =>
    reason("jointGain", { ...f, ...v }, true, good);
  expect(decide({})).toBe("accept");
  expect(reason("jointGain", f, false, good)).toBe("closed");
  expect(decide({ gain: 0.009 })).toBe("gain");
  expect(decide({ immediate: 0.051 })).toBe("immediate");
  expect(decide({ harm: 0.101 })).toBe("harm");
  expect(decide({ harm: 0 })).toBe("harm");
  expect(decide({ gain: NaN })).toBe("gain");
  for (const h of horizons)
    expect(decide({ scores: { ...f.scores, [h]: effect(0.01, 0.49) } })).toBe(
      "decline",
    );
  expect(reason("estimates", f, true)).toBe("accept");
  expect(reason("jointGain", f, true)).toBe("sparse");
});
test("regularized intercepts borrow strength from the parent, with no fabricated observations", () => {
  const group = (n: number) =>
    offset(Array.from({ length: n }, () => ({ p: 0.25, label: true })));
  expect(group(0)).toEqual({ n: 0, positive: 0, shift: 0 });
  expect(group(1).shift).toBeGreaterThan(0);
  expect(group(1).shift).toBeLessThan(group(50).shift);
  for (const key of keys) {
    const p = path(key);
    expect(p[2]).toBe(key);
    expect(p[1]).toBe(key.split("/").slice(-2).join("/"));
  }
  expect(levels).toHaveLength(90);
  expect(keys).toHaveLength(80);
  expect(() => path("busy/paced/after/unknown")).toThrow();
});
test("all sampling and benchmarking stages use fresh whole reviewer teams", () => {
  const stagesOf = (s: typeof stages | typeof priorStages) =>
    Object.values(s).map((r) => [r.first, r.first + r.size * settings.length]);
  const ranges = [
    ...stagesOf(stages),
    ...stagesOf(priorStages),
    ...[...Object.values(previous), ...Object.values(panels)].map((r) => [
      r.first,
      r.first + r.pools,
    ]),
  ].sort((a, b) => a[0] - b[0]);
  for (const [i, [a, b]] of ranges.entries()) {
    expect((a % 4) + (b % 4)).toBe(0);
    if (i) expect(a).toBeGreaterThanOrEqual(ranges[i - 1][1]);
  }
  for (const k of Object.keys(stages) as Stage[]) {
    const { first, size } = stages[k];
    for (const [i, setting] of settings.entries()) {
      expect(partition(k, first + i * size)).toBe(setting);
      expect(partition(k, first + (i + 1) * size - 4)).toBe(setting);
    }
    expect(() => partition(k, first - 4)).toThrow();
    expect(() => partition(k, first + settings.length * size)).toThrow();
    expect(() => collect(k, first, 1)).toThrow();
  }
});
test("the saved hierarchy reconciles the independent fit, calibration, evidence and held-out scores", () => {
  const saved: ReturnType<typeof summarize> = JSON.parse(
    readFileSync(file, "utf8"),
  );
  const m = loadModel();
  expect(saved.design).toEqual(design);
  const { train, calibrate, evidence, validate } = saved.counts;
  const { gain, immediate, remainingHarm } = m.fit.heads;
  expect(gain.fitN).toBe(train.open);
  expect(gain.fitPositive).toBe(train.gain);
  expect(immediate.fitN).toBe(train.proposals - train.gain);
  expect(remainingHarm.fitN).toBe(
    train.proposals - train.gain - train.immediate,
  );
  expect(sum(phases.map((p) => gain.offsets[p].positive))).toBe(calibrate.gain);
  expect(sum(phases.map((p) => immediate.offsets[p].positive))).toBe(
    calibrate.immediate,
  );
  expect(sum(phases.map((p) => remainingHarm.offsets[p].positive))).toBe(
    calibrate.harm - calibrate.immediate,
  );
  expect(saved.supported).toEqual(
    keys.filter((k) => evidenceReason(m.support[k]) === "accept"),
  );
  expect(sum(keys.map((k) => m.support[k].proposals))).toBe(
    saved.evidence.scored.qualified?.n ?? 0,
  );
  for (const [report, c] of [
    [saved.evidence, evidence],
    [saved.validation, validate],
  ] as const) {
    const { all, after, initial, open } = report.scored;
    assert(all && initial && after && open);
    expect(all.n).toBe(c.proposals);
    expect(after.n).toBe(c.earlier);
    expect(all.gains).toBe(c.gain);
    expect(all.harm).toBe(c.harm);
    expect(open.gains).toBe(all.gains);
    const { earlier, firstUnresolved, sameWeek, thisWeek } = all.recoveryOnGain;
    expect(earlier + firstUnresolved + sameWeek).toBe(all.gains);
    expect(thisWeek).toBeLessThanOrEqual(all.gains);
    expect(sum(report.byImmediateRisk.map((t) => t.gains))).toBe(all.gains);
    expect(sum(report.byImmediateRisk.map((t) => t.n))).toBe(open.n);
    expect(sum(report.byImmediateRisk.map((t) => t.immediate))).toBe(
      open.immediate,
    );
    expect(initial.n + after.n).toBe(all.n);
    expect(sum(report.calibration.map((t) => t.n))).toBe(open.n);
    expect(sum(report.calibration.map((t) => t.gains))).toBe(all.gains);
    expect(sum(Object.values(all.reasons))).toBe(all.n);
    for (const r of [all, initial, after, open])
      for (const ref of [r.phaseRate, r.localRate, r.global]) {
        expect(ref.difference.delta).toBeCloseTo(r.brier - ref.brier, 6);
        expect(ref.difference.se).toBeGreaterThanOrEqual(0);
      }
  }
  for (const k of heads) {
    const clone = structuredClone(m);
    clone.fit.heads[k].offsets.initial.n++;
    expect(() => validateModel(clone)).toThrow();
  }
  m.support[keys[0]].upper = -1;
  expect(() => validateModel(m)).toThrow();
});
