import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { summarize } from "../scripts/matching-research/benchmark-selective-fit";
import { horizons } from "../scripts/matching-research/claimant-model";
import { settings } from "../scripts/matching-research/claimant-sample";
import {
  cells,
  effect,
  type Cell,
} from "../scripts/matching-research/paired-model";
import { panels as previous } from "../scripts/matching-research/paired-panels";
import { lostNow, support } from "../scripts/matching-research/selective-fit";
import {
  design,
  file,
  loadModel,
  reason,
  upperBound,
  validateModel,
  type Forecast,
} from "../scripts/matching-research/selective-model";
import { panels } from "../scripts/matching-research/selective-panels";
import {
  collect,
  partition,
  stages,
  type Stage,
} from "../scripts/matching-research/selective-sample";

test("the immediate event is losing this week's offer even if the same claim recovers next week", () => {
  const f = (before: number | null, after: number | null) =>
    lostNow({
      before,
      after,
      team: 1,
      x: [],
      cell: "singleFlex",
      marginal: { now: 0, next: 0, four: 0, end: 0 },
    });
  expect(f(0, null)).toBe(true);
  expect(f(0, 1)).toBe(true);
  expect(f(0, 0)).toBe(false);
  expect(f(1, null)).toBe(false);
  expect(f(null, 0)).toBe(false);
  expect(f(null, null)).toBe(false);
  expect(() => f(0, -1)).toThrow();
});
test("the one-sided binomial limit inverts the team-level loss count without a normal approximation", () => {
  expect(upperBound(0, 0)).toBe(1);
  expect(upperBound(1, 1)).toBe(1);
  expect(upperBound(30, 0)).toBeCloseTo(1 - 0.05 ** (1 / 30), 13);
  const p = upperBound(50, 1);
  expect((1 - p) ** 50 + 50 * p * (1 - p) ** 49).toBeCloseTo(0.05, 12);
  expect(upperBound(30, 1)).toBeGreaterThan(0.1);
  expect(upperBound(5000, 2600)).toBeGreaterThan(0.52);
  for (const [n, k] of [
    [1, 2],
    [0, -1],
    [-1, 0],
    [1.1, 1],
    [NaN, 0],
    [2, 1.5],
  ])
    expect(() => upperBound(n, k)).toThrow();
});
const observations = (n: number, cell: Cell = "singleFlex") =>
  Array.from({ length: n }, (_, team) => ({ team, cell, lost: false }));
test("repeated nominations cannot manufacture independent evidence or borrow it from a different schedule", () => {
  const many = observations(40).map((r) => ({ ...r, team: 1 }));
  const e = support([
    ...many,
    ...observations(30, "flexSingle"),
    { ...many[0], lost: true },
    { ...many[1], lost: true },
  ]);
  expect(e.singleFlex).toMatchObject({
    teams: 1,
    lossTeams: 1,
    losses: 2,
    nominations: 42,
    upper: 1,
  });
  expect(e.flexSingle.teams).toBe(30);
  expect(e.singleSingle.teams).toBe(0);
  expect(e.singleSingle.upper).toBe(1);
});
test("net recovery, direct risk, sample size and the loss bound are independent vetoes", () => {
  const good = effect(0.2, 0.6);
  const f: Forecast = {
    scores: { now: good, next: good, four: good, end: good },
    cell: "singleFlex",
    risk: design.pointLimit,
  };
  const few = support(observations(29)),
    enough = support(observations(30));
  const high = support([
    ...observations(30),
    { team: 1, cell: "singleFlex", lost: true },
  ]);
  expect(reason("selective", f, enough)).toBe("accept");
  expect(reason("selective", f, few)).toBe("sparse");
  expect(reason("selective", f, high)).toBe("uncertain");
  expect(reason("lossCap", f, high)).toBe("accept");
  expect(reason("selective", { ...f, cell: "singleSingle" }, enough)).toBe(
    "sparse",
  );
  for (const risk of [design.pointLimit + 1e-10, NaN, Infinity, -1]) {
    expect(reason("selective", { ...f, risk }, enough)).toBe("risk");
  }
  expect(reason("selectedNet", { ...f, risk: 0.9 }, few)).toBe("accept");
  for (const h of horizons) {
    const decline = {
      ...f,
      scores: { ...f.scores, [h]: effect(0.1, 0.5 - 1e-8) },
    };
    expect(reason("nominee", decline, enough)).toBe("accept");
    expect(reason("selective", decline, enough)).toBe("decline");
  }
});
test("no teams overlap across past policies, training, calibration, risk evidence, validation and the benchmark", () => {
  let end = Math.max(...Object.values(previous).map((d) => d.first + d.pools));
  for (const k of Object.keys(stages) as Stage[]) {
    const { first, size } = stages[k];
    expect(first).toBeGreaterThanOrEqual(end);
    end = first + size * settings.length;
    for (const [i, s] of settings.entries())
      expect(partition(k, first + i * size)).toBe(s);
    expect(() => partition(k, end)).toThrow();
    expect(() => collect(k, first + 1, 4)).toThrow();
    expect(() => collect(k, first, 5)).toThrow();
  }
  for (const d of Object.values(panels)) {
    expect(d.first).toBeGreaterThanOrEqual(end);
    end = d.first + d.pools;
  }
  expect(() =>
    summarize({
      train: [],
      calibrate: [],
      evidence: [],
      extension: [],
      validate: [],
    }),
  ).toThrow();
});
test("the frozen calibration, evidence and independent validation reconcile and reject corrupt artifacts", () => {
  const model = loadModel();
  const data: ReturnType<typeof summarize> = JSON.parse(
    readFileSync(file, "utf8"),
  );
  expect(data.model).toEqual(model);
  expect(data.design).toEqual(design);
  for (const c of Object.values(data.counts)) {
    expect(c.teams * 4).toBe(c.pools);
    expect(c.comparable).toBeGreaterThan(c.nominated);
    expect(c.nominated).toBeGreaterThanOrEqual(c.selected);
    expect(c.selected).toBe(
      Object.values(c.bySchedule).reduce((n, v) => n + v, 0),
    );
  }
  const additional = cells.map(
    (c) => model.support[c].nominations - data.initialSupport[c].nominations,
  );
  expect(additional.reduce((a, b) => a + b, 0)).toBe(
    data.counts.extension.selected,
  );
  for (const c of cells) {
    expect(model.support[c].teams).toBeGreaterThanOrEqual(
      data.initialSupport[c].teams,
    );
    expect(model.support[c].lossTeams).toBeGreaterThanOrEqual(
      data.initialSupport[c].lossTeams,
    );
  }
  const counts = data.counts.calibrate;
  const heads = cells.map((c) => model.immediate.offsets[c]);
  expect(heads.reduce((n, g) => n + g.positive, 0)).toBe(
    counts.immediateLosses,
  );
  expect(heads.reduce((n, g) => n + g.n, 0)).toBe(counts.selected);
  const v = data.validation;
  assert(v.all);
  expect(v.all.n).toBe(data.counts.validate.selected);
  expect(v.all.recovery.now.losses).toBe(data.counts.validate.immediateLosses);
  expect(v.all.observedLoss).toBeCloseTo(
    v.all.recovery.now.losses / v.all.n,
    5,
  );
  expect(v.all.direct.predicted - v.all.observedLoss).toBeCloseTo(
    v.all.direct.bias.mean,
    5,
  );
  expect(v.all.direct.brier - v.all.paired.brier).toBeCloseTo(
    v.all.changeVsPaired.mean,
    5,
  );
  expect(v.all.changeVsPaired.se).toBeGreaterThan(0);
  const n = (x: typeof v.all | null) => x?.n ?? 0;
  expect(n(v.accepted) + n(v.sparse) + n(v.uncertain)).toBe(n(v.qualified));
  expect(n(v.qualified) + n(v.high) + n(v.declined)).toBe(n(v.all));
  const bad = structuredClone(model);
  bad.support.singleFlex.upper = -1;
  expect(() => validateModel(bad)).toThrow();
  const other = structuredClone(model);
  other.immediate.weights[0] = NaN;
  expect(() => validateModel(other)).toThrow();
});

test("staffing and scenario splits reconcile without adding validation teams to the evidence", () => {
  const data: ReturnType<typeof summarize> = JSON.parse(
    readFileSync(file, "utf8"),
  );
  const { evidence, validation } = data.diagnostic;
  for (const d of [evidence, validation]) {
    expect(Object.keys(d.bySetting)).toEqual(settings);
    for (const cell of cells) {
      for (const key of [
        "teams",
        "lossTeams",
        "nominations",
        "losses",
      ] as const) {
        const total = Object.values(d.bySetting).reduce(
          (n, group) => n + group[cell][key],
          0,
        );
        expect(total).toBe(d.allowance[cell][key] + d.noAllowance[cell][key]);
        if (d === evidence) expect(total).toBe(data.model.support[cell][key]);
      }
      for (const g of [
        d.allowance,
        d.noAllowance,
        ...Object.values(d.bySetting),
      ]) {
        const e = g[cell];
        expect(e.upper).toBe(upperBound(e.teams, e.lossTeams));
      }
    }
  }
  const rows = cells.flatMap((c) => [
    validation.allowance[c],
    validation.noAllowance[c],
  ]);
  expect(rows.reduce((n, e) => n + e.nominations, 0)).toBe(
    data.validation.qualified?.n ?? 0,
  );
  expect(rows.reduce((n, e) => n + e.losses, 0)).toBe(
    data.validation.qualified?.recovery.now.losses ?? 0,
  );
});
