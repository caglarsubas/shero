import assert from "node:assert/strict";
import { fundedTrace } from "./benchmark-continuation";
import {
  audit as auditPrior,
  compare,
  traceSummary as earlier,
} from "./benchmark-joint-gain";
import { collectTeams } from "./benchmark-standby";
import { targets } from "./immediate-fit";
import { loadModel, mixture, states } from "./immediate-model";
import {
  arms,
  eleven,
  panels,
  primary,
  references,
  type Counts,
  type Panel,
  type Result,
  type Row,
  type Trace,
} from "./immediate-panels";
import { stateSummary } from "./immediate-scores";
import { unit } from "./proposal-model";
import { sum } from "./simulate";

export function audit(
  { arm, counts }: Pick<Result, "arm" | "counts">,
  base: Counts,
  pace: boolean,
) {
  auditPrior(
    {
      arm:
        arm === primary
          ? "jointGain"
          : arm === "independent"
            ? "estimates"
            : arm,
      counts,
    },
    base,
    pace,
  );
}
export function checkTrace(t: Trace) {
  const { mass, conditional } = t;
  assert(Math.abs(sum(states.map((k) => mass[k])) - 1) < 1e-12);
  for (const k of states) {
    const c = conditional[k];
    assert(unit(mass[k]) && Object.values(c).every(unit));
    assert(c.offer <= c.improved && c.meeting <= c.improved + 1e-12);
    assert(c.offer + c.meeting + 1e-12 >= c.improved && c.gain <= c.improved);
    assert(c.gain + c.harm <= 1 + 1e-12);
    if (!t.open) assert.equal(c.improved, 0);
    if (k === "both" || k === "replacementOnly")
      assert.equal(c.gain, c.improved);
  }
  assert.equal(conditional.originalOnly.harm, 1);
  assert.equal(conditional.originalOnly.gain, 0);
  const m = mixture(mass, conditional);
  assert.equal(t.risk, mass.originalOnly);
  assert.equal(t.gain, m.gain);
  assert.equal(t.harm, m.harm);
}
export const matchedTrace = (rows: Row[]) => fundedTrace(rows, eleven, primary);
export function traceSummary(rows: Trace[]) {
  const scored = rows.map((t) => ({ f: t, y: targets(t), open: t.open }));
  const groups = {
    all: () => true,
    open: (t: Trace) => t.open,
    after: (t: Trace) => t.post,
    limitedClaim: (t: Trace) => t.key.split("/").at(-1)?.startsWith("single"),
    laterReplacement: (t: Trace) => t.later,
    limitedReplacement: (t: Trace) => t.key.endsWith("Single"),
    laterSingle: (t: Trace) => t.later && t.key.endsWith("Single"),
    qualified: (t: Trace) => t.qualified,
    approved: (t: Trace) => t.action === "accept",
  };
  return {
    ...earlier(rows),
    byState: Object.fromEntries(
      Object.entries(groups).map(([g, test]) => [
        g,
        stateSummary(scored.filter((t) => test(t.f))),
      ]),
    ),
  };
}
export function summarize(panel: Panel, teams: Row[]) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_IMMEDIATE_PANEL");
  const { header, same, rest } = compare(
    panel,
    teams,
    panels[panel],
    primary,
    references,
    arms,
    loadModel(),
    audit,
    traceSummary,
    checkTrace,
  );
  return { ...header, sameEleven: same, ...rest };
}
export async function collect(panel: Panel) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_IMMEDIATE_PANEL");
  return collectTeams<Row>(
    panels[panel],
    panel,
    new URL("./immediate-panels.ts", import.meta.url),
  );
}
if (import.meta.main) {
  const k = process.argv[2] as Panel;
  console.log(JSON.stringify(summarize(k, await collect(k)), null, 2));
}
