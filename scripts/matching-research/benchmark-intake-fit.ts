import assert from "node:assert/strict";
import { batches } from "./benchmark-slot-fit";
import { assessment, diagnostics, rare } from "./intake-assessment";
import { cells, examples, group, verify, volume } from "./intake-data";
import { design, estimate, validate, type Model } from "./intake-model";
import { lock, sources, type Sources } from "./intake-rule";
import { size, stages, type Sample, type Stage } from "./intake-sample";
import { sum } from "./simulate";
import { approval } from "./slot-model";
export function generate(stage: Stage) {
  if (!Object.hasOwn(stages, stage)) throw Error("INVALID_INTAKE_STAGE");
  return batches<Sample>(
    "./intake-sample.ts",
    stage,
    stages[stage].first,
    size(stage),
    2048,
  );
}
export function calibrate(rows: Sample[], refs: Sources) {
  verify("calibrate", rows);
  const x = examples("calibrate", rows, refs.current.fit.future);
  const fit = estimate(x);
  validate({ fit, support: {} });
  const counts = cells.map((cell) => {
    const xs = x.filter((r) => r.cell === cell);
    return {
      cell,
      teams: new Set(xs.map((t) => t.team)).size,
      n: xs.length,
      weighted: sum(xs.map((r) => r.weight)),
      losses: sum(xs.map((r) => r.y)),
      original: sum(xs.map((r) => r.actual)),
      partners: xs.filter((r) => r.kind === "partners").length,
    };
  });
  return { fit, counts };
}
export function report(
  data: Record<Stage, Sample[]>,
  a: ReturnType<typeof calibrate>,
  model: Model,
  refs: Sources,
) {
  assert.deepEqual(model.fit, a.fit);
  validate(model);
  const order = Object.keys(stages) as Stage[];
  const unique = new Set<number>();
  for (const stage of order) {
    verify(stage, data[stage]);
    for (const t of data[stage]) {
      assert(!unique.has(t.id));
      unique.add(t.id);
    }
  }
  return {
    design,
    counts: Object.fromEntries(order.map((k) => [k, volume(data[k])])),
    conditions: Object.fromEntries(
      order.map((k) => [
        k,
        cells.map((cell) => ({
          cell,
          ...volume(data[k].filter((t) => group(t) === cell)),
        })),
      ]),
    ),
    calibration: a.counts,
    model,
    authorized: Object.keys(model.support).filter(
      (k) => approval(model.support[k]) === "accept",
    ),
    evidence: diagnostics(data.evidence, model, refs),
    validation: assessment("validate", data.validate, model, refs),
    challenge: assessment("challenge", data.challenge, model, refs),
    rare: {
      validation: rare(data.validate, model, refs),
      challenge: rare(data.challenge, model, refs),
    },
  };
}
if (import.meta.main) {
  const refs = sources();
  const first = await generate("calibrate");
  const a = calibrate(first, refs);
  const evidence = await generate("evidence");
  const model = lock(a.fit, refs, evidence);
  const fresh = await generate("validate");
  const challenge = await generate("challenge");
  console.log(
    JSON.stringify(
      report(
        { calibrate: first, evidence, validate: fresh, challenge },
        a,
        model,
        refs,
      ),
      null,
      2,
    ),
  );
}
