import assert from "node:assert/strict";
import {
  fitLogistic,
  fitPlatt,
  metrics,
  predictLogistic,
} from "./multi-statistics";
import {
  burdens,
  modelDesign,
  percentiles,
  predict,
  region,
  regions,
  shift,
  validateModel,
  type Limits,
  type Models,
  type Offsets,
  type Scores,
} from "./proposal-model";
import {
  designFor,
  outcomes,
  stages,
  type Example,
  type Outcome,
  type Stage,
} from "./proposal-pairs";
import { names, validateInputs } from "./proposal-state";
import { teamSize } from "./shared-types";
import { sum } from "./simulate";

export function verify(stage: Stage, rows: Example[]) {
  const { first, pools } = stages[stage];
  const selection =
    stage === "select" || stage === "audit" || stage === "confirm";
  const sets = new Set<string>(),
    teams = new Set<number>(),
    menus = new Map<string, { claim: number; selected: number }>();
  for (const r of rows) {
    const d = designFor(r.first);
    assert(r.first >= first && r.first + teamSize <= first + pools);
    assert(Number.isSafeInteger(r.pool) && r.pool >= 0 && r.pool < teamSize);
    assert(
      Number.isSafeInteger(r.week) && r.week > 0 && r.week < d.activeWeeks,
    );
    assert(
      Number.isSafeInteger(r.claim) &&
        Number.isSafeInteger(r.partner) &&
        r.claim >= 0 &&
        r.partner >= 0 &&
        r.claim !== r.partner,
    );
    validateInputs(r.x);
    for (const [k, v] of [
      ["pressure", +d.pressure],
      ["busy", +d.busy],
      ["week", r.week / 52],
      ["annual", +(d.activeWeeks === 52)],
      ["paced", +d.paced],
    ] as const)
      assert.equal(r.x[names.indexOf(k)], v);
    assert(outcomes.every((k) => typeof r.y[k] === "boolean"));
    assert.equal(r.y.approved, r.status === "approved");
    if (!r.x[names.indexOf("affordable")]) assert.equal(r.status, "workload");
    assert.equal(r.y.pairGain, r.pairDelta > 0);
    assert.equal(r.y.pairLoss, r.pairDelta < 0);
    assert.equal(r.y.recoveryGain, r.recoveryDelta > 0);
    assert.equal(r.y.recoveryLoss, r.recoveryDelta < 0);
    assert(!(r.y.laterLoss && r.y.laterGain));
    const key = [r.first, r.pool, r.week].join("/"),
      option = `${key}/${r.partner}`;
    assert(!sets.has(option));
    sets.add(option);
    const m = menus.get(key) ?? { claim: r.claim, selected: 0 };
    assert.equal(m.claim, r.claim);
    m.selected += Number(r.chosen);
    menus.set(key, m);
    if (selection) assert(r.chosen && r.allow);
    teams.add(r.first);
  }
  if (!selection) assert.equal(teams.size, pools / teamSize);
  for (const m of menus.values()) assert.equal(m.selected, 1);
}

function frequencies(rows: Example[]) {
  return Object.fromEntries(
    outcomes.map((k) => [k, rows.filter((r) => r.y[k]).length]),
  ) as Scores;
}
export function sizes(rows: Example[]) {
  const decisions = rows.filter((r) => r.chosen);
  return {
    proposals: rows.length,
    decisions: decisions.length,
    alternatives: rows.length - decisions.length,
    rejected: decisions.filter((r) => !r.allow).length,
    submitted: decisions.filter((r) => r.allow).length,
    events: frequencies(rows),
    dispositions: Object.fromEntries(
      (
        [
          "approved",
          "decline",
          "silent",
          "late",
          "stale",
          "unreviewed",
          "workload",
        ] as const
      ).map((status) => {
        const group = rows.filter((r) => r.status === status);
        return [status, { count: group.length, events: frequencies(group) }];
      }),
    ),
  };
}
function learn(train: Example[], calibrate: Example[], k: Outcome) {
  const points = train.map((r) => ({ label: r.y[k], features: r.x }));
  const weights = fitLogistic(points, modelDesign.penalty);
  const platt = fitPlatt(
    calibrate.map((r) => ({
      score: predictLogistic(weights, r.x),
      label: r.y[k],
    })),
  );
  return {
    weights,
    platt,
    rate: points.filter((r) => r.label).length / points.length,
  };
}
function thresholds(rows: Example[], models: Models) {
  const risks = rows
    .filter((r) => r.allow && r.x[names.indexOf("affordable")])
    .map((r) => burdens(predict(r.x, models)));
  assert(risks.length > 0);
  return Object.fromEntries(
    (Object.keys(percentiles) as (keyof Limits)[]).map((k) => {
      const values = risks.map((p) => p[k]).sort((a, b) => a - b);
      return [k, values[Math.ceil(values.length * percentiles[k]) - 1]];
    }),
  ) as Limits;
}
// One claim can be affected in several alternative histories. Count the
// distinct teams and concentration of positive comparisons separately.
export function concentration(rows: Example[], key: Outcome) {
  const groups = new Map<number, number>();
  for (const r of rows)
    if (r.y[key]) groups.set(r.first, (groups.get(r.first) ?? 0) + 1);
  const counts = [...groups.values()].sort((a, b) => b - a);
  return {
    teams: groups.size,
    largest: counts[0] ?? 0,
    topFour: sum(counts.slice(0, 4)),
  };
}
export function evaluate(rows: Example[], models: Models, offsets?: Offsets) {
  assert(rows.length);
  const scored = rows.map((r) => ({
    r,
    before: predict(r.x, models),
    after: predict(r.x, models, offsets),
  }));
  const quality = Object.fromEntries(
    outcomes.map((k) => {
      const score = (f: (p: (typeof scored)[number]) => number) =>
        metrics(scored.map((p) => ({ score: f(p), label: p.r.y[k] })));
      return [
        k,
        {
          concentration: concentration(rows, k),
          model: score((p) => p.after[k]),
          flat: score(() => models[k].rate),
          ...(offsets ? { prior: score((p) => p.before[k]) } : {}),
          ...(k === "futureAccess" || k === "futureRepeat"
            ? {
                approvalProduct: score(
                  (p) =>
                    p.after.approved *
                    (k === "futureAccess" ? p.r.oldAccess : p.r.oldRepeat),
                ),
              }
            : {}),
        },
      ];
    }),
  );
  const diagnostic = (subset: typeof scored) => {
    if (!subset.length) return;
    const score = (k: Outcome) =>
      metrics(subset.map((p) => ({ label: p.r.y[k], score: p.after[k] })));
    return {
      futureAccess: score("futureAccess"),
      futureRepeat: score("futureRepeat"),
      otherAccess: score("otherAccess"),
      pairLoss: score("pairLoss"),
      recoveryLoss: score("recoveryLoss"),
    };
  };
  const approved = scored.filter((p) => p.r.y.approved);
  return {
    ...sizes(rows),
    quality,
    submittedQuality: diagnostic(scored.filter((p) => p.r.chosen && p.r.allow)),
    notApproved: diagnostic(scored.filter((p) => !p.r.y.approved)),
    approvedOnlyLegacy: approved.length
      ? {
          futureAccess: metrics(
            approved.map((p) => ({
              score: p.r.oldAccess,
              label: p.r.y.futureAccess,
            })),
          ),
          futureRepeat: metrics(
            approved.map((p) => ({
              score: p.r.oldRepeat,
              label: p.r.y.futureRepeat,
            })),
          ),
        }
      : null,
    byRegime: Object.fromEntries(
      regions.map((g) => [
        g,
        diagnostic(scored.filter((p) => region(p.r.x) === g)),
      ]),
    ),
    pairChange: sum(rows.map((r) => r.pairDelta)),
    recoveryChange: sum(rows.map((r) => r.recoveryDelta)),
  };
}

export function fit(
  train: Example[],
  calibrate: Example[],
  validate: Example[],
) {
  verify("train", train);
  verify("calibrate", calibrate);
  verify("validate", validate);
  const models = Object.fromEntries(
    outcomes.map((k) => [k, learn(train, calibrate, k)]),
  ) as Models;
  const limits = Object.fromEntries(
    regions.map((g) => [
      g,
      thresholds(
        calibrate.filter((r) => region(r.x) === g),
        models,
      ),
    ]),
  ) as Record<(typeof regions)[number], Limits>;
  validateModel({ models, limits });
  return {
    design: modelDesign,
    models,
    limits,
    training: sizes(train),
    calibration: sizes(calibrate),
    validation: evaluate(validate, models),
  };
}

// Intercept-only logistic recalibration on disjoint, selected proposals.
// Shrink corrections toward zero for sparse labels. Never fit on the audit.
export function offset(scores: number[], hits: number) {
  if (
    !scores.length ||
    !Number.isSafeInteger(hits) ||
    hits < 0 ||
    hits > scores.length
  )
    throw new Error("INVALID_CALIBRATION");
  let lo = -1.5,
    hi = 1.5;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    let gradient = modelDesign.offsetPenalty * mid - hits;
    for (const p of scores) gradient += shift(p, mid);
    if (gradient > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}
export function recalibrate(rows: Example[], models: Models) {
  verify("select", rows);
  return Object.fromEntries(
    regions.map((g) => {
      const selected = rows.filter((r) => region(r.x) === g);
      const scores = selected.map((r) => predict(r.x, models));
      const hits = frequencies(selected);
      return [
        g,
        Object.fromEntries(
          outcomes.map((k) => [
            k,
            offset(
              scores.map((p) => p[k]),
              hits[k],
            ),
          ]),
        ),
      ];
    }),
  ) as Offsets;
}
