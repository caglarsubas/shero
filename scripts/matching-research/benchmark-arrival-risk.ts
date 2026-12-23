import { batch, collect, pairedTeams, type Group } from "./arrival-sample";
import {
  coverage,
  evaluate,
  fit as fitCorrection,
  prepare,
} from "./arrival-fit";
import { design, teamRule, type Calibration } from "./arrival-risk";
import { loadModel, loadOffsets } from "./proposal-model";

export function estimate(teams: Group[]) {
  const data = prepare("fit", teams);
  return {
    design,
    calibration: fitCorrection(data, true),
    requestWeighted: fitCorrection(data, false),
    training: coverage(data),
  };
}
export function report(estimated: ReturnType<typeof estimate>, teams: Group[]) {
  const audit = prepare("audit", teams);
  return {
    ...estimated,
    audit: coverage(audit),
    quality: evaluate(audit, estimated.calibration, estimated.requestWeighted),
  };
}
export async function audit(c: Calibration) {
  return collect("audit", new URL(import.meta.url), [JSON.stringify(c)]);
}
if (import.meta.main) {
  if (process.argv[2]) {
    const rule = teamRule(
      loadModel(),
      loadOffsets(),
      JSON.parse(process.argv[3]),
    );
    console.log(
      JSON.stringify(
        pairedTeams("audit", Number(process.argv[2]), batch, rule),
      ),
    );
  } else {
    const training = await collect(
      "fit",
      new URL("./arrival-sample.ts", import.meta.url),
    );
    const estimated = estimate(training);
    console.log(
      JSON.stringify(
        report(estimated, await audit(estimated.calibration)),
        null,
        2,
      ),
    );
  }
}
