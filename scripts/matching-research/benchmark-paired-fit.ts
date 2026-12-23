import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { loadModel } from "./claimant-model";
import { settings, type Stage } from "./claimant-sample";
import { fitEffects, evaluateEffects, type Labelled } from "./paired-fit";
import { design, input } from "./paired-model";
import { stages, type Block } from "./paired-sample";
import { teamSize } from "./shared-types";
import { sum } from "./simulate";

export function summarize(blocks: Record<Stage, Block[]>) {
  const prior = loadModel();
  function data(k: Stage): Labelled[] {
    const { first, size } = stages[k];
    assert.equal(blocks[k].length * teamSize, settings.length * size);
    return blocks[k].flatMap((b, i) => {
      assert.equal(b.first, first + i * teamSize);
      assert(
        Number.isSafeInteger(b.claims) &&
          b.claims >= 0 &&
          b.claims <= b.examples.length,
      );
      return b.examples.map((r) => ({
        ...input(r, prior),
        team: b.first,
        before: r.before,
        after: r.after,
      }));
    });
  }
  const train = data("train"),
    calibrate = data("calibrate"),
    validate = data("validate");
  const model = fitEffects(train, calibrate);
  function counts(k: Stage, rows: Labelled[]) {
    return {
      pools: blocks[k].length * teamSize,
      teams: blocks[k].length,
      claims: sum(blocks[k].map((b) => b.claims)),
      pairs: rows.length,
      singleClaim: rows.filter((r) => r.cell.startsWith("single")).length,
      singleReplacement: rows.filter((r) => r.cell.endsWith("Single")).length,
    };
  }
  return {
    design,
    counts: {
      train: counts("train", train),
      calibrate: counts("calibrate", calibrate),
      validate: counts("validate", validate),
    },
    model,
    validation: evaluateEffects(model, validate),
  };
}
async function stage(k: Stage) {
  const { first, size } = stages[k],
    step = k === "train" ? 1024 : size;
  const script = fileURLToPath(new URL("./paired-sample.ts", import.meta.url));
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
