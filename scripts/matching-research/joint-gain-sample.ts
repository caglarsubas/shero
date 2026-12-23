import { settings } from "./claimant-sample";
import { decide, loadModel } from "./continuation-model";
import { collectDecisions } from "./continuation-sample";
import { panels } from "./continuation-panels";
import type { Config } from "./continuation-replay";
import { teamSize } from "./shared-types";
import { draws } from "./simulate";

export const stages = {
  train: { first: 820000, size: 4096 },
  calibrate: { first: 845000, size: 2048 },
  evidence: { first: 860000, size: 8192 },
  validate: { first: 905000, size: 2048 },
} as const;
export type Stage = keyof typeof stages;
export function partition(k: Stage, first: number) {
  if (
    !Object.hasOwn(stages, k) ||
    !Number.isSafeInteger(first) ||
    first % teamSize
  )
    throw new Error("INVALID_JOINT_GAIN_TEAM");
  const d = stages[k],
    setting = settings[Math.floor((first - d.first) / d.size)];
  if (!setting) throw new Error("OUTSIDE_JOINT_GAIN_STAGE");
  return setting;
}
export const paced = (first: number) =>
  draws("joint-gain/pace", first)(4) !== 0;
export function collect(
  k: Stage,
  first: number,
  size: number,
  config?: Config,
) {
  if (!Number.isSafeInteger(size) || size <= 0 || size % teamSize)
    throw new Error("INVALID_JOINT_GAIN_SIZE");
  partition(k, first);
  partition(k, first + size - teamSize);
  const previous = loadModel();
  return collectDecisions(
    first,
    size,
    (start) => {
      const d = panels[partition(k, start)],
        pace = paced(start);
      return {
        d,
        pace,
        decide: (s) =>
          decide("continuation", previous, d, pace, s).reason === "accept",
      };
    },
    config,
  );
}
if (import.meta.main)
  console.log(
    JSON.stringify(
      collect(
        process.argv[2] as Stage,
        Number(process.argv[3]),
        Number(process.argv[4]),
      ),
    ),
  );
