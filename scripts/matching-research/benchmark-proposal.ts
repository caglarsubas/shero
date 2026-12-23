import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { totals } from "./benchmark-adaptive";
import { transitions } from "./benchmark-counterfactual";
import { paired } from "./benchmark-preferences";
import { followUp } from "./continuous-trial";
import { commonTeams } from "./counterfactual-work";
import {
  matchWork,
  minutes,
  minutesPerPair,
  permutation,
  teamsPerBlock,
  type Accounting,
} from "./continuous-workload";
import {
  arms,
  panels,
  pacedArms,
  type Panel,
  type TeamRow,
  type Result,
  type outcome,
  type Counts,
} from "./proposal-panels";
import { teamSize } from "./shared-types";
import { seed, sum, round } from "./simulate";

export const primary = "recalibrated";
const controls = [
  "together",
  "trajectory",
  "deadlineReserve",
  "accessScreen",
  "balanced",
] as const;
export const orders = 32;
const measures = [
  "repeated",
  "laterMet",
  "laterOffered",
  "pairs",
  "recovered",
  "unrecovered",
  "limitedMet",
  "limitedOffered",
  "limitedRepeated",
  "followUpRepeated",
  "blockedMet",
] as const;
type Goal = Pick<
  Counts,
  "repeated" | "laterMet" | "laterOffered" | "pairs" | "recovered"
>;
export function success(a: Goal, b: Goal) {
  return (
    a.repeated < b.repeated &&
    a.laterMet >= b.laterMet &&
    a.laterOffered >= b.laterOffered &&
    a.pairs >= b.pairs &&
    a.recovered >= b.recovered
  );
}
const columns = {
  repeated: "repeated",
  laterOffers: "laterOffered",
  laterMeetings: "laterMet",
  recovered: "recovered",
} as const;
type Core = ReturnType<typeof outcome>["counts"];
type Comparison<C extends Core> = {
  arm: string;
  counts: C;
  changes: Result["changes"] & Record<string, number[]>;
};
type Team<C extends Core> = { first: number; raw: Comparison<C>[] };
type Criteria<C extends Core> = {
  passes?: (a: C, b: C) => boolean;
  extra?: Record<string, keyof C>;
};
type Design<C extends Core> = Criteria<C> & {
  primary: string;
  controls: readonly string[];
  same: readonly string[];
  joint?: boolean;
};
function switches<C extends Core>(
  a: Comparison<C>[],
  b: Comparison<C>[],
  extra?: Record<string, keyof C>,
) {
  const keys: Record<string, keyof C> = { ...columns, ...extra };
  assert.equal(a.length, b.length);
  return Object.fromEntries(
    Object.keys(keys).map((key) => {
      const delta = totals(
        a.map((r, i) => transitions(r.changes[key], b[i].changes[key])),
      );
      const metric = keys[key];
      assert.equal(
        delta.more - delta.less,
        sum(
          a.map(
            (r, i) => Number(r.counts[metric]) - Number(b[i].counts[metric]),
          ),
        ),
      );
      return [key, delta];
    }),
  );
}
function complete(teams: TeamRow[], key: "raw" | "paced") {
  return deployment(
    teams.map((t) => t[key]),
    primary,
    controls,
  );
}
export function deployment<C extends Core>(
  teams: Comparison<C>[][],
  primary: string,
  controls: readonly string[],
  { passes = success, extra }: Criteria<C> = {},
) {
  const results = teams[0].map(({ arm }, i) => ({
    arm,
    teamsWithWork: teams.filter((t) => t[i].counts.minutes > 0).length,
    teamsWithApproval: teams.filter((t) => t[i].counts.approved > 0).length,
    counts: totals(teams.map((t) => t[i].counts)),
  }));
  const rows = (a: string) =>
    teams.map((t) => t[results.findIndex((r) => r.arm === a)]);
  const get = (a: string) =>
    results[results.findIndex((r) => r.arm === a)].counts;
  const comparisons = controls.map((reference) => ({
    reference,
    success: passes(get(primary), get(reference)),
    switches: switches(rows(primary), rows(reference), extra),
  }));
  return { results, comparisons };
}
function range(xs: number[]) {
  return {
    min: Math.min(...xs),
    max: Math.max(...xs),
    mean: round(sum(xs) / xs.length),
  };
}
function blocks<T>(rows: T[]) {
  assert.equal(rows.length % teamsPerBlock, 0);
  return Array.from({ length: rows.length / teamsPerBlock }, (_, i) =>
    rows.slice(i * teamsPerBlock, (i + 1) * teamsPerBlock),
  );
}
// Team choices use only actual changes in minutes. Every uncovered
// team keeps ordinary service, for the entire run including follow-up.
export function compareWork(rows: TeamRow[], basis: Accounting) {
  // Absolute pre-correction cutoffs left entire teams without outreach in
  // calibration. Retain that diagnostic under the fixed allowance and full
  // deployment, outside the common positive workload target.
  rows = rows.map((r) => ({
    ...r,
    raw: r.raw.filter((x) => x.arm !== "fixedCutoffs"),
  }));
  return exactWork(rows, basis, {
    primary,
    controls,
    same: ["together", "trajectory", "deadlineReserve"],
  });
}
export function exactWork<C extends Core>(
  rows: Team<C>[],
  basis: Accounting,
  { primary, controls, same, joint, passes = success, extra }: Design<C>,
) {
  const groups = blocks(rows);
  const active = rows[0].raw.slice(1).map((r) => r.arm);
  const i = active.indexOf(primary);
  assert(i >= 0 && [...controls, ...same].every((x) => active.includes(x)));
  const full = (t: Team<C>, k: number) => t.raw[k + 1];
  const cost = (t: Team<C>, k: number) =>
    minutes(full(t, k).counts, basis) - minutes(t.raw[0].counts, basis);
  const draws = groups.map((group) => {
    const first = group[0].first;
    const costs = active.map((_, k) => group.map((t) => cost(t, k)));
    const ordinary = sum(group.map((t) => minutes(t.raw[0].counts, basis)));
    const samples = Array.from({ length: orders }, (_, order) => {
      const { selected, target, upper } = matchWork(
        costs,
        permutation(first, order),
      );
      const picked = active.map((_, k) =>
        group.map((t, j) => (selected[k][j] ? full(t, k) : t.raw[0])),
      );
      const outcomes = picked.map((r) => totals(r.map((s) => s.counts)));
      for (const c of outcomes)
        assert.equal(minutes(c, basis), ordinary + target);
      return {
        target,
        upper,
        outcomes,
        selected: order === 0 ? picked : undefined,
      };
    });
    const { target, upper, selected } = samples[0];
    assert(selected && samples.every((s) => s.target === target));
    return { first, ordinary, target, upper, selected, samples };
  });
  const budget = sum(draws.map((b) => b.ordinary + b.target));
  const first = active.map((_, k) => draws.flatMap((b) => b.selected[k]));
  const all = active.map((_, k) =>
    Array.from({ length: orders }, (_, order) =>
      totals(draws.map((b) => b.samples[order].outcomes[k])),
    ),
  );
  const results = active.map((arm, k) => {
    const counts = all[k][0];
    assert.equal(minutes(counts, basis), budget);
    return {
      arm,
      treated: first[k].filter((r) => r.arm === arm).length,
      counts,
    };
  });
  const comparisons = controls.map((reference) => {
    const j = active.indexOf(reference);
    const metrics = Object.fromEntries(
      measures.map((k) => {
        const diffs = draws.map(
          (b) => b.samples[0].outcomes[i][k] - b.samples[0].outcomes[j][k],
        );
        const perPool = diffs.map((v) => v / (teamSize * teamsPerBlock));
        // A one-block replay verifies the budget but has no sampling error estimate.
        const statistics =
          perPool.length === 1
            ? {
                delta: round(perPool[0]),
                se: null,
                higher: Number(perPool[0] > 0),
                tied: Number(perPool[0] === 0),
                lower: Number(perPool[0] < 0),
              }
            : paired(perPool);
        return [
          k,
          {
            total: sum(diffs),
            ...statistics,
            ...range(all[i].map((r, h) => r[k] - all[j][h][k])),
          },
        ];
      }),
    );
    return {
      reference,
      metrics,
      switches: switches(first[i], first[j], extra),
      successes: all[i].filter((r, h) => passes(r, all[j][h])).length,
      ...(extra && {
        priorCriteria: all[i].filter((r, h) => success(r, all[j][h])).length,
      }),
    };
  });
  const sameTeams = same.map((reference) => {
    const j = active.indexOf(reference);
    const included = groups.flatMap((g) =>
      commonTeams(
        g.map((t) => cost(t, i) - cost(t, j)),
        permutation(g[0].first, 0),
      ),
    );
    const use = (k: number) =>
      rows.map((t, h) => (included[h] ? full(t, k) : t.raw[0]));
    const a = use(i),
      b = use(j);
    const total = (r: Comparison<C>[]) => totals(r.map((x) => x.counts));
    const proposed = total(a),
      prior = total(b),
      treated = included.filter(Boolean).length;
    assert.equal(minutes(proposed, basis), minutes(prior, basis));
    if (!treated || !proposed.minutes || !prior.minutes)
      return { reference, treated, feasible: false as const };
    return {
      reference,
      treated,
      feasible: true as const,
      minutes: minutes(proposed, basis),
      proposed,
      prior,
      success: passes(proposed, prior),
      switches: switches(a, b, extra),
    };
  });
  return {
    minutes: budget,
    blocks: draws.map(({ first, ordinary, target, upper }) => ({
      first,
      ordinary,
      target,
      upper,
    })),
    results,
    comparisons,
    ...(joint && {
      jointPasses: all[i].filter((r, h) =>
        controls.every((key) => passes(r, all[active.indexOf(key)][h])),
      ).length,
    }),
    sameTeams,
  };
}

export function summarize(panel: Panel, teams: TeamRow[]) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_PANEL");
  const d = panels[panel],
    perTeam = 12 + 2 * d.activeWeeks;
  assert.equal(teams.length * teamSize, d.pools);
  for (const [i, t] of teams.entries()) {
    assert.equal(t.first, d.first + i * teamSize);
    assert.deepEqual(
      t.raw.map((r) => r.arm),
      arms(panel),
    );
    assert.deepEqual(
      t.paced.map((r) => r.arm),
      pacedArms,
    );
    assert(t.paced.every((r) => r.counts.minutes <= perTeam));
    assert.equal(
      t.raw[0].counts.minutes +
        t.raw[0].counts.recovered +
        t.raw[0].counts.repeated,
      0,
    );
  }
  return {
    synthetic: true,
    seed,
    panel,
    ...d,
    teamSize,
    teamsPerBlock,
    minutesPerPair,
    followUp,
    primary,
    orders,
    raw: complete(teams, "raw"),
    prospective: {
      perTeam,
      allowance: perTeam * teams.length,
      ...complete(teams, "paced"),
    },
    outreach: compareWork(teams, "outreach"),
    combined: compareWork(teams, "combined"),
  };
}
export async function collect(panel: Panel) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_PANEL");
  const { first, pools, activeWeeks } = panels[panel],
    size = activeWeeks === 52 ? 128 : 256;
  const script = fileURLToPath(
    new URL("./proposal-panels.ts", import.meta.url),
  );
  const run = promisify(execFile);
  return (
    await Promise.all(
      Array.from({ length: pools / size }, async (_, i) => {
        const { stdout } = await run(
          process.execPath,
          [
            "--import",
            "tsx",
            script,
            panel,
            String(first + i * size),
            String(size),
          ],
          { maxBuffer: 32 * 1024 * 1024 },
        );
        return JSON.parse(stdout) as TeamRow[];
      }),
    )
  ).flat();
}
if (import.meta.main) {
  const key = process.argv[2] as Panel;
  console.log(JSON.stringify(summarize(key, await collect(key)), null, 2));
}
