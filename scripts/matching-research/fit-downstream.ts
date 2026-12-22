import { prepare } from "./benchmark-adaptive";
import { cohorts } from "./downstream-cohorts";
import { featureNames } from "./downstream-features";
import { downstreamScores } from "./downstream-model";
import { examples, learn } from "./downstream-sample";
import { limits } from "./downstream";
import { seed } from "./simulate";

export function trainGuard() {
  const study = prepare();
  const { model, trainingPools, calibrationPools } = learn(study);
  const selection = examples(study, cohorts.selection);
  const cut = limits(selection.rows.map((r) => model.predict(r.features)));
  // An independent check on the single-release forecasts. It has no role
  // in the fit, choice of cutoffs, or end-to-end comparisons.
  const test = examples(study, cohorts.prediction);
  return {
    synthetic: true,
    version: 1,
    seed,
    cohorts,
    featureNames,
    represented: {
      training: trainingPools,
      calibration: calibrationPools,
      selection: selection.represented,
      prediction: test.represented,
    },
    summary: model.summary,
    selectionOpenings: selection.rows.length,
    cut,
    metrics: downstreamScores(model, test.rows),
  };
}
if (import.meta.main) console.log(JSON.stringify(trainGuard(), null, 2));
