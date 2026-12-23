import assert from "node:assert/strict";
import { configuration } from "./arrival-panels";
import { loadModel as loadPrior, type Model as Prior } from "./claimant-model";
import { emptyPairs } from "./claimant-probe";
import { streamTeam, type StreamDesign } from "./continuous-trial";
import {
  decide,
  loadModel,
  phase,
  variants,
  qualifies,
  type Rule,
  type Model,
  type Reason,
  type Phase,
} from "./continuation-model";
import {
  probe,
  tracker,
  type Config,
  type Team,
  type Decide,
  type Outcomes,
} from "./continuation-replay";
import { evaluate } from "./joint-panels";
import { emptyEffects } from "./paired-control";
import { loadModel as loadPaired } from "./paired-model";
import { emptyDecisions } from "./selective-control";
import { loadModel as loadSelective } from "./selective-model";
import {
  panels as previous,
  eight,
  policy as existing,
  type Panel,
  type Result as Earlier,
} from "./selective-panels";
import { teamSize } from "./shared-types";
export const panels = Object.fromEntries(
  Object.entries(previous).map(([k, d]) => [
    k,
    { ...d, first: d.first + 110000 },
  ]),
) as Record<Panel, StreamDesign & { first: number; pools: number }>;
export type { Panel };
export const references = eight;
export const primary = "continuation";
export const nine = [...references, primary] as const;
export const arms = ["firstDispatch", ...references, ...variants] as const;
type Extra = {
  proposed: number;
  postVeto: number;
  postVetoSwaps: number;
  samePoolVeto: number;
  sameClaimVeto: number;
  acceptedLift: number;
  acceptedRisk: number;
  qualified: number;
};
export const empty = (): Extra => ({
  proposed: 0,
  postVeto: 0,
  postVetoSwaps: 0,
  samePoolVeto: 0,
  sameClaimVeto: 0,
  acceptedLift: 0,
  acceptedRisk: 0,
  qualified: 0,
});
export type Counts = Earlier["counts"] & Extra;
export type Result = {
  arm: (typeof arms)[number];
  counts: Counts;
  changes: Earlier["changes"];
};
export type Trace = Outcomes & {
  phase: Phase;
  key: string;
  reason: Reason;
  samePool: boolean;
  sameClaim: boolean;
  risk: number;
  forecastOffer: number;
  forecastMet: number;
  forecastNext: number;
};
export type Row = {
  first: number;
  raw: Result[];
  paced: Result[];
  trace: Trace[];
};
export function run(
  team: Team,
  d: StreamDesign,
  rule: Rule,
  pace: boolean,
  config: Config,
  prior: Prior,
  model: Model,
  includeTrace = true,
): { result: Result; trace: Trace[] } {
  const action: Decide = (s) =>
    decide(rule, model, d, pace, s).reason === "accept";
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
    counts = empty(),
    pairs = emptyPairs();
  const trace: Trace[] = [];
  for (const event of screen.events) {
    const s = event.state,
      post = phase(s) === "after";
    const { key, f, reason } = decide(rule, model, d, pace, s);
    assert.equal(event.accepted, reason === "accept");
    counts.proposed++;
    counts.postVeto += +post;
    counts.samePoolVeto += Number(s.history.pool > 0);
    counts.sameClaimVeto += Number(s.history.claim > 0);
    counts.qualified += Number(qualifies(f));
    if (event.accepted) {
      counts.postVetoSwaps += +post;
      counts.acceptedLift += f.partner.offer.difference;
      counts.acceptedRisk += f.risk;
    }
    if (!pace || (!event.accepted && (rule !== primary || !includeTrace)))
      continue;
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
    );
    if (includeTrace && rule === primary)
      trace.push({
        ...labels,
        key,
        reason,
        phase: phase(s),
        samePool: !!s.history.pool,
        sameClaim: !!s.history.claim,
        risk: f.risk,
        forecastOffer: f.partner.offer.difference,
        forecastMet: f.partner.meeting.difference,
        forecastNext: f.partner.opportunity.difference,
      });
  }
  assert.equal(result.counts.swaps, screen.controls.changes.length);
  const metrics = {
    ...result.counts,
    ...screen.controls.counts,
    ...pairs,
    ...emptyEffects(),
    ...emptyDecisions(),
    eligibleComparisons: comparable,
    ...counts,
  };
  return {
    result: { arm: rule, counts: metrics, changes: result.changes },
    trace,
  };
}
export function incumbents() {
  const config = configuration(),
    prior = loadPrior(),
    paired = loadPaired(),
    selective = loadSelective(),
    model = loadModel();
  const policy = (
    team: Team,
    d: StreamDesign,
    arm: "firstDispatch" | (typeof nine)[number],
    pace: boolean,
  ): Result => {
    if (arm === primary)
      return run(team, d, arm, pace, config, prior, model, false).result;
    const r = existing(team, d, arm, pace, config, prior, paired, selective);
    assert.equal(r.arm, arm);
    return { arm, changes: r.changes, counts: { ...r.counts, ...empty() } };
  };
  return { config, prior, model, policy };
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
    throw new Error("INVALID_CONTINUATION_SAMPLE");
  const { config, prior, model, policy } = incumbents();
  const rows: Row[] = [];
  for (let i = first; i < first + size; i += teamSize) {
    const team = streamTeam(i, d, config.setup);
    const reference = (
      arm: "firstDispatch" | (typeof references)[number],
      pace: boolean,
    ) => policy(team, d, arm, pace);
    const next = (rule: Rule, pace: boolean) =>
      run(team, d, rule, pace, config, prior, model);
    const ordinary = reference("firstDispatch", true);
    const proposal = next(primary, true);
    const paced = [
      ordinary,
      ...references.map((k) => reference(k, true)),
      ...variants.map((k) =>
        k === primary ? proposal.result : next(k, true).result,
      ),
    ];
    const raw = [
      ordinary,
      ...references.map((k) => reference(k, false)),
      next(primary, false).result,
    ];
    rows.push({ first: i, raw, paced, trace: proposal.trace });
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
