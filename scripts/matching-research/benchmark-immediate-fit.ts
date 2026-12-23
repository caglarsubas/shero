import assert from "node:assert/strict";
import { decisionRows, sampleDecisions } from "./benchmark-continuation-fit";
import { settings } from "./claimant-sample";
import type { Row } from "./continuation-fit";
import { phase, possible } from "./continuation-model";
import { individualNames } from "./counterfactual-state";
import { panels } from "./joint-gain-panels";
import type { Block } from "./continuation-sample";
import { outcomes, evidence } from "./joint-gain-fit";
import {
  context,
  reason,
  reasons,
  evidenceReason,
  decide as earlier,
  loadModel as previous,
} from "./joint-gain-model";
import { train, withEvidence, targets } from "./immediate-fit";
import {
  design,
  byState,
  forecast,
  validateModel,
  type Model,
  type Mass,
} from "./immediate-model";
import { brier, loss, round, stateSummary } from "./immediate-scores";
import { partition, stages, paced, type Stage } from "./immediate-sample";
import { sum } from "./simulate";
export function data(k: Stage, blocks: Block[]) {
  const { rows, counts } = decisionRows(
    blocks,
    stages[k],
    paced,
    (first) => panels[partition(k, first)],
  );
  const prior = previous();
  for (const r of rows) {
    const d = panels[partition(k, r.team)],
      pace = paced(r.team);
    assert.equal(r.key, context(r, d, pace));
    assert.equal(
      earlier("jointGain", prior, d, pace, r).reason === "accept",
      r.accepted,
    );
  }
  const y = rows.map(outcomes);
  return {
    rows,
    counts: {
      ...counts,
      open: rows.filter((r) => possible(r, "meeting")).length,
      gain: y.filter((t) => t.gain).length,
      delay: y.filter((t) => t.delay).length,
      harm: y.filter((t) => t.harm).length,
      immediate: y.filter((t) => t.immediate).length,
      bothUnresolved: y.filter((t) => t.unresolved).length,
    },
  };
}

export function assess(model: Model, rows: Row[]) {
  const prior = previous();
  const cases = rows.map((r) => {
    const f = forecast(model.fit, r, r.key),
      global = forecast(model.fit, r, r.key, "global"),
      independent = forecast(model.fit, r, r.key, "independent"),
      open = possible(r, "meeting");
    const counts = model.fit.rates[phase(r)],
      n = sum(Object.values(counts));
    const baseline = byState((k) => (counts[k] + 0.5) / (n + 2));
    const d =
      design.conditions[settings.findIndex((k) => r.key.startsWith(`${k}/`))];
    const old = earlier("jointGain", prior, d, r.key.includes("/paced/"), r);
    const action = reason("jointGain", f, open, model.support[r.key]);
    return {
      r,
      f,
      global,
      open,
      action,
      y: targets(r),
      independent,
      baseline,
      old: old.f,
    };
  });
  type Decision = (typeof cases)[number];
  function stats(rs: Decision[]) {
    const n = rs.length;
    if (!n) return null;
    const total = (fn: (r: Decision) => number) => sum(rs.map(fn));
    const mean = (fn: (r: Decision) => number) => round(total(fn) / n);
    const teams = new Set(rs.map((r) => r.r.team)).size;
    function paired(fn: (r: Decision) => number) {
      const delta = total(fn) / n;
      const errors = new Map<number, number>();
      for (const t of rs)
        errors.set(t.r.team, (errors.get(t.r.team) ?? 0) + fn(t) - delta);
      return {
        delta: round(delta),
        se:
          teams < 2
            ? null
            : round(
                Math.sqrt(
                  (teams / (teams - 1)) *
                    sum([...errors.values()].map((e) => e * e)),
                ) / n,
              ),
      };
    }
    const gain = (t: Decision, p: number) => (p - Number(t.y.gain)) ** 2;
    const comparison = (fn: (t: Decision) => number) => ({
      predicted: round(total(fn)),
      brier: mean((t) => gain(t, fn(t))),
      difference: paired((t) => gain(t, t.f.gain) - gain(t, fn(t))),
    });
    const distribution = (fn: (t: Decision) => Mass) => ({
      brier: mean((t) => brier(t, fn(t))),
      logLoss: mean((t) => loss(t, fn(t))),
      brierDifference: paired((t) => brier(t, t.f.mass) - brier(t, fn(t))),
      lossDifference: paired((t) => loss(t, t.f.mass) - loss(t, fn(t))),
    });
    return {
      n,
      teams,
      open: total((t) => +t.open),
      improved: total((t) => +t.y.improved),
      unverified: total((t) => +(t.y.improved && t.y.unresolved)),
      gains: total((t) => +t.y.gain),
      recoveryOnGain: {
        thisWeek: total((t) => +(t.y.gain && t.r.after === 0)),
        sameWeek: total((t) => +(t.y.gain && t.r.before === t.r.after)),
        earlier: total(
          (t) =>
            +(
              t.y.gain &&
              t.r.before !== null &&
              t.r.after !== null &&
              t.r.after < t.r.before
            ),
        ),
        firstUnresolved: total((t) => +(t.y.gain && t.r.before === null)),
      },
      predicted: round(total((t) => t.f.gain)),
      brier: mean((t) => gain(t, t.f.gain)),
      global: comparison((t) => t.global.gain),
      independent: comparison((t) => t.independent.gain),
      previous: comparison((t) => t.old.gain),
      stateScores: {
        joint: distribution((t) => t.f.mass),
        independent: distribution((t) => t.independent.mass),
        phase: distribution((t) => t.baseline),
        global: distribution((t) => t.global.mass),
      },
      byState: stateSummary(rs),
      forecastImproved: round(total((t) => t.f.improved)),
      improvedBrier: mean((t) => (t.f.improved - Number(t.y.improved)) ** 2),
      previousHarmBrier: mean((t) => (t.old.harm - Number(t.y.harm)) ** 2),
      harmDifference: paired(
        (t) =>
          (t.f.harm - Number(t.y.harm)) ** 2 -
          (t.old.harm - Number(t.y.harm)) ** 2,
      ),
      delay: total((t) => +t.y.delay),
      harm: total((t) => +t.y.harm),
      forecastHarm: round(total((t) => t.f.harm)),
      harmBrier: mean((t) => (t.f.harm - Number(t.y.harm)) ** 2),
      immediate: total((t) => +t.y.immediate),
      forecastImmediate: round(total((t) => t.f.immediate)),
      immediateBrier: mean((t) => (t.f.immediate - Number(t.y.immediate)) ** 2),
      previousImmediateBrier: mean(
        (t) => (t.old.immediate - Number(t.y.immediate)) ** 2,
      ),
      vsPrevious: paired(
        (t) =>
          (t.f.immediate - Number(t.y.immediate)) ** 2 -
          (t.old.immediate - Number(t.y.immediate)) ** 2,
      ),
      reasons: Object.fromEntries(
        reasons.map((k) => [k, total((t) => +(t.action === k))]),
      ),
    };
  }
  const groups: Record<string, (t: Decision) => boolean> = {
    all: () => true,
    open: (t) => t.open,
    initial: (t) => !t.r.history.team,
    after: (t) => !!t.r.history.team,
    afterOpen: (t) => !!t.r.history.team && t.open,
    samePool: (t) => !!t.r.history.pool,
    sameClaim: (t) => !!t.r.history.claim,
    limitedClaim: (t) => t.r.pair.cell.startsWith("single"),
    limitedReplacement: (t) => t.r.pair.cell.endsWith("Single"),
    laterReplacement: (t) => !!t.r.partner[individualNames.indexOf("later")],
    laterSingle: (t) =>
      !!t.r.partner[individualNames.indexOf("later")] &&
      t.r.pair.cell.endsWith("Single"),
    predictedGain: (t) => t.open && t.f.gain >= design.minGain,
    bounded: (t) => reason("bounded", t.f, t.open) === "accept",
    qualified: (t) => reason("estimates", t.f, t.open) === "accept",
    approved: (t) => t.action === "accept",
  };
  for (const k of settings) groups[k] = (t) => t.r.key.startsWith(`${k}/`);
  const scored = Object.fromEntries(
    Object.entries(groups).map(([g, test]) => [g, stats(cases.filter(test))]),
  );
  // Bins are fixed before evaluating this cohort. Closed windows are
  // separated so structural zeros cannot create apparent discrimination.
  const bounds = [0, 0.01, 0.025, 0.05, 0.1, 1];
  const calibration = bounds.slice(1).map((upper, i) => {
    const lower = bounds[i];
    const bin = cases.filter(
      (t) => t.open && t.f.gain >= lower && (upper === 1 || t.f.gain < upper),
    );
    return {
      lower,
      upper,
      n: bin.length,
      predicted: round(sum(bin.map((x) => x.f.gain))),
      gains: bin.filter((x) => x.y.gain).length,
      harm: bin.filter((x) => x.y.harm).length,
    };
  });
  // Retrospective diagnostic of the immediate-loss screen. Neither the
  // fitted probabilities nor approval thresholds use these slices.
  const limits = [0, design.maxImmediate, 0.1, 0.15, 1];
  const byImmediateRisk = limits.slice(1).map((upper, i) => {
    const lower = limits[i];
    const bin = cases.filter(
      (t) =>
        t.open && (i === 0 || t.f.immediate > lower) && t.f.immediate <= upper,
    );
    return {
      lower,
      upper,
      n: bin.length,
      forecastGains: round(sum(bin.map((t) => t.f.gain))),
      gains: bin.filter((t) => t.y.gain).length,
      forecastImmediate: round(sum(bin.map((t) => t.f.immediate))),
      immediate: bin.filter((t) => t.y.immediate).length,
    };
  });
  // Compare the same frozen point screen in each cohort. In particular,
  // never merge held-out observations into the policy's evidence table.
  const qualified = cases.filter(groups.qualified);
  const byCondition = Object.fromEntries(
    Object.keys(model.support).map((k) => {
      const rs = qualified.filter((t) => t.r.key === k);
      return [
        k,
        {
          evidence: evidence(rs.map((t) => ({ team: t.r.team, ...t.y }))),
          gains: rs.filter((t) => t.y.gain).length,
          harms: rs.filter((t) => t.y.harm).length,
          predicted: round(sum(rs.map((t) => t.f.gain))),
          forecastHarm: round(sum(rs.map((t) => t.f.harm))),
        },
      ];
    }),
  );
  return { scored, calibration, byImmediateRisk, byCondition };
}
export function build(
  blocks: Pick<Record<Stage, Block[]>, "train" | "calibrate" | "evidence">,
) {
  const t = data("train", blocks.train),
    c = data("calibrate", blocks.calibrate),
    e = data("evidence", blocks.evidence);
  const fit = train(t.rows, c.rows);
  const model = withEvidence(fit, e.rows);
  validateModel(model);
  return { model, t, c, e };
}
export function summarize(blocks: Record<Stage, Block[]>) {
  const { model, t, c, e } = build(blocks);
  const v = data("validate", blocks.validate);
  const evidence = assess(model, e.rows);
  assert.equal(
    Object.values(model.support).reduce((n, s) => n + s.proposals, 0),
    evidence.scored.qualified?.n ?? 0,
  );
  return {
    design,
    counts: {
      train: t.counts,
      calibrate: c.counts,
      evidence: e.counts,
      validate: v.counts,
    },
    model,
    supported: Object.keys(model.support).filter(
      (k) => evidenceReason(model.support[k]) === "accept",
    ),
    evidence,
    validation: assess(model, v.rows),
  };
}
if (import.meta.main) {
  const sample = (k: Stage) =>
    sampleDecisions(
      k,
      stages[k],
      new URL("./immediate-sample.ts", import.meta.url),
    );
  const train = await sample("train"),
    calibrate = await sample("calibrate"),
    evidence = await sample("evidence"),
    validate = await sample("validate");
  console.log(
    JSON.stringify(
      summarize({ train, calibrate, evidence, validate }),
      null,
      2,
    ),
  );
}
