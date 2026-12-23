import assert from "node:assert/strict";
import { configuration } from "./arrival-panels";
import { controlled, type Switch, type PartnerGuard } from "./claimant-control";
import { loadModel as loadPrior, type Model as Prior } from "./claimant-model";
import { paired } from "./claimant-probe";
import { settings } from "./claimant-sample";
import { streamTeam } from "./continuous-trial";
import { protectedPerson } from "./joint-allocation";
import { panels } from "./paired-panels";
import { comparable, type Contrast, type PairRow } from "./paired-sample";
import { teamSize } from "./shared-types";
import { draws } from "./simulate";
import { replayPolicy } from "./standby-panels";

export const stages = {
  train: { first: 530000, size: 4096 },
  calibrate: { first: 555000, size: 2048 },
  evidence: { first: 570000, size: 3072 },
  validate: { first: 590000, size: 2048 },
  extension: { first: 630000, size: 8192 },
} as const;
export type Stage = keyof typeof stages;
export type Block = {
  first: number;
  pace: boolean;
  eligible: number;
  nominated?: number;
  examples: PairRow[];
};
export function partition(k: Stage, first: number) {
  if (
    !Object.hasOwn(stages, k) ||
    !Number.isSafeInteger(first) ||
    first % teamSize
  )
    throw new Error("INVALID_SELECTIVE_BLOCK");
  const { first: start, size } = stages[k];
  const setting = settings[Math.floor((first - start) / size)];
  if (!setting) throw new Error("OUTSIDE_SELECTIVE_STAGE");
  return setting;
}
// Identical proposal rule for sampling and deployment. Only the winning
// substitution is reviewed. A veto restores index zero without a new search.
export function nominations(
  review: (change: Switch, pair: Contrast) => boolean,
  eligible?: () => void,
): PartnerGuard {
  return {
    allow(m, _i, _week, _read, before) {
      if (!before.some((p) => p.pool === m.pool)) return false;
      eligible?.();
      return true;
    },
    review(change, m, index, read) {
      const { week } = change,
        top = m.partners[0],
        other = m.partners[index];
      assert(
        index > 0 &&
          !protectedPerson(top, week) &&
          protectedPerson(other, week) &&
          comparable(top.rank, other.rank),
      );
      const option = (i: number) => ({
        rank: m.partners[i].rank,
        x: read(week, m, i),
      });
      return review(change, { base: option(0), other: option(index) });
    },
  };
}
export const paced = (first: number) =>
  draws("selective-fit/pace", first)(4) !== 0;
type Filter = (pair: Contrast, prior: Prior) => boolean;
function examples(
  k: Stage,
  first: number,
  config: ReturnType<typeof configuration>,
  prior: Prior,
  filter?: Filter,
) {
  const d = panels[partition(k, first)],
    team = streamTeam(first, d, config.setup);
  const pace = paced(first);
  const b: Block = { first, pace, eligible: 0, examples: [] };
  const chosen = new Map<Switch, Contrast>();
  const guard = nominations(
    (change, pair) => {
      if (!filter || filter(pair, prior)) chosen.set(change, pair);
      return true;
    },
    () => {
      b.eligible++;
    },
  );
  const ctrl = controlled("comparable", prior, undefined, guard);
  const { decision } = replayPolicy(
    team,
    d,
    "guarded",
    pace,
    config,
    "joint",
    ctrl,
  );
  // The additional cohort uses the frozen point tests to save replay
  // work. The optimizer still executes its full original decisions.
  if (filter) b.nominated = ctrl.changes.length;
  else assert.equal(ctrl.changes.length, chosen.size);
  // Independently restore each nomination while preserving the other choices.
  // Only the evaluator sees the two future offer delays.
  const probes = paired(
    team,
    d,
    config,
    prior,
    "comparable",
    decision,
    ctrl.changes.filter((change) => chosen.has(change)),
    {
      pace,
      guard: () => nominations(() => true),
      outcome(change, before, after) {
        const pair = chosen.get(change);
        assert(pair);
        chosen.delete(change);
        b.examples.push({ ...pair, before, after });
      },
    },
  );
  assert.equal(chosen.size, 0);
  assert.equal(probes.replays, b.examples.length);
  assert(b.eligible >= probes.replays);
  return b;
}
export function collect(
  k: Stage,
  first: number,
  size: number,
  filter?: Filter,
) {
  if ((k === "extension") !== !!filter)
    throw new Error("INVALID_NOMINATION_FILTER");
  if (!Number.isSafeInteger(size) || size <= 0 || size % teamSize)
    throw new Error("INVALID_SELECTIVE_SIZE");
  partition(k, first);
  partition(k, first + size - teamSize);
  const config = configuration(),
    prior = loadPrior();
  return Array.from({ length: size / teamSize }, (_, i) =>
    examples(k, first + i * teamSize, config, prior, filter),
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
