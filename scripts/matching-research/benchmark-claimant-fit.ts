import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  featureNames,
  settings,
  stages,
  type Example,
  type Block,
  type Stage,
} from "./claimant-sample";
import {
  chances,
  design,
  horizons,
  served,
  validateModel,
  type Model,
  type Horizon,
} from "./claimant-model";
import {
  fitLogistic,
  fitPlatt,
  predictLogistic,
  metrics,
} from "./multi-statistics";
import { teamSize } from "./shared-types";
import { unit } from "./proposal-model";

export function fitHazards(train: Example[], calibrate: Example[]) {
  const model = {} as Model;
  for (const [i, k] of horizons.entries()) {
    const rows = (examples: Example[]) =>
      examples
        .filter((r) => !i || !served(r.delay, horizons[i - 1]))
        .map((r) => ({ features: r.x, label: served(r.delay, k) }));
    const weights = fitLogistic(rows(train), design.penalty);
    const platt = fitPlatt(
      rows(calibrate).map(({ features, label }) => ({
        score: predictLogistic(weights, features),
        label,
      })),
    );
    model[k] = { weights, platt };
  }
  validateModel(model);
  return model;
}
export function assess(model: Model, rows: Example[], train: Example[]) {
  const scored = rows.map((r) => ({
    ...r,
    raw: chances(model, r.x, false),
    predicted: chances(model, r.x),
  }));
  const flag = (name: (typeof featureNames)[number]) => (r: Example) =>
    !!r.x[featureNames.indexOf(name)];
  const groups = {
    all: scored,
    replaceable: scored.filter((r) => r.replaceable),
    alternates: scored.filter((r) => r.alternate),
    alternateLimited: scored.filter(
      (r) => r.alternate && flag("partnerLimited")(r),
    ),
    alternateFlexible: scored.filter(
      (r) => r.alternate && !flag("partnerLimited")(r),
    ),
    original: scored.filter((r) => !r.alternate && r.replaceable),
    oneWindow: scored.filter(flag("claimLimited")),
    coordination: scored.filter(flag("joint")),
    pressure: scored.filter(flag("pressure")),
  };
  return Object.fromEntries(
    horizons.map((k) => {
      const base =
        train.filter((r) => served(r.delay, k)).length / train.length;
      return [
        k,
        Object.fromEntries(
          Object.entries(groups).map(([name, examples]) => {
            const score = (kind: "constant" | "raw" | "predicted") =>
              metrics(
                examples.map((r) => ({
                  label: served(r.delay, k),
                  score: kind === "constant" ? base : r[kind][k],
                })),
              );
            return [
              name,
              {
                constant: score("constant"),
                raw: score("raw"),
                calibrated: score("predicted"),
              },
            ];
          }),
        ),
      ];
    }),
  ) as Record<
    Horizon,
    Record<
      keyof typeof groups,
      Record<"raw" | "constant" | "calibrated", ReturnType<typeof metrics>>
    >
  >;
}
export function summarize(blocks: Record<Stage, Block[]>) {
  function data(k: Stage) {
    const { first, size } = stages[k];
    assert.equal(blocks[k].length * teamSize, settings.length * size);
    for (const [i, b] of blocks[k].entries()) {
      assert.equal(b.first, first + teamSize * i);
      for (const r of b.examples) {
        assert(r.x.length === featureNames.length && r.x.every(unit));
        assert(!r.alternate || r.replaceable);
      }
    }
    return blocks[k].flatMap((b) => b.examples);
  }
  const train = data("train"),
    calibrate = data("calibrate"),
    validate = data("validate");
  const model = fitHazards(train, calibrate);
  const counts = (a: Example[]) => ({
    reviews: a.length,
    replaceable: a.filter((r) => r.replaceable).length,
    alternates: a.filter((r) => r.alternate).length,
    offers: horizons.map((k) => a.filter((r) => served(r.delay, k)).length),
  });
  return {
    design,
    counts: {
      train: counts(train),
      calibrate: counts(calibrate),
      validate: counts(validate),
    },
    model,
    validation: assess(model, validate, train),
  };
}
async function stage(k: Stage) {
  const { first, size } = stages[k],
    step = Math.min(1024, size);
  const script = fileURLToPath(
    new URL("./claimant-sample.ts", import.meta.url),
  );
  const groups = await Promise.all(
    Array.from({ length: (settings.length * size) / step }, async (_, i) => {
      const { stdout } = await promisify(execFile)(
        process.execPath,
        ["--import", "tsx", script, k, String(first + i * step), String(step)],
        { maxBuffer: 32 * 1024 * 1024 },
      );
      return JSON.parse(stdout) as Block[];
    }),
  );
  return groups.flat();
}
if (import.meta.main) {
  const train = await stage("train");
  const [calibrate, validate] = await Promise.all([
    stage("calibrate"),
    stage("validate"),
  ]);
  console.log(
    JSON.stringify(summarize({ train, calibrate, validate }), null, 2),
  );
}
