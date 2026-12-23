import assert from "node:assert/strict";
import { incumbents } from "./continuation-panels";
import type { Team, Decision } from "./continuation-replay";
import { streamTeam, type StreamDesign } from "./continuous-trial";
import { loadModel as oldModel } from "./immediate-model";
import { panels as previous, eleven, run as oldRun } from "./immediate-panels";
import { loadModel as earlierModel } from "./joint-gain-model";
import {
  run as earlierRun,
  runScreen,
  empty,
  type Counts,
  type Panel,
  type Result as Earlier,
  type Trace as EarlierTrace,
} from "./joint-gain-panels";
import { impact, type Impact } from "./screened-impact";
import {
  decide,
  variants,
  loadModel,
  type Risk,
  type Rule,
  type Model,
} from "./screened-model";
import { variable } from "./screened-sample";
import { teamSize } from "./shared-types";

export const panels = Object.fromEntries(
  Object.entries(previous).map(([k, d]) => [
    k,
    { ...d, first: d.first + 250000 },
  ]),
) as typeof previous;
export type { Counts, Panel };
export const references = eleven;
export const primary = "screened";
export const twelve = [...references, primary] as const;
export const arms = ["firstDispatch", ...references, ...variants] as const;
export type Result = Omit<Earlier, "arm"> & { arm: (typeof arms)[number] };
export type Trace = EarlierTrace & { q: Risk | null; access: Impact };
export type Times = [
  arrival: number,
  single: boolean,
  ordinary: number,
  previous: number,
  screenOnly: number,
  screened: number,
];
export type Row = {
  first: number;
  paced: Result[];
  raw: Result[];
  trace: Trace[];
  times: Times[];
};
export function run(
  team: Team,
  d: StreamDesign,
  pace: boolean,
  rule: Rule,
  model: Model,
  previous: ReturnType<typeof oldModel>,
  prior: Pick<ReturnType<typeof incumbents>, "config" | "prior">,
) {
  let access: Impact | undefined;
  return runScreen(
    team,
    d,
    pace,
    rule,
    prior,
    (s) => decide(rule, model, previous, d, pace, s),
    rule === primary,
    (f) => {
      assert(access);
      const row = { q: f.q, access };
      access = undefined;
      return row;
    },
    rule === primary
      ? (e, a, b) => {
          access = impact(team, d, e.change.week, e.change.pool, a, b);
        }
      : undefined,
  );
}
// Retain first-offer dates for the separate, whole-policy audit. Funding
// can differ across arms even with equal spend, including ordinary service.
function firstOffers(
  team: Team,
  previous: Decision,
  only: Decision,
  current: Decision,
) {
  return team.flatMap(({ base, world }, pool) => {
    const { context, tape } = world.pool.w;
    const first = (d: Decision, id: number) =>
      d.rows[pool].trial.run.history.first[id];
    return tape.arrival.map((arrival, id): Times => [
      arrival,
      context[id].constrained,
      base.run.history.first[id],
      first(previous, id),
      first(only, id),
      first(current, id),
    ]);
  });
}
export function simulate(panel: Panel, first: number, size: number): Row[] {
  const d = panels[panel];
  if (
    !Object.hasOwn(panels, panel) ||
    !Number.isSafeInteger(first) ||
    first % teamSize ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size % teamSize ||
    first < d.first ||
    first + size > d.first + d.pools
  )
    throw new Error("INVALID_SCREENED_SAMPLE");
  const prior = incumbents(),
    earlier = earlierModel(),
    old = oldModel(),
    model = loadModel();
  const rows: Row[] = [];
  for (let i = first; i < first + size; i += teamSize) {
    const team = streamTeam(i, d, prior.config.setup, {
      variable: variable(i),
    });
    const last = oldRun(team, d, true, "fourWay", old, prior);
    const reference = (
      arm: "firstDispatch" | (typeof references)[number],
      pace: boolean,
    ): Result => {
      if (arm === "fourWay")
        return {
          ...(pace ? last : oldRun(team, d, false, arm, old, prior)).result,
          arm,
        };
      if (arm === "jointGain")
        return {
          ...earlierRun(team, d, pace, arm, earlier, prior).result,
          arm,
        };
      const r = prior.policy(team, d, arm, pace);
      return { arm, counts: { ...r.counts, ...empty() }, changes: r.changes };
    };
    const next = (rule: Rule, pace: boolean) =>
      run(team, d, pace, rule, model, old, prior);
    const ordinary = reference("firstDispatch", true),
      p = next(primary, true),
      only = next("screenOnly", true);
    const paced = [
      ordinary,
      ...references.map((k) => reference(k, true)),
      ...variants.map((k) =>
        k === primary
          ? p.result
          : k === "screenOnly"
            ? only.result
            : next(k, true).result,
      ),
    ];
    const raw = [
      ordinary,
      ...references.map((k) => reference(k, false)),
      next(primary, false).result,
    ];
    rows.push({
      first: i,
      paced,
      raw,
      trace: p.trace,
      times: firstOffers(team, last.decision, only.decision, p.decision),
    });
  }
  return rows;
}
if (import.meta.main)
  console.log(
    JSON.stringify(
      simulate(
        process.argv[2] as Panel,
        Number(process.argv[3]),
        Number(process.argv[4]),
      ),
    ),
  );
