import { incumbents } from "./continuation-panels";
import type { Team } from "./continuation-replay";
import { streamTeam, type StreamDesign } from "./continuous-trial";
import { individualNames } from "./counterfactual-state";
import {
  decide,
  variants,
  loadModel,
  type Forecast,
  type Rule,
  type Model,
} from "./immediate-model";
import { loadModel as previousModel } from "./joint-gain-model";
import {
  panels as previous,
  ten,
  run as previousRun,
  runScreen,
  empty,
  type Counts,
  type Panel,
  type Result as Earlier,
  type Trace as EarlierTrace,
} from "./joint-gain-panels";
import { teamSize } from "./shared-types";

export const panels = Object.fromEntries(
  Object.entries(previous).map(([k, d]) => [
    k,
    { ...d, first: d.first + 130000 },
  ]),
) as typeof previous;
export type { Counts, Panel };
export const references = ten;
export const primary = "fourWay";
export const eleven = [...references, primary] as const;
export const arms = ["firstDispatch", ...references, ...variants] as const;
export type Result = Omit<Earlier, "arm"> & { arm: (typeof arms)[number] };
export type Trace = EarlierTrace &
  Pick<Forecast, "mass" | "conditional"> & { later: boolean };
export type Row = {
  first: number;
  paced: Result[];
  raw: Result[];
  trace: Trace[];
};
export function run(
  team: Team,
  d: StreamDesign,
  pace: boolean,
  rule: Rule,
  model: Model,
  prior: Pick<ReturnType<typeof incumbents>, "config" | "prior">,
) {
  return runScreen(
    team,
    d,
    pace,
    rule,
    prior,
    (s) => decide(rule, model, d, pace, s),
    rule === primary,
    (f, s) => ({
      mass: f.mass,
      conditional: f.conditional,
      later: !!s.partner[individualNames.indexOf("later")],
    }),
  );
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
    throw new Error("INVALID_IMMEDIATE_SAMPLE");
  const prior = incumbents(),
    earlier = previousModel(),
    model = loadModel();
  const rows: Row[] = [];
  for (let i = first; i < first + size; i += teamSize) {
    const team = streamTeam(i, d, prior.config.setup);
    const reference = (
      arm: "firstDispatch" | (typeof references)[number],
      pace: boolean,
    ): Result => {
      if (arm === "jointGain")
        return previousRun(team, d, pace, arm, earlier, prior).result;
      const r = prior.policy(team, d, arm, pace);
      return { arm, counts: { ...r.counts, ...empty() }, changes: r.changes };
    };
    const next = (rule: Rule, pace: boolean) =>
      run(team, d, pace, rule, model, prior);
    const ordinary = reference("firstDispatch", true),
      p = next(primary, true);
    const paced = [
      ordinary,
      ...references.map((k) => reference(k, true)),
      ...variants.map((k) => (k === primary ? p.result : next(k, true).result)),
    ];
    const raw = [
      ordinary,
      ...references.map((k) => reference(k, false)),
      next(primary, false).result,
    ];
    rows.push({ first: i, paced, raw, trace: p.trace });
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
