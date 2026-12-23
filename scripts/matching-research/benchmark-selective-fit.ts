import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { loadModel as loadPrior } from "./claimant-model";
import { featureNames, settings } from "./claimant-sample";
import type { Labelled } from "./paired-fit";
import { input, loadModel as loadPaired, cells } from "./paired-model";
import { assess, lostNow, train, withEvidence } from "./selective-fit";
import { design, qualifies, type Fit } from "./selective-model";
import {
  stages,
  paced,
  partition,
  type Stage,
  type Block,
} from "./selective-sample";
import { teamSize } from "./shared-types";
import { sum } from "./simulate";
export const chunk = 1280;
function data(stage: Stage, blocks: Block[]) {
  const prior = loadPrior();
  const { first, size } = stages[stage];
  assert.equal(blocks.length * teamSize, settings.length * size);
  const rows: Labelled[] = blocks.flatMap((b, i) => {
    assert.equal(b.first, first + i * teamSize);
    assert.equal(b.pace, paced(b.first));
    assert(Number.isSafeInteger(b.eligible) && b.eligible >= b.examples.length);
    if (stage === "extension") {
      assert(
        b.nominated !== undefined &&
          Number.isSafeInteger(b.nominated) &&
          b.nominated >= b.examples.length &&
          b.nominated <= b.eligible,
      );
    } else assert.equal(b.nominated, undefined);
    return b.examples.map((c) => {
      assert.equal(c.base.x[featureNames.indexOf("paced")], +b.pace);
      return {
        ...input(c, prior),
        team: b.first,
        before: c.before,
        after: c.after,
      };
    });
  });
  const counts = {
    pools: settings.length * size,
    teams: blocks.length,
    comparable: sum(blocks.map((b) => b.eligible)),
    nominated: sum(blocks.map((b) => b.nominated ?? b.examples.length)),
    selected: rows.length,
    teamsSelected: new Set(rows.map((r) => r.team)).size,
    immediateLosses: rows.filter(lostNow).length,
    bySchedule: Object.fromEntries(
      cells.map((c) => [c, rows.filter((r) => r.cell === c).length]),
    ),
  };
  return { rows, counts };
}
function trained(blocks: Pick<Record<Stage, Block[]>, "train" | "calibrate">) {
  const training = data("train", blocks.train),
    calibration = data("calibrate", blocks.calibrate);
  return { training, calibration, fit: train(training.rows, calibration.rows) };
}
// Report-only splits. The locked schedule-level evidence rule never uses
// these smaller groups or the held-out outcomes to change its thresholds.
function diagnostic(fit: Fit, groups: [Stage, Labelled[]][]) {
  const qualified = groups.flatMap(([stage, rows]) =>
    rows
      .filter((r) => qualifies(fit, r))
      .map((row) => ({
        row,
        setting: partition(stage, row.team),
        pace: paced(row.team),
      })),
  );
  const report = (sample: typeof qualified) =>
    withEvidence(
      fit,
      sample.map((r) => r.row),
    ).support;
  return {
    bySetting: Object.fromEntries(
      settings.map((s) => [
        s,
        report(qualified.filter((r) => r.setting === s)),
      ]),
    ),
    allowance: report(qualified.filter((r) => r.pace)),
    noAllowance: report(qualified.filter((r) => !r.pace)),
  };
}
export function summarize(blocks: Record<Stage, Block[]>) {
  const { training, calibration, fit } = trained(blocks);
  const evidence = data("evidence", blocks.evidence),
    extension = data("extension", blocks.extension);
  assert(extension.rows.every((r) => qualifies(fit, r)));
  const initialSupport = withEvidence(fit, evidence.rows).support;
  const model = withEvidence(fit, [...evidence.rows, ...extension.rows]);
  const validation = data("validate", blocks.validate);
  const prevalence = training.counts.immediateLosses / training.counts.selected;
  return {
    design,
    counts: {
      train: training.counts,
      calibrate: calibration.counts,
      evidence: evidence.counts,
      extension: extension.counts,
      validate: validation.counts,
    },
    initialSupport,
    model,
    diagnostic: {
      evidence: diagnostic(fit, [
        ["evidence", evidence.rows],
        ["extension", extension.rows],
      ]),
      validation: diagnostic(fit, [["validate", validation.rows]]),
    },
    validation: assess(model, loadPaired(), validation.rows, prevalence),
  };
}
async function stage(k: Stage, fit?: Fit) {
  const step = k === "extension" ? 2 * chunk : chunk;
  const d = stages[k],
    count = (settings.length * d.size) / step;
  assert(Number.isInteger(count));
  const script = fileURLToPath(
    new URL(
      k === "extension" ? "./selective-evidence.ts" : "./selective-sample.ts",
      import.meta.url,
    ),
  );
  const blocks = await Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const { stdout } = await promisify(execFile)(
        process.execPath,
        [
          "--import",
          "tsx",
          script,
          k,
          String(d.first + i * step),
          String(step),
          ...(fit ? [JSON.stringify(fit)] : []),
        ],
        { maxBuffer: 32 * 1024 * 1024 },
      );
      return JSON.parse(stdout) as Block[];
    }),
  );
  return blocks.flat();
}
if (import.meta.main) {
  const train = await stage("train"),
    calibrate = await stage("calibrate"),
    evidence = await stage("evidence"),
    extension = await stage("extension", trained({ train, calibrate }).fit),
    validate = await stage("validate");
  console.log(
    JSON.stringify(
      summarize({ train, calibrate, evidence, extension, validate }),
      null,
      2,
    ),
  );
}
