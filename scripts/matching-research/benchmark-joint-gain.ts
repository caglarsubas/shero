import assert from "node:assert/strict";
import { audit as auditPrevious, fundedTrace } from "./benchmark-continuation";
import { audit as auditJoint } from "./benchmark-claimant";
import { deployment, exactWork, orders } from "./benchmark-proposal";
import { collectTeams } from "./benchmark-standby";
import { served } from "./claimant-model";
import { followUp } from "./continuous-trial";
import { teamsPerBlock, minutesPerPair } from "./continuous-workload";
import { outcomes } from "./joint-gain-fit";
import {
  design,
  loadModel,
  evidenceReason,
  variants,
  reasons,
  type Rule,
} from "./joint-gain-model";
import {
  arms,
  ten,
  panels,
  primary,
  references,
  type Counts,
  type Panel,
  type Result,
  type Row,
  type Trace,
} from "./joint-gain-panels";
import { teamSize } from "./shared-types";
import { seed, sum } from "./simulate";
import { criteria, identicalTeams } from "./standby-work";

const isNew = (arm: Result["arm"]): arm is Rule =>
  variants.some((k) => k === arm);
export function audit(
  { arm, counts: c }: Pick<Result, "arm" | "counts">,
  base: Counts,
  pace: boolean,
) {
  if (!isNew(arm)) {
    auditPrevious({ arm, counts: c }, base, pace);
    assert.equal(
      c.acceptedJoint +
        c.acceptedHarm +
        c.jointGains +
        c.adverse +
        c.claimDelays +
        c.afterGains +
        c.afterHarm,
      0,
    );
    return;
  }
  auditJoint({ arm: "comparable", counts: c }, base, pace, true);
  assert(
    c.swaps <= c.proposed &&
      c.proposed <= c.eligibleComparisons &&
      c.qualified <= c.proposed,
  );
  assert(
    c.postVeto <= c.proposed &&
      c.samePoolVeto <= c.postVeto &&
      c.sameClaimVeto <= c.samePoolVeto,
  );
  assert(
    c.postVetoSwaps <= Math.min(c.postVeto, c.swaps) &&
      c.swaps - c.postVetoSwaps <= c.proposed - c.postVeto,
  );
  assert.equal(
    c.claimDisplaced + c.selectedWide + c.selectedDownBand + c.peopleRemoved,
    0,
  );
  assert(
    c.acceptedJoint + 1e-10 >= design.minGain * c.swaps &&
      c.acceptedJoint + c.acceptedHarm <= c.swaps + 1e-10,
  );
  assert(c.acceptedRisk <= c.acceptedHarm + 1e-10);
  assert(
    c.nowLost <= c.claimDelays &&
      c.claimDelays <= c.adverse &&
      c.adverse + c.jointGains <= c.replays,
  );
  assert(
    c.afterGains <= c.jointGains &&
      c.afterHarm <= c.adverse &&
      c.afterGains + c.afterHarm <= c.postVetoSwaps,
  );
  if (arm === "retain") assert.equal(c.swaps, 0);
  if (arm !== "onlyGain") {
    assert(c.acceptedRisk <= design.maxImmediate * c.swaps + 1e-10);
    assert(c.acceptedHarm <= design.maxHarm * c.swaps + 1e-10);
  }
  if (arm === "estimates" || arm === "globalChecks")
    assert.equal(c.swaps, c.qualified);
  if (arm === primary) assert(c.swaps <= c.qualified);
}
export const matchedTrace = (rows: Row[]) => fundedTrace(rows, ten, primary);
export function traceSummary(rows: Trace[]) {
  const scored = rows.map((t) => ({ ...t, y: outcomes(t) }));
  function report(rs: typeof scored) {
    const total = (fn: (t: (typeof scored)[number]) => number) =>
      sum(rs.map(fn));
    return {
      n: rs.length,
      open: total((t) => +t.open),
      forecast: total((t) => t.gain),
      jointGains: total((t) => +t.y.gain),
      expectedLoss: total((t) => t.risk),
      immediate: total((t) => +t.y.immediate),
      expectedHarm: total((t) => t.harm),
      adverse: total((t) => +t.y.harm),
      delays: total((t) => +t.y.delay),
      improved: total((t) => +t.y.improved),
      unverified: total((t) => +(t.y.improved && t.y.unresolved)),
      delayedGains: total((t) => +(t.y.improved && t.y.delay)),
      immediateGains: total((t) => +(t.after === 0 && t.before !== 0)),
      fourGains: total(
        (t) => +(!served(t.before, "four") && served(t.after, "four")),
      ),
      fourLosses: total(
        (t) => +(served(t.before, "four") && !served(t.after, "four")),
      ),
      offerGains: total((t) => +(t.swap.offer && !t.original.offer)),
      offerLosses: total((t) => +(t.original.offer && !t.swap.offer)),
      metGains: total((t) => +(t.swap.meeting && !t.original.meeting)),
      metLosses: total((t) => +(t.original.meeting && !t.swap.meeting)),
    };
  }
  return {
    all: report(scored),
    initial: report(scored.filter((t) => !t.post)),
    after: report(scored.filter((t) => t.post)),
    samePool: report(scored.filter((t) => t.samePool)),
    sameClaim: report(scored.filter((t) => t.sameClaim)),
    qualified: report(scored.filter((t) => t.qualified)),
    afterQualified: report(scored.filter((t) => t.qualified && t.post)),
    decisions: Object.fromEntries(
      reasons.map((k) => [k, report(scored.filter((t) => t.action === k))]),
    ),
    byCondition: Object.fromEntries(
      [...new Set(scored.map((t) => t.key))]
        .sort()
        .map((key) => [key, report(scored.filter((t) => t.key === key))]),
    ),
  };
}
export function summarize(panel: Panel, teams: Row[]) {
  if (!Object.hasOwn(panels, panel))
    throw new Error("INVALID_JOINT_GAIN_PANEL");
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
  );
  return { ...header, sameTen: same, ...rest };
}
// Keep workload matching, diagnostics and selection audits identical when
// changing the forecast or adding a historical policy to the panel.
export function compare<
  A extends string,
  T extends Trace,
  S extends ReturnType<typeof traceSummary>,
>(
  panel: Panel,
  teams: {
    first: number;
    raw: (Omit<Result, "arm"> & { arm: A })[];
    paced: (Omit<Result, "arm"> & { arm: A })[];
    trace: T[];
  }[],
  d: (typeof panels)[Panel],
  primary: A,
  references: readonly A[],
  arms: readonly A[],
  model: Pick<ReturnType<typeof loadModel>, "support">,
  audit: (row: { arm: A; counts: Counts }, base: Counts, pace: boolean) => void,
  summarizeTrace: (t: T[]) => S,
  validateTrace?: (t: T) => void,
  authorize = (key: string) => evidenceReason(model.support[key]),
) {
  const perTeam = 12 + 2 * d.activeWeeks,
    policies = [...references, primary];
  assert.equal(teams.length * teamSize, d.pools);
  for (const [i, t] of teams.entries()) {
    assert.equal(t.first, d.first + i * teamSize);
    assert.deepEqual(
      t.raw.map((r) => r.arm),
      ["firstDispatch", ...policies],
    );
    assert.deepEqual(
      t.paced.map((r) => r.arm),
      arms,
    );
    assert.deepEqual(t.raw[0], t.paced[0]);
    const base = t.raw[0].counts;
    assert.equal(base.minutes + base.repeated + base.recovered, 0);
    for (const r of t.raw) audit(r, base, false);
    for (const r of t.paced) {
      assert(r.counts.minutes <= perTeam);
      audit(r, base, true);
    }
    const a = t.paced[t.paced.length - 1].counts;
    assert.equal(t.trace.length, a.proposed);
    assert.equal(t.trace.filter((x) => x.action === "accept").length, a.swaps);
    assert.equal(t.trace.filter((x) => x.qualified).length, a.qualified);
    for (const x of t.trace) {
      assert(
        x.key.startsWith(
          `${panel === "replication" ? "standard" : panel}/paced/${x.post ? "after" : "initial"}/`,
        ),
      );
      assert(Object.hasOwn(model.support, x.key) && reasons.includes(x.action));
      assert.equal(
        x.qualified,
        ["sparse", "unsafe", "unproven", "accept"].includes(x.action),
      );
      if (x.qualified) assert.equal(x.action, authorize(x.key));
      validateTrace?.(x);
      if (!x.open) assert.equal(x.gain, 0);
    }
  }
  const layout = {
    primary,
    controls: references,
    same: references,
    joint: true,
    ...criteria,
  };
  const pared = teams.map((t) => ({
    first: t.first,
    raw: t.paced.filter(
      (r) => r.arm === "firstDispatch" || policies.some((a) => a === r.arm),
    ),
  }));
  const outreach = exactWork<Counts>(pared, "outreach", layout);
  const a = outreach.results.find((r) => r.arm === primary);
  assert(a);
  const c = a.counts,
    trace = summarizeTrace(fundedTrace(teams, policies, primary)),
    accepted = trace.decisions.accept;
  assert.deepEqual(
    [
      trace.all.n,
      trace.after.n,
      trace.samePool.n,
      trace.sameClaim.n,
      trace.qualified.n,
    ],
    [c.proposed, c.postVeto, c.samePoolVeto, c.sameClaimVeto, c.qualified],
  );
  assert.deepEqual(
    [
      accepted.n,
      accepted.jointGains,
      accepted.immediate,
      accepted.adverse,
      accepted.delays,
      accepted.fourGains,
      accepted.fourLosses,
      accepted.offerGains,
      accepted.offerLosses,
      accepted.metGains,
      accepted.metLosses,
    ],
    [
      c.swaps,
      c.jointGains,
      c.nowLost,
      c.adverse,
      c.claimDelays,
      c.fourGained,
      c.fourLost,
      c.newOfferGained,
      c.newOfferLost,
      c.newMetGained,
      c.newMetLost,
    ],
  );
  const controls = arms.filter((k) => k !== "firstDispatch" && k !== primary);
  return {
    header: {
      synthetic: true,
      seed,
      panel,
      ...d,
      teamSize,
      teamsPerBlock,
      followUp,
      primary,
      orders,
      minutesPerPair,
      prospective: {
        perTeam,
        allowance: perTeam * teams.length,
        ...deployment<Counts>(
          teams.map((t) => t.paced),
          primary,
          controls,
          criteria,
        ),
      },
      outreach,
      trace,
    },
    same: identicalTeams<Counts>(teams, primary, references),
    rest: {
      variants: exactWork<Counts>(
        teams.map((t) => ({ first: t.first, raw: t.paced })),
        "outreach",
        { primary, controls, same: ["retain"], ...criteria },
      ),
      combined: exactWork<Counts>(pared, "combined", layout),
      unpaced: exactWork<Counts>(teams, "outreach", layout),
    },
  };
}
export async function collect(panel: Panel) {
  if (!Object.hasOwn(panels, panel))
    throw new Error("INVALID_JOINT_GAIN_PANEL");
  return collectTeams<Row>(
    panels[panel],
    panel,
    new URL("./joint-gain-panels.ts", import.meta.url),
  );
}
if (import.meta.main) {
  const k = process.argv[2] as Panel;
  console.log(JSON.stringify(summarize(k, await collect(k)), null, 2));
}
