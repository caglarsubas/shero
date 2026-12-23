import assert from "node:assert/strict";
import { configuration } from "./arrival-panels";
import { loadModel as loadPrior } from "./claimant-model";
import { settings } from "./claimant-sample";
import {
  probe,
  tracker,
  type Attempt,
  type Config,
  type Team,
  type Decision,
  type Decide,
} from "./continuation-replay";
import { streamTeam, type StreamDesign } from "./continuous-trial";
import { decide, loadModel } from "./immediate-model";
import { panels } from "./immediate-panels";
import { impact, type Impact } from "./screened-impact";
import { teamSize } from "./shared-types";
import { draws } from "./simulate";
import { replayPolicy } from "./standby-panels";
export const stages = {
  train: { first: 1200000, size: 4096 },
  calibrate: { first: 1225000, size: 2048 },
  evidence: { first: 1240000, size: 8192 },
  validate: { first: 1285000, size: 2048 },
} as const;
export type Stage = keyof typeof stages;
export function partition(k: Stage, first: number) {
  if (
    !Object.hasOwn(stages, k) ||
    !Number.isSafeInteger(first) ||
    first % teamSize
  )
    throw new Error("INVALID_SCREENED_TEAM");
  const stage = stages[k],
    setting = settings[Math.floor((first - stage.first) / stage.size)];
  if (!setting) throw new Error("OUTSIDE_SCREENED_STAGE");
  return setting;
}
export const paced = (first: number) => draws("screened/pace", first)(4) !== 0;
export const variable = (first: number) => !!draws("screened/volume", first)(2);
type Prior = ReturnType<typeof loadPrior>;
export function paired(
  team: Team,
  d: StreamDesign,
  pace: boolean,
  config: Config,
  prior: Prior,
  select: Decide,
  decision: Decision,
  e: Attempt,
) {
  let access: Impact | undefined;
  const y = probe(
    team,
    d,
    pace,
    config,
    prior,
    select,
    decision,
    e,
    undefined,
    (a, b) => {
      access = impact(team, d, e.change.week, e.change.pool, a, b);
    },
  );
  assert(access);
  return { ...y, access };
}
export function path(
  team: Team,
  d: StreamDesign,
  pace: boolean,
  config: Config,
  prior: Prior,
  select: Decide,
) {
  const screen = tracker(prior, select);
  const { decision } = replayPolicy(
    team,
    d,
    "guarded",
    pace,
    config,
    "joint",
    screen.controls,
  );
  return { decision, comparable: screen.check(), events: screen.events };
}
// Recreate the entire review history with only the subsequent intake limit
// changed. A shift in what was known or chosen invalidates the experiment.
export function stress(
  first: number,
  d: StreamDesign,
  pace: boolean,
  config: Config,
  prior: Prior,
  select: Decide,
  events: Attempt[],
  e: Attempt,
  cap: 1 | 5,
) {
  const after = e.change.week;
  const team = streamTeam(first, d, config.setup, {
    variable: variable(first),
    suffix: { after, cap },
  });
  const alt = path(team, d, pace, config, prior, select);
  const prefix = (xs: Attempt[]) => xs.filter((a) => a.change.week <= after);
  assert.deepEqual(prefix(alt.events), prefix(events));
  return paired(team, d, pace, config, prior, select, alt.decision, e);
}
export function collect(
  k: Stage,
  first: number,
  size: number,
  config = configuration(),
) {
  if (!Number.isSafeInteger(size) || size <= 0 || size % teamSize)
    throw new Error("INVALID_SCREENED_SIZE");
  partition(k, first);
  partition(k, first + size - teamSize);
  const frozen = loadModel(),
    prior = loadPrior();
  return Array.from({ length: size / teamSize }, (_, i) => {
    const start = first + i * teamSize,
      d = panels[partition(k, start)],
      pace = paced(start);
    const team = streamTeam(start, d, config.setup, {
      variable: variable(start),
    });
    const select: Decide = (s) =>
      decide("fourWay", frozen, d, pace, s).reason === "accept";
    const { decision, comparable, events } = path(
      team,
      d,
      pace,
      config,
      prior,
      select,
    );
    const examples = events.map((e) => {
      const { week, pool } = e.change,
        pass = decide("fourWay", frozen, d, pace, e.state).qualified;
      const scenario = (cap: 1 | 5) =>
        stress(start, d, pace, config, prior, select, events, e, cap);
      return {
        ...e.state,
        week,
        pool,
        accepted: e.accepted,
        ...paired(team, d, pace, config, prior, select, decision, e),
        stress: pass ? { low: scenario(1), high: scenario(5) } : null,
      };
    });
    return { first: start, pace, comparable, examples };
  });
}
export type Block = ReturnType<typeof collect>[number];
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
