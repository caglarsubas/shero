import assert from "node:assert/strict";
import {
  fitLogistic,
  fitPlatt,
  metrics,
  predictLogistic,
  type Observation,
} from "./multi-statistics";
import {
  design,
  checkState,
  eligibleForAccess,
  eligibleForGain,
  estimate,
  outcomes,
  probability,
  stratum,
  width,
  type Models,
  type Outcome,
  type Forecast,
  type Thresholds,
} from "./counterfactual-model";
import {
  splits,
  sampleDesign,
  type Example,
  type Split,
} from "./counterfactual-pairs";
import { teamSize } from "./shared-types";
import { sum } from "./simulate";

export type Samples = Record<Split, Example[]>;
function check(rows: Example[], split: Split) {
  const { first, pools } = splits[split];
  const seen = new Set<string>();
  for (const r of rows) {
    const { index, state, labels } = r;
    assert(
      Number.isSafeInteger(index) && index >= first && index < first + pools,
    );
    const d = sampleDesign(index - (index % teamSize)),
      key = `${index}/${state.week}`;
    assert(!seen.has(key));
    seen.add(key);
    checkState(state);
    assert.equal(state.common[0], +d.pressure);
    assert.equal(state.common[1], +d.busy);
    assert.equal(state.common[4], +(d.activeWeeks === 52));
    assert.equal(labels.length, state.members.length);
    for (const l of labels) {
      assert.equal(l.added, l.withRepeat && !l.withoutRepeat);
      assert.equal(l.prevented, l.withoutRepeat && !l.withRepeat);
      assert(
        !(l.lostMeeting && l.gainedMeeting) && !(l.lostOffer && l.gainedOffer),
      );
    }
  }
}
function observations(rows: Example[], k: Outcome) {
  const samples: Observation[] = [];
  for (const { state, labels, future } of rows) {
    if (k === "futureRepeat" || k === "futureAccess") {
      samples.push({
        features: state.common,
        label:
          k === "futureRepeat"
            ? future.added > 0
            : future.lostOffer + future.lostMeeting > 0,
      });
      continue;
    }
    for (const [i, m] of state.members.entries()) {
      if (k === "access" && !eligibleForAccess(m)) continue;
      if (k === "benefit" && !eligibleForGain(m)) continue;
      const y = labels[i];
      const label =
        k === "access"
          ? y.lostMeeting || y.lostOffer
          : k === "benefit"
            ? y.gainedMeeting
            : k === "both"
              ? y.withRepeat && y.withoutRepeat
              : y[k];
      samples.push({ features: state.common.concat(m.features), label });
    }
  }
  return samples;
}
function learn(data: Samples, k: Outcome) {
  const train = observations(data.train, k),
    cal = observations(data.calibrate, k);
  const weights = fitLogistic(train, design.penalty);
  assert.equal(weights.length, width(k) + 1);
  const calibration = fitPlatt(
    cal.map((x) => ({
      score: predictLogistic(weights, x.features),
      label: x.label,
    })),
  );
  const rate = train.filter((r) => r.label).length / train.length;
  return { weights, calibration, rate };
}
export function risks(p: Forecast) {
  return {
    member: Math.max(...p.members.map((m) => m.added)),
    access: Math.max(...p.members.map((m) => m.access)),
    future: p.futureAccess,
    futureRepeat: p.futureRepeat,
    benefit: Math.max(...p.members.map((m) => m.benefit)),
  };
}
export const cuts = {
  member: 0.9,
  access: 0.92,
  future: 0.88,
  futureRepeat: 0.75,
  benefit: 0.75,
};
function limits(rows: Example[], models: Models) {
  const values = rows.map((r) => risks(estimate(models, r.state)));
  function quantile(k: keyof typeof cuts) {
    const x = values
      .map((v) => v[k])
      .filter((v) => k !== "benefit" || v > 0)
      .sort((a, b) => a - b);
    assert(x.length > 0);
    return x[Math.ceil(cuts[k] * x.length) - 1];
  }
  return {
    member: quantile("member"),
    access: quantile("access"),
    future: quantile("future"),
    futureRepeat: quantile("futureRepeat"),
    benefit: quantile("benefit"),
  };
}
function sizes(rows: Example[]) {
  return {
    approvals: rows.length,
    affectedPools: new Set(rows.map((r) => r.index)).size,
    memberDecisions: sum(rows.map((r) => r.labels.length)),
  };
}
export function evaluate(rows: Example[], models: Models) {
  const quality = Object.fromEntries(
    outcomes.map((k) => {
      const examples = observations(rows, k);
      const model = models[k];
      const calibrated = metrics(
        examples.map((r) => ({
          score: probability(model, r.features),
          label: r.label,
        })),
      );
      const flat = metrics(
        examples.map((r) => ({ score: model.rate, label: r.label })),
      );
      return [k, { calibrated, flat }];
    }),
  );
  const withAction = [],
    withoutAction = [];
  let hits = 0,
    expectedByChance = 0,
    repeats = 0,
    delta = 0,
    total = 0;
  const totals = (name: "future" | "otherPools") =>
    Object.fromEntries(
      Object.keys(rows[0][name]).map((k) => [
        k,
        sum(rows.map((r) => r[name][k as keyof Example["future"]])),
      ]),
    );
  for (const row of rows) {
    const prediction = estimate(models, row.state);
    const top = Math.max(...prediction.members.map((r) => r.added));
    const tied = prediction.members.filter((r) => r.added === top).length;
    for (const [i, m] of prediction.members.entries()) {
      const y = row.labels[i];
      withAction.push({ label: y.withRepeat, score: m.withRequest });
      withoutAction.push({ label: y.withoutRepeat, score: m.withoutRequest });
      if (y.added) {
        repeats++;
        if (m.added === top) hits += 1 / tied;
        expectedByChance += 1 / prediction.members.length;
      }
      total += Number(y.added) - Number(y.prevented);
      delta += m.change;
    }
  }
  return {
    ...sizes(rows),
    quality,
    withRequest: metrics(withAction),
    withoutRequest: metrics(withoutAction),
    paired: {
      introduced: repeats,
      prevented: repeats - total,
      net: total,
      predictedNet: delta,
      topHits: hits,
      randomHits: expectedByChance,
    },
    future: totals("future"),
    otherPools: totals("otherPools"),
  };
}
export function fitCounterfactual(data: Samples) {
  for (const s of Object.keys(splits) as Split[]) check(data[s], s);
  const models = Object.fromEntries(
    outcomes.map((k) => [k, learn(data, k)]),
  ) as Models;
  const subset = (s: Split, g: keyof Thresholds) =>
    data[s].filter((r) => stratum(r.state) === g);
  const thresholds: Thresholds = {
    standard: limits(subset("calibrate", "standard"), models),
    pressure: limits(subset("calibrate", "pressure"), models),
    annual: limits(subset("calibrate", "annual"), models),
  };
  return {
    design,
    splits,
    models,
    cuts,
    thresholds,
    training: sizes(data.train),
    calibration: sizes(data.calibrate),
    validation: evaluate(data.validate, models),
    byStratum: Object.fromEntries(
      (Object.keys(thresholds) as (keyof Thresholds)[]).map((g) => [
        g,
        evaluate(subset("validate", g), models),
      ]),
    ),
  };
}
