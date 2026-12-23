import assert from "node:assert/strict";
import {
  counts,
  policies,
  shared,
  separate,
  type Policy,
} from "./continuous-panels";
import { loadPaths } from "./continuous-risk";
import { setupStream, streamTeam, type StreamDesign } from "./continuous-trial";
import { loadInstrument } from "./counterfactual-model";
import {
  decisionCounts,
  methods,
  personalRule,
  type Method,
} from "./counterfactual-policy";
import { effects } from "./counterfactual-pairs";
import { teamSize } from "./shared-types";
import { sum } from "./simulate";

const normal = {
  first: 230000,
  pools: 2048,
  activeWeeks: 26,
  busy: false,
  pressure: false,
};
export const experiments = {
  standard: normal,
  replication: { ...normal, first: 233000 },
  busy: { ...normal, first: 236000, busy: true },
  annual: { ...normal, first: 239000, pools: 1024, activeWeeks: 52 },
  confirmation: { ...normal, first: 250000, pools: 4096 },
  stressCheck: {
    ...normal,
    first: 256000,
    pools: 4096,
    busy: true,
    pressure: true,
  },
  pressure: {
    ...normal,
    first: 241000,
    pools: 4096,
    busy: true,
    pressure: true,
  },
} as const;
export type Panel = keyof typeof experiments;
export type Arm = Policy | Method;
export const pacedArms = [
  "together",
  "adaptive",
  "trajectory",
  "protectedPath",
  "jointRisk",
  "counterfactual",
] as const;
export function focusFor(panel: Panel) {
  return panel === "confirmation" || panel === "stressCheck"
    ? "deadlineReserve"
    : "counterfactual";
}
const extra = (panel: Panel) =>
  focusFor(panel) === "deadlineReserve" ? ["deadlineReserve" as const] : [];
export const pacedFor = (panel: Panel) => [...pacedArms, ...extra(panel)];
export function arms(panel: Panel): Arm[] {
  return [
    ...policies,
    ...(experiments[panel].pressure ? ["pressurePath" as const] : []),
    ...methods,
    ...extra(panel),
  ];
}
type Team = ReturnType<typeof streamTeam>;
type Study = ReturnType<typeof setupStream>;
type Decision = ReturnType<typeof separate>;

// Sparse changes vs the same no-outreach replay. Keys are local to a team.
// A signed change of +1/-1 represents a new/lost deadline success.
function changes(team: Team, d: StreamDesign, run: Decision) {
  const repeated: number[] = [],
    laterOffers: number[] = [],
    laterMeetings: number[] = [];
  for (const [i, r] of run.rows.entries()) {
    const x = team[i],
      { arrival } = x.world.pool.w.tape,
      ref = x.base.run.history;
    const diff = effects(arrival, ref, r.trial.run.history, ref);
    for (const [id, e] of diff.entries()) {
      if (arrival[id] >= d.activeWeeks) continue;
      const key = 1 + id * teamSize + i;
      if (e.added) repeated.push(key);
      if (!arrival[id]) continue;
      if (e.gainedOffer || e.lostOffer)
        laterOffers.push(e.gainedOffer ? key : -key);
      if (e.gainedMeeting || e.lostMeeting)
        laterMeetings.push(e.gainedMeeting ? key : -key);
    }
  }
  return { repeated, laterOffers, laterMeetings };
}
export function runExisting(
  team: Team,
  d: StreamDesign,
  setup: Study,
  heads: ReturnType<typeof loadPaths>,
  instrument: ReturnType<typeof loadInstrument>,
  arm: Arm,
  paced: boolean,
) {
  let decision: Decision;
  let stats = decisionCounts();
  const isPersonal = (x: Arm): x is Method =>
    x === "deadlineReserve" || methods.some((m) => x === m);
  if (arm === "reserved" || arm === "balancedCap" || arm === "firstDispatch") {
    assert(!paced);
    decision = separate(team, d, setup, arm);
  } else if (isPersonal(arm)) {
    const rule = personalRule(team, d, instrument, arm);
    decision = shared(team, d, setup, heads, "openAdaptive", {
      ...rule.controls,
      paceBudget: paced,
    });
    stats = rule.counters;
    assert.equal(
      stats.member + stats.access + stats.futureRepeat + stats.futureAccess,
      decision.desk.blockedByRisk,
    );
  } else decision = shared(team, d, setup, heads, arm, { paceBudget: paced });
  return { decision, stats };
}
export function teamMeasures(
  team: Team,
  d: StreamDesign,
  decision: Decision,
  paced: boolean,
) {
  const c = counts(team, d, decision);
  const access = changes(team, d, decision);
  assert.equal(c.repeated, access.repeated.length);
  assert.equal(c.laterLost, access.laterMeetings.filter((x) => x < 0).length);
  assert.equal(c.laterGained, access.laterMeetings.filter((x) => x > 0).length);
  assert.equal(
    c.laterOfferLost,
    access.laterOffers.filter((x) => x < 0).length,
  );
  const laterOffered = sum(
    decision.rows.map((r) => r.impact.groups.later.offered28),
  );
  const limitedOffered = sum(
    decision.rows.map((r) => r.impact.groups.oneWindow.offered28),
  );
  if (paced) assert(c.minutes <= 12 + 2 * d.activeWeeks);
  return { counts: { ...c, laterOffered, limitedOffered }, changes: access };
}
function evaluate(
  team: Team,
  d: StreamDesign,
  setup: Study,
  heads: ReturnType<typeof loadPaths>,
  instrument: ReturnType<typeof loadInstrument>,
  arm: Arm,
  paced: boolean,
) {
  const { decision, stats } = runExisting(
    team,
    d,
    setup,
    heads,
    instrument,
    arm,
    paced,
  );
  const summary = teamMeasures(team, d, decision, paced);
  return {
    arm,
    counts: { ...summary.counts, ...stats },
    changes: summary.changes,
  };
}
export type ArmRow = ReturnType<typeof evaluate>;
export type Counts = ArmRow["counts"];
export type TeamRow = { first: number; results: ArmRow[]; paced: ArmRow[] };
export function decisions(panel: Panel, first: number, pools: number) {
  const d = experiments[panel];
  if (
    !Object.hasOwn(experiments, panel) ||
    !Number.isSafeInteger(first) ||
    first % teamSize ||
    !Number.isSafeInteger(pools) ||
    pools <= 0 ||
    pools % teamSize ||
    first < d.first ||
    first + pools > d.first + d.pools
  )
    throw new Error("INVALID_PANEL_SHARD");
  const setup = setupStream(),
    instrument = loadInstrument(),
    heads = loadPaths(),
    rows: TeamRow[] = [];
  for (let at = first; at < first + pools; at += teamSize) {
    const team = streamTeam(at, d, setup);
    const run = (k: Arm, pace: boolean) =>
      evaluate(team, d, setup, heads, instrument, k, pace);
    const results = arms(panel).map((k) => run(k, false)),
      paced = pacedFor(panel).map((k) => run(k, true));
    const base = results[0].counts;
    for (const v of [...results, ...paced]) {
      const { counts: c, changes: e } = v;
      for (const k of [
        "people",
        "later",
        "limited",
        "both",
        "afterEleven",
        "blocked",
        "outstanding",
        "followUpPeople",
        "followUpMature",
      ] as const)
        assert.equal(c[k], base[k]);
      assert.equal(c.laterMet - base.laterMet, c.laterGained - c.laterLost);
      assert.equal(
        c.laterOffered - base.laterOffered,
        sum(e.laterOffers.map(Math.sign)),
      );
      assert(
        c.unrecovered <= c.repeated &&
          c.repeated + c.missingPeople <= c.missingWeeks,
      );
    }
    rows.push({ first: at, results, paced });
  }
  return rows;
}
if (import.meta.main)
  console.log(
    JSON.stringify(
      decisions(
        process.argv[2] as Panel,
        Number(process.argv[3]),
        Number(process.argv[4]),
      ),
    ),
  );
