import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import type { summarize } from "../scripts/matching-research/benchmark-immediate-fit";
import { settings } from "../scripts/matching-research/claimant-sample";
import { keys, phases } from "../scripts/matching-research/continuation-model";
import type { Outcomes } from "../scripts/matching-research/continuation-replay";
import { targets } from "../scripts/matching-research/immediate-fit";
import {
  design,
  file,
  loadModel,
  joint,
  mixture,
  product,
  byState,
  branches,
  validateModel,
  states,
} from "../scripts/matching-research/immediate-model";
import { panels } from "../scripts/matching-research/immediate-panels";
import {
  partition,
  stages,
  collect,
  type Stage,
} from "../scripts/matching-research/immediate-sample";
import {
  stateSummary,
  brier,
  loss,
} from "../scripts/matching-research/immediate-scores";
import { evidenceReason } from "../scripts/matching-research/joint-gain-model";
import { panels as previous } from "../scripts/matching-research/joint-gain-panels";
import { stages as priorStages } from "../scripts/matching-research/joint-gain-sample";
import { sum } from "../scripts/matching-research/simulate";

const no = { offer: false, meeting: false, opportunity: false },
  yes = { ...no, offer: true };
const pair = (
  before: number | null,
  after: number | null,
  original = no,
  swap = yes,
): Outcomes => ({ before, after, original, swap });
test("the four outcomes distinguish a later recovery, an immediate loss and an unresolved comparison", () => {
  for (const [before, after, state, gain, harm] of [
    [0, 0, "both", true, false],
    [1, 0, "replacementOnly", true, false],
    [null, 0, "replacementOnly", true, false],
    [0, 1, "originalOnly", false, true],
    [0, null, "originalOnly", false, true],
    [2, 1, "neither", true, false],
    [1, 1, "neither", true, false],
    [1, 2, "neither", false, true],
    [null, 1, "neither", true, false],
    [null, null, "neither", false, false],
  ] as const)
    expect(targets(pair(before, after))).toMatchObject({
      state,
      gain,
      harm,
      improved: true,
      offer: true,
      meeting: false,
    });
});
test("gains in both endpoints count once, while losing either rules out a gain", () => {
  for (let i = 0; i < 16; i++) {
    const a = { ...no, offer: !!(i & 1), meeting: !!(i & 2) },
      b = { ...no, offer: !!(i & 4), meeting: !!(i & 8) };
    const v = targets(pair(0, 0, a, b));
    expect(v.gain).toBe(v.meeting || v.offer);
    expect(v.gain).toBe(+b.offer + +b.meeting > +a.offer + +a.meeting);
    expect(v.harm).toBe((a.offer && !b.offer) || (a.meeting && !b.meeting));
  }
  expect(targets(pair(0, 0, no, { ...yes, meeting: true }))).toMatchObject({
    gain: true,
    meeting: true,
    offer: true,
  });
});
test("conditional factorization spans the simplex including zero-probability branches", () => {
  for (const a of [0, 0.1, 0.7, 1])
    for (const b of [0, 0.45, 1]) {
      const v = product(a, b),
        any = 1 - v.neither,
        difference = v.originalOnly + v.replacementOnly;
      const r = joint(
        any,
        any ? difference / any : 0,
        difference ? v.replacementOnly / difference : 0,
      );
      for (const k of states) expect(r[k]).toBeCloseTo(v[k], 12);
    }
  const correlated = joint(0.5, 0, 1);
  expect(correlated).toEqual({
    both: 0.5,
    originalOnly: 0,
    replacementOnly: 0,
    neither: 0.5,
  });
  expect(correlated).not.toEqual(product(0.5, 0.5));
});
test("conditional calibration uses realized states but a decision uses their mixture", () => {
  const f = {
    mass: joint(0.5, 0.5, 0.6),
    conditional: byState((k) => {
      const gain = k === "both" ? 0.8 : k === "replacementOnly" ? 0.2 : 0;
      return {
        improved: gain,
        offer: gain,
        meeting: 0,
        gain,
        harm: +(k === "originalOnly"),
      };
    }),
  };
  const t = { f, y: targets(pair(0, 0)), open: true };
  const v = stateSummary([t]);
  expect(v.both.gain.predicted).toBe(0.8);
  expect(v.both.gain.brier).toBeCloseTo(0.04, 10);
  expect(v.replacementOnly.gain.brier).toBeNull();
  expect(v.replacementOnly.gain.contribution).toBeCloseTo(0.03, 10);
  expect(mixture(f.mass, f.conditional).gain).toBeCloseTo(0.23, 10);
  expect(brier(t, f.mass)).toBeCloseTo(
    0.75 ** 2 + 0.1 ** 2 + 0.15 ** 2 + 0.5 ** 2,
    10,
  );
  expect(loss(t, f.mass)).toBeCloseTo(Math.log(4), 10);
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
  const { any, discordant, replacementWins } = m.fit.heads;
  expect(any.fitN).toBe(train.proposals);
  expect(discordant.fitPositive - replacementWins.fitPositive).toBe(
    train.immediate,
  );
  expect(sum(phases.map((p) => any.offsets[p].n))).toBe(calibrate.proposals);
  expect(
    sum(
      phases.map(
        (p) =>
          discordant.offsets[p].positive - replacementWins.offsets[p].positive,
      ),
    ),
  ).toBe(calibrate.immediate);
  expect(sum(states.map((k) => m.fit.partners[k].improved.fitN))).toBe(
    train.open,
  );
  expect(
    m.fit.verifyNeither.fitPositive +
      m.fit.partners.both.improved.fitPositive +
      m.fit.partners.replacementOnly.improved.fitPositive,
  ).toBe(train.gain);
  for (const k of keys)
    expect(saved.evidence.byCondition[k].evidence).toEqual(m.support[k]);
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
    const q = report.scored.qualified;
    expect(sum(keys.map((k) => report.byCondition[k].evidence.proposals))).toBe(
      q?.n ?? 0,
    );
    expect(sum(keys.map((k) => report.byCondition[k].gains))).toBe(
      q?.gains ?? 0,
    );
    expect(sum(keys.map((k) => report.byCondition[k].harms))).toBe(
      q?.harm ?? 0,
    );
    expect(all.n).toBe(c.proposals);
    for (const g of Object.values(report.scored)) {
      if (!g) continue;
      expect(sum(states.map((k) => g.byState[k].predicted))).toBeCloseTo(
        g.n,
        5,
      );
      expect(sum(states.map((k) => g.byState[k].gain.observed))).toBe(g.gains);
      expect(
        sum(states.map((k) => g.byState[k].gain.contribution)),
      ).toBeCloseTo(g.predicted, 5);
      expect(sum(states.map((k) => g.byState[k].improved.observed))).toBe(
        g.improved,
      );
      expect(g.byState.originalOnly.n).toBe(g.immediate);
      const s = g.stateScores;
      for (const x of [s.independent, s.global, s.phase]) {
        expect(x.brierDifference.delta).toBeCloseTo(s.joint.brier - x.brier, 6);
        expect(x.lossDifference.delta).toBeCloseTo(
          s.joint.logLoss - x.logLoss,
          6,
        );
      }
    }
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
      for (const ref of [r.independent, r.previous, r.global]) {
        expect(ref.difference.delta).toBeCloseTo(r.brier - ref.brier, 6);
        expect(ref.difference.se).toBeGreaterThanOrEqual(0);
      }
  }
  for (const k of branches) {
    const clone = structuredClone(m);
    clone.fit.heads[k].offsets.initial.n++;
    expect(() => validateModel(clone)).toThrow();
  }
  m.support[keys[0]].upper = -1;
  expect(() => validateModel(m)).toThrow();
});
