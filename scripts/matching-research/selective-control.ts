import assert from "node:assert/strict";
import type { configuration } from "./arrival-panels";
import { controlled, type Switch } from "./claimant-control";
import { served, type Model as Prior } from "./claimant-model";
import { compareSwitch } from "./claimant-probe";
import type { streamTeam, StreamDesign } from "./continuous-trial";
import { cells, input, type Cell } from "./paired-model";
import { forecast, reason, type Model, type Rule } from "./selective-model";
import { nominations } from "./selective-sample";
import { replayPolicy } from "./standby-panels";

export const decisions = [
  "accept",
  "decline",
  "risk",
  "sparse",
  "uncertain",
] as const;
type Reason = (typeof decisions)[number];
const metrics = [
  "Count",
  "ExpectedLoss",
  "Replays",
  "NowLoss",
  "NowGain",
  "FourLoss",
  "FourGain",
] as const;
export function emptyDecisions() {
  const counts = {} as Record<
    | `${Reason}${(typeof metrics)[number]}`
    | `${Cell}Nominated`
    | `${Cell}Accepted`,
    number
  >;
  for (const r of decisions) for (const m of metrics) counts[`${r}${m}`] = 0;
  for (const c of cells) {
    counts[`${c}Nominated`] = 0;
    counts[`${c}Accepted`] = 0;
  }
  return { ...counts, eligibleComparisons: 0 };
}
export function review(rule: Rule, model: Model, prior: Prior, force?: Switch) {
  const counts = emptyDecisions();
  const recorded = new Map<Switch, Reason>();
  const refused: Switch[] = [];
  let injected = false;
  const guard = nominations(
    (change, pair) => {
      const f = forecast(model, input(pair, prior));
      const r = reason(rule, f, model.support);
      if (force && force.pool === change.pool && force.week === change.week) {
        assert.deepEqual(change, force);
        assert(r !== "accept" && !injected);
        injected = true;
        return true;
      }
      recorded.set(change, r);
      counts[`${r}Count`]++;
      counts[`${r}ExpectedLoss`] += f.risk;
      counts[`${f.cell}Nominated`]++;
      if (r === "accept") counts[`${f.cell}Accepted`]++;
      else refused.push(change);
      return r === "accept";
    },
    () => {
      counts.eligibleComparisons++;
    },
  );
  function outcome(
    change: Switch,
    before: number | null,
    after: number | null,
  ) {
    const r = recorded.get(change);
    assert(r);
    recorded.delete(change);
    counts[`${r}Replays`]++;
    for (const h of ["now", "four"] as const) {
      const k = h === "now" ? "Now" : "Four";
      const a = served(before, h),
        b = served(after, h);
      counts[`${r}${k}Loss`] += +(a && !b);
      counts[`${r}${k}Gain`] += +(!a && b);
    }
  }
  return {
    guard,
    counts,
    refused,
    outcome,
    check() {
      assert(!force || injected);
    },
  };
}

// Diagnostic only. Force one vetoed change on its exact incoming history,
// then continue the original policy. No labels flow back into planning.
export function replayVetoes(
  team: ReturnType<typeof streamTeam>,
  d: StreamDesign,
  config: ReturnType<typeof configuration>,
  prior: Prior,
  model: Model,
  actual: ReturnType<typeof replayPolicy>["decision"],
  screen: ReturnType<typeof review>,
) {
  for (const change of screen.refused) {
    const branch = review("selective", model, prior, change);
    const controls = controlled("comparable", prior, undefined, branch.guard);
    const { decision } = replayPolicy(
      team,
      d,
      "guarded",
      true,
      config,
      "joint",
      controls,
    );
    branch.check();
    const { before, after } = compareSwitch(change, actual, decision);
    screen.outcome(change, before, after);
  }
}
