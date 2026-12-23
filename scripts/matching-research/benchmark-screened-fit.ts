import assert from "node:assert/strict";
import { decisionRows, sampleDecisions } from "./benchmark-continuation-fit";
import { decide, loadModel as previous } from "./immediate-model";
import { panels } from "./immediate-panels";
import { round } from "./immediate-scores";
import { outcomes } from "./joint-gain-fit";
import { affected, loses, type Impact } from "./screened-impact";
import { train, withEvidence, proof, labels, type Row } from "./screened-fit";
import {
  authorize,
  design,
  gate,
  predict,
  targets,
  validateModel,
  type Model,
} from "./screened-model";
import {
  partition,
  stages,
  paced,
  variable,
  type Block,
  type Stage,
} from "./screened-sample";
import { sum } from "./simulate";

export function data(k: Stage, blocks: Block[]) {
  const { rows: raw, counts } = decisionRows(
    blocks,
    stages[k],
    paced,
    (first) => panels[partition(k, first)],
  );
  const prior = previous();
  const rows: Row[] = [];
  let allFirst = 0;
  for (const r of raw as (Block["examples"][number] & {
    key: string;
    team: number;
  })[]) {
    const { key, qualified, f, reason } = decide(
      "fourWay",
      prior,
      panels[partition(k, r.team)],
      paced(r.team),
      r,
    );
    assert.equal(key, r.key);
    assert.equal(qualified, !!r.stress);
    assert.equal(reason === "accept", r.accepted);
    allFirst += +loses(r.access.all);
    if (!r.stress) continue;
    const { low, high } = r.stress;
    rows.push({
      key,
      team: r.team,
      prior: { gain: f.gain, harm: f.harm, immediate: f.immediate },
      y: labels(r, low, high),
      access: r.access,
      low: low.access,
      high: high.access,
    });
  }
  return {
    rows,
    counts: {
      ...counts,
      variableTeams: blocks.filter((b) => variable(b.first)).length,
      allHarm: raw.filter((t) => outcomes(t).harm).length,
      allImmediate: raw.filter((t) => outcomes(t).immediate).length,
      allFirst,
      selected: rows.length,
      selectedTeams: new Set(rows.map((t) => t.team)).size,
    },
  };
}
export function aggregate(xs: Impact[]) {
  const a = affected();
  for (const x of xs)
    for (const k of Object.keys(a) as (keyof Impact)[]) {
      for (const v of Object.keys(a[k]) as (keyof Impact["all"])[])
        a[k][v] += x[k][v];
    }
  return a;
}
export function assess(model: Model, rows: Row[]) {
  const cases = rows.map((r) => ({
    ...r,
    p: predict(model.fit, r.key, r.prior.immediate),
    base: predict(model.fit, r.key, r.prior.immediate, 0),
  }));
  type Case = (typeof cases)[number];
  function summary(rs: Case[]) {
    const n = rs.length;
    if (!n) return null;
    const teams = new Set(rs.map((t) => t.team)).size;
    const total = (fn: (t: Case) => number) => sum(rs.map(fn));
    function paired(fn: (t: Case) => number) {
      const delta = total(fn) / n,
        residual = new Map<number, number>();
      for (const r of rs)
        residual.set(r.team, (residual.get(r.team) ?? 0) + fn(r) - delta);
      return {
        delta: round(delta),
        se:
          teams < 2
            ? null
            : round(
                Math.sqrt(
                  (teams / (teams - 1)) *
                    sum([...residual.values()].map((x) => x * x)),
                ) / n,
              ),
      };
    }
    return {
      n,
      teams,
      proof: proof(rs),
      onlyStress: total((t) => +(!!t.y.robust && !t.y.first)),
      measures: Object.fromEntries(
        targets.map((k) => {
          const loss = (t: Case, p: number) => (p - t.y[k]) ** 2;
          const own = (t: Case) => loss(t, t.p[k]);
          const compare = (fn: (t: Case) => number) => ({
            predicted: round(total(fn)),
            brier: round(total((t) => loss(t, fn(t))) / n),
            difference: paired((t) => own(t) - loss(t, fn(t))),
          });
          return [
            k,
            {
              observed: total((t) => t.y[k]),
              predicted: round(total((t) => t.p[k])),
              brier: round(total(own) / n),
              global: compare((t) => t.base[k]),
              previous:
                k === "harm" || k === "gain" || k === "immediate"
                  ? compare((t) => t.prior[k])
                  : null,
            },
          ];
        }),
      ),
    };
  }
  return {
    selected: summary(cases),
    variable: summary(cases.filter((t) => variable(t.team))),
    fixed: summary(cases.filter((t) => !variable(t.team))),
    after: summary(cases.filter((t) => t.key.includes("/after/"))),
    singleClaim: summary(
      cases.filter((t) => t.key.split("/").at(-1)?.startsWith("single")),
    ),
    singleReplacement: summary(cases.filter((t) => t.key.endsWith("Single"))),
    postRisk: summary(cases.filter((t) => gate("postRisk", t.p) === "accept")),
    firstGuard: summary(
      cases.filter((t) => gate("firstGuard", t.p) === "accept"),
    ),
    qualified: summary(cases.filter((t) => gate("screened", t.p) === "accept")),
    approved: summary(
      cases.filter(
        (t) =>
          gate("screened", t.p) === "accept" &&
          authorize(model.support[t.key]) === "accept",
      ),
    ),
    byCondition: Object.fromEntries(
      [...new Set(cases.map((t) => t.key))]
        .sort()
        .map((k) => [k, proof(cases.filter((t) => t.key === k))]),
    ),
    actual: aggregate(rows.map((t) => t.access)),
    low: aggregate(rows.map((t) => t.low)),
    high: aggregate(rows.map((t) => t.high)),
  };
}
export function build(
  blocks: Pick<Record<Stage, Block[]>, "train" | "calibrate" | "evidence">,
) {
  const t = data("train", blocks.train),
    c = data("calibrate", blocks.calibrate),
    e = data("evidence", blocks.evidence);
  const model = withEvidence(train(t.rows, c.rows), e.rows);
  validateModel(model);
  return { model, t, c, e };
}
export function summarize(blocks: Record<Stage, Block[]>) {
  const { model, t, c, e } = build(blocks);
  const v = data("validate", blocks.validate);
  const evidence = assess(model, e.rows);
  assert.equal(
    sum(Object.values(model.support).map((s) => s.proposals)),
    evidence.qualified?.n ?? 0,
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
      (k) => authorize(model.support[k]) === "accept",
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
      new URL("./screened-sample.ts", import.meta.url),
    ) as Promise<Block[]>;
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
