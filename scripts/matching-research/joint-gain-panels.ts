import assert from "node:assert/strict";
import { emptyPairs } from "./claimant-probe";
import {
  panels as previous,
  incumbents,
  nine,
  empty as previousCounts,
  type Panel,
  type Result as Earlier,
} from "./continuation-panels";
import { phase, possible } from "./continuation-model";
import {
  probe,
  tracker,
  type Attempt,
  type Decision,
  type Decide,
  type Team,
  type Outcomes,
  type State,
} from "./continuation-replay";
import { streamTeam, type StreamDesign } from "./continuous-trial";
import { evaluate } from "./joint-panels";
import { outcomes } from "./joint-gain-fit";
import {
  decide,
  loadModel,
  variants,
  type Rule,
  type Model,
  type Reason,
  type Forecast,
} from "./joint-gain-model";
import { emptyEffects } from "./paired-control";
import { emptyDecisions } from "./selective-control";
import { teamSize } from "./shared-types";

export const panels = Object.fromEntries(
  Object.entries(previous).map(([k, d]) => [
    k,
    { ...d, first: d.first + 130000 },
  ]),
) as typeof previous;
export type { Panel };
export const references = nine;
export const primary = "jointGain";
export const ten = [...references, primary] as const;
export const arms = ["firstDispatch", ...references, ...variants] as const;
export const empty = () => ({
  acceptedJoint: 0,
  acceptedHarm: 0,
  jointGains: 0,
  claimDelays: 0,
  adverse: 0,
  afterGains: 0,
  afterHarm: 0,
});
export type Counts = Earlier["counts"] & ReturnType<typeof empty>;
export type Result = {
  arm: (typeof arms)[number];
  counts: Counts;
  changes: Earlier["changes"];
};
export type Trace = Outcomes & {
  key: string;
  action: Reason;
  post: boolean;
  samePool: boolean;
  sameClaim: boolean;
  open: boolean;
  gain: number;
  risk: number;
  harm: number;
  qualified: boolean;
};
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
  { prior, config }: Pick<ReturnType<typeof incumbents>, "prior" | "config">,
) {
  return runScreen(
    team,
    d,
    pace,
    rule,
    { prior, config },
    (s) => decide(rule, model, d, pace, s),
    rule === primary,
    () => ({}),
  );
}
export function runScreen<
  R extends string,
  F extends Forecast,
  T extends object,
>(
  team: Team,
  d: StreamDesign,
  pace: boolean,
  rule: R,
  { prior, config }: Pick<ReturnType<typeof incumbents>, "prior" | "config">,
  evaluateRule: (s: State) => {
    key: string;
    f: F;
    reason: Reason;
    qualified: boolean;
  },
  fullTrace: boolean,
  details: (f: F, s: State) => T,
  observe?: (e: Attempt, original: Decision, swap: Decision) => void,
) {
  const action: Decide = (s) => evaluateRule(s).reason === "accept";
  const screen = tracker(prior, action);
  const { result, decision } = evaluate(
    team,
    d,
    "joint",
    pace,
    config,
    screen.controls,
  );
  const comparable = screen.check(),
    pairs = emptyPairs(),
    trace: (Trace & T)[] = [];
  const counts = { ...previousCounts(), ...empty() };
  for (const event of screen.events) {
    const s = event.state,
      post = phase(s) === "after";
    const { key, f, reason, qualified } = evaluateRule(s);
    assert.equal(event.accepted, reason === "accept");
    counts.proposed++;
    counts.postVeto += +post;
    counts.samePoolVeto += +(s.history.pool > 0);
    counts.sameClaimVeto += +(s.history.claim > 0);
    counts.qualified += +qualified;
    if (event.accepted) {
      counts.postVetoSwaps += +post;
      counts.acceptedJoint += f.gain;
      counts.acceptedRisk += f.immediate;
      counts.acceptedHarm += f.harm;
    }
    // Leave unpaced and declined control decisions out of the diagnostic
    // budget. The primary paced arm replays every eligible nomination.
    if (!pace || (!event.accepted && !fullTrace)) continue;
    const labels = probe(
      team,
      d,
      pace,
      config,
      prior,
      action,
      decision,
      event,
      pairs,
      observe ? (a, b) => observe(event, a, b) : undefined,
    );
    if (event.accepted) {
      const y = outcomes(labels);
      counts.jointGains += +y.gain;
      counts.claimDelays += +y.delay;
      counts.adverse += +y.harm;
      counts.afterGains += +(post && y.gain);
      counts.afterHarm += +(post && y.harm);
    }
    if (fullTrace)
      trace.push({
        ...details(f, s),
        ...labels,
        key,
        post,
        samePool: !!s.history.pool,
        sameClaim: !!s.history.claim,
        action: reason,
        qualified,
        open: possible(s, "meeting"),
        gain: f.gain,
        risk: f.immediate,
        harm: f.harm,
      });
  }
  const metrics: Counts = {
    ...result.counts,
    ...screen.controls.counts,
    ...pairs,
    ...emptyEffects(),
    ...emptyDecisions(),
    eligibleComparisons: comparable,
    ...counts,
  };
  assert.equal(metrics.swaps, screen.controls.changes.length);
  return {
    result: { arm: rule, counts: metrics, changes: result.changes },
    trace,
    decision,
  };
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
    throw new Error("INVALID_JOINT_GAIN_SAMPLE");
  const prior = incumbents(),
    model = loadModel();
  const rows: Row[] = [];
  for (let i = first; i < first + size; i += teamSize) {
    const team = streamTeam(i, d, prior.config.setup);
    const reference = (
      arm: "firstDispatch" | (typeof references)[number],
      pace: boolean,
    ): Result => {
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
