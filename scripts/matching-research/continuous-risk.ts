import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { featureNames, type Checkpoint } from "./continuous-history";
import {
  trajectoryHeads,
  type LossHead,
  type Scores,
} from "./continuous-impact";
import { splits, type streamSamples } from "./continuous-samples";
import {
  fitLogistic,
  fitPlatt,
  predictLogistic,
  applyPlatt,
  metrics,
} from "./multi-statistics";
import { loadSharedRisk } from "./shared-risk";
import { seed } from "./simulate";
import { followUp } from "./continuous-trial";

export type Paths = ReturnType<typeof streamSamples>;
export type Split = keyof typeof splits;
type Point = Pick<Checkpoint, "features" | "prior" | "week">;
const penalty = 4;
const fractions = { offer: 0.95, meeting: 0.95, access: 0.9, repeat: 0.75 };
const design = {
  version: 1,
  synthetic: true,
  seed,
  followUp,
  splits,
  features: featureNames,
  penalty,
  fractions,
  baseline: "firstDispatch",
  behavior: "adaptive unrestricted",
};
export const streamFile = new URL(
  "../../resources/docs/matching-research/continuous-risk.json",
  import.meta.url,
);
function byHead<T>(f: (k: LossHead) => T): Record<LossHead, T> {
  return {
    offer: f("offer"),
    meeting: f("meeting"),
    access: f("access"),
    repeat: f("repeat"),
  };
}
function checkStep(s: Point, duration: number) {
  if (
    !Number.isSafeInteger(s.week) ||
    s.week < 1 ||
    s.week >= duration ||
    !Number.isSafeInteger(s.prior) ||
    s.prior < 0 ||
    s.prior >= s.week ||
    s.features.length !== featureNames.length ||
    s.features.some((v) => !Number.isFinite(v) || v < 0 || v > 1) ||
    s.features[0] !== Math.min(1, s.week / 52) ||
    s.features[1] !== Math.min(1, duration / 52) ||
    s.features[2] !== Math.min(1, s.prior / 4) ||
    s.features[3] !== Number(s.prior > 0)
  )
    throw new Error("INVALID_PATH_STATE");
}
function validate(paths: Paths, split: Split) {
  const cfg = splits[split];
  assert.equal(paths.length, cfg.pools);
  for (const [i, p] of paths.entries()) {
    assert.equal(p.index, cfg.first + i);
    assert([26, 52].includes(p.activeWeeks));
    assert(p.loss.access <= p.loss.offer + p.loss.meeting);
    for (const k of trajectoryHeads) {
      assert(p.loss[k] === 0 || p.loss[k] === 1);
      if (!p.steps.length) assert.equal(p.loss[k], 0);
    }
    for (const [j, s] of p.steps.entries()) {
      checkStep(s, p.activeWeeks);
      assert.equal(s.prior, j);
      if (j) assert(s.week > p.steps[j - 1].week);
    }
  }
}
const examples = (paths: Paths, k: LossHead) =>
  paths.flatMap((p) =>
    p.steps.map((s) => ({
      features: s.features,
      label: !!p.loss[k],
      duration: p.activeWeeks,
      pressure: p.pressure,
    })),
  );
function fitHead(train: Paths, calibrate: Paths, k: LossHead) {
  const rows = examples(train, k),
    extra = examples(calibrate, k);
  const weights = fitLogistic(rows, penalty);
  const predictions = extra.map((r) => ({
    score: predictLogistic(weights, r.features),
    label: r.label,
    duration: r.duration,
    pressure: r.pressure,
  }));
  const platt = fitPlatt(predictions);
  // Select operating points on separate calibration teams. A common
  // threshold within a duration avoids preferential access by schedule.
  function cut(duration: number, pressureOnly = false) {
    const scores = predictions
      .filter((r) => r.duration === duration && (!pressureOnly || r.pressure))
      .map((r) => applyPlatt(platt, r.score))
      .sort((a, b) => a - b);
    assert(scores.length > 0);
    return scores[Math.ceil(scores.length * fractions[k]) - 1];
  }
  return {
    weights,
    platt,
    short: cut(26),
    long: cut(52),
    // An isolated follow-up uses the same percentile within stressed
    // calibration teams. Keep all original scores and thresholds intact.
    pressureShort: k === "repeat" ? cut(26, true) : null,
    rate: rows.filter((r) => r.label).length / rows.length,
  };
}
type Heads = Record<LossHead, ReturnType<typeof fitHead>>;
export function forecastPath(
  heads: Heads,
  duration: number,
  step: Point,
): Scores {
  checkStep(step, duration);
  return byHead((k) =>
    applyPlatt(
      heads[k].platt,
      predictLogistic(heads[k].weights, step.features),
    ),
  );
}
export function evaluatePaths(paths: Paths, heads: Heads) {
  const prior = loadSharedRisk();
  function at(ordinal: number) {
    const pools = paths.filter((p) => p.steps.length > ordinal);
    if (!pools.length) return null;
    const predictions = pools.map((p) => {
      const point = p.steps[ordinal];
      const path = forecastPath(heads, p.activeWeeks, point);
      const prefix = p.steps
        .slice(0, ordinal + 1)
        .map((s) => prior(Math.min(6, s.week), s.prior));
      return { loss: p.loss, path, prefix };
    });
    return byHead((k) => {
      const scored = predictions.map((x) => ({
        score: x.path[k],
        label: !!x.loss[k],
      }));
      const flat = metrics(scored.map((x) => ({ ...x, score: heads[k].rate })));
      const previous =
        k === "repeat"
          ? null
          : metrics(
              predictions.map((x) => ({
                score: Math.min(
                  1,
                  x.prefix.reduce((v, s) => v + s[k], 0),
                ),
                label: !!x.loss[k],
              })),
            );
      return { trajectory: metrics(scored), flat, previous };
    });
  }
  return {
    pools: paths.length,
    approvals: paths.reduce((s, p) => s + p.steps.length, 0),
    first: at(0),
    second: at(1),
  };
}

export function fitPaths(data: Record<Split, Paths>) {
  for (const k of Object.keys(splits) as Split[]) validate(data[k], k);
  const heads = byHead((k) => fitHead(data.train, data.calibrate, k));
  const test = data.validate;
  return {
    ...design,
    heads,
    train: evaluatePaths(data.train, heads),
    calibrate: evaluatePaths(data.calibrate, heads),
    validate: evaluatePaths(test, heads),
    byDuration: [26, 52].map((activeWeeks) => ({
      activeWeeks,
      ...evaluatePaths(
        test.filter((p) => p.activeWeeks === activeWeeks),
        heads,
      ),
    })),
  };
}
export function loadPaths() {
  const report: ReturnType<typeof fitPaths> = JSON.parse(
    readFileSync(streamFile, "utf8"),
  );
  for (const k of Object.keys(design) as (keyof typeof design)[])
    assert.deepEqual(report[k], design[k]);
  assert.deepEqual(
    Object.keys(report.heads).sort(),
    [...trajectoryHeads].sort(),
  );
  for (const h of Object.values(report.heads)) {
    assert.equal(h.weights.length, featureNames.length + 1);
    assert(
      h.weights.every(Number.isFinite) &&
        [h.short, h.long, h.rate].every(
          (x) => Number.isFinite(x) && x >= 0 && x <= 1,
        ),
    );
    applyPlatt(h.platt, 0.5);
  }
  const cut = report.heads.repeat.pressureShort;
  assert(cut !== null && Number.isFinite(cut) && cut >= 0 && cut <= 1);
  return report.heads;
}
export function pathGate(
  heads: Heads,
  duration: number,
  mode: "full" | "noRepeat" | "pressure",
) {
  if (![26, 52].includes(duration)) throw new Error("UNSUPPORTED_DURATION");
  return (c: Checkpoint) => {
    const risk = forecastPath(heads, duration, c);
    if (
      mode === "pressure" &&
      (duration !== 26 || c.features[featureNames.indexOf("pressure")] !== 1)
    )
      throw new Error("INVALID_PRESSURE_DESIGN");
    return trajectoryHeads.every((k) => {
      if (mode === "noRepeat" && k === "repeat") return true;
      if (mode === "pressure" && k === "repeat") {
        const cut = heads.repeat.pressureShort;
        assert(cut !== null);
        return risk[k] <= cut;
      }
      return risk[k] <= (duration === 26 ? heads[k].short : heads[k].long);
    });
  };
}
