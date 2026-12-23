import assert from "node:assert/strict";
import { fundedTrace } from "./benchmark-continuation";
import { audit as earlier } from "./benchmark-immediate";
import {
  compare,
  traceSummary as earlierSummary,
} from "./benchmark-joint-gain";
import { aggregate } from "./benchmark-screened-fit";
import { collectTeams } from "./benchmark-standby";
import { followUp as horizon } from "./continuous-trial";
import { matchWork, permutation, teamsPerBlock } from "./continuous-workload";
import { round } from "./immediate-scores";
import { outcomes } from "./joint-gain-fit";
import { affected, followUp, loses, record } from "./screened-impact";
import {
  authorize,
  coherent,
  gate,
  loadModel,
  predict,
  vector,
  type Model,
} from "./screened-model";
import {
  arms,
  panels,
  primary,
  references,
  twelve,
  type Counts,
  type Panel,
  type Result,
  type Row,
  type Trace,
} from "./screened-panels";
import { variable } from "./screened-sample";
import { sum } from "./simulate";

export function audit(
  { arm, counts }: Pick<Result, "arm" | "counts">,
  base: Counts,
  pace: boolean,
) {
  const kind =
    arm === primary
      ? "fourWay"
      : arm === "postRisk" ||
          arm === "firstGuard" ||
          arm === "stressGuard" ||
          arm === "screenOnly"
        ? "estimates"
        : arm;
  earlier({ arm: kind, counts }, base, pace);
}
export function checkTrace(model: Model, t: Trace) {
  if (!t.q) {
    assert(!t.qualified);
    return;
  }
  assert(t.open && coherent(t.q));
  assert.deepEqual(t.q, predict(model.fit, t.key, t.risk));
  const g = gate(primary, t.q);
  assert.equal(t.qualified, g === "accept");
  assert.equal(t.action, t.qualified ? authorize(model.support[t.key]) : g);
}
export const matchedTrace = (rows: Row[]) => fundedTrace(rows, twelve, primary);
export function traceSummary(rows: Trace[]) {
  const selected = rows.filter((t) => t.q !== null);
  function report(ts: Trace[]) {
    const actual = ts.map(outcomes);
    return {
      n: ts.length,
      priorImmediate: round(sum(ts.map((t) => t.risk))),
      priorHarm: round(sum(ts.map((t) => t.harm))),
      priorGain: round(sum(ts.map((t) => t.gain))),
      predicted: vector((k) =>
        round(
          sum(
            ts.map((t) => {
              assert(t.q);
              return t.q[k];
            }),
          ),
        ),
      ),
      observed: {
        immediate: actual.filter((t) => t.immediate).length,
        harm: actual.filter((t) => t.harm).length,
        gain: actual.filter((t) => t.gain).length,
        first: ts.filter((t) => loses(t.access.all)).length,
        future: ts.filter((t) => loses(t.access.future)).length,
        futureSingle: ts.filter((t) => loses(t.access.futureSingle)).length,
      },
      impact: aggregate(ts.map((t) => t.access)),
    };
  }
  return {
    ...earlierSummary(rows),
    selected: report(selected),
    afterScreen: report(selected.filter((t) => t.post)),
    firstGuard: report(
      selected.filter((t) => t.q && gate("firstGuard", t.q) === "accept"),
    ),
    approved: report(selected.filter((t) => t.action === "accept")),
  };
}
// Reconstruct the first pre-drawn funding order for each comparison. An
// unfunded team still receives ordinary service in that arm.
export function timing(
  rows: (Pick<Row, "first" | "times"> & {
    paced: { arm: Result["arm"]; counts: Pick<Counts, "minutes"> }[];
  })[],
  active: number,
  diagnostic = false,
) {
  const policies = diagnostic ? arms.slice(1) : [...twelve];
  const old = policies.indexOf("fourWay"),
    next = policies.indexOf(diagnostic ? "screenOnly" : primary);
  assert(old >= 0 && next >= 0 && rows.length % teamsPerBlock === 0);
  const access = affected(),
    follow = followUp();
  let minutes = 0,
    lossTeams = 0,
    changedFunding = 0,
    censored = 0;
  for (let i = 0; i < rows.length; i += teamsPerBlock) {
    const block = rows.slice(i, i + teamsPerBlock);
    const costs = policies.map((arm) =>
      block.map((r) => {
        const result = r.paced.find((x) => x.arm === arm);
        assert(result);
        return result.counts.minutes;
      }),
    );
    const { selected, target } = matchWork(
      costs,
      permutation(block[0].first, 0),
    );
    minutes += target;
    for (const [j, r] of block.entries()) {
      const a = selected[old][j],
        b = selected[next][j];
      changedFunding += +(a !== b);
      const start = access.all.delayed + access.all.missed;
      for (const [t, s, base, last, only, current] of r.times) {
        if (t + 4 > active + horizon) censored++;
        record(
          access,
          t,
          s,
          a ? last : base,
          b ? (diagnostic ? only : current) : base,
          0,
          true,
          active,
          active + horizon,
          follow,
        );
      }
      lossTeams += +(access.all.delayed + access.all.missed > start);
    }
  }
  assert.equal(
    access.all.missed + access.all.delayed,
    follow.resolved + follow.unresolved + follow.incomplete,
  );
  assert.equal(access.all.recovered, follow.resolved);
  return { minutes, changedFunding, lossTeams, censored, access, follow };
}
export function summarize(panel: Panel, teams: Row[]) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_SCREENED_PANEL");
  const d = panels[panel],
    model = loadModel();
  const { header, same, rest } = compare(
    panel,
    teams,
    d,
    primary,
    references,
    arms,
    model,
    audit,
    traceSummary,
    (t) => checkTrace(model, t),
    (key) => authorize(model.support[key]),
  );
  const policy = timing(teams, d.activeWeeks),
    diagnostic = timing(teams, d.activeWeeks, true);
  assert.equal(policy.minutes, header.outreach.minutes);
  assert.equal(diagnostic.minutes, rest.variants.minutes);
  return {
    ...header,
    variableTeams: teams.filter((t) => variable(t.first)).length,
    firstOffers: { policy, diagnostic },
    sameTwelve: same,
    ...rest,
  };
}
export async function collect(panel: Panel) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_SCREENED_PANEL");
  return collectTeams<Row>(
    panels[panel],
    panel,
    new URL("./screened-panels.ts", import.meta.url),
  );
}
if (import.meta.main) {
  const k = process.argv[2] as Panel;
  console.log(JSON.stringify(summarize(k, await collect(k)), null, 2));
}
