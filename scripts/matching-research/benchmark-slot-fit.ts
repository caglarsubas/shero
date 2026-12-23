import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { settings } from "./claimant-sample";
import { assess } from "./slot-assessment";
import { fit as trainHeads, lock, verify, volume } from "./slot-fit";
import { design, approval, type Model } from "./slot-model";
import { stages, type Stage, type Sample } from "./slot-sample";

export async function batches<T>(
  file: string,
  name: string,
  first: number,
  size: number,
  step: number,
) {
  assert(size > 0 && step > 0 && Number.isInteger(size / step));
  const blocks: T[][] = [];
  const path = fileURLToPath(new URL(file, import.meta.url));
  for (let i = 0; i < size / step; i += 10) {
    const groups = await Promise.all(
      Array.from({ length: Math.min(10, size / step - i) }, async (_, j) => {
        const { stdout } = await promisify(execFile)(
          process.execPath,
          [
            "--import",
            "tsx",
            path,
            name,
            String(first + (i + j) * step),
            String(step),
          ],
          { maxBuffer: 64 * 1024 * 1024 },
        );
        return JSON.parse(stdout) as T[];
      }),
    );
    blocks.push(...groups);
  }
  return blocks.flat();
}
export const generate = (k: Stage) =>
  batches<Sample>(
    "./slot-sample.ts",
    k,
    stages[k].first,
    stages[k].size * settings.length,
    512,
  );
export function report(samples: Record<Stage, Sample[]>, model: Model) {
  for (const k of Object.keys(stages) as Stage[]) verify(k, samples[k]);
  return {
    design,
    counts: Object.fromEntries(
      (Object.keys(stages) as Stage[]).map((k) => [k, volume(samples[k])]),
    ),
    model,
    authorized: Object.keys(model.support).filter(
      (k) => approval(model.support[k]) === "accept",
    ),
    evidence: assess(model, samples.evidence),
    validation: assess(model, samples.validate),
  };
}
if (import.meta.main) {
  const train = await generate("train"),
    calibrate = await generate("calibrate");
  const frozen = trainHeads(train, calibrate);
  const evidence = await generate("evidence");
  const model = lock(frozen, evidence);
  const validate = await generate("validate");
  console.log(
    JSON.stringify(
      report({ train, calibrate, evidence, validate }, model),
      null,
      2,
    ),
  );
}
