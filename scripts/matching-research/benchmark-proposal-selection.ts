import { collect } from "./benchmark-proposal-fit";
import { recalibrate, evaluate, verify } from "./proposal-fit";
import {
  buildRule,
  loadModel,
  modelDesign,
  type Offsets,
  regions,
  region,
  burdens,
  predict,
  transported,
} from "./proposal-model";
import { sample, stages, designFor, type Example } from "./proposal-pairs";
import { teamSize } from "./shared-types";
import { names } from "./proposal-state";

type Phase = "select" | "audit" | "confirm";
export function coverage(phase: Phase, rows: Example[]) {
  const { first, pools } = stages[phase];
  const selected = new Set(rows.map((r) => r.first));
  const all = Array.from(
    { length: pools / teamSize },
    (_, i) => first + i * teamSize,
  );
  return {
    teams: all.length,
    withRequests: selected.size,
    withoutRequests: all.length - selected.size,
    byRegime: Object.fromEntries(
      regions.map((g) => {
        const group = all.filter((i) => {
          const d = designFor(i);
          const x = names.map(() => 0);
          x[names.indexOf("pressure")] = +d.pressure;
          x[names.indexOf("busy")] = +d.busy;
          x[names.indexOf("annual")] = +(d.activeWeeks === 52);
          return region(x) === g;
        });
        return [
          g,
          {
            teams: group.length,
            withoutRequests: group.filter((i) => !selected.has(i)).length,
          },
        ];
      }),
    ),
  };
}
export function report(
  selected: Example[],
  fixed: Example[],
  audit: Example[],
) {
  const { models, limits } = loadModel();
  const offsets = recalibrate(selected, models);
  verify("audit", fixed);
  verify("confirm", audit);
  const stats = (phase: Phase, rows: Example[]) => ({
    ...evaluate(rows, models, phase === "select" ? undefined : offsets),
    coverage: coverage(phase, rows),
  });
  const sensitivity = Object.fromEntries(
    regions.map((g) => {
      const burden = selected
        .filter((r) => region(r.x) === g)
        .map((r) => burdens(predict(r.x, models, offsets)));
      const original = limits[g];
      return [
        g,
        {
          requests: burden.length,
          original,
          adjusted: transported(original, offsets[g]),
          aboveOriginal: Object.fromEntries(
            (["access", "repeat", "meeting", "recovery"] as const).map((k) => [
              k,
              burden.filter((r) => r[k] > original[k]).length,
            ]),
          ),
        },
      ];
    }),
  );
  return {
    design: modelDesign,
    offsets,
    sensitivity,
    selected: stats("select", selected),
    fixedAudit: stats("audit", fixed),
    audit: stats("confirm", audit),
  };
}
export async function selection() {
  const script = new URL(import.meta.url),
    { models } = loadModel();
  const selected = await collect("select", script, 64);
  const args = [JSON.stringify(recalibrate(selected, models))];
  const fixed = await collect("audit", script, 64, args);
  const audit = await collect("confirm", script, 64, args);
  return report(selected, fixed, audit);
}
if (import.meta.main) {
  const stage = process.argv[2];
  if (!stage) console.log(JSON.stringify(await selection(), null, 2));
  else {
    if (stage !== "select" && stage !== "audit" && stage !== "confirm")
      throw new Error("INVALID_SELECTION_STAGE");
    const correction: Offsets | undefined = process.argv[5]
      ? JSON.parse(process.argv[5])
      : undefined;
    const rule = buildRule(
      loadModel(),
      stage === "select"
        ? "balanced"
        : stage === "audit"
          ? "fixedCutoffs"
          : "recalibrated",
      correction,
    );
    console.log(
      JSON.stringify(
        sample(stage, Number(process.argv[3]), Number(process.argv[4]), rule),
      ),
    );
  }
}
