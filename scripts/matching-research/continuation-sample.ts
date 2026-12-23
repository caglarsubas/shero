import assert from "node:assert/strict";
import { configuration } from "./arrival-panels";
import { loadModel as loadPrior } from "./claimant-model";
import { settings } from "./claimant-sample";
import { streamTeam } from "./continuous-trial";
import {
  probe,
  tracker,
  type State,
  type Outcomes,
  type Decide,
} from "./continuation-replay";
import { forecast, loadModel, reason } from "./selective-model";
import { panels } from "./selective-panels";
import { teamSize } from "./shared-types";
import { draws } from "./simulate";
import { replayPolicy } from "./standby-panels";

export const stages = {
  train: { first: 710000, size: 4096 },
  calibrate: { first: 735000, size: 2048 },
  evidence: { first: 750000, size: 3072 },
  validate: { first: 770000, size: 2048 },
} as const;
export type Stage = keyof typeof stages;
export type Example = State &
  Outcomes & { week: number; pool: number; accepted: boolean };
export type Block = {
  first: number;
  pace: boolean;
  comparable: number;
  examples: Example[];
};
export function partition(k: Stage, first: number) {
  if (
    !Object.hasOwn(stages, k) ||
    !Number.isSafeInteger(first) ||
    first % teamSize
  )
    throw new Error("INVALID_CONTINUATION_TEAM");
  const d = stages[k],
    setting = settings[Math.floor((first - d.first) / d.size)];
  if (!setting) throw new Error("OUTSIDE_CONTINUATION_STAGE");
  return setting;
}
export const paced = (first: number) =>
  draws("continuation/pace", first)(4) !== 0;
export function collect(k: Stage, first: number, size: number) {
  if (!Number.isSafeInteger(size) || size <= 0 || size % teamSize)
    throw new Error("INVALID_CONTINUATION_SIZE");
  partition(k, first);
  partition(k, first + size - teamSize);
  const previous = loadModel();
  // Frozen Experiment 26 takes the actual actions. A declined replacement
  // leaves the original partner funded and can change later decisions.
  const decide: Decide = ({ pair }) =>
    reason("selective", forecast(previous, pair), previous.support) ===
    "accept";
  return collectDecisions(first, size, (start) => ({
    d: panels[partition(k, start)],
    pace: paced(start),
    decide,
  }));
}

// Learn only from histories reached by the frozen incumbent. A forced
// decision changes subsequent history on its own branch of the replay.
export function collectDecisions(
  first: number,
  size: number,
  configurationFor: (start: number) => {
    d: (typeof panels)[keyof typeof panels];
    pace: boolean;
    decide: Decide;
  },
  config = configuration(),
) {
  const prior = loadPrior();
  return Array.from({ length: size / teamSize }, (_, i): Block => {
    const start = first + i * teamSize,
      { d, pace, decide } = configurationFor(start);
    const team = streamTeam(start, d, config.setup),
      screen = tracker(prior, decide);
    const { decision } = replayPolicy(
      team,
      d,
      "guarded",
      pace,
      config,
      "joint",
      screen.controls,
    );
    const comparable = screen.check();
    const examples = screen.events.map((event) => {
      const { week, pool } = event.change;
      const labels = probe(
        team,
        d,
        pace,
        config,
        prior,
        decide,
        decision,
        event,
      );
      return {
        ...event.state,
        week,
        pool,
        accepted: event.accepted,
        ...labels,
      };
    });
    assert.equal(
      screen.controls.changes.length,
      examples.filter((e) => e.accepted).length,
    );
    return { first: start, pace, comparable, examples };
  });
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
