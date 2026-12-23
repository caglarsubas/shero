import { batches } from "./benchmark-slot-fit";
import { settings } from "./claimant-sample";
import { assess } from "./loss-assessment";
import { trainModel, verify, volume } from "./loss-fit";
import { design, validate, type Model } from "./loss-model";
import { lock } from "./loss-rule";
import { stages, type Stage, type Sample } from "./loss-sample";
import { approval, loadModel as previous } from "./slot-model";

export function generate(k: Stage) {
  const s = stages[k];
  return batches<Sample>(
    "./loss-sample.ts",
    k,
    s.first,
    s.size * settings.length,
    512,
  );
}
export function report(samples: Record<Stage, Sample[]>, model: Model) {
  const prior = previous().fit;
  validate(model);
  const keys = Object.keys(stages) as Stage[];
  for (const k of keys) verify(k, samples[k]);
  return {
    design,
    counts: Object.fromEntries(keys.map((k) => [k, volume(samples[k])])),
    model,
    authorized: Object.keys(model.support).filter(
      (k) => approval(model.support[k]) === "accept",
    ),
    evidence: assess(model, prior, samples.evidence),
    validation: assess(model, prior, samples.validate),
  };
}
if (import.meta.main) {
  const train = await generate("train"),
    calibrate = await generate("calibrate");
  const fit = trainModel(train, calibrate);
  const evidence = await generate("evidence");
  const model = lock(fit, previous().fit, evidence);
  const sample = await generate("validate");
  console.log(
    JSON.stringify(
      report({ train, calibrate, evidence, validate: sample }, model),
      null,
      2,
    ),
  );
}
