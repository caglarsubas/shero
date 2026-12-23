import assert from "node:assert/strict";
import { policies, recoveries, shared } from "./continuous-panels";
import { loadPaths } from "./continuous-risk";
import { setupStream, streamTeam, type StreamDesign } from "./continuous-trial";
import { loadInstrument } from "./counterfactual-model";
import {
  runExisting,
  teamMeasures,
  type Arm as Prior,
} from "./counterfactual-panels";
import { methods } from "./counterfactual-policy";
import {
  buildRule,
  loadModel,
  loadOffsets,
  needsOffsets,
  variants,
  type Variant,
} from "./proposal-model";
import { proposalPolicy } from "./proposal-state";
import { teamSize } from "./shared-types";

const normal = {
  first: 290000,
  pools: 2048,
  activeWeeks: 26,
  busy: false,
  pressure: false,
};
export const panels = {
  standard: normal,
  replication: { ...normal, first: 293000 },
  busy: { ...normal, first: 296000, busy: true, pools: 1024 },
  pressure: { ...normal, first: 299000, busy: true, pressure: true },
  annual: { ...normal, first: 302000, activeWeeks: 52 },
  annualPressure: {
    ...normal,
    first: 305000,
    activeWeeks: 52,
    pools: 1024,
    busy: true,
    pressure: true,
  },
} as const;
export type Panel = keyof typeof panels;
export type Arm = Prior | Variant;
export const pacedArms = [
  "together",
  "adaptive",
  "trajectory",
  "protectedPath",
  "counterfactual",
  "deadlineReserve",
  ...variants,
] as const;
export function arms(panel: Panel): Arm[] {
  return [
    ...policies,
    // Experiment 18 calibrated its pressure-specific cutoff only at 26 weeks.
    ...(panel === "pressure" ? ["pressurePath" as const] : []),
    ...methods,
    "deadlineReserve",
    ...variants,
  ];
}
export function system() {
  return {
    setup: setupStream(),
    heads: loadPaths(),
    instrument: loadInstrument(),
    model: loadModel(),
    offsets: loadOffsets(),
  };
}
function isNew(arm: Arm): arm is Variant {
  return variants.some((k) => k === arm);
}
export function evaluate(
  team: ReturnType<typeof streamTeam>,
  d: StreamDesign,
  arm: Arm,
  pace: boolean,
  config: ReturnType<typeof system>,
) {
  const { setup, heads, instrument, model, offsets } = config;
  const screening = {
    screened: 0,
    individual: 0,
    access: 0,
    repeat: 0,
    meeting: 0,
    recovery: 0,
  };
  let decision: ReturnType<typeof runExisting>["decision"];
  if (isNew(arm)) {
    const check = buildRule(
      model,
      arm,
      needsOffsets(arm) ? offsets : undefined,
    );
    const policy = proposalPolicy(
      team,
      d,
      instrument,
      pace,
      check,
      (_c, input, choice, chosen) => {
        if (!chosen) return;
        screening.screened++;
        if (!choice.allow) {
          const reason = check(input).reason;
          assert(reason);
          screening[reason]++;
        }
      },
    );
    const { rank, allow, record, opening, paceBudget } = policy;
    decision = shared(team, d, setup, heads, "openAdaptive", {
      rank,
      allow,
      record,
      opening,
      paceBudget,
    });
    const { individual, access, repeat, meeting, recovery } = screening;
    assert.equal(
      individual + access + repeat + meeting + recovery,
      decision.desk.blockedByRisk,
    );
  } else
    decision = runExisting(
      team,
      d,
      setup,
      heads,
      instrument,
      arm,
      pace,
    ).decision;
  const summary = outcome(team, d, decision, pace);
  return {
    arm,
    counts: { ...summary.counts, ...screening },
    changes: summary.changes,
  };
}
export function outcome(
  team: ReturnType<typeof streamTeam>,
  d: StreamDesign,
  decision: ReturnType<typeof runExisting>["decision"],
  pace: boolean,
) {
  const summary = teamMeasures(team, d, decision, pace);
  // Only the exact reference claim (member, opening week, cause) earns
  // credit. A person can have just one outstanding claim at the end.
  const recovered = decision.rows.flatMap((r, i) =>
    recoveries(r.trial, team[i].base).served.map(
      (v) => 1 + i + teamSize * v.id,
    ),
  );
  assert.equal(recovered.length, summary.counts.recovered);
  assert.equal(new Set(recovered).size, recovered.length);
  return {
    counts: summary.counts,
    changes: { ...summary.changes, recovered },
  };
}
export type Result = ReturnType<typeof evaluate>;
export type Counts = Result["counts"];
export type TeamRow = { first: number; raw: Result[]; paced: Result[] };
export function simulate(panel: Panel, first: number, pools: number) {
  const d = panels[panel];
  if (
    !Object.hasOwn(panels, panel) ||
    !Number.isSafeInteger(first) ||
    !Number.isSafeInteger(pools) ||
    pools <= 0 ||
    pools % teamSize ||
    first % teamSize ||
    first < d.first ||
    first + pools > d.first + d.pools
  )
    throw new Error("INVALID_PROPOSAL_PANEL");
  const config = system(),
    rows: TeamRow[] = [];
  for (let i = first; i < first + pools; i += teamSize) {
    const team = streamTeam(i, d, config.setup);
    const raw = arms(panel).map((k) => evaluate(team, d, k, false, config));
    const paced = pacedArms.map((k) => evaluate(team, d, k, true, config));
    const base = raw[0].counts;
    for (const { counts: c } of [...raw, ...paced]) {
      for (const k of [
        "people",
        "later",
        "limited",
        "afterEleven",
        "outstanding",
        "blocked",
        "followUpPeople",
        "followUpMature",
      ] as const)
        assert.equal(c[k], base[k]);
      assert.equal(c.laterMet - base.laterMet, c.laterGained - c.laterLost);
      assert(c.recovered <= c.outstanding && c.unrecovered <= c.repeated);
    }
    rows.push({ first: i, raw, paced });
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
